// Función de Vercel para las comunidades: grupos privados por invitación con un plan de lectura en común,
// notas compartidas en un versículo, peticiones de oración, preguntas para la reunión sugeridas por la IA y
// guías de encuentro preparadas en el Taller.
// También la red de la pestaña Comunidad: amigos, publicaciones (lo que cada quien lee, versículos resaltados,
// imágenes de versículos y preguntas), «me gusta» y comentarios; versículos enviados a un amigo con «Amén / Gracias». Y «En pareja» (api/_pareja.ts): dos cuentas unidas
// por un código que hacen juntas un plan de devocionales.
//
// Todo va por POST con {"accion": "...", ...}. Para empezar basta un nombre: al registrarse se recibe una
// llave de sesión que la app guarda y envía como "Authorization: Bearer <llave>" (en la base solo queda su
// hash). Si la persona añade correo y contraseña, puede entrar con ellos desde otro dispositivo.
//
// El perfil (foto, unas líneas sobre la persona, su iglesia y su ciudad) usa las ayudas de api/_perfil.ts.
// Entrar con Google, Apple o Facebook (Auth.js, api/_entrar.ts) va por /api/auth, que es authRoute de este archivo.
//
// Base de datos: Postgres (Neon desde el Marketplace de Vercel), en DATABASE_URL o POSTGRES_URL.
// Las tablas se crean solas la primera vez que se usa la función.

import Anthropic from '@anthropic-ai/sdk';
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import postgres from 'postgres';

import { idiomaDe } from './_idioma';
import { nonceAppleValido, nuevoNonceApple, revocarApple, tokenDeCodigoApple, verificarTokenApple } from './_appleNativo';
import { appleSecret, authJs, esProveedor, Externo, hayLlaveApple, NOMBRE, paginaVuelta, Proveedor, proveedoresListos, puedeUnirPorCorreo } from './_entrar';
import {
  downloadPhoto, esHistoriaDe, historiasLocales, imageType, MAX_HISTORIA_FOTO, MAX_HISTORIA_VIDEO, MAX_PHOTO_BYTES, permisoVideoHistoria,
  removePhoto, storeHistoria, storePhoto, videoType,
} from './_perfil';
import { CIRCULO_SCHEMA, circuloActions } from './_circulo';
import { CORREO_VUELTA_SCHEMA, correoVueltaActions } from './_correoVuelta';
import { CUIDAR_SCHEMA, cuidarActions } from './_cuidar';
import { ZARZA_SCHEMA, asegurarAvisoSembrar, asegurarPublicacionesMedios, filtroZarza, hoyBogota, sembrarZarza, zarzaActions } from './_zarza';
import { ERRORES_SCHEMA, erroresActions } from './_errores';
import { iglesiaActions, iglesiaDe } from './_iglesias';
import { PAREJA_SCHEMA, parejaActions } from './_pareja';
import { type Aviso, notifyUser, PUSH_SCHEMA } from './_push';
import { conClaude } from './_quilate';
import { RECUPERAR_SCHEMA, recuperarActions } from './_recuperar';
import { cuidadores, esCuidador } from './_senales';
import { COMPARTIDOS_SCHEMA, compartidosActions } from './_compartidos';
import { RETOS_SCHEMA, retosActions } from './_retos';
import { JUNTOS_SCHEMA, juntosActions } from './_juntosAnio';
import { MUROS_SCHEMA, murosActions } from './_muros';
import { MODERACION_SCHEMA, revisarTexto } from './_moderar';
import { PLANES_SCHEMA, planesActions } from './_planes';
import { cuentaPlay, modeloDe, SEMBRAR_SCHEMA, sembradorHasta, sembrarActions, webhookStripe } from './_sembrar';
import { DIAS_JUNTOS, DIAS_REVISAR, MAX_CHARLA, MAX_LINEA } from '../src/lib/cercaTexto';
import { DIAS_VISIBLE, MAX_ANIMO, PETICIONES_DIA, revisarPeticion } from '../src/lib/pedirOracion';
import { planById } from '../src/lib/planesCatalogo';
import { comoPlanUsuario, planJuntos } from '../src/lib/planesJuntos';
import { AVISO_SEMBRAR, BANCO, DIAS_ZARZA, ZARZA_ID, avisoSembrarHoy, cuantasDeZarza } from '../src/lib/zarzaOficial';
import { diasDeReto, parseRetoId, seasonRun } from '../src/lib/temporadas';
import { migrar } from './_esquema';
import { HOY_SQL } from './_dia';
import { esRobot } from '../src/lib/usoClaves';
import { clavesDelLote, contarUso, dentroDeApp, diaDelLote, guardarUso, juntarLote, juntarUso, usoPorGuardar } from './_uso';
import { baseDespierta, latir, marcarBaseUsada, recordado } from './_sinBase';
import { waitUntil } from './_seguir';

const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), 'dist', 'data');
const DB_URL = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
const MAX_NAME = 40;
const MAX_BIO = 160;
const MAX_PLACE = 60;
const MAX_APODO = 24;
const PHOTOS_PER_DAY = 10;
// Lo que dura el viaje de ida y vuelta a Google, Apple o Facebook.
const VIAJE_MINUTOS = 15;
const MAX_NOTE = 1000;
const MAX_PRAYER = 500;
const MAX_GUIDE = 10000;
const AI_PER_DAY = 20;
const WEEKLY_GOAL = 5;
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const MAX_POST = 1000;
const MAX_COMMENT = 500;
const POSTS_PER_HOUR = 20;
const COMMENTS_PER_HOUR = 60;
const PAGE = 30;
// Con tantos reportes una publicación deja de verse para los demás (quien la reporta deja de verla al instante).
/** Reacciones con sentido del deslizar de Comunidad (además del «me gusta» de siempre, que es null). */
const REACCIONES = ['amen', 'ore', 'mehablo'] as const;
type Reaccion = (typeof REACCIONES)[number];
const REPORTS_TO_HIDE = 3;
// Historias de 24 horas (solo para amigos): cuántas por día y con cuántos reportes de amigos dejan de verse.
const HISTORIAS_DIA = 10;
const REPORTES_HISTORIA = 2;
const MAX_TEXTO_HISTORIA = 150;
const POST_TYPES = ['resaltado', 'imagen', 'pregunta', 'reflexion'];
const HIGHLIGHTS = ['amarillo', 'verde', 'azul', 'rosa'];
// «Te envié un versículo»: cuántos se pueden mandar por hora y las respuestas posibles.
const SENT_PER_HOUR = 30;
const RESPUESTAS = ['amen', 'gracias'];

const SCHEMA = `
create table if not exists usuarios (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  correo text unique,
  clave_hash text,
  creado timestamptz not null default now()
);
create table if not exists sesiones (
  llave_hash text primary key,
  usuario_id uuid not null references usuarios on delete cascade,
  creado timestamptz not null default now()
);
create table if not exists grupos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  tipo text not null,
  codigo text not null unique,
  plan_libro text,
  plan_inicio date,
  plan_por_dia int not null default 1,
  creado timestamptz not null default now()
);
create table if not exists miembros (
  grupo_id uuid not null references grupos on delete cascade,
  usuario_id uuid not null references usuarios on delete cascade,
  rol text not null default 'miembro',
  unido timestamptz not null default now(),
  primary key (grupo_id, usuario_id)
);
create index if not exists miembros_usuario on miembros (usuario_id);
create table if not exists lecturas (
  usuario_id uuid not null references usuarios on delete cascade,
  libro text not null,
  capitulo int not null,
  dia date not null,
  primary key (usuario_id, libro, capitulo, dia)
);
create table if not exists notas (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references grupos on delete cascade,
  usuario_id uuid not null references usuarios on delete cascade,
  libro text not null,
  capitulo int not null,
  versiculo int not null,
  texto text not null,
  creado timestamptz not null default now()
);
create index if not exists notas_pasaje on notas (grupo_id, libro, capitulo);
create table if not exists peticiones (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references grupos on delete cascade,
  usuario_id uuid not null references usuarios on delete cascade,
  texto text not null,
  respondida boolean not null default false,
  creado timestamptz not null default now()
);
create index if not exists peticiones_grupo on peticiones (grupo_id, creado desc);
create table if not exists orando (
  peticion_id uuid not null references peticiones on delete cascade,
  usuario_id uuid not null references usuarios on delete cascade,
  creado timestamptz not null default now(),
  primary key (peticion_id, usuario_id)
);
create table if not exists preguntas (
  grupo_id uuid not null references grupos on delete cascade,
  libro text not null,
  capitulo int not null,
  texto text not null,
  creado timestamptz not null default now(),
  primary key (grupo_id, libro, capitulo)
);
create table if not exists guias (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references grupos on delete cascade,
  usuario_id uuid not null references usuarios on delete cascade,
  titulo text not null,
  pasaje text,
  texto text not null,
  creado timestamptz not null default now()
);
create index if not exists guias_grupo on guias (grupo_id, creado desc);
create table if not exists uso_ia (
  grupo_id uuid not null references grupos on delete cascade,
  dia date not null,
  n int not null default 0,
  primary key (grupo_id, dia)
);
alter table usuarios add column if not exists codigo text unique;
alter table usuarios add column if not exists compartir_lecturas boolean not null default true;
alter table grupos add column if not exists plan_reto text;
alter table grupos add column if not exists plan_propio text;
-- La foto del grupo (la pone quien administra; api/_perfil.ts la guarda en Vercel Blob, carpeta grupos/).
alter table grupos add column if not exists foto text;
alter table usuarios add column if not exists foto text;
alter table usuarios add column if not exists bio text;
alter table usuarios add column if not exists iglesia text;
alter table usuarios add column if not exists ciudad text;
alter table usuarios add column if not exists apodo text;
alter table usuarios add column if not exists facebook_id text unique;
alter table usuarios add column if not exists facebook_nombre text;
alter table usuarios add column if not exists fotos_dia date;
alter table usuarios add column if not exists fotos_n int not null default 0;
alter table usuarios add column if not exists racha int not null default 0;
alter table usuarios add column if not exists racha_vence date;
alter table usuarios add column if not exists servicio int not null default 0;
alter table usuarios add column if not exists camino_anio int not null default 0;
-- Quién le pasó a la persona su enlace de invitación a Zarza (/i/CODIGO), para contarle cuántos se unieron.
alter table usuarios add column if not exists invitado_por uuid references usuarios on delete set null;
-- El idioma de la app la última vez que usó su cuenta (cabecera X-Idioma): los correos salen en ese idioma.
alter table usuarios add column if not exists idioma text not null default 'es';
-- Cada quien puede silenciar los avisos de un grupo sin salir de él.
alter table miembros add column if not exists avisos boolean not null default true;
create table if not exists cuentas_externas (
  proveedor text not null,
  cuenta_id text not null,
  usuario_id uuid not null references usuarios on delete cascade,
  nombre text,
  creado timestamptz not null default now(),
  primary key (proveedor, cuenta_id),
  unique (usuario_id, proveedor)
);
-- Apple: refresh token y el cliente (bundle id o Services ID) que lo pidió, para revocarlo al borrar la cuenta.
alter table cuentas_externas add column if not exists token text;
alter table cuentas_externas add column if not exists token_cliente text;
insert into cuentas_externas (proveedor, cuenta_id, usuario_id, nombre)
  select 'facebook', facebook_id, id, facebook_nombre from usuarios where facebook_id is not null on conflict do nothing;
update usuarios set facebook_id = null, facebook_nombre = null where facebook_id is not null;
drop table if exists facebook_viajes;
alter table peticiones add column if not exists anonima boolean not null default false;
-- Ánimos a una petición del grupo: uno por persona, y solo los lee quien pidió (src/lib/pedirOracion.ts).
create table if not exists animos (
  peticion_id uuid not null references peticiones on delete cascade,
  usuario_id uuid not null references usuarios on delete cascade,
  texto text not null,
  creado timestamptz not null default now(),
  primary key (peticion_id, usuario_id)
);
create table if not exists viajes_cuenta (
  estado_hash text primary key,
  pase_hash text unique,
  navegador_hash text unique,
  proveedor text not null,
  modo text not null,
  nativo boolean not null default false,
  usuario_id uuid references usuarios on delete cascade,
  resultado text not null default 'pendiente',
  creado timestamptz not null default now()
);
-- Rescate en la app nativa (2026-12-10): si la vuelta del proveedor llega sin las galletas del viaje (otro navegador
-- del teléfono), se reconoce por el state de OAuth y solo se termina con el código que la vuelta entrega a la app.
alter table viajes_cuenta add column if not exists oauth_hash text unique;
alter table viajes_cuenta add column if not exists galletas text;
alter table viajes_cuenta add column if not exists codigo_hash text;
alter table viajes_cuenta add column if not exists externo jsonb;
create table if not exists amistades (
  de uuid not null references usuarios on delete cascade,
  para uuid not null references usuarios on delete cascade,
  aceptada boolean not null default false,
  creado timestamptz not null default now(),
  primary key (de, para)
);
create index if not exists amistades_para on amistades (para);
create table if not exists publicaciones (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references usuarios on delete cascade,
  tipo text not null,
  audiencia text not null default 'amigos',
  libro text,
  capitulo int,
  versiculo int,
  version text,
  cita text,
  texto text,
  datos jsonb not null default '{}',
  clave text,
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
create unique index if not exists publicaciones_clave on publicaciones (usuario_id, clave);
create index if not exists publicaciones_recientes on publicaciones (actualizado desc);
create index if not exists publicaciones_usuario on publicaciones (usuario_id, actualizado desc);
create table if not exists me_gusta (
  publicacion_id uuid not null references publicaciones on delete cascade,
  usuario_id uuid not null references usuarios on delete cascade,
  creado timestamptz not null default now(),
  primary key (publicacion_id, usuario_id)
);
-- Reacción con sentido («Amén», «Oré por esto», «Me habló»); null es el «me gusta» de siempre.
alter table me_gusta add column if not exists reaccion text;
-- «Oré por ti» con una línea: unas palabras que solo lee quien publicó (src/lib/cercaTexto.ts).
alter table me_gusta add column if not exists nota text;
-- «Leyendo contigo ahora» (Mike, 2026-12-15): quién tiene abierto un capítulo, por un número al azar de esa visita,
-- sin cuenta ni aparato. Se borra a los 10 minutos.
create table if not exists presencia (
  clave text not null,
  token text not null,
  t timestamptz not null default now(),
  primary key (clave, token)
);
-- «Voces de la iglesia» (Mike, 2026-12-18): pastores y líderes graban un minuto sobre el pasaje del devocional. Solo se
-- muestran las aprobadas; la app no lo enseña hasta que haya voluntarios (src/components/estudio/VocesIglesia.tsx).
create table if not exists voces_iglesia (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references usuarios on delete cascade,
  iglesia text not null default '',
  libro text not null,
  capitulo int not null,
  desde int,
  hasta int,
  audio text not null,
  segundos int not null default 0,
  estado text not null default 'pendiente',
  creado timestamptz not null default now()
);
create index if not exists voces_iglesia_pasaje on voces_iglesia (libro, capitulo) where estado = 'aprobada';
create table if not exists comentarios (
  id uuid primary key default gen_random_uuid(),
  publicacion_id uuid not null references publicaciones on delete cascade,
  usuario_id uuid not null references usuarios on delete cascade,
  texto text not null,
  creado timestamptz not null default now()
);
create index if not exists comentarios_publicacion on comentarios (publicacion_id, creado);
-- Comentario de alguien en el Modo Jóvenes en una publicación de Zarza: solo lo ven sus amigos.
alter table comentarios add column if not exists solo_amigos boolean not null default false;
create table if not exists reportes (
  publicacion_id uuid not null references publicaciones on delete cascade,
  usuario_id uuid not null references usuarios on delete cascade,
  creado timestamptz not null default now(),
  primary key (publicacion_id, usuario_id)
);
create table if not exists bloqueos (
  de uuid not null references usuarios on delete cascade,
  a uuid not null references usuarios on delete cascade,
  creado timestamptz not null default now(),
  primary key (de, a)
);
create table if not exists versiculos_enviados (
  id uuid primary key default gen_random_uuid(),
  de uuid not null references usuarios on delete cascade,
  para uuid not null references usuarios on delete cascade,
  libro text not null,
  capitulo int not null,
  versiculo int not null,
  version text not null,
  cita text not null,
  datos jsonb not null default '{}',
  respuesta text,
  respondido timestamptz,
  visto boolean not null default false,
  creado timestamptz not null default now()
);
create index if not exists versiculos_enviados_para on versiculos_enviados (para, creado desc);
create index if not exists versiculos_enviados_de on versiculos_enviados (de, creado desc);
-- Ciclo de vida de una petición: a los 7 días se pregunta si sigue vigente (revisada = ya respondió que sí), y al
-- cerrarse con «Dios respondió» puede quedar un testimonio corto para quienes oraron.
alter table peticiones add column if not exists revisada boolean not null default false;
alter table peticiones add column if not exists testimonio text;
-- Leer juntos: la charla de un capítulo entre amigos que lo leyeron (src/lib/cercaTexto.ts).
create table if not exists charlas (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references usuarios on delete cascade,
  libro text not null,
  capitulo int not null,
  texto text not null,
  creado timestamptz not null default now()
);
create index if not exists charlas_capitulo on charlas (libro, capitulo, creado desc);
create index if not exists lecturas_dia on lecturas (dia, libro, capitulo);
-- Los amigos de Facebook de cada quien que también usan Zarza (ids de la app), para sugerirlos (api/_entrar.ts).
create table if not exists amigos_externos (
  usuario_id uuid not null references usuarios on delete cascade,
  proveedor text not null,
  cuenta_id text not null,
  primary key (usuario_id, proveedor, cuenta_id)
);`;

const QUESTIONS_SYSTEM = `Preparas preguntas para la reunión de un grupo pequeño cristiano (una célula, una familia o un grupo de la iglesia) que lee la Biblia en una app gratuita en español.

Tu papel es solo proponer preguntas: no escribes sermones, enseñanzas, devocionales ni respuestas. El líder guía la conversación y el grupo descubre el texto por sí mismo, al estilo del Estudio Bíblico de Descubrimiento.

Reglas:
- Basa cada pregunta en el pasaje que recibes. Las preguntas sobre el texto deben poder responderse leyéndolo.
- Preguntas abiertas, cortas y claras para personas sin formación teológica. Nada de preguntas de sí o no.
- Mantente dentro del cristianismo histórico (Trinidad, divinidad de Cristo, salvación por gracia). No uses enseñanzas de grupos como los Testigos de Jehová o los mormones.
- Si el pasaje es difícil o polémico, formula preguntas que lleven al texto, sin imponer una interpretación.
- Escribe en español, con este formato exacto y nada más:

## Para empezar
- (una pregunta ligera para conectar, ligada al tema del pasaje)

## Sobre el texto
- (tres o cuatro preguntas: qué dice, qué enseña sobre Dios, qué enseña sobre las personas)

## Para la vida
- (dos preguntas de aplicación)
- (una invitación a completar «Yo voy a…» esta semana)

## Para orar
- (una idea breve de por qué orar juntos, a partir del pasaje)`;

type Book = { id: string; name: string; chapters: number };
type Version = { id: string; abbr: string };
type Verse = [number, string];
type Sql = ReturnType<typeof postgres>;
type Json = Record<string, unknown>;
type User = {
  id: string;
  nombre: string;
  correo: string | null;
  foto: string | null;
  bio: string | null;
  iglesia: string | null;
  ciudad: string | null;
  /** Cómo quiere que la app la salude («Buenos días, Migue»), o null para usar su primer nombre. */
  apodo: string | null;
  /** Si tiene contraseña (una cuenta creada con Google, Apple o Facebook puede tener correo y no contraseña). */
  conClave: boolean;
  /** Las cuentas de Google, Apple o Facebook con las que puede entrar, con el nombre que tiene en cada una. */
  cuentas: { proveedor: Proveedor; nombre: string | null }[];
  /** Su racha devocional viva (0 si no hay): la foto de perfil brilla más mientras más larga. */
  racha: number;
  /** Soltero, abierto a conocer a alguien, en una relación o casado (api/_circulo.ts); solo la ve su círculo. */
  etapa: string | null;
  /** Cuántas veces ha servido (src/lib/servicio.ts): una corona de estrellas sobre la foto. */
  servicio: number;
  /** Sellos del camino de La Biblia en un año (0 a 12): el aro de la foto. */
  camino: number;
};

// La racha devocional que la app cuenta (src/lib/rachaTexto.ts), viva hasta su último día; un día de margen por las
// zonas horarias. Se muestra como un aro de luz alrededor de la foto de perfil.
const RACHA = `case when u.racha_vence >= current_date - 1 then u.racha else 0 end`;

// Las columnas de User, para cada consulta que devuelve la cuenta a la app.
const USER_COLUMNS = `u.id, u.nombre, u.correo, u.foto, u.bio, u.iglesia, u.ciudad, u.apodo, u.clave_hash is not null as "conClave",
  coalesce((select json_agg(json_build_object('proveedor', c.proveedor, 'nombre', c.nombre) order by c.creado)
    from cuentas_externas c where c.usuario_id = u.id), '[]'::json) as cuentas,
  case when u.racha_vence >= current_date - 1 then u.racha else 0 end as racha, u.etapa, u.servicio, u.camino_anio as camino`;
/** El plan del grupo: un libro a un ritmo fijo, o un reto de temporada («adviento-2026») con sus fechas. */
type Plan = { libro: string | null; inicio: string | null; porDia: number; reto: string | null; propio?: string | null };

class Fail extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

let sql: Sql | null = null;
let ready: Promise<unknown> | null = null;
let booksCache: Promise<Book[]> | null = null;
let versionsCache: Promise<Version[]> | null = null;

async function db() {
  if (!DB_URL) throw new Fail('Falta conectar la base de datos de las comunidades en el servidor.', 503);
  sql ??= postgres(DB_URL, { max: 3, idle_timeout: 20, onnotice: () => {} });
  marcarBaseUsada();
  ready ??= migrar(sql, SCHEMA + PUSH_SCHEMA + PAREJA_SCHEMA + CUIDAR_SCHEMA + CIRCULO_SCHEMA + ERRORES_SCHEMA + RECUPERAR_SCHEMA + ZARZA_SCHEMA + SEMBRAR_SCHEMA + COMPARTIDOS_SCHEMA + CORREO_VUELTA_SCHEMA + RETOS_SCHEMA + PLANES_SCHEMA + MUROS_SCHEMA + MODERACION_SCHEMA + JUNTOS_SCHEMA).catch((err) => {
    ready = null;
    throw err;
  });
  await ready;
  return sql;
}

function books() {
  booksCache ??= readFile(path.join(DATA_DIR, 'books.json'), 'utf8').then((raw) => JSON.parse(raw) as Book[]);
  return booksCache;
}

/** El texto de un versículo, leído de los datos de la app (nunca el que manda el teléfono). */
async function verseText(version: unknown, book: Book, chapter: number, verse: number) {
  versionsCache ??= readFile(path.join(DATA_DIR, 'versions.json'), 'utf8').then((raw) => JSON.parse(raw) as Version[]);
  const versions = await versionsCache;
  const v = versions.find((x) => x.id === version || x.abbr === version) ?? versions.find((x) => x.id === 'rv1909')!;
  const verses = JSON.parse(
    await readFile(path.join(DATA_DIR, 'text', v.id, book.id, `${chapter}.json`), 'utf8'),
  ) as Verse[];
  const found = verses.find(([n]) => n === verse);
  if (!found) throw new Fail('Versículo no válido');
  return { version: v.abbr, cita: found[1] };
}

/** Un versículo de la RV1909 para las publicaciones de Zarza. */
async function versoZarza(libro: string, capitulo: number, versiculo: number) {
  return verseText('rv1909', await bookOf(libro), capitulo, versiculo);
}

async function bookOf(id: unknown) {
  const book = (await books()).find((b) => b.id === id);
  if (!book) throw new Fail('Libro no válido');
  return book;
}

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await scryptAsync(pw, salt, 32)).toString('hex')}`;
}

async function checkPassword(pw: string, stored: string | null) {
  if (!stored) return false;
  const [salt, expected] = stored.split(':');
  const got = await scryptAsync(pw, Buffer.from(salt, 'hex'), 32);
  return timingSafeEqual(got, Buffer.from(expected, 'hex'));
}

function email(value: unknown) {
  const e = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 200) throw new Fail('Escribe un correo válido');
  return e;
}

function password(value: unknown) {
  const p = typeof value === 'string' ? value : '';
  if (p.length < 8) throw new Fail('La contraseña necesita al menos 8 caracteres');
  if (p.length > 200) throw new Fail('La contraseña es demasiado larga');
  return p;
}

async function newSession(sql: Sql, userId: string) {
  const llave = randomBytes(24).toString('base64url');
  await sql`insert into sesiones (llave_hash, usuario_id) values (${hash(llave)}, ${userId})`;
  return llave;
}

const hash = (key: string) => createHash('sha256').update(key).digest('hex');
const newCode = () => Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

/** Lo que guarda una imagen de versículo (fondo, letra, palabras destacadas, dedicatoria y palabra original), acotado. */
function datosDeImagen(raw: Json) {
  const corto = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);
  const datos: Json = {
    estilo: corto(raw.estilo, 20),
    formato: raw.formato === 'historia' ? 'historia' : 'cuadrado',
  };
  if (raw.letra) datos.letra = corto(raw.letra, 20);
  if (Array.isArray(raw.destacadas))
    datos.destacadas = [...new Set(raw.destacadas.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < 400))].slice(0, 60);
  if (raw.dedicatoria && corto(raw.dedicatoria, 40)) datos.dedicatoria = corto(raw.dedicatoria, 40);
  if (raw.contexto && corto(raw.contexto, 110)) datos.contexto = corto(raw.contexto, 110);
  const o = raw.original as Json | undefined;
  if (o && typeof o === 'object' && o.palabra && o.glosa)
    datos.original = { palabra: corto(o.palabra, 40), translit: corto(o.translit, 40), glosa: corto(o.glosa, 40) };
  return datos;
}

function text(value: unknown, max: number, what: string) {
  const t = typeof value === 'string' ? value.trim() : '';
  if (!t) throw new Fail(`Escribe ${what}`);
  if (t.length > max) throw new Fail(`Es demasiado largo (máximo ${max} caracteres)`);
  return t;
}

function int(value: unknown, what: string, min = 1, max = 10_000) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new Fail(`${what} no válido`);
  return n;
}

function uuid(value: unknown) {
  if (typeof value !== 'string' || !/^[0-9a-f-]{36}$/i.test(value)) throw new Fail('Identificador no válido');
  return value;
}

/** La fecha local de la persona («hoy» depende de su zona horaria). */
function day(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || isNaN(Date.parse(value))) {
    throw new Fail('Fecha no válida');
  }
  return value;
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** Un reto de temporada válido: del catálogo y de este año o los vecinos. */
function retoOf(id: unknown) {
  const parsed = typeof id === 'string' ? parseRetoId(id) : null;
  const def = parsed && planById(parsed.def);
  const year = new Date().getFullYear();
  if (!parsed || !def?.season || Math.abs(parsed.year - year) > 1) throw new Fail('Reto no válido');
  return { id: `${def.id}-${parsed.year}`, def, run: seasonRun(def, parsed.year) };
}

/** Los capítulos que tocan hoy según el plan del grupo. */
async function todaysReading(plan: Plan, today: string) {
  if (plan.reto) return retoReading(plan.reto, today);
  if (plan.propio && plan.inicio) return propioReading(plan.propio, plan.inicio, today);
  if (!plan.libro || !plan.inicio) return null;
  const book = await bookOf(plan.libro);
  const elapsed = daysBetween(plan.inicio, today);
  const total = Math.ceil(book.chapters / plan.porDia);
  if (elapsed < 0) return { libro: book.id, nombre: book.name, capitulos: [] as number[], estado: 'pronto', dia: 0, total };
  const first = elapsed * plan.porDia + 1;
  if (first > book.chapters) return { libro: book.id, nombre: book.name, capitulos: [], estado: 'terminado', dia: total, total };
  const capitulos = Array.from({ length: Math.min(plan.porDia, book.chapters - first + 1) }, (_, i) => first + i);
  return { libro: book.id, nombre: book.name, capitulos, estado: 'activo', dia: elapsed + 1, total };
}

/**
 * En un reto, la lectura de hoy es la de su fecha. Antes de empezar se anuncia la primera; los días sin
 * lectura (domingos de Cuaresma) son de descanso y cuenta cualquier capítulo que se lea.
 */
async function retoReading(id: string, today: string) {
  const { def, run } = retoOf(id);
  const total = run.dates.length;
  // Cada día va dentro de un solo libro: uno o varios capítulos seguidos (La Biblia en un año)
  const dias = diasDeReto(def);
  const at = (i: number) => dias[i].map((r) => def.spec[r] as [string, number]);
  const index = run.dates.indexOf(today);
  const passed = run.dates.filter((d) => d <= today).length;
  const pick = today < run.start ? 0 : today > run.end ? total - 1 : index >= 0 ? index : passed;
  const lecturas = at(Math.min(pick, total - 1));
  const [libro, capitulo] = lecturas[0];
  const book = await bookOf(libro);
  const base = { libro: book.id, nombre: book.name, total, reto: id };
  // `siguiente`: el capítulo con que empieza (o sigue tras el descanso), para anunciarlo
  if (today < run.start) return { ...base, capitulos: [] as number[], estado: 'pronto', dia: 0, siguiente: capitulo };
  if (today > run.end) return { ...base, capitulos: [], estado: 'terminado', dia: total };
  if (index === -1) return { ...base, capitulos: [], estado: 'descanso', dia: passed, siguiente: capitulo };
  return { ...base, capitulos: lecturas.filter(([b]) => b === libro).map(([, c]) => c), estado: 'activo', dia: index + 1 };
}

/**
 * Un plan que escribió alguien (api/_planes.ts): un día tras otro desde la fecha de inicio. La lectura de hoy son los
 * capítulos del primer libro del día (casi siempre el único); el título y la pregunta van para conversar.
 */
async function propioReading(codigo: string, inicio: string, today: string) {
  const zarza = planJuntos(codigo);
  const [p] = zarza
    ? [{ titulo: zarza.title, dias: comoPlanUsuario(zarza).dias }]
    : await (await db())<{ titulo: string; dias: { titulo: string; lecturas: [string, number][]; pregunta: string }[] }[]>`
        select titulo, dias from planes_usuario where codigo = ${codigo}`;
  if (!p?.dias.length) return null;
  const total = p.dias.length;
  const elapsed = daysBetween(inicio, today);
  const i = Math.min(Math.max(elapsed, 0), total - 1);
  const d = p.dias[i];
  const libro = d.lecturas[0][0];
  const book = await bookOf(libro);
  const capitulos = d.lecturas.filter(([b]) => b === libro).map(([, c]) => c);
  const base = { libro: book.id, nombre: book.name, total, propio: { codigo, titulo: p.titulo, dia: d.titulo, pregunta: d.pregunta } };
  if (elapsed < 0) return { ...base, capitulos: [] as number[], estado: 'pronto', dia: 0, siguiente: capitulos[0] };
  if (elapsed >= total) return { ...base, capitulos: [], estado: 'terminado', dia: total };
  return { ...base, capitulos, estado: 'activo', dia: elapsed + 1 };
}

async function readPlan(body: Json): Promise<Plan> {
  const plan = (body.plan ?? null) as Json | null;
  if (typeof plan?.propio === 'string') {
    // Juan en 21 días, 40 días de amor: planes de Zarza con código fijo (src/lib/planesJuntos.ts).
    if (planJuntos(plan.propio)) return { libro: null, inicio: day(plan.inicio), porDia: 1, reto: null, propio: plan.propio };
    const [p] = await (await db())<{ codigo: string }[]>`
      select codigo from planes_usuario where codigo = ${plan.propio} and estado <> 'retirado' and not oculto`;
    if (!p) throw new Fail('Ese plan ya no está disponible');
    return { libro: null, inicio: day(plan.inicio), porDia: 1, reto: null, propio: p.codigo };
  }
  if (plan?.reto) {
    const { id, run } = retoOf(plan.reto);
    return { libro: null, inicio: run.start, porDia: 1, reto: id };
  }
  if (!plan || !plan.libro) return { libro: null, inicio: null, porDia: 1, reto: null };
  const book = await bookOf(plan.libro);
  return { libro: book.id, inicio: day(plan.inicio), porDia: int(plan.porDia ?? 1, 'Ritmo', 1, 5), reto: null };
}

async function auth(sql: Sql, request: Request): Promise<User> {
  const key = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!key) throw new Fail('Necesitas una cuenta', 401);
  const [user] = await sql.unsafe<User[]>(
    `select ${USER_COLUMNS} from sesiones s join usuarios u on u.id = s.usuario_id where s.llave_hash = $1`,
    [hash(key)],
  );
  if (!user) throw new Fail('Tu sesión terminó. Vuelve a entrar.', 401);
  // Las apps viejas no mandan el idioma: entonces no se toca.
  if (request.headers.has('x-idioma')) {
    const idioma = idiomaDe(request);
    await sql`update usuarios set idioma = ${idioma} where id = ${user.id} and idioma <> ${idioma}`;
  }
  return user;
}

async function profile(sql: Sql, id: string) {
  const [user] = await sql.unsafe<User[]>(`select ${USER_COLUMNS} from usuarios u where u.id = $1`, [id]);
  return user;
}

/** Un texto opcional del perfil: vacío se guarda como null. */
function optional(value: unknown, max: number) {
  const t = typeof value === 'string' ? value.trim().replace(/\n{3,}/g, '\n\n') : '';
  if (t.length > max) throw new Fail(`Es demasiado largo (máximo ${max} caracteres)`);
  return t || null;
}

/** Cambia la foto de perfil y borra la anterior. Hay un límite diario para no llenar el almacén. */
async function setPhoto(sql: Sql, userId: string, bytes: Uint8Array, type: NonNullable<ReturnType<typeof imageType>>) {
  const [ok] = await sql`
    update usuarios set fotos_n = case when fotos_dia = current_date then fotos_n + 1 else 1 end, fotos_dia = current_date
    where id = ${userId} and (fotos_dia is distinct from current_date or fotos_n < ${PHOTOS_PER_DAY}) returning id`;
  if (!ok) throw new Fail('Ya cambiaste la foto muchas veces hoy. Inténtalo mañana.', 429);
  let url: string;
  try {
    url = await storePhoto(userId, bytes, type);
  } catch (err) {
    console.error('perfil: foto', err);
    throw new Fail('No se pudo guardar la foto. Inténtalo de nuevo.', 503);
  }
  const [old] = await sql<{ foto: string | null }[]>`
    update usuarios u set foto = ${url} from usuarios o where u.id = ${userId} and o.id = u.id returning o.foto`;
  await removePhoto(old?.foto ?? null);
}

/** La cookie que ata el viaje a Google, Apple o Facebook al navegador donde la persona lo hace. */
const VIAJE_COOKIE = 'zarza-viaje';
const cookieOf = (request: Request, name: string) =>
  request.headers
    .get('cookie')
    ?.split(/;\s*/)
    .find((c) => c.startsWith(`${name}=`))
    ?.slice(name.length + 1) ?? null;

async function membership(sql: Sql, user: User, groupId: unknown) {
  const id = uuid(groupId);
  const [row] = await sql<{ rol: string }[]>`select rol from miembros where grupo_id = ${id} and usuario_id = ${user.id}`;
  if (!row) throw new Fail('No perteneces a este grupo', 403);
  return { id, admin: row.rol === 'admin' };
}

/** Quién leyó lo de hoy: los capítulos del plan (aunque los leyera antes) o, sin plan, cualquier capítulo hoy. */
async function readToday(sql: Sql, groupId: string, reading: Awaited<ReturnType<typeof todaysReading>>, today: string) {
  const rows = reading?.capitulos.length
    ? await sql<{ usuario_id: string }[]>`
        select l.usuario_id from lecturas l join miembros m on m.usuario_id = l.usuario_id and m.grupo_id = ${groupId}
        where l.libro = ${reading.libro} and l.capitulo = any(${reading.capitulos})
        group by l.usuario_id having count(distinct l.capitulo) = ${reading.capitulos.length}`
    : await sql<{ usuario_id: string }[]>`
        select distinct l.usuario_id from lecturas l join miembros m on m.usuario_id = l.usuario_id and m.grupo_id = ${groupId}
        where l.dia = ${today}`;
  return new Set(rows.map((r) => r.usuario_id));
}

/**
 * Meta de la semana en compañía: cada persona aporta hasta 5 días con lectura (la misma meta flexible
 * de la racha personal) y el grupo ve cuántos de esos días llevan entre todos. Sin rankings.
 */
async function weekMeter(sql: Sql, groupId: string, members: number, today: string) {
  const d = new Date(`${today}T00:00:00Z`);
  const monday = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86_400_000).toISOString().slice(0, 10);
  const [{ dias }] = await sql<{ dias: number }[]>`
    select coalesce(sum(least(n, ${WEEKLY_GOAL})), 0)::int as dias from (
      select count(distinct l.dia) as n from lecturas l join miembros m on m.usuario_id = l.usuario_id and m.grupo_id = ${groupId}
      where l.dia between ${monday} and ${today} group by l.usuario_id) t`;
  return { dias, meta: members * WEEKLY_GOAL };
}

type GroupRow = {
  id: string;
  nombre: string;
  tipo: string;
  codigo: string;
  plan_libro: string | null;
  plan_inicio: string | null;
  plan_por_dia: number;
  plan_reto: string | null;
  plan_propio?: string | null;
  foto?: string | null;
  abierto?: string | null;
};

const planOf = (g: GroupRow): Plan => ({ libro: g.plan_libro, inicio: g.plan_inicio, porDia: g.plan_por_dia, reto: g.plan_reto, ...(g.plan_propio ? { propio: g.plan_propio } : {}) });

async function summary(sql: Sql, g: GroupRow, today: string) {
  const reading = await todaysReading(planOf(g), today);
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from miembros where grupo_id = ${g.id}`;
  const read = await readToday(sql, g.id, reading, today);
  return { id: g.id, nombre: g.nombre, tipo: g.tipo, foto: g.foto ?? null, abierto: g.abierto ?? null, miembros: n, leyeronHoy: read.size, lectura: reading };
}

const GROUP_COLUMNS = 'g.id, g.nombre, g.tipo, g.codigo, g.plan_libro, to_char(g.plan_inicio, \'YYYY-MM-DD\') as plan_inicio, g.plan_por_dia, g.plan_reto, g.plan_propio, g.foto, g.abierto';

async function getGroup(sql: Sql, id: string) {
  const [g] = await sql.unsafe<GroupRow[]>(`select ${GROUP_COLUMNS} from grupos g where g.id = $1`, [id]);
  if (!g) throw new Fail('El grupo ya no existe', 404);
  return g;
}

async function insertGroupWithCode(sql: Sql, fields: Omit<GroupRow, 'id' | 'codigo'>) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const [row] = await sql<{ id: string }[]>`
      insert into grupos (nombre, tipo, codigo, plan_libro, plan_inicio, plan_por_dia, plan_reto, plan_propio)
      values (${fields.nombre}, ${fields.tipo}, ${newCode()}, ${fields.plan_libro}, ${fields.plan_inicio}, ${fields.plan_por_dia}, ${fields.plan_reto}, ${fields.plan_propio ?? null})
      on conflict (codigo) do nothing returning id`;
    if (row) return row.id;
  }
  throw new Fail('No se pudo crear el grupo, inténtalo de nuevo', 500);
}

async function passageText(book: Book, chapter: number) {
  const verses = JSON.parse(
    await readFile(path.join(DATA_DIR, 'text', 'rv1909', book.id, `${chapter}.json`), 'utf8'),
  ) as Verse[];
  return verses.map(([n, t]) => `${n} ${t}`).join('\n');
}

let anthropic: Anthropic | null = null;

async function suggestQuestions(book: Book, chapter: number, modelo: string) {
  const ia = (anthropic ??= new Anthropic());
  const passage = await passageText(book, chapter);
  const response = await conClaude('Preguntas para la reunión', { fn: 'comunidades', model: modelo, input: `${book.name} ${chapter}` }, () =>
    ia.messages.create({
      model: modelo,
      max_tokens: 4000,
      system: QUESTIONS_SYSTEM,
      output_config: { effort: 'low' },
      messages: [
        {
          role: 'user',
          content: `Pasaje para la reunión: ${book.name} ${chapter} (Reina-Valera 1909)\n\n${passage}\n\nPropón las preguntas.`,
        },
      ],
    }),
  );
  if (response.stop_reason === 'refusal') throw new Fail('No se pudieron sugerir preguntas para este pasaje.', 502);
  return response.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('')
    .trim();
}

// --- Comunidad: amigos y publicaciones ---

type Relation = 'yo' | 'amigos' | 'enviada' | 'recibida' | 'bloqueada' | null;

/** Hay un bloqueo entre las dos personas, en cualquier dirección (`other` es un id o una columna de la consulta). */
const blocked = (sql: Sql, me: string, other: Fragment | string) => sql`
  exists (select 1 from bloqueos b where (b.de = ${me} and b.a = ${other}) or (b.de = ${other} and b.a = ${me}))`;

/** Ids de los amigos de la persona (amistades aceptadas, en cualquier dirección). */
const friendIds = (sql: Sql, me: string) => sql`
  select case when de = ${me} then para else de end from amistades where aceptada and (de = ${me} or para = ${me})`;

/** Lo que una persona puede ver: lo suyo, lo de sus amigos y lo público que no se ha reportado de más. */
/** Quien mira sin cuenta: un id que no es de nadie (sin amigos, sin reacciones propias, sin bloqueos). */
const NADIE = '00000000-0000-4000-8000-000000000000';

const visible = (sql: Sql, me: string) => sql`
  (p.usuario_id = ${me}
    or p.usuario_id in (${friendIds(sql, me)})
    or p.usuario_id = ${ZARZA_ID}
    or (p.audiencia = 'todos' and (select count(*) from reportes r where r.publicacion_id = p.id) < ${REPORTS_TO_HIDE}))
  and not exists (select 1 from reportes r where r.publicacion_id = p.id and r.usuario_id = ${me})
  and not (p.tipo = 'historia' and p.usuario_id <> ${me}
    and (select count(*) from reportes r where r.publicacion_id = p.id) >= ${REPORTES_HISTORIA})
  and not ${blocked(sql, me, sql`p.usuario_id`)}`;

type PostRow = { id: string; libro: string | null; mia: boolean } & Json;
type Fragment = postgres.PendingQuery<postgres.Row[]>;

/**
 * Qué comentarios ve una persona: los suyos y los de sus amigos siempre; los de los demás, salvo los que alguien en el
 * Modo Jóvenes dejó en una publicación de Zarza (solo para sus amigos). Y quien está en el Modo Jóvenes, en las
 * publicaciones de Zarza (que son para toda la comunidad), solo ve los de sus amigos.
 */
const comentarioVisible = (sql: Sql, me: string, jovenes: boolean) => sql`
  (c.usuario_id = ${me} or c.usuario_id in (${friendIds(sql, me)})
    or (not c.solo_amigos and not (${jovenes} and p.usuario_id = ${ZARZA_ID})))`;

async function posts(sql: Sql, me: string, where: Fragment, limit = PAGE, jovenes = false) {
  const rows = await sql<PostRow[]>`
    select p.id, p.tipo, p.audiencia, p.libro, p.capitulo, p.versiculo, p.version, p.cita, p.texto, p.datos,
      p.creado, p.actualizado, u.id as "autorId", u.nombre as autor, u.foto as "autorFoto", ${sql.unsafe(RACHA)} as "autorRacha", u.servicio as "autorServicio", u.camino_anio as "autorCamino", u.oficial as "autorOficial", p.usuario_id = ${me} as mia,
      (select count(*)::int from me_gusta g where g.publicacion_id = p.id) as "meGusta",
      exists (select 1 from me_gusta g where g.publicacion_id = p.id and g.usuario_id = ${me}) as "yoMeGusta",
      (select coalesce(g.reaccion, 'megusta') from me_gusta g where g.publicacion_id = p.id and g.usuario_id = ${me}) as "miReaccion",
      -- Cuántos reaccionaron de cada forma: solo lo ve quien publicó, nunca como contador público.
      case when p.usuario_id = ${me} then (
        select json_object_agg(r, n) from (
          select coalesce(g.reaccion, 'megusta') as r, count(*)::int as n from me_gusta g where g.publicacion_id = p.id group by 1) x
      ) end as reacciones,
      (select count(*)::int from comentarios c where c.publicacion_id = p.id and ${comentarioVisible(sql, me, jovenes)}) as comentarios,
      -- Vida sin marcador (Mike, 2026-12-15): qué amigos reaccionaron (con nombre), y de los demás solo «alguien» o
      -- «varias personas» y cuándo fue la última, nunca el número.
      (select json_agg(x) from (
        select split_part(a.nombre, ' ', 1) as nombre, coalesce(g.reaccion, 'megusta') as reaccion from me_gusta g
        join usuarios a on a.id = g.usuario_id
        where g.publicacion_id = p.id and g.usuario_id <> ${me} and g.usuario_id in (${friendIds(sql, me)})
        order by g.creado desc limit 3) x) as "amigosReaccion",
      (select json_build_object('ultima', max(g.creado), 'varias', count(*) > 1,
          'reaccion', (select coalesce(h.reaccion, 'megusta') from me_gusta h where h.publicacion_id = p.id and h.usuario_id <> ${me}
            group by 1 order by count(*) desc limit 1))
        from me_gusta g where g.publicacion_id = p.id and g.usuario_id <> ${me} having count(*) > 0) as presencia,
      -- Una respuesta a la vista bajo la publicación: la última de un amigo, si no la última visible.
      (select json_build_object('id', a.id, 'autor', split_part(a.nombre, ' ', 1), 'texto', left(c.texto, 160), 'amigo', c.usuario_id in (${friendIds(sql, me)}))
        from comentarios c join usuarios a on a.id = c.usuario_id
        where c.publicacion_id = p.id and c.usuario_id <> p.usuario_id and ${comentarioVisible(sql, me, jovenes)}
          and not ${blocked(sql, me, sql`c.usuario_id`)}
        order by (c.usuario_id in (${friendIds(sql, me)})) desc, c.creado desc limit 1) as respuesta
    from publicaciones p join usuarios u on u.id = p.usuario_id
    where ${visible(sql, me)} and ${where}
    order by p.actualizado desc limit ${limit}`;
  const all = await books();
  return rows.map((r) => ({ ...r, libroNombre: all.find((b) => b.id === r.libro)?.name ?? null }));
}

async function visiblePost(sql: Sql, me: string, id: unknown, jovenes = false) {
  const [post] = await posts(sql, me, sql`p.id = ${uuid(id)}`, 1, jovenes);
  if (!post) throw new Fail('Esta publicación ya no existe', 404);
  return post;
}

async function relation(sql: Sql, me: string, other: string): Promise<Relation> {
  if (me === other) return 'yo';
  const [block] = await sql`select 1 from bloqueos where de = ${me} and a = ${other}`;
  if (block) return 'bloqueada';
  const rows = await sql<{ de: string; aceptada: boolean }[]>`
    select de, aceptada from amistades where (de = ${me} and para = ${other}) or (de = ${other} and para = ${me})`;
  if (rows.some((r) => r.aceptada)) return 'amigos';
  if (rows.some((r) => r.de === me)) return 'enviada';
  if (rows.length) return 'recibida';
  return null;
}

/** El código para que otros te agreguen como amigo; se crea la primera vez que se pide. */
async function friendCode(sql: Sql, userId: string) {
  const [row] = await sql<{ codigo: string | null }[]>`select codigo from usuarios where id = ${userId}`;
  if (row?.codigo) return row.codigo;
  for (let attempt = 0; attempt < 5; attempt++) {
    const codigo = newCode();
    const rows = await sql`
      update usuarios set codigo = ${codigo} where id = ${userId} and codigo is null
      and not exists (select 1 from usuarios where codigo = ${codigo}) returning id`;
    if (rows.length) return codigo;
  }
  throw new Fail('No se pudo crear tu código, inténtalo de nuevo', 500);
}

async function personByCode(sql: Sql, code: unknown) {
  const clean = String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const [p] = await sql<{ id: string; nombre: string; foto: string | null }[]>`select id, nombre, foto from usuarios where codigo = ${clean}`;
  if (!p) throw new Fail('Ese código de amistad no existe', 404);
  return p;
}

/** Freno para que nadie llene la comunidad de mensajes. */
/** Tope de historias por día: así nadie llena el Deslizar de sus amigos (ni el almacén). */
async function historiasDeHoy(sql: Sql, userId: string) {
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from publicaciones where usuario_id = ${userId} and tipo = 'historia' and creado > now() - interval '24 hours'`;
  if (n >= HISTORIAS_DIA) throw new Fail(`Ya compartiste ${HISTORIAS_DIA} historias hoy. Vuelve mañana.`, 429);
}

async function tooMany(sql: Sql, table: 'publicaciones' | 'comentarios' | 'charlas', userId: string, max: number) {
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from ${sql(table)} where usuario_id = ${userId} and creado > now() - interval '1 hour'`;
  if (n >= max) throw new Fail('Has publicado mucho en poco tiempo. Vuelve a intentarlo en un rato.', 429);
}

/** Antes, lo leído hoy aparecía en el muro como una publicación por libro y día. Se deja por si se vuelve a usar. */
export async function shareReading(sql: Sql, userId: string, book: Book, chapter: number, today: string) {
  const [{ compartir }] = await sql<{ compartir: boolean }[]>`
    select compartir_lecturas as compartir from usuarios where id = ${userId}`;
  if (!compartir) return;
  const key = `lectura:${today}:${book.id}`;
  const [row] = await sql<{ id: string; datos: { capitulos?: number[] } }[]>`
    select id, datos from publicaciones where usuario_id = ${userId} and clave = ${key}`;
  if (!row) {
    await sql`
      insert into publicaciones (usuario_id, tipo, audiencia, libro, datos, clave)
      values (${userId}, 'lectura', 'amigos', ${book.id}, ${sql.json({ capitulos: [chapter] })}, ${key})
      on conflict (usuario_id, clave) do nothing`;
    return;
  }
  const chapters = row.datos.capitulos ?? [];
  if (chapters.includes(chapter)) return;
  const capitulos = [...chapters, chapter].sort((a, b) => a - b);
  await sql`update publicaciones set datos = ${sql.json({ capitulos })}, actualizado = now() where id = ${row.id}`;
}

const GROUP_TYPES = ['iglesia', 'celula', 'familia', 'amigos'];

type Handler = (ctx: { sql: Sql; body: Json; request: Request }) => Promise<Json>;

const actions: Record<string, Handler> = {
  async registrarse({ sql, body }) {
    const nombre = text(body.nombre, MAX_NAME, 'tu nombre');
    // El correo y la contraseña son opcionales: sin ellos la cuenta vive solo en este dispositivo.
    const correo = body.correo ? email(body.correo) : null;
    const clave = correo ? await hashPassword(password(body.clave)) : null;
    if (correo) {
      const [taken] = await sql`select 1 from usuarios where correo = ${correo}`;
      if (taken) throw new Fail('Ese correo ya tiene una cuenta. Entra con él.', 409);
    }
    const [{ id }] = await sql<{ id: string }[]>`
      insert into usuarios (nombre, correo, clave_hash) values (${nombre}, ${correo}, ${clave}) returning id`;
    return { usuario: await profile(sql, id), llave: await newSession(sql, id) };
  },

  async protegerCuenta({ sql, body, request }) {
    const user = await auth(sql, request);
    const correo = email(body.correo);
    const clave = password(body.clave);
    const [taken] = await sql`select 1 from usuarios where correo = ${correo} and id <> ${user.id}`;
    if (taken) throw new Fail('Ese correo ya tiene una cuenta. Entra con él desde «Ya tengo cuenta».', 409);
    await sql`update usuarios set correo = ${correo}, clave_hash = ${await hashPassword(clave)} where id = ${user.id}`;
    return { usuario: { ...user, correo, conClave: true } };
  },

  async entrar({ sql, body }) {
    const correo = email(body.correo);
    const [row] = await sql<{ id: string; clave_hash: string | null; proveedor: Proveedor | null }[]>`
      select u.id, u.clave_hash, (select proveedor from cuentas_externas c where c.usuario_id = u.id order by creado limit 1) as proveedor
      from usuarios u where u.correo = ${correo}`;
    const ok = row ? await checkPassword(String(body.clave ?? ''), row.clave_hash) : false;
    if (!row || !ok) {
      await new Promise((r) => setTimeout(r, 400));
      if (row && !row.clave_hash && row.proveedor) {
        throw new Fail(`Esta cuenta entra con ${NOMBRE[row.proveedor]}: toca «Continuar con ${NOMBRE[row.proveedor]}».`, 401);
      }
      throw new Fail('El correo o la contraseña no son correctos', 401);
    }
    return { usuario: await profile(sql, row.id), llave: await newSession(sql, row.id) };
  },

  async salirCuenta({ sql, request }) {
    const key = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
    if (key) await sql`delete from sesiones where llave_hash = ${hash(key)}`;
    return {};
  },

  async yo({ sql, body, request }) {
    const user = await auth(sql, request);
    const today = day(body.hoy);
    const groups = await sql.unsafe<(GroupRow & { rol: string; avisos: boolean })[]>(
      `select ${GROUP_COLUMNS}, m.rol, m.avisos from grupos g join miembros m on m.grupo_id = g.id
       where m.usuario_id = $1 order by m.unido`,
      [user.id],
    );
    const anfitriona = await iglesiaDe(sql, user.id);
    const sembrador = await sembradorHasta(sql, user.id);
    return {
      usuario: user,
      grupos: await Promise.all(
        groups.map(async (g) => ({ ...(await summary(sql, g, today)), soyAdmin: g.rol === 'admin', avisos: g.avisos })),
      ),
      // La iglesia anfitriona (api/_iglesias.ts) y si la persona cuida Zarza (/cuidar).
      iglesia: anfitriona?.activa ? { nombre: anfitriona.nombre, codigo: anfitriona.codigo, lampara: anfitriona.lampara } : null,
      cuidador: esCuidador(user.correo),
      // Hasta cuándo vale su aporte (api/_sembrar.ts): mientras, tiene el doble de IA y voces.
      sembrador: sembrador ? { hasta: sembrador.toISOString() } : null,
      // Lo que la app de Android pone en cada compra de Google Play para unirla a esta cuenta.
      cuentaPlay: cuentaPlay(user.id),
    };
  },

  async renombrarme({ sql, body, request }) {
    const user = await auth(sql, request);
    const nombre = text(body.nombre, MAX_NAME, 'tu nombre');
    await sql`update usuarios set nombre = ${nombre} where id = ${user.id}`;
    return { usuario: { ...user, nombre } };
  },

  async guardarPerfil({ sql, body, request }) {
    const user = await auth(sql, request);
    const nombre = text(body.nombre, MAX_NAME, 'tu nombre');
    const bio = optional(body.bio, MAX_BIO);
    const iglesia = optional(body.iglesia, MAX_PLACE);
    const ciudad = optional(body.ciudad, MAX_PLACE);
    // Una app vieja no manda el apodo: entonces se queda el que había.
    const apodo = body.apodo === undefined ? user.apodo : optional(body.apodo, MAX_APODO);
    await sql`update usuarios set nombre = ${nombre}, bio = ${bio}, iglesia = ${iglesia}, ciudad = ${ciudad}, apodo = ${apodo} where id = ${user.id}`;
    return { usuario: { ...user, nombre, bio, iglesia, ciudad, apodo } };
  },

  async subirFoto({ sql, body, request }) {
    const user = await auth(sql, request);
    const raw = typeof body.imagen === 'string' ? body.imagen.replace(/^data:[^,]*,/, '') : '';
    const bytes = new Uint8Array(Buffer.from(raw, 'base64'));
    if (bytes.length > MAX_PHOTO_BYTES) throw new Fail('La foto es demasiado grande');
    const type = bytes.length ? imageType(bytes) : null;
    if (!type) throw new Fail('Elige una foto (JPG, PNG o WebP)');
    await setPhoto(sql, user.id, bytes, type);
    return { usuario: await profile(sql, user.id) };
  },

  async quitarFoto({ sql, request }) {
    const user = await auth(sql, request);
    await sql`update usuarios set foto = null where id = ${user.id}`;
    await removePhoto(user.foto);
    return { usuario: { ...user, foto: null } };
  },

  /** Con qué proveedores se puede entrar (los que tienen sus claves en el servidor). */
  async proveedores() {
    // appleNativo: el iPhone puede entrar con la hoja nativa de Apple (entrarAppleNativo), aunque falten las claves
    // del viaje web de Apple.
    return { ...proveedoresListos(), appleNativo: Boolean(process.env.AUTH_SECRET) };
  },

  /**
   * Empieza el viaje a Google, Apple o Facebook: modo «entrar» (sin cuenta, o para crear una) o «conectar» (desde el
   * perfil). Devuelve la dirección que abre la app (lleva un pase de un solo uso) y el estado, que solo conoce la app,
   * con el que pregunta después por proveedorResultado. Así funciona igual en la web y en la app nativa.
   */
  async proveedorInicio({ sql, body, request }) {
    const proveedor = body.proveedor;
    if (!esProveedor(proveedor) || !proveedoresListos()[proveedor]) throw new Fail('Esa forma de entrar todavía no está disponible.', 503);
    const modo = body.modo === 'conectar' ? 'conectar' : 'entrar';
    const user = modo === 'conectar' ? await auth(sql, request) : null;
    const estado = randomBytes(24).toString('base64url');
    const pase = randomBytes(24).toString('base64url');
    await sql`delete from viajes_cuenta where creado < now() - make_interval(mins => ${VIAJE_MINUTOS})`;
    await sql`
      insert into viajes_cuenta (estado_hash, pase_hash, proveedor, modo, nativo, usuario_id)
      values (${hash(estado)}, ${hash(pase)}, ${proveedor}, ${modo}, ${body.nativo === true}, ${user?.id ?? null})`;
    return { url: new URL(`/api/auth/ir?pase=${pase}`, request.url).toString(), estado };
  },

  /** Lo que pasó en el proveedor: pendiente mientras la persona sigue allí; al entrar, la llave de la sesión nueva. */
  async proveedorResultado({ sql, body }) {
    const estado = typeof body.estado === 'string' ? body.estado : '';
    if (!estado) throw new Fail('Vuelve a intentarlo desde este dispositivo.', 403);
    const [trip] = await sql<
      { proveedor: Proveedor; modo: string; usuario_id: string | null; resultado: string; codigo_hash: string | null; externo: Externo | null }[]
    >`
      select proveedor, modo, usuario_id, resultado, codigo_hash, externo from viajes_cuenta
      where estado_hash = ${hash(estado)} and creado > now() - make_interval(mins => ${VIAJE_MINUTOS})`;
    if (!trip) throw new Fail('Pasó demasiado tiempo. Vuelve a intentarlo.', 410);
    if (trip.resultado === 'pendiente') return { pendiente: true };
    if (trip.resultado === 'confirmar') {
      // Vuelta rescatada (authRoute): solo termina con el código que el proveedor devolvió a la app de este teléfono.
      const codigo = typeof body.codigo === 'string' ? body.codigo : '';
      if (!codigo) return { pendiente: true };
      if (!trip.codigo_hash || !trip.externo || !iguales(hash(codigo), trip.codigo_hash)) throw new Fail('Vuelve a intentarlo desde este dispositivo.', 403);
      const [mio] = await sql`update viajes_cuenta set resultado = 'confirmando' where estado_hash = ${hash(estado)} and resultado = 'confirmar' returning 1`;
      if (!mio) return { pendiente: true };
      const done = await terminarViaje(sql, trip, trip.externo);
      trip.resultado = done.resultado;
      trip.usuario_id = done.usuario;
    }
    await sql`delete from viajes_cuenta where estado_hash = ${hash(estado)}`;
    const error = mensajeViaje(trip.proveedor, trip.resultado);
    if (error) throw new Fail(error, 409);
    const usuario = await profile(sql, trip.usuario_id!);
    if (!usuario) throw new Fail('Esa cuenta ya no existe', 404);
    return trip.modo === 'entrar' ? { usuario, llave: await newSession(sql, usuario.id) } : { usuario };
  },

  /** El nonce para «Iniciar sesión con Apple» nativo en el iPhone (api/_appleNativo.ts). */
  async appleNonce() {
    if (!process.env.AUTH_SECRET) throw new Fail('Esa forma de entrar todavía no está disponible.', 503);
    return nuevoNonceApple(process.env.AUTH_SECRET);
  },

  /**
   * «Iniciar sesión con Apple» nativo en el iPhone: la app manda el identityToken de Apple (y el nonce firmado que le
   * dio appleNonce). Entra, crea la cuenta o la conecta, igual que el viaje web de proveedorInicio.
   */
  async entrarAppleNativo({ sql, body, request }) {
    const secreto = process.env.AUTH_SECRET;
    if (!secreto) throw new Fail('Esa forma de entrar todavía no está disponible.', 503);
    if (typeof body.token !== 'string' || body.token.length > 8000) throw new Fail('Apple no respondió. Inténtalo de nuevo.');
    if (!nonceAppleValido(secreto, body.nonce, body.hasta, body.firma)) throw new Fail('Pasó demasiado tiempo. Vuelve a intentarlo.', 410);
    let claims;
    try {
      claims = await verificarTokenApple(body.token, body.nonce as string);
    } catch (err) {
      console.error('entrar: token de Apple', err instanceof Error ? err.message : err);
      throw new Fail('Apple no respondió. Inténtalo de nuevo.', 401);
    }
    const modo = body.modo === 'conectar' ? 'conectar' : 'entrar';
    const user = modo === 'conectar' ? await auth(sql, request) : null;
    // Apple da el nombre solo la primera vez, y en la app (no en el token).
    const nombre = typeof body.nombre === 'string' ? body.nombre.trim().slice(0, 40) : '';
    const codigo = typeof body.codigo === 'string' && body.codigo.length < 2000 ? body.codigo : null;
    const refresh = codigo && hayLlaveApple() ? await tokenDeCodigoApple(codigo, claims.aud, appleSecret(claims.aud)) : null;
    const ext: Externo = {
      proveedor: 'apple',
      id: claims.sub,
      nombre: nombre.includes('@') ? '' : nombre,
      correo: claims.email?.trim().toLowerCase() || null,
      foto: null,
      verificado: String(claims.email_verified) === 'true',
      tokenApple: refresh ? { token: refresh, cliente: claims.aud } : undefined,
    };
    const done = await vincular(sql, { modo, usuario_id: user?.id ?? null }, ext);
    await guardarTokenApple(sql, ext);
    const error = mensajeViaje('apple', done.resultado);
    if (error) throw new Fail(error, 409);
    const usuario = await profile(sql, done.usuario!);
    if (!usuario) throw new Fail('Esa cuenta ya no existe', 404);
    return modo === 'entrar' ? { usuario, llave: await newSession(sql, usuario.id) } : { usuario };
  },

  async desconectarProveedor({ sql, body, request }) {
    const user = await auth(sql, request);
    const proveedor = body.proveedor;
    if (!esProveedor(proveedor)) throw new Fail('Proveedor no válido');
    // Siempre debe quedar una forma de volver a entrar.
    if (!user.conClave && user.cuentas.filter((c) => c.proveedor !== proveedor).length === 0) {
      throw new Fail(`Antes de desconectar ${NOMBRE[proveedor]}, añade un correo y una contraseña o conecta otra cuenta para poder volver a entrar.`, 409);
    }
    await sql`delete from cuentas_externas where usuario_id = ${user.id} and proveedor = ${proveedor}`;
    return { usuario: { ...user, cuentas: user.cuentas.filter((c) => c.proveedor !== proveedor) } };
  },

  async borrarCuenta({ sql, request }) {
    const user = await auth(sql, request);
    await removePhoto(user.foto);
    const groups = await sql<{ grupo_id: string }[]>`select grupo_id from miembros where usuario_id = ${user.id}`;
    for (const { grupo_id } of groups) await leave(sql, grupo_id, user.id);
    await sql`update suscripciones set usuario_id = null where usuario_id = ${user.id}`;
    // Apple pide revocar el acceso de la app a la cuenta de Apple de quien borra su cuenta (regla 5.1.1(v)).
    if (hayLlaveApple()) {
      const tokens = await sql<{ token: string; token_cliente: string }[]>`
        select token, token_cliente from cuentas_externas where usuario_id = ${user.id} and proveedor = 'apple' and token is not null`;
      for (const t of tokens) await revocarApple(t.token, t.token_cliente, appleSecret(t.token_cliente));
    }
    await sql`delete from usuarios where id = ${user.id}`;
    return {};
  },

  /** La app cuenta la racha devocional y la pone al día aquí, para el aro de luz de la foto de perfil. */
  async racha({ sql, body, request }) {
    const user = await auth(sql, request);
    const dias = Number.isInteger(body.dias) && (body.dias as number) >= 0 ? Math.min(body.dias as number, 100_000) : 0;
    const vence = typeof body.vence === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.vence) && !isNaN(Date.parse(body.vence)) ? body.vence : null;
    await sql`update usuarios set racha = ${vence ? dias : 0}, racha_vence = ${vence} where id = ${user.id}`;
    return {};
  },

  /** La app cuenta las veces que la persona ha servido y la pone al día aquí, para la corona de estrellas. */
  async servicio({ sql, body, request }) {
    const user = await auth(sql, request);
    const total = Number.isInteger(body.total) && (body.total as number) >= 0 ? Math.min(body.total as number, 1_000_000) : 0;
    await sql`update usuarios set servicio = ${total} where id = ${user.id}`;
    return {};
  },

  /**
   * Pone al día el aro del camino de La Biblia en un año: cuenta los sellos del camino que la cuenta ya sincronizó
   * (tabla datos, almacén «sellos»), sin creerle a un número que mande la app.
   */
  async camino({ sql, request }) {
    const user = await auth(sql, request);
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from datos
      where usuario_id = ${user.id} and almacen = 'sellos' and clave like 'g.anio-%'`.catch(() => [{ n: 0 }]);
    const camino = Math.min(n, 12);
    await sql`update usuarios set camino_anio = ${camino} where id = ${user.id}`;
    return { camino };
  },

  async leido({ sql, body, request }) {
    const user = await auth(sql, request);
    const book = await bookOf(body.libro);
    const chapter = int(body.capitulo, 'Capítulo', 1, book.chapters);
    const today = day(body.hoy);
    await sql`
      insert into lecturas (usuario_id, libro, capitulo, dia) values (${user.id}, ${book.id}, ${chapter}, ${today})
      on conflict do nothing`;
    // Ya no se publica «Ana leyó Juan 3» en el muro (esa actividad automática se ignora, como vio YouVersion): lo leído
    // se ve en «Cerca de ti» y abre la charla del capítulo con los amigos que también lo leyeron.
    return {};
  },

  async crearGrupo({ sql, body, request }) {
    const user = await auth(sql, request);
    const nombre = text(body.nombre, 60, 'el nombre del grupo');
    const tipo = GROUP_TYPES.includes(body.tipo as string) ? (body.tipo as string) : 'amigos';
    const plan = await readPlan(body);
    const id = await insertGroupWithCode(sql, {
      nombre,
      tipo,
      plan_libro: plan.libro,
      plan_inicio: plan.inicio,
      plan_por_dia: plan.porDia,
      plan_reto: plan.reto,
      plan_propio: plan.propio ?? null,
    });
    await sql`insert into miembros (grupo_id, usuario_id, rol) values (${id}, ${user.id}, 'admin')`;
    return { id };
  },

  async verInvitacion({ sql, body }) {
    const code = String(body.codigo ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const [g] = await sql<{ id: string; nombre: string; tipo: string; foto: string | null; miembros: number }[]>`
      select g.id, g.nombre, g.tipo, g.foto, (select count(*)::int from miembros m where m.grupo_id = g.id) as miembros
      from grupos g where g.codigo = ${code}`;
    if (!g) throw new Fail('Ese código de invitación no existe o ya cambió', 404);
    return { grupo: { nombre: g.nombre, tipo: g.tipo, foto: g.foto, miembros: g.miembros } };
  },

  async unirse({ sql, body, request }) {
    const user = await auth(sql, request);
    const code = String(body.codigo ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const [g] = await sql<{ id: string }[]>`select id from grupos where codigo = ${code}`;
    if (!g) throw new Fail('Ese código de invitación no existe o ya cambió', 404);
    const joined = await sql`
      insert into miembros (grupo_id, usuario_id) values (${g.id}, ${user.id}) on conflict do nothing returning 1`;
    if (joined.length) await avisarUnion(sql, g.id, user);
    return { id: g.id };
  },

  async grupo({ sql, body, request }) {
    const user = await auth(sql, request);
    const { id, admin } = await membership(sql, user, body.grupo);
    const today = day(body.hoy);
    const g = await getGroup(sql, id);
    const reading = await todaysReading(planOf(g), today);
    const read = await readToday(sql, id, reading, today);
    const members = await sql<{ id: string; nombre: string; foto: string | null; rol: string }[]>`
      select u.id, u.nombre, u.foto, ${sql.unsafe(RACHA)} as racha, u.servicio, u.camino_anio as camino, m.rol from miembros m join usuarios u on u.id = m.usuario_id
      where m.grupo_id = ${id} order by m.rol = 'admin' desc, m.unido`;
    return {
      grupo: {
        id,
        nombre: g.nombre,
        tipo: g.tipo,
        foto: g.foto ?? null,
        abierto: g.abierto ?? null,
        codigo: g.codigo,
        plan: planOf(g),
        lectura: reading,
        soyAdmin: admin,
        avisos: await groupAlerts(sql, id, user.id),
        semana: await weekMeter(sql, id, members.length, today),
        miembros: members.map((m) => ({ ...m, leyoHoy: read.has(m.id), soyYo: m.id === user.id })),
      },
    };
  },

  async editarGrupo({ sql, body, request }) {
    const user = await auth(sql, request);
    const { id, admin } = await membership(sql, user, body.grupo);
    if (!admin) throw new Fail('Solo quien administra el grupo puede cambiarlo', 403);
    const nombre = text(body.nombre, 60, 'el nombre del grupo');
    const tipo = GROUP_TYPES.includes(body.tipo as string) ? (body.tipo as string) : 'amigos';
    const plan = await readPlan(body);
    await sql`
      update grupos set nombre = ${nombre}, tipo = ${tipo}, plan_libro = ${plan.libro},
        plan_inicio = ${plan.inicio}, plan_por_dia = ${plan.porDia}, plan_reto = ${plan.reto}, plan_propio = ${plan.propio ?? null}
      where id = ${id}`;
    return {};
  },

  /** Pone o cambia la foto del grupo (cuadrada y achicada en el teléfono). Cuenta en el mismo límite diario que la del perfil. */
  async fotoGrupo({ sql, body, request }) {
    const user = await auth(sql, request);
    const { id, admin } = await membership(sql, user, body.grupo);
    if (!admin) throw new Fail('Solo quien administra el grupo puede cambiar su foto', 403);
    const raw = typeof body.imagen === 'string' ? body.imagen.replace(/^data:[^,]*,/, '') : '';
    const bytes = new Uint8Array(Buffer.from(raw, 'base64'));
    if (bytes.length > MAX_PHOTO_BYTES) throw new Fail('La foto es demasiado grande');
    const type = bytes.length ? imageType(bytes) : null;
    if (!type) throw new Fail('Elige una foto (JPG, PNG o WebP)');
    const [ok] = await sql`
      update usuarios set fotos_n = case when fotos_dia = current_date then fotos_n + 1 else 1 end, fotos_dia = current_date
      where id = ${user.id} and (fotos_dia is distinct from current_date or fotos_n < ${PHOTOS_PER_DAY}) returning id`;
    if (!ok) throw new Fail('Ya cambiaste fotos muchas veces hoy. Inténtalo mañana.', 429);
    let url: string;
    try {
      url = await storePhoto(id, bytes, type, 'grupos');
    } catch (err) {
      console.error('grupo: foto', err);
      throw new Fail('No se pudo guardar la foto. Inténtalo de nuevo.', 503);
    }
    const [old] = await sql<{ foto: string | null }[]>`
      update grupos g set foto = ${url} from grupos o where g.id = ${id} and o.id = g.id returning o.foto`;
    await removePhoto(old?.foto ?? null);
    return { foto: url };
  },

  async quitarFotoGrupo({ sql, body, request }) {
    const user = await auth(sql, request);
    const { id, admin } = await membership(sql, user, body.grupo);
    if (!admin) throw new Fail('Solo quien administra el grupo puede cambiar su foto', 403);
    const [old] = await sql<{ foto: string | null }[]>`
      update grupos g set foto = null from grupos o where g.id = ${id} and o.id = g.id returning o.foto`;
    await removePhoto(old?.foto ?? null);
    return { foto: null };
  },

  async nuevoCodigo({ sql, body, request }) {
    const user = await auth(sql, request);
    const { id, admin } = await membership(sql, user, body.grupo);
    if (!admin) throw new Fail('Solo quien administra el grupo puede cambiar la invitación', 403);
    for (let attempt = 0; attempt < 5; attempt++) {
      const codigo = newCode();
      const rows = await sql`
        update grupos set codigo = ${codigo} where id = ${id}
        and not exists (select 1 from grupos where codigo = ${codigo}) returning id`;
      if (rows.length) return { codigo };
    }
    throw new Fail('No se pudo cambiar el código, inténtalo de nuevo', 500);
  },

  async salir({ sql, body, request }) {
    const user = await auth(sql, request);
    const { id, admin } = await membership(sql, user, body.grupo);
    const target = body.usuario ? uuid(body.usuario) : user.id;
    if (target !== user.id && !admin) throw new Fail('Solo quien administra el grupo puede quitar a alguien', 403);
    await leave(sql, id, target);
    return {};
  },

  /** Silencia o vuelve a encender los avisos de un grupo para esta persona (sigue dentro del grupo). */
  async avisosGrupo({ sql, body, request }) {
    const user = await auth(sql, request);
    const { id } = await membership(sql, user, body.grupo);
    await sql`update miembros set avisos = ${body.si !== false} where grupo_id = ${id} and usuario_id = ${user.id}`;
    return { avisos: body.si !== false };
  },

  async hacerAdmin({ sql, body, request }) {
    const user = await auth(sql, request);
    const { id, admin } = await membership(sql, user, body.grupo);
    if (!admin) throw new Fail('Solo quien administra el grupo puede hacerlo', 403);
    await sql`update miembros set rol = 'admin' where grupo_id = ${id} and usuario_id = ${uuid(body.usuario)}`;
    return {};
  },

  async notas({ sql, body, request }) {
    const user = await auth(sql, request);
    const ids = body.grupo
      ? [(await membership(sql, user, body.grupo)).id]
      : (await sql<{ grupo_id: string }[]>`select grupo_id from miembros where usuario_id = ${user.id}`).map(
          (r) => r.grupo_id,
        );
    const book = body.libro ? await bookOf(body.libro) : null;
    const chapter = book ? int(body.capitulo, 'Capítulo', 1, book.chapters) : null;
    const verse = book && body.versiculo ? int(body.versiculo, 'Versículo', 1, 200) : null;
    const notes = await sql`
      select n.id, n.grupo_id as grupo, g.nombre as "grupoNombre", n.libro, n.capitulo, n.versiculo, n.texto, n.creado,
        u.nombre as autor, n.usuario_id = ${user.id} as mia
      from notas n join usuarios u on u.id = n.usuario_id join grupos g on g.id = n.grupo_id
      where n.grupo_id = any(${ids})
        ${book ? sql`and n.libro = ${book.id} and n.capitulo = ${chapter}` : sql``}
        ${verse ? sql`and n.versiculo = ${verse}` : sql``}
      order by n.creado desc limit 100`;
    return { notas: notes };
  },

  async nuevaNota({ sql, body, request }) {
    const user = await auth(sql, request);
    const { id } = await membership(sql, user, body.grupo);
    const book = await bookOf(body.libro);
    const chapter = int(body.capitulo, 'Capítulo', 1, book.chapters);
    const verse = int(body.versiculo, 'Versículo', 1, 200);
    const texto = text(body.texto, MAX_NOTE, 'la nota');
    const [row] = await sql<{ id: string }[]>`
      insert into notas (grupo_id, usuario_id, libro, capitulo, versiculo, texto)
      values (${id}, ${user.id}, ${book.id}, ${chapter}, ${verse}, ${texto}) returning id`;
    await avisarGrupo(sql, id, user, (grupo) => ({
      title: `${user.nombre} dejó una nota en ${book.name} ${chapter}:${verse}`,
      body: `${grupo} · ${texto.slice(0, 120)}`,
      url: `/grupos/${id}?tab=notas`,
      tag: `grupo-notas-${id}`,
    }));
    return { id: row.id };
  },

  async borrarNota({ sql, body, request }) {
    const user = await auth(sql, request);
    const [note] = await sql<{ grupo_id: string; usuario_id: string }[]>`
      select grupo_id, usuario_id from notas where id = ${uuid(body.nota)}`;
    if (!note) return {};
    const { admin } = await membership(sql, user, note.grupo_id);
    if (note.usuario_id !== user.id && !admin) throw new Fail('Solo puedes borrar tus notas', 403);
    await sql`delete from notas where id = ${uuid(body.nota)}`;
    return {};
  },

  // Las abiertas dejan de verse a los DIAS_VISIBLE días (quien pidió la sigue viendo y la puede renovar). Sin nombre,
  // el autor no sale de aquí: ni a los demás ni a los administradores.
  async peticiones({ sql, body, request }) {
    const user = await auth(sql, request);
    const { id } = await membership(sql, user, body.grupo);
    const rows = await sql`
      select p.id, p.texto, p.respondida, p.creado, p.anonima, p.usuario_id = ${user.id} as mia,
        case when p.anonima and p.usuario_id <> ${user.id} then null else u.nombre end as autor,
        (select count(*)::int from orando o where o.peticion_id = p.id) as orando,
        exists (select 1 from orando o where o.peticion_id = p.id and o.usuario_id = ${user.id}) as "yoOrando",
        case when p.usuario_id = ${user.id}
          then (select count(*)::int from animos a where a.peticion_id = p.id and not ${blocked(sql, user.id, sql`a.usuario_id`)})
        end as animos,
        exists (select 1 from animos a where a.peticion_id = p.id and a.usuario_id = ${user.id}) as "yoAnime",
        p.creado < now() - make_interval(days => ${DIAS_VISIBLE}) as vencida, p.testimonio,
        (p.usuario_id = ${user.id} and not p.respondida and not p.revisada
          and p.creado < now() - make_interval(days => ${DIAS_REVISAR})) as revisar
      from peticiones p join usuarios u on u.id = p.usuario_id
      where p.grupo_id = ${id}
        and (p.respondida or p.usuario_id = ${user.id} or p.creado >= now() - make_interval(days => ${DIAS_VISIBLE}))
        and not ${blocked(sql, user.id, sql`p.usuario_id`)}
      order by p.respondida, p.creado desc limit 100`;
    return { peticiones: rows };
  },

  async nuevaPeticion({ sql, body, request }) {
    const user = await auth(sql, request);
    const { id } = await membership(sql, user, body.grupo);
    const texto = text(body.texto, MAX_PRAYER, 'la petición');
    // En el grupo se conocen: solo groserías (el riesgo ya lo cuida la app con las líneas de ayuda).
    await revisarTexto(sql, texto, 'peticion', (m) => new Fail(m), { contacto: false });
    const [{ n }] = await sql<{ n: number }[]>`
      select count(*)::int as n from peticiones where usuario_id = ${user.id} and creado > now() - interval '1 day'`;
    if (n >= PETICIONES_DIA) throw new Fail('Ya compartiste varias peticiones hoy. Tu grupo está orando; vuelve mañana.', 429);
    const [row] = await sql<{ id: string }[]>`
      insert into peticiones (grupo_id, usuario_id, texto, anonima)
      values (${id}, ${user.id}, ${texto}, ${Boolean(body.anonima)}) returning id`;
    await avisarGrupo(sql, id, user, (grupo) => ({
      title: body.anonima ? `Alguien pidió oración en ${grupo}` : `${user.nombre} pidió oración en ${grupo}`,
      body: texto.slice(0, 140),
      url: `/grupos/${id}?tab=oracion`,
      tag: `grupo-oracion-${id}`,
    }));
    // Ruta de crisis: si la petición habla de hacerse daño, quien cuida el grupo recibe un aviso aparte para acercarse
    // con cariño (la persona ya vio en la app a quién llamar hoy). Sin el texto, para no exponerla.
    if (revisarPeticion(texto).riesgo) await avisarCuidadores(sql, id, user, Boolean(body.anonima));
    return { id: row.id };
  },

  async orar({ sql, body, request }) {
    const user = await auth(sql, request);
    const petitionId = uuid(body.peticion);
    const [p] = await sql<{ grupo_id: string }[]>`select grupo_id from peticiones where id = ${petitionId}`;
    if (!p) throw new Fail('La petición ya no existe', 404);
    await membership(sql, user, p.grupo_id);
    if (body.orando === false) {
      await sql`delete from orando where peticion_id = ${petitionId} and usuario_id = ${user.id}`;
    } else {
      await sql`insert into orando (peticion_id, usuario_id) values (${petitionId}, ${user.id}) on conflict do nothing`;
    }
    return {};
  },

  // Un ánimo corto, uno por persona (enviar otro lo cambia). Llega a quien pidió con un aviso; nadie más lo ve.
  async animar({ sql, body, request }) {
    const user = await auth(sql, request);
    const petitionId = uuid(body.peticion);
    const [p] = await sql<{ grupo_id: string; usuario_id: string; respondida: boolean }[]>`
      select grupo_id, usuario_id, respondida from peticiones where id = ${petitionId}`;
    if (!p) throw new Fail('La petición ya no existe', 404);
    await membership(sql, user, p.grupo_id);
    if (p.usuario_id === user.id) throw new Fail('Es tu petición', 400);
    const texto = text(body.texto, MAX_ANIMO, 'tu ánimo');
    await revisarTexto(sql, texto, 'animo', (m) => new Fail(m), { contacto: false });
    const [nuevo] = await sql<{ nuevo: boolean }[]>`
      insert into animos (peticion_id, usuario_id, texto) values (${petitionId}, ${user.id}, ${texto})
      on conflict (peticion_id, usuario_id) do update set texto = excluded.texto, creado = now()
      returning (xmax = 0) as nuevo`;
    const [bloqueo] = await sql`select ${blocked(sql, user.id, p.usuario_id)} as si`;
    if (nuevo?.nuevo && !(bloqueo as Json).si) {
      await notifyUser(sql, p.usuario_id, {
        title: `${user.nombre} te envió ánimo`,
        body: texto.length > 140 ? `${texto.slice(0, 139)}…` : texto,
        url: `/grupos/${p.grupo_id}?tab=oracion`,
        tag: `animo-${petitionId}`,
      });
    }
    return {};
  },

  // Los ánimos de una petición: solo para quien la pidió.
  async animos({ sql, body, request }) {
    const user = await auth(sql, request);
    const petitionId = uuid(body.peticion);
    const [p] = await sql<{ usuario_id: string }[]>`select usuario_id from peticiones where id = ${petitionId}`;
    if (!p || p.usuario_id !== user.id) throw new Fail('Solo quien pidió oración ve los ánimos', 403);
    const rows = await sql`
      select u.nombre as autor, a.texto, a.creado
      from animos a join usuarios u on u.id = a.usuario_id
      where a.peticion_id = ${petitionId} and not ${blocked(sql, user.id, sql`a.usuario_id`)}
      order by a.creado desc`;
    return { animos: rows };
  },

  async editarPeticion({ sql, body, request }) {
    const user = await auth(sql, request);
    const petitionId = uuid(body.peticion);
    const [p] = await sql<{ grupo_id: string; usuario_id: string }[]>`
      select grupo_id, usuario_id from peticiones where id = ${petitionId}`;
    if (!p) return {};
    const { admin } = await membership(sql, user, p.grupo_id);
    if (p.usuario_id !== user.id && !admin) throw new Fail('Solo quien la compartió puede cambiarla', 403);
    if (body.borrar) await sql`delete from peticiones where id = ${petitionId}`;
    else if (body.renovar && p.usuario_id === user.id) await sql`update peticiones set creado = now(), revisada = false where id = ${petitionId}`;
    // «¿Sigue vigente?» → «Sí»: no se vuelve a preguntar hasta que la renueve.
    else if (body.seguir && p.usuario_id === user.id) await sql`update peticiones set revisada = true where id = ${petitionId}`;
    else {
      const respondida = Boolean(body.respondida);
      const testimonio =
        respondida && typeof body.testimonio === 'string' && body.testimonio.trim() ? text(body.testimonio, MAX_PRAYER, 'el testimonio') : null;
      const [antes] = await sql<{ respondida: boolean; anonima: boolean }[]>`
        update peticiones x set respondida = ${respondida}, testimonio = ${respondida ? testimonio : null}
        from peticiones y where x.id = ${petitionId} and y.id = x.id
        returning y.respondida, x.anonima`;
      // «Dios respondió» avisa a quienes oraron o enviaron ánimo: el final que el silencio no da.
      if (respondida && antes && !antes.respondida && p.usuario_id === user.id) {
        await avisarRespuesta(sql, petitionId, p.grupo_id, user, antes.anonima, testimonio);
      }
    }
    return {};
  },

  // Hoja del participante de un encuentro preparado en el Taller (sin las notas del líder).
  async compartirGuia({ sql, body, request }) {
    const user = await auth(sql, request);
    const { id } = await membership(sql, user, body.grupo);
    const titulo = text(body.titulo, 120, 'el título');
    const texto = text(body.texto, MAX_GUIDE, 'la guía');
    const pasaje = typeof body.pasaje === 'string' ? body.pasaje.trim().slice(0, 60) || null : null;
    const [row] = await sql<{ id: string }[]>`
      insert into guias (grupo_id, usuario_id, titulo, pasaje, texto)
      values (${id}, ${user.id}, ${titulo}, ${pasaje}, ${texto}) returning id`;
    await avisarGrupo(sql, id, user, (grupo) => ({
      title: `${user.nombre} compartió «${titulo}» con ${grupo}`,
      body: pasaje ? `${pasaje} · Ábrelo para prepararte para la reunión.` : 'Ábrelo para prepararte para la reunión.',
      url: `/grupos/${id}?tab=reunion`,
      tag: `grupo-guia-${id}`,
    }));
    return { id: row.id };
  },

  async guias({ sql, body, request }) {
    const user = await auth(sql, request);
    const { id } = await membership(sql, user, body.grupo);
    const rows = await sql`
      select g.id, g.titulo, g.pasaje, g.texto, g.creado, u.nombre as autor, g.usuario_id = ${user.id} as mia
      from guias g join usuarios u on u.id = g.usuario_id
      where g.grupo_id = ${id} order by g.creado desc limit 20`;
    return { guias: rows };
  },

  async borrarGuia({ sql, body, request }) {
    const user = await auth(sql, request);
    const guideId = uuid(body.guia);
    const [g] = await sql<{ grupo_id: string; usuario_id: string }[]>`select grupo_id, usuario_id from guias where id = ${guideId}`;
    if (!g) return {};
    const { admin } = await membership(sql, user, g.grupo_id);
    if (g.usuario_id !== user.id && !admin) throw new Fail('Solo quien la compartió puede borrarla', 403);
    await sql`delete from guias where id = ${guideId}`;
    return {};
  },

  async preguntas({ sql, body, request }) {
    const user = await auth(sql, request);
    const { id } = await membership(sql, user, body.grupo);
    const book = await bookOf(body.libro);
    const chapter = int(body.capitulo, 'Capítulo', 1, book.chapters);
    if (!body.nuevas) {
      const [cached] = await sql<{ texto: string }[]>`
        select texto from preguntas where grupo_id = ${id} and libro = ${book.id} and capitulo = ${chapter}`;
      if (cached) return { texto: cached.texto };
    }
    const [{ n }] = await sql<{ n: number }[]>`
      insert into uso_ia (grupo_id, dia, n) values (${id}, ${day(body.hoy)}, 1)
      on conflict (grupo_id, dia) do update set n = uso_ia.n + 1 returning n`;
    if (n > AI_PER_DAY) throw new Fail('El grupo ya pidió muchas preguntas hoy. Vuelve a intentarlo mañana.', 429);
    const texto = await suggestQuestions(book, chapter, await modeloDe(sql, user.id));
    await sql`
      insert into preguntas (grupo_id, libro, capitulo, texto) values (${id}, ${book.id}, ${chapter}, ${texto})
      on conflict (grupo_id, libro, capitulo) do update set texto = excluded.texto, creado = now()`;
    return { texto };
  },
  // --- Comunidad ---

  async muro({ sql, body, request }) {
    const user = await auth(sql, request);
    const where: Fragment =
      body.filtro === 'todos'
        ? sql`true`
        : sql`(p.usuario_id = ${user.id} or p.usuario_id = ${ZARZA_ID} or p.usuario_id in (${friendIds(sql, user.id)}))`;
    const before = typeof body.antes === 'string' && !isNaN(Date.parse(body.antes)) ? body.antes : null;
    // «Desde»: el deslizar de hoy pide solo lo reciente, para que tenga un final.
    const since = typeof body.desde === 'string' && !isNaN(Date.parse(body.desde)) ? body.desde : null;
    // Las lecturas viejas («Ana leyó Juan 3») ya no salen en el muro: lo leído vive en «Cerca de ti».
    // Mientras hay poca gente, Zarza rellena el muro (api/_zarza.ts) con lo que falte para que se vea vivo.
    // ZARZA_OFICIAL=0 la apaga (las pruebas de punta a punta la apagan para que el muro empiece vacío).
    let cuantas = 0;
    if (process.env.ZARZA_OFICIAL !== '0') {
      await sembrarZarza(sql, versoZarza).catch((err) => console.error('zarza', err));
      const [{ reales }] = await sql<{ reales: number }[]>`
        select count(*)::int as reales from publicaciones p
        where ${visible(sql, user.id)} and ${where} and p.tipo <> 'lectura' and p.usuario_id <> ${ZARZA_ID}
          and p.actualizado > now() - ${`${DIAS_ZARZA} days`}::interval`;
      cuantas = cuantasDeZarza(reales);
    }
    // Las historias no van al muro: viven 24 horas en Deslizar (acción `historias`).
    const base = sql`${where} and p.tipo <> 'lectura' and p.tipo <> 'historia' and ${filtroZarza(sql, cuantas)}`;
    const cut = since ? sql`${base} and p.actualizado > ${since}` : base;
    const lista = await posts(sql, user.id, before ? sql`${cut} and p.actualizado < ${before}` : cut, PAGE, body.jovenes === true);
    // El aviso que invita a sembrar va fijado arriba de la primera página del muro (no en Deslizar ni en el Modo
    // Jóvenes, ni a quien ya siembra). «Ahora no» lo oculta como cualquier publicación de Zarza.
    const clave = process.env.ZARZA_OFICIAL !== '0' && !before && !since && body.jovenes !== true ? avisoSembrarHoy(hoyBogota(), { ...AVISO_SEMBRAR, desde: process.env.ZARZA_AVISO_SEMBRAR || AVISO_SEMBRAR.desde }) : null;
    if (clave && !(await sembradorHasta(sql, user.id))) {
      await asegurarAvisoSembrar(sql, clave).catch((err) => console.error('aviso', err));
      const [aviso] = await posts(sql, user.id, sql`p.usuario_id = ${ZARZA_ID} and p.clave = ${clave}`, 1).catch(() => []);
      if (aviso) return { publicaciones: [aviso, ...lista] };
    }
    return { publicaciones: lista };
  },

  /**
   * «Más de Zarza» para seguir deslizando cuando se acaba lo de los amigos (src/lib/descubrir.ts): los videos y
   * carruseles de las redes guardados desde /cuidar (con reacciones y comentarios, como en las redes) y los versículos y
   * reflexiones del banco de Zarza (sin ellos). Nada de esto sale en el muro; el cliente lo mezcla y aprende qué gusta.
   */
  async descubrir({ sql, body, request }) {
    // Sin cuenta también (Mike, 2026-12-19: quien llegaba a Comunidad sin cuenta solo veía «Entra»): entonces van solo
    // las cosas de Zarza, sin nombres ni respuestas de nadie, y la cuenta se pide al reaccionar o comentar.
    const user = request.headers.get('authorization') ? await auth(sql, request) : null;
    const me = user?.id ?? NADIE;
    // Los videos y carruseles son publicaciones de Zarza fuera del muro: llevan reacciones y comentarios.
    await asegurarPublicacionesMedios(sql).catch((err) => console.error('medios', err));
    const items: Json[] = await posts(
      sql,
      me,
      user
        ? sql`p.usuario_id = ${ZARZA_ID} and p.clave like 'medio:%'`
        : // Sin cuenta no hay muro: el «Zarza del día» de esta semana va aquí, sin el aviso fijado.
          sql`p.usuario_id = ${ZARZA_ID} and p.tipo <> 'historia'
            and (p.clave like 'medio:%' or (coalesce(p.clave, '') not like 'medio:%'
              and coalesce(p.datos->>'fijado', '') <> 'true' and p.actualizado > now() - ${`${DIAS_ZARZA} days`}::interval))`,
      user ? 80 : 100,
      body.jovenes === true,
    )
      .then((lista) => (user ? lista : lista.map((p) => ({ ...p, respuesta: null, amigosReaccion: null }))))
      .catch(() => []);
    const all = await books();
    const vacia = {
      audiencia: 'todos', libro: null, libroNombre: null, capitulo: null, versiculo: null, version: null, cita: null,
      autorId: ZARZA_ID, autor: 'Zarza', autorFoto: null, autorOficial: true, autorRacha: 0, autorServicio: 0, mia: false,
      meGusta: 0, yoMeGusta: false, miReaccion: null, reacciones: null, comentarios: 0,
    };
    // El banco no cambia: una fecha fija para que «visto» (id@actualizado) dure.
    const fijo = '2026-01-01T00:00:00.000Z';
    for (const [i, s] of BANCO.entries()) {
      if (s.tipo === 'pregunta' || !s.ref) continue;
      const v = await versoZarza(...s.ref).catch(() => null);
      if (!v) continue;
      items.push({
        ...vacia,
        id: `semilla:${i}`,
        tipo: s.tipo,
        libro: s.ref[0],
        libroNombre: all.find((b) => b.id === s.ref![0])?.name ?? null,
        capitulo: s.ref[1],
        versiculo: s.ref[2],
        version: v.version,
        cita: v.cita,
        texto: s.texto ?? null,
        datos: { etiqueta: s.tipo === 'reflexion' ? 'Para pensar hoy' : 'Versículo para ti', descubrir: true },
        creado: fijo,
        actualizado: fijo,
      });
    }
    return { publicaciones: items };
  },

  /**
   * Un video (o carrusel) de Zarza para zarzabiblia.com/video/<id>, el enlace que se comparte en WhatsApp y las redes.
   * Se ve sin cuenta; con cuenta llega también su publicación, para reaccionar y comentar.
   */
  /**
   * Hoy en Comunidad, para la tarjeta de Hoy (Mike, 2026-12-15): la pregunta de Zarza más reciente para responder de
   * un toque, y números de toda la comunidad que no son de nadie («hoy 34 personas leyeron», «esta semana oraron 120
   * veces»). Con cuenta, además, a cuántas personas les habló lo que compartió (solo lo ve ella). Sin cuenta también
   * responde, sin la pregunta (para verla hay que entrar).
   */
  async comunidadHoy({ sql, body, request }) {
    const user = await auth(sql, request).catch(() => null);
    const fuera = cuidadores();
    const gente = sql`select id from usuarios where correo is null or not (lower(correo) = any(${fuera}::text[]))`;
    const hoy = sql.unsafe(HOY_SQL);
    let zarza: Json | null = null;
    if (user && process.env.ZARZA_OFICIAL !== '0') {
      await sembrarZarza(sql, versoZarza).catch((err) => console.error('zarza', err));
      [zarza] = await posts(
        sql,
        user.id,
        sql`p.usuario_id = ${ZARZA_ID} and p.tipo = 'pregunta' and p.clave like 'zarza:%' and p.creado > now() - interval '7 days'`,
        1,
        body.jovenes === true,
      ).catch(() => []);
    }
    const uno = async <T>(q: () => Promise<T[]>): Promise<T | null> => (await q().catch(() => []))[0] ?? null;
    const leyeron = await uno(() => sql<{ cuentas: number; aparatos: number }[]>`
      select (select count(distinct usuario_id)::int from lecturas where dia = ${hoy} and usuario_id in (${gente})) as cuentas,
        (select coalesce(sum(n), 0)::int from uso_diario where dia = ${hoy} and clave = 'funcion:leer-capitulo') as aparatos`);
    const capitulo = await uno(() => sql<{ libro: string; capitulo: number; n: number }[]>`
      select libro, capitulo, count(distinct usuario_id)::int as n from lecturas
      where dia = ${hoy} and usuario_id in (${gente}) group by 1, 2 order by 3 desc, 1, 2 limit 1`);
    const oraron = await uno(() => sql<{ n: number }[]>`
      select ((select count(*) from me_gusta where reaccion = 'ore' and creado > now() - interval '7 days' and usuario_id in (${gente}))
        + (select count(*) from orando where creado > now() - interval '7 days' and usuario_id in (${gente})))::int as n`);
    const devocionales = await uno(() => sql<{ n: number }[]>`
      select count(distinct usuario_id)::int as n from datos
      where almacen = 'actividad' and split_part(clave, '|', 1) = to_char(${hoy}, 'YYYY-MM-DD')
        and split_part(clave, '|', 2) = 'devocional' and usuario_id in (${gente})`);
    // Lo mío: personas distintas que reaccionaron o respondieron a lo que compartí esta semana (no se publica).
    const mia = user
      ? await uno(() => sql<{ personas: number }[]>`
          select count(distinct x.u)::int as personas from (
            select g.usuario_id as u from me_gusta g join publicaciones p on p.id = g.publicacion_id
              where p.usuario_id = ${user.id} and g.creado > now() - interval '7 days'
            union select c.usuario_id from comentarios c join publicaciones p on p.id = c.publicacion_id
              where p.usuario_id = ${user.id} and c.creado > now() - interval '7 days'
          ) x where x.u <> ${user.id}`)
      : null;
    // Si ya respondió la pregunta de Zarza, la tarjeta de Hoy no se la vuelve a pedir (Mike, 2026-12-16: «¿nunca se va?»).
    const respondi =
      user && zarza
        ? Boolean(await uno(() => sql`select 1 from comentarios where publicacion_id = ${zarza!.id as string} and usuario_id = ${user.id} limit 1`))
        : false;
    const all = await books();
    return {
      zarza: zarza ?? null,
      respondi,
      numeros: {
        leyeron: Math.max(leyeron?.cuentas ?? 0, leyeron?.aparatos ?? 0),
        capitulo: capitulo && capitulo.n > 1 ? { ...capitulo, nombre: all.find((b) => b.id === capitulo.libro)?.name ?? capitulo.libro } : null,
        oraron: oraron?.n ?? 0,
        devocionales: devocionales?.n ?? 0,
      },
      ayudaste: mia?.personas ?? 0,
    };
  },

  /**
   * Cuántas personas van en cada plan (Mike, 2026-12-15: «128 personas están haciendo este plan»): cuentas con una
   * lectura del plan en los últimos 14 días, sin quien cuida Zarza. Solo se devuelven los de 3 o más: menos no dice nada.
   */
  async enPlanes({ sql }) {
    const fuera = cuidadores();
    const filas = await sql<{ def: string; n: number }[]>`
      select p.valor->>'def' as def, count(distinct p.usuario_id)::int as n
      from datos p join usuarios u on u.id = p.usuario_id
      where p.almacen = 'planes' and position('/' in p.clave) = 0 and p.valor->>'def' is not null
        and (u.correo is null or not (lower(u.correo) = any(${fuera}::text[])))
        and exists (select 1 from datos d where d.usuario_id = p.usuario_id and d.almacen = 'planes'
          and d.clave like p.clave || '/d/%' and d.valor #>> '{}' >= to_char(now() - interval '14 days', 'YYYY-MM-DD'))
      group by 1 having count(distinct p.usuario_id) >= 3`.catch(() => []);
    return { planes: Object.fromEntries(filas.map((f) => [f.def, f.n])) };
  },

  /**
   * Las voces de la iglesia aprobadas para un pasaje (Mike, 2026-12-18): quién habla, de qué iglesia y su audio. Un
   * versículo trae las que lo incluyen; sin versículo, las del capítulo.
   */
  async vocesDelPasaje({ sql, body }) {
    const libro = typeof body.libro === 'string' && /^[a-z0-9]{2,4}$/.test(body.libro) ? body.libro : null;
    const capitulo = Number(body.capitulo);
    const versiculo = Number(body.versiculo) || null;
    if (!libro || !Number.isInteger(capitulo) || capitulo < 1 || capitulo > 150) throw new Fail('Pedido no válido');
    const voces = await sql<{ id: string; nombre: string; iglesia: string; audio: string; segundos: number }[]>`
      select v.id, coalesce(nullif(u.nombre, ''), 'Alguien') as nombre, v.iglesia, v.audio, v.segundos
      from voces_iglesia v join usuarios u on u.id = v.usuario_id
      where v.estado = 'aprobada' and v.libro = ${libro} and v.capitulo = ${capitulo}
        and (${versiculo}::int is null or v.desde is null or ${versiculo}::int between v.desde and coalesce(v.hasta, v.desde))
      order by v.creado desc limit 5`.catch(() => []);
    return { voces };
  },

  async videoZarza({ sql, body, request }) {
    const id = uuid(body.id);
    const [m] = await sql<{ id: string; tipo: string; urls: string[]; texto: string | null; formato: string }[]>`
      select id, tipo, urls, texto, formato from zarza_medios where id = ${id}`;
    if (!m) throw new Fail('Este video ya no está disponible', 404);
    let publicacion: Json | null = null;
    const user = await auth(sql, request).catch(() => null);
    if (user) {
      await asegurarPublicacionesMedios(sql).catch(() => {});
      [publicacion] = await posts(sql, user.id, sql`p.usuario_id = ${ZARZA_ID} and p.clave = ${`medio:${m.id}`}`, 1, body.jovenes === true);
    }
    return { medio: { id: m.id, tipo: m.tipo, urls: m.urls, texto: m.texto, forma: m.formato }, publicacion: publicacion ?? null };
  },

  async publicacion({ sql, body, request }) {
    const user = await auth(sql, request);
    const jovenes = body.jovenes === true;
    const post = await visiblePost(sql, user.id, body.id, jovenes);
    const comentarios = await sql`
      select c.id, c.texto, c.creado, u.id as "autorId", u.nombre as autor, u.foto as "autorFoto", ${sql.unsafe(RACHA)} as "autorRacha", u.servicio as "autorServicio", u.camino_anio as "autorCamino",
        u.oficial as "autorOficial", c.usuario_id = ${user.id} as mio
      from comentarios c join usuarios u on u.id = c.usuario_id join publicaciones p on p.id = c.publicacion_id
      where c.publicacion_id = ${post.id} and not ${blocked(sql, user.id, sql`c.usuario_id`)} and ${comentarioVisible(sql, user.id, jovenes)}
      order by c.creado limit 200`;
    return { publicacion: post, comentarios };
  },

  async publicar({ sql, body, request }) {
    const user = await auth(sql, request);
    const tipo = String(body.tipo);
    if (!POST_TYPES.includes(tipo)) throw new Fail('Tipo de publicación no válido');
    const audiencia = body.audiencia === 'todos' ? 'todos' : 'amigos';
    const needsVerse = tipo === 'resaltado' || tipo === 'imagen';
    const book = body.libro || needsVerse ? await bookOf(body.libro) : null;
    const chapter = book ? int(body.capitulo, 'Capítulo', 1, book.chapters) : null;
    const verse = book ? int(body.versiculo, 'Versículo', 1, 200) : null;
    const quote = book ? await verseText(body.version, book, chapter!, verse!) : null;
    const texto = needsVerse
      ? body.texto && String(body.texto).trim()
        ? text(body.texto, MAX_POST, 'lo que quieres decir')
        : null
      : text(body.texto, MAX_POST, tipo === 'pregunta' ? 'tu pregunta' : 'lo que quieres compartir');
    // Entre amigos se pueden pasar enlaces o un teléfono; para todos, no.
    if (texto) await revisarTexto(sql, texto, 'publicacion', (m) => new Fail(m), { contacto: audiencia === 'todos' });
    const raw = (body.datos ?? {}) as Json;
    const datos =
      tipo === 'resaltado'
        ? { color: HIGHLIGHTS.includes(raw.color as string) || /^#[0-9a-f]{6}$/i.test(String(raw.color)) ? raw.color : 'amarillo' }
        : tipo === 'imagen'
          ? datosDeImagen(raw)
          : {};
    await tooMany(sql, 'publicaciones', user.id, POSTS_PER_HOUR);
    const [row] = await sql<{ id: string }[]>`
      insert into publicaciones (usuario_id, tipo, audiencia, libro, capitulo, versiculo, version, cita, texto, datos)
      values (${user.id}, ${tipo}, ${audiencia}, ${book?.id ?? null}, ${chapter}, ${verse}, ${quote?.version ?? null},
        ${quote?.cita ?? null}, ${texto}, ${sql.json(datos as postgres.JSONValue)})
      returning id`;
    return { id: row.id };
  },

  async borrarPublicacion({ sql, body, request }) {
    const user = await auth(sql, request);
    const [borrada] = await sql<{ tipo: string; datos: Json }[]>`
      delete from publicaciones where id = ${uuid(body.id)} and usuario_id = ${user.id} returning tipo, datos`;
    // La foto o el video de una historia ya no lo ve nadie.
    if (borrada?.tipo === 'historia') await removePhoto(((borrada.datos.medios as string[] | undefined) ?? [])[0] ?? null);
    return {};
  },

  /**
   * Historias de 24 horas (Mike, 2026-12-18): una foto o un video corto que solo ven los amigos y que se va al día.
   * Van primero en Deslizar; no salen en el muro. Se pueden reportar (con dos reportes dejan de verse) y bloquear.
   */
  async historias({ sql, request, body }) {
    const user = await auth(sql, request);
    const lista = await posts(
      sql,
      user.id,
      sql`p.tipo = 'historia' and p.creado > now() - interval '24 hours'
        and (p.usuario_id = ${user.id} or p.usuario_id in (${friendIds(sql, user.id)}))`,
      60,
      body.jovenes === true,
    );
    return { publicaciones: lista };
  },

  /** Cómo subir el video de una historia: con permiso directo a Vercel Blob, o por aquí si no hay Blob (pruebas). */
  async permisoHistoria({ sql, body, request }) {
    const user = await auth(sql, request);
    await historiasDeHoy(sql, user.id);
    if (historiasLocales()) return { local: true };
    const tipo = ['video/mp4', 'video/quicktime', 'video/webm'].includes(body.tipo as string) ? (body.tipo as 'video/mp4') : 'video/mp4';
    return await permisoVideoHistoria(user.id, tipo);
  },

  /** La foto de una historia (y en las pruebas, también el video) llega aquí en base64. */
  async subirHistoria({ sql, body, request }) {
    const user = await auth(sql, request);
    await historiasDeHoy(sql, user.id);
    const raw = typeof body.archivo === 'string' ? body.archivo.replace(/^data:[^,]*,/, '') : '';
    const bytes = new Uint8Array(Buffer.from(raw, 'base64'));
    const foto = bytes.length ? imageType(bytes) : null;
    const video = !foto && bytes.length && historiasLocales() ? videoType(bytes) : null;
    if (!foto && !video) throw new Fail('Elige una foto (JPG, PNG o WebP) o un video');
    if (bytes.length > (foto ? MAX_HISTORIA_FOTO : MAX_HISTORIA_VIDEO)) throw new Fail(foto ? 'La foto es demasiado grande' : 'El video es demasiado grande');
    return { url: await storeHistoria(user.id, bytes, (foto ?? video)!) };
  },

  async publicarHistoria({ sql, body, request }) {
    const user = await auth(sql, request);
    await historiasDeHoy(sql, user.id);
    if (!esHistoriaDe(body.url, user.id)) throw new Fail('Sube primero la foto o el video');
    const tipoMedio = body.tipoMedio === 'video' ? 'video' : 'foto';
    const texto = typeof body.texto === 'string' && body.texto.trim() ? text(body.texto, MAX_TEXTO_HISTORIA, 'lo que quieres decir') : null;
    if (texto) await revisarTexto(sql, texto, 'historia', (m) => new Fail(m), { contacto: false });
    const datos = { medios: [body.url], forma: 'historia', tipoMedio };
    const [row] = await sql<{ id: string }[]>`
      insert into publicaciones (usuario_id, tipo, audiencia, texto, datos)
      values (${user.id}, 'historia', 'amigos', ${texto}, ${sql.json(datos as postgres.JSONValue)})
      returning id`;
    return { id: row.id };
  },

  async meGusta({ sql, body, request }) {
    const user = await auth(sql, request);
    const post = await visiblePost(sql, user.id, body.id);
    if (body.si === false) {
      await sql`delete from me_gusta where publicacion_id = ${post.id} and usuario_id = ${user.id}`;
    } else {
      const reaccion = REACCIONES.includes(body.reaccion as Reaccion) ? (body.reaccion as Reaccion) : null;
      // «Oré por ti» con una línea: unas palabras opcionales que solo lee quien publicó.
      const nota = typeof body.nota === 'string' && body.nota.trim() ? text(body.nota, MAX_LINEA, 'tu línea') : null;
      if (nota) await revisarTexto(sql, nota, 'reaccion', (m) => new Fail(m));
      await sql`
        insert into me_gusta (publicacion_id, usuario_id, reaccion, nota) values (${post.id}, ${user.id}, ${reaccion}, ${nota})
        on conflict (publicacion_id, usuario_id) do update set reaccion = excluded.reaccion,
          nota = coalesce(excluded.nota, case when me_gusta.reaccion is not distinct from excluded.reaccion then me_gusta.nota end)`;
      // Una reacción sola no manda aviso: entra en el resumen del domingo (api/_semana.ts). Una línea sí, porque es un
      // gesto de una persona para otra.
      if (nota && !post.mia) await avisarReaccion(sql, post, user, reaccion, nota);
    }
    return {};
  },

  // Quién reaccionó a mi publicación y con qué línea: solo para quien publicó, nunca como contador público.
  async reacciones({ sql, body, request }) {
    const user = await auth(sql, request);
    const post = await visiblePost(sql, user.id, body.id);
    if (!post.mia) throw new Fail('Solo quien publicó ve quién reaccionó', 403);
    const rows = await sql`
      select u.id, u.nombre, u.foto, coalesce(g.reaccion, 'megusta') as reaccion, g.nota, g.creado
      from me_gusta g join usuarios u on u.id = g.usuario_id
      where g.publicacion_id = ${post.id} and not ${blocked(sql, user.id, sql`g.usuario_id`)}
      order by g.nota is null, g.creado desc limit 200`;
    return { reacciones: rows };
  },

  async comentar({ sql, body, request }) {
    const user = await auth(sql, request);
    const post = await visiblePost(sql, user.id, body.id);
    const texto = text(body.texto, MAX_COMMENT, 'tu comentario');
    // Quien cuida Zarza puede responder en las publicaciones de Zarza a nombre de la cuenta oficial (por ejemplo, para
    // contestarle a alguien que comentó). Se avisa a quienes ya comentaron ahí, porque si no nunca se enterarían.
    if (body.comoZarza === true) {
      if (!esCuidador(user.correo)) throw new Fail('Solo quienes cuidan Zarza pueden responder como Zarza.', 403);
      if ((post as Json).autorId !== ZARZA_ID) throw new Fail('Como Zarza solo se responde en publicaciones de Zarza.');
      const [row] = await sql<{ id: string }[]>`
        insert into comentarios (publicacion_id, usuario_id, texto, solo_amigos)
        values (${post.id}, ${ZARZA_ID}, ${texto}, false) returning id`;
      const quienes = await sql<{ id: string }[]>`
        select distinct usuario_id as id from comentarios
        where publicacion_id = ${post.id} and usuario_id <> ${ZARZA_ID} and usuario_id <> ${user.id}`;
      for (const q of quienes) {
        await notifyUser(sql, q.id, {
          title: 'Zarza respondió donde comentaste',
          body: texto.length > 140 ? `${texto.slice(0, 139)}…` : texto,
          url: `/comunidades/publicacion/${post.id}`,
          tag: `comentario-${post.id}`,
        });
      }
      return { id: row.id };
    }
    await revisarTexto(sql, texto, 'comentario', (m) => new Fail(m));
    await tooMany(sql, 'comentarios', user.id, COMMENTS_PER_HOUR);
    // En el Modo Jóvenes, lo que se comenta en una publicación de Zarza (abierta a todos) solo lo ven sus amigos.
    const soloAmigos = body.jovenes === true && Boolean((post as Json).autorOficial);
    const [row] = await sql<{ id: string }[]>`
      insert into comentarios (publicacion_id, usuario_id, texto, solo_amigos)
      values (${post.id}, ${user.id}, ${texto}, ${soloAmigos}) returning id`;
    if (!post.mia) {
      await notifyUser(sql, (post as Json).autorId as string, {
        title: `${user.nombre} comentó tu publicación`,
        body: texto.length > 140 ? `${texto.slice(0, 139)}…` : texto,
        url: `/comunidades/publicacion/${post.id}`,
        tag: `comentario-${post.id}`,
      });
    }
    return { id: row.id };
  },

  async borrarComentario({ sql, body, request }) {
    const user = await auth(sql, request);
    // Cada quien borra sus comentarios, y quien publicó puede borrar los de su publicación. Quien cuida Zarza borra
    // también lo que se escribió a nombre de Zarza.
    const zarza = esCuidador(user.correo) ? ZARZA_ID : user.id;
    await sql`
      delete from comentarios c using publicaciones p
      where c.id = ${uuid(body.id)} and p.id = c.publicacion_id
        and (c.usuario_id = ${user.id} or p.usuario_id = ${user.id} or c.usuario_id = ${zarza})`;
    return {};
  },

  async reportar({ sql, body, request }) {
    const user = await auth(sql, request);
    const post = await visiblePost(sql, user.id, body.id);
    if (post.mia) throw new Fail('No puedes reportar tu propia publicación');
    await sql`insert into reportes (publicacion_id, usuario_id) values (${post.id}, ${user.id}) on conflict do nothing`;
    return {};
  },

  async amigos({ sql, request }) {
    const user = await auth(sql, request);
    const codigo = await friendCode(sql, user.id);
    const [{ compartir }] = await sql<{ compartir: boolean }[]>`
      select compartir_lecturas as compartir from usuarios where id = ${user.id}`;
    const links = await sql<{ id: string; nombre: string; foto: string | null; racha: number; servicio: number; camino: number; estado: string }[]>`
      select u.id, u.nombre, u.foto, ${sql.unsafe(RACHA)} as racha, u.servicio, u.camino_anio as camino, case when a.aceptada then 'amigos' when a.de = ${user.id} then 'enviada' else 'recibida' end as estado
      from amistades a join usuarios u on u.id = case when a.de = ${user.id} then a.para else a.de end
      where a.de = ${user.id} or a.para = ${user.id}
      order by u.nombre`;
    // Sugerencias: gente de tus grupos con la que aún no tienes amistad.
    const sugerencias = await sql`
      select distinct on (u.id) u.id, u.nombre, u.foto, ${sql.unsafe(RACHA)} as racha, u.servicio, u.camino_anio as camino, g.nombre as grupo
      from miembros mine join miembros other on other.grupo_id = mine.grupo_id and other.usuario_id <> ${user.id}
      join usuarios u on u.id = other.usuario_id join grupos g on g.id = mine.grupo_id
      where mine.usuario_id = ${user.id} and not ${blocked(sql, user.id, sql`u.id`)}
        and not exists (select 1 from amistades a where (a.de = ${user.id} and a.para = u.id) or (a.de = u.id and a.para = ${user.id}))
      order by u.id limit 30`;
    // Amigos de Facebook que ya usan Zarza: en mi lista o yo en la suya (Facebook solo da los que dieron el permiso).
    const deFacebook = await sql`
      select distinct u.id, u.nombre, u.foto, ${sql.unsafe(RACHA)} as racha, u.servicio, u.camino_anio as camino, 'Amigo en Facebook' as grupo, 'facebook' as origen
      from usuarios u join cuentas_externas c on c.usuario_id = u.id and c.proveedor = 'facebook'
      where u.id <> ${user.id} and not ${blocked(sql, user.id, sql`u.id`)}
        and not exists (select 1 from amistades a where (a.de = ${user.id} and a.para = u.id) or (a.de = u.id and a.para = ${user.id}))
        and (
          exists (select 1 from amigos_externos x where x.usuario_id = ${user.id} and x.proveedor = 'facebook' and x.cuenta_id = c.cuenta_id)
          or exists (select 1 from amigos_externos x join cuentas_externas mine on mine.usuario_id = ${user.id} and mine.proveedor = 'facebook'
            where x.usuario_id = u.id and x.proveedor = 'facebook' and x.cuenta_id = mine.cuenta_id))
      limit 50`;
    // Gente que lee lo mismo que tú (Mike, 2026-12-15: «¿cómo conocerían gente?»): quienes comparten sus lecturas y leyeron
    // en 14 días los mismos capítulos que tú; primero con quien más coincides. Nunca a quienes cuidan Zarza.
    const fueraCuidan = cuidadores();
    const deLecturas = await sql<{ id: string; nombre: string; foto: string | null; racha: number; servicio: number; camino: number; libro: string; capitulo: number; n: number }[]>`
      select u.id, u.nombre, u.foto, ${sql.unsafe(RACHA)} as racha, u.servicio, u.camino_anio as camino, x.libro, x.capitulo, x.n
      from (
        select o.usuario_id, count(distinct (o.libro, o.capitulo))::int as n, max(o.libro) as libro,
          (array_agg(o.capitulo order by o.dia desc))[1] as capitulo
        from lecturas m join lecturas o on o.libro = m.libro and o.capitulo = m.capitulo and o.usuario_id <> m.usuario_id
        where m.usuario_id = ${user.id} and m.dia > current_date - 14 and o.dia > current_date - 14
        group by o.usuario_id
      ) x join usuarios u on u.id = x.usuario_id
      where u.compartir_lecturas and ${compartir} and not ${blocked(sql, user.id, sql`u.id`)}
        and (u.correo is null or not (lower(u.correo) = any(${fueraCuidan}::text[])))
        and not exists (select 1 from amistades a where (a.de = ${user.id} and a.para = u.id) or (a.de = u.id and a.para = ${user.id}))
      order by x.n desc, u.id limit 8`.catch(() => []);
    const todosLibros = deLecturas.length ? await books() : [];
    const lectores = deLecturas.map(({ libro, capitulo, n, ...p }) => {
      const nombre = todosLibros.find((b) => b.id === libro)?.name ?? libro;
      return { ...p, grupo: n > 1 ? `Leyó ${n} capítulos como tú` : `También leyó ${nombre} ${capitulo}`, origen: 'lectura' };
    });
    const bloqueadas = await sql`
      select u.id, u.nombre, u.foto from bloqueos b join usuarios u on u.id = b.a where b.de = ${user.id} order by u.nombre`;
    const pick = (estado: string) =>
      links.filter((l) => l.estado === estado).map(({ id, nombre, foto, racha, servicio, camino }) => ({ id, nombre, foto, racha, servicio, camino }));
    const [{ nuevos }] = await sql<{ nuevos: number }[]>`
      select count(*)::int as nuevos from versiculos_enviados v
      where v.para = ${user.id} and not v.visto and not ${blocked(sql, user.id, sql`v.de`)}`;
    const invitados = await sql`
      select id, nombre, foto from usuarios where invitado_por = ${user.id} order by creado desc limit 50`;
    return {
      codigo,
      invitados,
      versiculosNuevos: nuevos,
      // Sin el permiso user_friends aprobado por Meta no llega ninguna lista: no tiene sentido invitar a vincular Facebook.
      facebookAmigos: process.env.FACEBOOK_AMIGOS === '1',
      bloqueadas,
      compartirLecturas: compartir,
      amigos: pick('amigos'),
      recibidas: pick('recibida'),
      enviadas: pick('enviada'),
      // Primero los de Facebook (gente que ya conoces), después los de tus grupos.
      sugerencias: [
        ...deFacebook,
        ...sugerencias.filter((g) => !deFacebook.some((f) => f.id === g.id)).map((g) => ({ ...g, origen: 'grupo' })),
        ...lectores.filter((l) => !deFacebook.some((f) => f.id === l.id) && !sugerencias.some((g) => g.id === l.id)),
      ],
    };
  },

  async verCodigoAmigo({ sql, body }) {
    const p = await personByCode(sql, body.codigo);
    return { persona: { id: p.id, nombre: p.nombre, foto: p.foto } };
  },

  async pedirAmistad({ sql, body, request }) {
    const user = await auth(sql, request);
    const target = body.codigo ? (await personByCode(sql, body.codigo)).id : uuid(body.usuario);
    if (target === user.id) throw new Fail('Ese es tu propio código');
    if (target === ZARZA_ID) throw new Fail('Zarza no es una persona: sus publicaciones ya las ven todos.');
    const [exists] = await sql`select 1 from usuarios where id = ${target} and not ${blocked(sql, user.id, target)}`;
    if (!exists) throw new Fail('Esa persona ya no está en la comunidad', 404);
    // Si la otra persona ya te había invitado, pedirle amistad es aceptarla.
    const accepted = await sql`update amistades set aceptada = true where de = ${target} and para = ${user.id} returning de`;
    if (accepted.length) await avisarAmistadAceptada(sql, target, user);
    else {
      const sent = await sql`insert into amistades (de, para) values (${user.id}, ${target}) on conflict do nothing returning 1`;
      if (sent.length) {
        await notifyUser(sql, target, {
          title: `${user.nombre} quiere ser tu amigo`,
          body: 'Acepta su invitación para ver lo que lee y comparte en la comunidad.',
          url: '/comunidades/amigos',
          tag: `amistad-${user.id}`,
        });
      }
    }
    return { id: target, relacion: await relation(sql, user.id, target) };
  },

  // El enlace de invitación a Zarza (/i/CODIGO): quien se une con él queda como amigo de quien lo compartió, sin
  // solicitud de por medio, porque compartir el enlace ya es la invitación. Solo se cuenta como su invitado la
  // primera vez (y nunca a uno mismo); si ya eran amigos, no se avisa de nuevo.
  async aceptarInvitacion({ sql, body, request }) {
    const user = await auth(sql, request);
    const host = await personByCode(sql, body.codigo);
    if (host.id === user.id) throw new Fail('Este es tu propio enlace');
    const [ok] = await sql`select 1 from usuarios where id = ${host.id} and not ${blocked(sql, user.id, host.id)}`;
    if (!ok) throw new Fail('Esa persona ya no está en la comunidad', 404);
    const before = await relation(sql, user.id, host.id);
    const updated = await sql`
      update amistades set aceptada = true where (de = ${user.id} and para = ${host.id}) or (de = ${host.id} and para = ${user.id}) returning 1`;
    if (!updated.length) await sql`insert into amistades (de, para, aceptada) values (${host.id}, ${user.id}, true) on conflict do nothing`;
    const [nuevo] = await sql`
      update usuarios set invitado_por = ${host.id} where id = ${user.id} and invitado_por is null returning 1`;
    if (before !== 'amigos') {
      await notifyUser(sql, host.id, {
        title: nuevo ? `${user.nombre} se unió a Zarza con tu invitación` : `${user.nombre} aceptó tu invitación`,
        body: 'Ya son amigos: verán lo que cada uno lee y comparte.',
        url: `/comunidades/persona/${user.id}`,
        tag: `amistad-${user.id}`,
      });
    }
    return { id: host.id, nombre: host.nombre, relacion: await relation(sql, user.id, host.id) };
  },

  async responderAmistad({ sql, body, request }) {
    const user = await auth(sql, request);
    const other = uuid(body.usuario);
    if (body.aceptar === false) await sql`delete from amistades where de = ${other} and para = ${user.id} and not aceptada`;
    else {
      const accepted = await sql`update amistades set aceptada = true where de = ${other} and para = ${user.id} and not aceptada returning 1`;
      if (accepted.length) await avisarAmistadAceptada(sql, other, user);
    }
    return { relacion: await relation(sql, user.id, other) };
  },

  async quitarAmigo({ sql, body, request }) {
    const user = await auth(sql, request);
    const other = uuid(body.usuario);
    await sql`delete from amistades where (de = ${user.id} and para = ${other}) or (de = ${other} and para = ${user.id})`;
    return {};
  },

  // «Te envié un versículo»: la imagen de un versículo va directo a un amigo, con un aviso, y quien la recibe
  // responde «Amén» o «Gracias» con un toque (le llega un aviso a quien la mandó).
  async enviarVersiculo({ sql, body, request }) {
    const user = await auth(sql, request);
    const para = uuid(body.para);
    const [amigo] = await sql<{ nombre: string }[]>`
      select u.nombre from usuarios u where u.id = ${para} and u.id in (${friendIds(sql, user.id)}) and not ${blocked(sql, user.id, para)}`;
    if (!amigo) throw new Fail('Solo puedes enviar versículos a tus amigos', 403);
    const book = await bookOf(body.libro);
    const chapter = int(body.capitulo, 'Capítulo', 1, book.chapters);
    const verse = int(body.versiculo, 'Versículo', 1, 200);
    const quote = await verseText(body.version, book, chapter, verse);
    const datos = datosDeImagen((body.datos ?? {}) as Json);
    const [{ n }] = await sql<{ n: number }[]>`
      select count(*)::int as n from versiculos_enviados where de = ${user.id} and creado > now() - interval '1 hour'`;
    if (n >= SENT_PER_HOUR) throw new Fail('Has enviado muchos versículos en poco tiempo. Vuelve a intentarlo en un rato.', 429);
    const [row] = await sql<{ id: string }[]>`
      insert into versiculos_enviados (de, para, libro, capitulo, versiculo, version, cita, datos)
      values (${user.id}, ${para}, ${book.id}, ${chapter}, ${verse}, ${quote.version}, ${quote.cita}, ${sql.json(datos as postgres.JSONValue)})
      returning id`;
    const dedicatoria = typeof datos.dedicatoria === 'string' ? `${datos.dedicatoria}: ` : '';
    await notifyUser(sql, para, {
      title: `${user.nombre} te envió un versículo`,
      body: `${dedicatoria}${book.name} ${chapter}:${verse}. «${quote.cita.slice(0, 100)}${quote.cita.length > 100 ? '…' : ''}»`,
      url: '/recibidos',
      tag: `versiculo-${row.id}`,
    });
    return { id: row.id, para: amigo.nombre };
  },

  async versiculosRecibidos({ sql, request }) {
    const user = await auth(sql, request);
    const recibidos = await sql`
      select v.id, v.libro, v.capitulo, v.versiculo, v.version, v.cita, v.datos, v.respuesta, v.visto, v.creado,
        u.id as "deId", u.nombre as "deNombre", u.foto as "deFoto"
      from versiculos_enviados v join usuarios u on u.id = v.de
      where v.para = ${user.id} and not ${blocked(sql, user.id, sql`v.de`)}
      order by v.creado desc limit 60`;
    const enviados = await sql`
      select v.id, v.libro, v.capitulo, v.versiculo, v.version, v.cita, v.datos, v.respuesta, v.creado,
        u.id as "paraId", u.nombre as "paraNombre", u.foto as "paraFoto"
      from versiculos_enviados v join usuarios u on u.id = v.para
      where v.de = ${user.id}
      order by v.creado desc limit 60`;
    // Abrir la lista los marca como vistos.
    await sql`update versiculos_enviados set visto = true where para = ${user.id} and not visto`;
    return { recibidos, enviados };
  },

  async responderVersiculo({ sql, body, request }) {
    const user = await auth(sql, request);
    const respuesta = String(body.respuesta);
    if (!RESPUESTAS.includes(respuesta)) throw new Fail('Respuesta no válida');
    const [row] = await sql<{ de: string; libro: string; capitulo: number; versiculo: number }[]>`
      update versiculos_enviados set respuesta = ${respuesta}, respondido = now()
      where id = ${uuid(body.id)} and para = ${user.id} and respuesta is null
      returning de, libro, capitulo, versiculo`;
    if (row) {
      const book = await bookOf(row.libro);
      await notifyUser(sql, row.de, {
        title: respuesta === 'amen' ? `${user.nombre} dijo «Amén»` : `${user.nombre} te dio las gracias`,
        body: `Por el versículo que le enviaste: ${book.name} ${row.capitulo}:${row.versiculo}.`,
        url: '/recibidos?ver=enviados',
        tag: `versiculo-respuesta-${uuid(body.id)}`,
      });
    }
    return { respuesta };
  },

  // Bloquear: dejan de verse (publicaciones, comentarios, solicitudes y sugerencias) y la amistad se quita.
  async bloquear({ sql, body, request }) {
    const user = await auth(sql, request);
    const other = uuid(body.usuario);
    if (other === user.id) throw new Fail('No puedes bloquearte a ti mismo');
    await sql`insert into bloqueos (de, a) values (${user.id}, ${other}) on conflict do nothing`;
    await sql`delete from amistades where (de = ${user.id} and para = ${other}) or (de = ${other} and para = ${user.id})`;
    return { relacion: 'bloqueada' };
  },

  async desbloquear({ sql, body, request }) {
    const user = await auth(sql, request);
    const other = uuid(body.usuario);
    await sql`delete from bloqueos where de = ${user.id} and a = ${other}`;
    return { relacion: await relation(sql, user.id, other) };
  },

  async compartirLecturas({ sql, body, request }) {
    const user = await auth(sql, request);
    await sql`update usuarios set compartir_lecturas = ${Boolean(body.si)} where id = ${user.id}`;
    return {};
  },

  // --- Cerca de ti: el círculo de cada quien arriba de Comunidad (doc «Comunidad sana en Zarza») ---

  async cerca({ sql, body, request }) {
    const user = await auth(sql, request);
    const today = day(body.hoy);
    const amigos = friendIds(sql, user.id);
    // Lo que leyeron hoy mis amigos que comparten sus lecturas.
    const hoy = await sql<{ id: string; nombre: string; foto: string | null; racha: number; servicio: number; camino: number; libro: string; capitulos: number[] }[]>`
      select u.id, u.nombre, u.foto, ${sql.unsafe(RACHA)} as racha, u.servicio, u.camino_anio as camino, l.libro, array_agg(l.capitulo order by l.capitulo) as capitulos
      from lecturas l join usuarios u on u.id = l.usuario_id
      where l.dia = ${today} and l.usuario_id in (${amigos}) and u.compartir_lecturas and not ${blocked(sql, user.id, sql`u.id`)}
      group by u.id, l.libro order by u.nombre limit 60`;
    const all = await books();
    const nombre = (id: string) => all.find((b) => b.id === id)?.name ?? id;
    const leyeron = [...new Map(hoy.map((r) => [r.id, r])).values()].map((r) => {
      const libros = hoy.filter((x) => x.id === r.id).sort((a, b) => b.capitulos.length - a.capitulos.length);
      const { libro, capitulos } = libros[0];
      return { id: r.id, nombre: r.nombre, foto: r.foto, racha: r.racha, servicio: r.servicio, camino: r.camino, libro, libroNombre: nombre(libro), capitulos };
    });
    // Leer juntos: capítulos que leí y que también leyó algún amigo en los últimos días, con su charla.
    const juntos = await sql<{ libro: string; capitulo: number; amigos: string[]; mensajes: number; ultimo: string }[]>`
      select l.libro, l.capitulo, array_agg(distinct u.nombre) as amigos, max(l.dia)::text as ultimo,
        (select count(*)::int from charlas c where c.libro = l.libro and c.capitulo = l.capitulo
          and c.creado > now() - make_interval(days => ${DIAS_JUNTOS})
          and (c.usuario_id = ${user.id} or c.usuario_id in (${amigos})) and not ${blocked(sql, user.id, sql`c.usuario_id`)}) as mensajes
      from lecturas l join usuarios u on u.id = l.usuario_id
      where l.usuario_id in (${amigos}) and u.compartir_lecturas and not ${blocked(sql, user.id, sql`u.id`)}
        and l.dia > ${today}::date - ${DIAS_JUNTOS}::int
        and exists (select 1 from lecturas m where m.usuario_id = ${user.id} and m.libro = l.libro and m.capitulo = l.capitulo)
      group by l.libro, l.capitulo order by max(l.dia) desc, count(distinct u.id) desc limit 5`;
    // Quién necesita oración en mis grupos y aún no oré por ello.
    const oracion = await sql`
      select p.id, p.texto, p.creado, p.grupo_id as "grupoId", g.nombre as grupo,
        case when p.anonima then null else u.nombre end as autor
      from peticiones p join miembros m on m.grupo_id = p.grupo_id and m.usuario_id = ${user.id}
      join grupos g on g.id = p.grupo_id join usuarios u on u.id = p.usuario_id
      where p.usuario_id <> ${user.id} and not p.respondida and p.creado >= now() - make_interval(days => ${DIAS_VISIBLE})
        and not exists (select 1 from orando o where o.peticion_id = p.id and o.usuario_id = ${user.id})
        and not ${blocked(sql, user.id, sql`p.usuario_id`)}
      order by p.creado desc limit 3`;
    // Mis peticiones abiertas de hace una semana: «¿sigue vigente?».
    const revisar = await sql`
      select p.id, p.texto, p.creado, p.grupo_id as "grupoId", g.nombre as grupo,
        (select count(*)::int from orando o where o.peticion_id = p.id) as orando
      from peticiones p join grupos g on g.id = p.grupo_id
      where p.usuario_id = ${user.id} and not p.respondida and not p.revisada
        and p.creado < now() - make_interval(days => ${DIAS_REVISAR}) and p.creado >= now() - make_interval(days => ${DIAS_VISIBLE})
      order by p.creado limit 3`;
    // La semana en compañía: días en que leí y también leyó algún amigo (sin ranking ni castigo).
    const [{ dias, amigosN }] = await sql<{ dias: number; amigosN: number }[]>`
      select (select count(distinct l.dia)::int from lecturas l
          where l.usuario_id = ${user.id} and l.dia > ${today}::date - 7
            and exists (select 1 from lecturas f join usuarios fu on fu.id = f.usuario_id
              where f.dia = l.dia and f.usuario_id in (${amigos}) and fu.compartir_lecturas)) as dias,
        (select count(*)::int from (${amigos}) a) as "amigosN"`;
    return {
      leyeron,
      juntos: juntos.map((j) => ({ ...j, libroNombre: nombre(j.libro) })),
      oracion,
      revisar,
      semana: { dias, de: 7 },
      amigos: amigosN,
    };
  },

  // La charla de un capítulo: solo se abre a quien ya lo leyó. Desde 2026-12-15 (Mike: «¿cómo conocerían gente?») es
  // abierta: se ve lo que escribió cualquiera que lo leyó, salvo bloqueos; en el Modo Jóvenes sigue siendo solo de amigos.
  async charla({ sql, body, request }) {
    const user = await auth(sql, request);
    const book = await bookOf(body.libro);
    const chapter = int(body.capitulo, 'Capítulo', 1, book.chapters);
    const amigos = friendIds(sql, user.id);
    const abierta = body.jovenes !== true;
    const [leido] = await sql`select 1 from lecturas where usuario_id = ${user.id} and libro = ${book.id} and capitulo = ${chapter} limit 1`;
    const lectores = await sql<{ id: string; nombre: string; foto: string | null }[]>`
      select distinct u.id, u.nombre, u.foto from lecturas l join usuarios u on u.id = l.usuario_id
      where l.libro = ${book.id} and l.capitulo = ${chapter} and l.dia > current_date - ${DIAS_JUNTOS}::int
        and l.usuario_id in (${amigos}) and u.compartir_lecturas and not ${blocked(sql, user.id, sql`u.id`)}
      order by u.nombre limit 30`;
    const [{ n }] = await sql<{ n: number }[]>`
      select count(*)::int as n from charlas c where c.libro = ${book.id} and c.capitulo = ${chapter}
        and c.creado > now() - make_interval(days => ${DIAS_JUNTOS})
        and (${abierta} or c.usuario_id = ${user.id} or c.usuario_id in (${amigos})) and not ${blocked(sql, user.id, sql`c.usuario_id`)}`;
    const mensajes = leido
      ? await sql`
          select c.id, c.texto, c.creado, u.id as "autorId", u.nombre as autor, u.foto as "autorFoto",
            ${sql.unsafe(RACHA)} as "autorRacha", u.servicio as "autorServicio", u.camino_anio as "autorCamino", c.usuario_id = ${user.id} as mio,
            c.usuario_id in (${amigos}) as amigo
          from charlas c join usuarios u on u.id = c.usuario_id
          where c.libro = ${book.id} and c.capitulo = ${chapter} and c.creado > now() - make_interval(days => ${DIAS_JUNTOS})
            and (${abierta} or c.usuario_id = ${user.id} or c.usuario_id in (${amigos})) and not ${blocked(sql, user.id, sql`c.usuario_id`)}
          order by c.creado limit 200`
      : [];
    return { libroNombre: book.name, leido: Boolean(leido), lectores, total: n, mensajes };
  },

  async charlar({ sql, body, request }) {
    const user = await auth(sql, request);
    const book = await bookOf(body.libro);
    const chapter = int(body.capitulo, 'Capítulo', 1, book.chapters);
    const [leido] = await sql`select 1 from lecturas where usuario_id = ${user.id} and libro = ${book.id} and capitulo = ${chapter} limit 1`;
    if (!leido) throw new Fail('Primero lee el capítulo: después ves lo que escribieron quienes lo leyeron.', 403);
    const texto = text(body.texto, MAX_CHARLA, 'lo que quieres decir');
    await revisarTexto(sql, texto, 'charla', (m) => new Fail(m));
    await tooMany(sql, 'charlas', user.id, COMMENTS_PER_HOUR);
    const [row] = await sql<{ id: string }[]>`
      insert into charlas (usuario_id, libro, capitulo, texto) values (${user.id}, ${book.id}, ${chapter}, ${texto}) returning id`;
    // Avisa a los amigos que ya escribieron en esta charla (un solo aviso por capítulo que se va reemplazando).
    const otros = await sql<{ usuario_id: string }[]>`
      select distinct c.usuario_id from charlas c
      where c.libro = ${book.id} and c.capitulo = ${chapter} and c.usuario_id <> ${user.id}
        and c.creado > now() - make_interval(days => ${DIAS_JUNTOS}) and c.usuario_id in (${friendIds(sql, user.id)})
        and not ${blocked(sql, user.id, sql`c.usuario_id`)}`;
    await Promise.all(
      otros.map((o) =>
        notifyUser(sql, o.usuario_id, {
          title: `${user.nombre} sobre ${book.name} ${chapter}`,
          body: texto.length > 140 ? `${texto.slice(0, 139)}…` : texto,
          url: `/comunidades/charla/${book.id}/${chapter}`,
          tag: `charla-${book.id}-${chapter}`,
        }),
      ),
    );
    return { id: row.id };
  },

  async borrarCharla({ sql, body, request }) {
    const user = await auth(sql, request);
    await sql`delete from charlas where id = ${uuid(body.id)} and usuario_id = ${user.id}`;
    return {};
  },

  async persona({ sql, body, request }) {
    const user = await auth(sql, request);
    const id = uuid(body.usuario);
    const [p] = await sql<{ id: string; nombre: string; foto: string | null; amigos: number }[]>`
      select u.id, u.nombre, u.foto, u.bio, u.iglesia, u.ciudad, ${sql.unsafe(RACHA)} as racha, u.servicio, u.camino_anio as camino,
        (select count(*)::int from amistades a where a.aceptada and (a.de = u.id or a.para = u.id)) as amigos
      from usuarios u where u.id = ${id}`;
    if (!p) throw new Fail('Esa persona ya no está en la comunidad', 404);
    // Quien te bloqueó desaparece para ti, como si no estuviera.
    const [theyBlocked] = await sql`select 1 from bloqueos where de = ${id} and a = ${user.id}`;
    if (theyBlocked) throw new Fail('Esa persona ya no está en la comunidad', 404);
    // Los grupos en común (o todos los tuyos, si es tu perfil): los demás grupos de alguien son privados.
    const grupos = await sql<{ id: string; nombre: string; tipo: string; foto: string | null; miembros: number }[]>`
      select g.id, g.nombre, g.tipo, g.foto, (select count(*)::int from miembros x where x.grupo_id = g.id) as miembros
      from grupos g join miembros a on a.grupo_id = g.id and a.usuario_id = ${id}
      join miembros b on b.grupo_id = g.id and b.usuario_id = ${user.id}
      order by g.nombre`;
    return {
      persona: { ...p, relacion: await relation(sql, user.id, id), grupos },
      publicaciones: await posts(sql, user.id, sql`p.usuario_id = ${id}`),
    };
  },
};

// «En pareja» (api/_pareja.ts): sus acciones empiezan por «pareja» y usan la misma cuenta.
Object.assign(actions, parejaActions({ auth, fail: (message, status) => new Fail(message, status) }));
// «Zarza para Iglesias» (api/_iglesias.ts) y «Cuidar Zarza» (api/_cuidar.ts), con la misma cuenta.
Object.assign(actions, iglesiaActions({ auth, fail: (message, status) => new Fail(message, status) }));
Object.assign(actions, cuidarActions({ auth, fail: (message, status) => new Fail(message, status), books }));
// El correo de regreso (api/_correoVuelta.ts): lo envía quien cuida desde /cuidar; la baja va sin cuenta.
Object.assign(actions, correoVueltaActions({ auth, fail: (message, status) => new Fail(message, status), books }));
// «Publicaciones de Zarza» (api/_zarza.ts): los videos e imágenes de las redes que se suben desde /cuidar.
Object.assign(actions, zarzaActions({ auth, fail: (message, status) => new Fail(message, status), verso: versoZarza }));
// «Fallos de la app» (api/_errores.ts): «errorApp» llega sin cuenta; verlos en /cuidar pide ser cuidador.
Object.assign(
  actions,
  erroresActions({
    cuidador: async (sql, request) => {
      const yo = await auth(sql, request);
      if (!esCuidador(yo.correo)) throw new Fail('Solo quienes cuidan Zarza pueden ver esto.', 403);
    },
    fail: (message, status) => new Fail(message, status),
  }),
);
// «¿Olvidaste tu contraseña?» (api/_recuperar.ts): un enlace por correo para elegir una nueva, sin cuenta abierta.
Object.assign(
  actions,
  recuperarActions({ email, password, hashPassword, newSession, profile, fail: (message, status) => new Fail(message, status) }),
);
// «Sembrar en Zarza» (api/_sembrar.ts): las compras de Google Play se unen a la cuenta.
Object.assign(actions, sembrarActions({ auth, fail: (message, status) => new Fail(message, status) }));
// «Compartir un estudio» (api/_compartidos.ts): el enlace zarzabiblia.com/e/<id>, con o sin cuenta.
Object.assign(
  actions,
  compartidosActions({
    quien: async (sql, request) => (request.headers.get('authorization') ? await auth(sql, request) : null),
    fail: (message, status) => new Fail(message, status),
  }),
);
// «Retos de preguntas» (api/_retos.ts): se hacen sin cuenta; crearlos y ver cómo van piden cuenta.
Object.assign(
  actions,
  retosActions({
    auth,
    quien: async (sql, request) => (request.headers.get('authorization') ? await auth(sql, request) : null),
    fail: (message, status) => new Fail(message, status),
    codigoDe: friendCode,
    libros: books,
  }),
);
// «La Biblia en un año» acompañados (api/_juntosAnio.ts): empezar donde va quien invita, grupos abiertos, recordar.
Object.assign(
  actions,
  juntosActions({
    auth,
    fail: (message, status) => new Fail(message, status),
    codigoDe: friendCode,
    crearGrupo: (sql, campos) =>
      insertGroupWithCode(sql, { ...campos, plan_libro: null, plan_inicio: null, plan_por_dia: 1, plan_propio: null }),
    lecturaDeGrupo: async (sql, user, grupo, hoy) => {
      const { id } = await membership(sql, user as User, grupo);
      const g = await getGroup(sql, id);
      const reading = await todaysReading(planOf(g), hoy);
      const leyeron = await readToday(sql, id, reading, hoy);
      const activa = reading?.estado === 'activo' && reading.capitulos.length > 0;
      const lectura = activa && reading ? `${reading.nombre} ${reading.capitulos.length > 1 ? `${reading.capitulos[0]}–${reading.capitulos[reading.capitulos.length - 1]}` : reading.capitulos[0]}` : null;
      return { id, nombre: g.nombre, lectura, activa, leyeron };
    },
  }),
);
// «Muros con candado» (api/_muros.ts): un toque y una línea que abre lo de los demás, con o sin cuenta.
Object.assign(
  actions,
  murosActions({
    quien: async (sql, request) => (request.headers.get('authorization') ? await auth(sql, request) : null),
    fail: (message, status) => new Fail(message, status),
  }),
);
// «Planes de la comunidad» (api/_planes.ts): crear, compartir por enlace, publicar en Descubrir con revisión.
Object.assign(
  actions,
  planesActions({
    auth,
    quien: async (sql, request) => (request.headers.get('authorization') ? await auth(sql, request) : null),
    fail: (message, status) => new Fail(message, status),
    libros: books,
    modeloDe,
  }),
);
// «Círculo de solteros» (api/_circulo.ts): sus acciones empiezan por «circulo» (y las de /cuidar, por «cuidar»).
Object.assign(actions, circuloActions({ auth, fail: (message, status) => new Fail(message, status) }));

// --- Avisos push de la comunidad (api/_push.ts). Solo llegan a quien los activó en la pantalla de notificaciones. ---

/** «Oré por ti» (o «Amén», «Me habló») con una línea: el gesto de una persona llega como un regalo. */
async function avisarReaccion(sql: Sql, post: PostRow, user: User, reaccion: Reaccion | null, nota: string) {
  const que = post.tipo === 'pregunta' ? 'tu pregunta' : 'lo que compartiste';
  const title =
    reaccion === 'ore'
      ? `${user.nombre} oró por ti`
      : reaccion === 'amen'
        ? `${user.nombre} dijo «Amén» a ${que}`
        : reaccion === 'mehablo'
          ? `A ${user.nombre} le habló ${que}`
          : `${user.nombre} te dejó unas palabras`;
  await notifyUser(sql, post.autorId as string, {
    title,
    body: nota.length > 140 ? `${nota.slice(0, 139)}…` : nota,
    url: `/comunidades/publicacion/${post.id}`,
    tag: `reaccion-${post.id}-${user.id}`,
  });
}

/** «Dios respondió»: llega a quienes oraron o enviaron ánimo, con el testimonio si lo hay. */
async function avisarRespuesta(sql: Sql, petitionId: string, groupId: string, user: User, anonima: boolean, testimonio: string | null) {
  const rows = await sql<{ usuario_id: string }[]>`
    select usuario_id from orando where peticion_id = ${petitionId}
    union select usuario_id from animos where peticion_id = ${petitionId}`;
  const quien = anonima ? 'Una petición por la que oraste' : `La petición de ${user.nombre.split(' ')[0]}`;
  await Promise.all(
    rows
      .filter((r) => r.usuario_id !== user.id)
      .map((r) =>
        notifyUser(sql, r.usuario_id, {
          title: `Dios respondió · ${quien}`,
          body: testimonio ? (testimonio.length > 140 ? `${testimonio.slice(0, 139)}…` : testimonio) : 'Gracias por orar. Ábrela para verla.',
          url: `/grupos/${groupId}?tab=oracion`,
          tag: `respondida-${petitionId}`,
        }),
      ),
  );
}

/** Ruta de crisis: quienes cuidan el grupo (sus administradores) reciben un aviso discreto, sin el texto. */
async function avisarCuidadores(sql: Sql, groupId: string, user: User, anonima: boolean) {
  const admins = await sql<{ usuario_id: string; nombre: string }[]>`
    select m.usuario_id, g.nombre from miembros m join grupos g on g.id = m.grupo_id
    where m.grupo_id = ${groupId} and m.rol = 'admin' and m.usuario_id <> ${user.id}`;
  await Promise.all(
    admins.map((a) =>
      notifyUser(sql, a.usuario_id, {
        title: `Alguien de ${a.nombre} podría necesitar compañía`,
        body: `${anonima ? 'Una petición' : `La petición de ${user.nombre.split(' ')[0]}`} habla de un momento muy duro. Acércate con cariño y, si hace falta, ayúdale a buscar ayuda.`,
        url: `/grupos/${groupId}?tab=oracion`,
        tag: `cuidar-${groupId}`,
      }),
    ),
  );
}

async function avisarAmistadAceptada(sql: Sql, to: string, user: User) {
  await notifyUser(sql, to, {
    title: `${user.nombre} aceptó tu amistad`,
    body: 'Ahora verán lo que cada uno lee y comparte.',
    url: `/comunidades/persona/${user.id}`,
    tag: `amistad-${user.id}`,
  });
}

async function avisarUnion(sql: Sql, groupId: string, user: User) {
  const admins = await sql<{ usuario_id: string; nombre: string }[]>`
    select m.usuario_id, g.nombre from miembros m join grupos g on g.id = m.grupo_id
    where m.grupo_id = ${groupId} and m.rol = 'admin' and m.usuario_id <> ${user.id} and m.avisos`;
  await Promise.all(
    admins.map((a) =>
      notifyUser(sql, a.usuario_id, {
        title: `${user.nombre} se unió a ${a.nombre}`,
        body: 'Aceptó tu invitación. Ya puede leer el plan con el grupo.',
        url: `/grupos/${groupId}`,
        tag: `grupo-${groupId}`,
      }),
    ),
  );
}

/** Avisa a quienes están en el grupo (menos a quien lo hizo y a quien silenció el grupo). */
async function avisarGrupo(sql: Sql, groupId: string, user: User, aviso: (grupo: string) => Aviso) {
  const rows = await sql<{ usuario_id: string; nombre: string }[]>`
    select m.usuario_id, g.nombre from miembros m join grupos g on g.id = m.grupo_id
    where m.grupo_id = ${groupId} and m.usuario_id <> ${user.id} and m.avisos
      and not exists (select 1 from bloqueos b where (b.de = m.usuario_id and b.a = ${user.id}) or (b.de = ${user.id} and b.a = m.usuario_id))`;
  await Promise.all(rows.map((r) => notifyUser(sql, r.usuario_id, aviso(r.nombre))));
}

async function groupAlerts(sql: Sql, groupId: string, userId: string) {
  const [row] = await sql<{ avisos: boolean }[]>`select avisos from miembros where grupo_id = ${groupId} and usuario_id = ${userId}`;
  return row?.avisos ?? true;
}

/** Sale del grupo; si se va el último administrador, pasa a serlo quien lleva más tiempo, y sin nadie el grupo se borra. */
async function leave(sql: Sql, groupId: string, userId: string) {
  let fotoSuelta: string | null = null;
  await sql.begin(async (tx) => {
    await tx`delete from miembros where grupo_id = ${groupId} and usuario_id = ${userId}`;
    const [left] = await tx<{ admins: number; total: number }[]>`
      select count(*) filter (where rol = 'admin')::int as admins, count(*)::int as total from miembros where grupo_id = ${groupId}`;
    if (left.total === 0) {
      const [g] = await tx<{ foto: string | null }[]>`delete from grupos where id = ${groupId} returning foto`;
      fotoSuelta = g?.foto ?? null;
    }
    // En un grupo abierto (api/_juntosAnio.ts) nadie administra, ni siquiera cuando alguien sale
    else if (left.admins === 0 && !(await tx`select 1 from grupos where id = ${groupId} and abierto is not null`).length) {
      await tx`
        update miembros set rol = 'admin' where grupo_id = ${groupId} and usuario_id =
          (select usuario_id from miembros where grupo_id = ${groupId} order by unido limit 1)`;
    }
  });
  // El último que sale borra el grupo: su foto ya no la ve nadie.
  await removePhoto(fotoSuelta);
}

/** Lo que se contesta sin despertar la base (api/_sinBase.ts). `base` la abre solo si de verdad hace falta. */
type HandlerSinBase = (ctx: { base: () => Promise<Sql>; body: Json; request: Request }) => Promise<Json>;

/** Una acción de siempre, con la base abierta al momento. */
const conBase = (nombre: string): HandlerSinBase => async ({ base, body, request }) => actions[nombre]({ sql: await base(), body, request });

/** Lo que ven todos igual, recordado: fresco unos minutos y, si la base duerme, hasta `maximo`. */
const recordada =
  (nombre: string, fresco: number, maximo: number, clave: (body: Json) => string = () => ''): HandlerSinBase =>
  (ctx) => recordado(`${nombre}:${clave(ctx.body)}`, { fresco, maximo }, () => conBase(nombre)(ctx));

const MIN = 60_000;

const sinBase: Record<string, HandlerSinBase> = {
  /** Sumas de uso de un aparato (src/lib/medir.ts), sin cuenta: se juntan y se guardan después (api/_uso.ts). */
  async usoLote({ body, request }) {
    // Un robot que ejecuta la app (Googlebot y otros) no es una persona: no se cuenta.
    if (!esRobot(request.headers.get('user-agent'))) juntarLote(diaDelLote(body.dia), clavesDelLote(body.claves));
    return { ok: true };
  },

  /** La app nativa avisa una vez al día que se abrió (src/lib/medir.ts), sin decir quién. */
  async usoApp({ body, request }) {
    if (!esRobot(request.headers.get('user-agent'))) juntarUso(`app:${body.plataforma === 'ios' ? 'ios' : 'android'}:abierta`);
    return { ok: true };
  },

  /**
   * «Leyendo contigo ahora»: el capítulo abierto avisa cada minuto y medio con un número al azar de esa visita (sin
   * cuenta ni aparato) y recibe cuántas otras visitas lo tienen abierto en los últimos 3 minutos. Vive en memoria: antes
   * cada latido escribía en la base y un solo lector la mantenía despierta toda la noche.
   */
  async latido({ body }) {
    const libro = typeof body.libro === 'string' && /^[a-z0-9]{2,4}$/.test(body.libro) ? body.libro : null;
    const capitulo = Number(body.capitulo);
    const token = typeof body.token === 'string' && /^[a-z0-9]{8,32}$/.test(body.token) ? body.token : null;
    if (!libro || !Number.isInteger(capitulo) || capitulo < 1 || capitulo > 150 || !token) throw new Fail('Pedido no válido');
    return { otros: latir(`${libro}.${capitulo}`, token, body.salir === true) };
  },

  // Números de toda la comunidad, iguales para todos: no cambian en unos minutos.
  enPlanes: recordada('enPlanes', 15 * MIN, 6 * 60 * MIN),
  planDescubrir: recordada('planDescubrir', 5 * MIN, 60 * MIN),
  vocesDelPasaje: recordada('vocesDelPasaje', 10 * MIN, 60 * MIN, (b) => `${String(b.libro).slice(0, 8)}.${Number(b.capitulo) | 0}.${Number(b.versiculo) | 0}`),
  /** Sin cuenta, Hoy en la comunidad son solo los números de todos; con cuenta trae lo de cada quien. */
  async comunidadHoy(ctx) {
    if (ctx.request.headers.get('authorization')) return conBase('comunidadHoy')(ctx);
    return recordada('comunidadHoy', 10 * MIN, 60 * MIN)(ctx);
  },
};

export async function POST(request: Request) {
  // Los avisos de Stripe (aportes en la web, api/_sembrar.ts) llegan aquí con ?stripe=1 y el cuerpo firmado tal cual.
  if (new URL(request.url).searchParams.has('stripe')) {
    try {
      return await webhookStripe(await db(), request);
    } catch (err) {
      console.error('stripe', err);
      return Response.json({ error: 'No se pudo guardar el aviso' }, { status: 500 });
    }
  }
  let body: Json;
  try {
    body = (await request.json()) as Json;
  } catch {
    return Response.json({ error: 'JSON no válido' }, { status: 400 });
  }
  const accion = typeof body.accion === 'string' ? body.accion : '';
  const ligera = Object.hasOwn(sinBase, accion) ? sinBase[accion] : undefined;
  const action = Object.hasOwn(actions, accion) ? actions[accion] : undefined;
  if (!ligera && !action) {
    return Response.json({ error: 'Acción no válida' }, { status: 400 });
  }
  try {
    const result = ligera ? await ligera({ base: db, body, request }) : await action!({ sql: await db(), body, request });
    // Lo juntado de uso se guarda cuando la base ya está despierta, o cuando lleva demasiado esperando.
    const uso = usoPorGuardar();
    if (uso === 'ya' || (uso && baseDespierta())) waitUntil(db().then(guardarUso).catch(() => {}));
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    if (err instanceof Fail) return Response.json({ error: err.message }, { status: err.status });
    console.error('comunidades', body.accion, err);
    const message =
      err instanceof Anthropic.RateLimitError
        ? 'Hay muchas consultas ahora mismo. Inténtalo en un momento.'
        : 'Algo falló en el servidor. Inténtalo de nuevo.';
    return Response.json({ error: message }, { status: 500 });
  }
}


/** El mensaje para la app cuando el viaje no terminó en una cuenta abierta o conectada, o null si terminó bien. */
function mensajeViaje(proveedor: Proveedor, resultado: string) {
  const p = NOMBRE[proveedor];
  const errors: Record<string, string> = {
    cancelado: `No se conectó con ${p}.`,
    ocupada: `Esa cuenta de ${p} ya está conectada a otra cuenta de Zarza.`,
    correo: `Ya tienes una cuenta con el correo de tu ${p}. Entra como siempre y conecta ${p} desde tu perfil.`,
    error: `${p} no respondió. Inténtalo de nuevo.`,
  };
  return errors[resultado] ?? null;
}

/** Lo que ve la persona en la página de vuelta, según cómo terminó el viaje. */
function textoVuelta(proveedor: Proveedor, resultado: string): [boolean, string, string] {
  const p = NOMBRE[proveedor];
  if (resultado === 'conectado') return [true, `${p} quedó conectado`, `Desde ahora puedes entrar a Zarza con ${p} en cualquier dispositivo.`];
  if (resultado === 'creada') return [true, 'Bienvenido a Zarza', 'Tu cuenta quedó creada. Ya puedes volver a la app.'];
  if (resultado === 'listo') return [true, 'Qué bueno verte', 'Ya entraste. Puedes volver a la app.'];
  return [false, 'No se pudo entrar', mensajeViaje(proveedor, resultado) ?? 'Vuelve a la app e inténtalo de nuevo.'];
}

/** La cuenta de Zarza para quien vuelve del proveedor: la conecta, entra en la suya o la crea. Devuelve el resultado. */
/** Guarda la lista de amigos de Facebook que también usan Zarza (se reemplaza en cada entrada). */
async function guardarAmigosExternos(sql: Sql, userId: string, proveedor: Proveedor, ids: string[]) {
  const unicos = [...new Set(ids)].slice(0, 2000);
  await sql.begin(async (tx) => {
    await tx`delete from amigos_externos where usuario_id = ${userId} and proveedor = ${proveedor}`;
    if (unicos.length) {
      await tx`insert into amigos_externos ${tx(unicos.map((cuenta_id) => ({ usuario_id: userId, proveedor, cuenta_id })))} on conflict do nothing`;
    }
  });
}

/** Guarda el refresh token de Apple de esa cuenta de Apple, si llegó uno. */
async function guardarTokenApple(sql: Sql, ext: Externo) {
  if (ext.proveedor !== 'apple' || !ext.tokenApple) return;
  await sql`
    update cuentas_externas set token = ${ext.tokenApple.token}, token_cliente = ${ext.tokenApple.cliente}
    where proveedor = 'apple' and cuenta_id = ${ext.id}`;
}

/** Entra, crea o conecta la cuenta con quien volvió del proveedor, y guarda lo que el proveedor dio de más. */
async function terminarViaje(sql: Sql, trip: { modo: string; usuario_id: string | null }, ext: Externo) {
  try {
    const done = await vincular(sql, trip, ext);
    await guardarTokenApple(sql, ext);
    if (done.usuario && ext.amigos) await guardarAmigosExternos(sql, done.usuario, ext.proveedor, ext.amigos);
    return done;
  } catch (err) {
    console.error('entrar', err);
    return { resultado: 'error', usuario: trip.usuario_id };
  }
}

/** Solo la familia del navegador (nunca el texto completo): Chrome, Samsung, app de Instagram… */
function navegadorDe(ua: string | null) {
  if (!ua) return 'desconocido';
  const pares: [RegExp, string][] = [
    [/Instagram/i, 'Instagram'],
    [/FBAN|FBAV|FB_IAB/i, 'Facebook'],
    [/SamsungBrowser/i, 'Samsung Internet'],
    [/EdgA?\//i, 'Edge'],
    [/OPR\/|Opera/i, 'Opera'],
    [/Firefox|FxiOS/i, 'Firefox'],
    [/; wv\)/i, 'WebView de Android'],
    [/CriOS|Chrome\//i, 'Chrome'],
    [/Safari/i, 'Safari'],
  ];
  const nombre = pares.find(([r]) => r.test(ua))?.[1] ?? 'otro';
  const so = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iOS' : 'escritorio';
  return `${nombre} (${so})`;
}

/** Qué galletas del viaje trae la petición, solo por nombre. */
const galletasPresentes = (cookie: string | null) =>
  ['viaje', 'pkce', 'state', 'nonce'].filter((n) => (n === 'viaje' ? cookie?.includes(`${VIAJE_COOKIE}=`) : cookie?.includes(`zarza-auth.${n}=`))).join('+') || 'ninguna';

const iguales = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Las galletas del viaje de Auth.js («zarza-auth.*») que pone una respuesta, como «nombre=valor; …». */
function galletasDe(headers: Headers) {
  return headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .filter((c) => /^zarza-auth\.(pkce|state|nonce)=/.test(c) && !/=\s*$/.test(c))
    .join('; ');
}

async function vincular(sql: Sql, trip: { modo: string; usuario_id: string | null }, ext: Externo) {
  const copyPhoto = async (userId: string) => {
    const pic = ext.foto ? await downloadPhoto(ext.foto) : null;
    if (pic) await setPhoto(sql, userId, pic.bytes, pic.type).catch((err) => console.error('entrar: foto', err));
  };
  const [owner] = await sql<{ usuario_id: string }[]>`
    select usuario_id from cuentas_externas where proveedor = ${ext.proveedor} and cuenta_id = ${ext.id}`;
  const nombre = ext.nombre || null;

  if (trip.modo === 'conectar') {
    if (owner && owner.usuario_id !== trip.usuario_id) return { resultado: 'ocupada', usuario: trip.usuario_id };
    await sql`delete from cuentas_externas where usuario_id = ${trip.usuario_id} and proveedor = ${ext.proveedor} and cuenta_id <> ${ext.id}`;
    await sql`
      insert into cuentas_externas (proveedor, cuenta_id, usuario_id, nombre) values (${ext.proveedor}, ${ext.id}, ${trip.usuario_id}, ${nombre})
      on conflict (proveedor, cuenta_id) do update set nombre = coalesce(excluded.nombre, cuentas_externas.nombre)`;
    const [me] = await sql<{ foto: string | null }[]>`select foto from usuarios where id = ${trip.usuario_id}`;
    if (me && !me.foto) await copyPhoto(trip.usuario_id!);
    return { resultado: 'conectado', usuario: trip.usuario_id };
  }
  if (owner) {
    if (nombre) await sql`update cuentas_externas set nombre = ${nombre} where proveedor = ${ext.proveedor} and cuenta_id = ${ext.id}`;
    return { resultado: 'listo', usuario: owner.usuario_id };
  }
  if (ext.correo) {
    const [taken] = await sql<{ id: string; foto: string | null; con: boolean }[]>`
      select u.id, u.foto, exists (select 1 from cuentas_externas c where c.usuario_id = u.id and c.proveedor = ${ext.proveedor}) as con
      from usuarios u where u.correo = ${ext.correo}`;
    if (taken) {
      // Con Google o Apple y el correo comprobado por ellos, se entra en la cuenta que ya tiene ese correo y el
      // proveedor queda conectado (puedeUnirPorCorreo). Si esa cuenta ya tiene otro Google, o con Facebook, no se une:
      // quien la tenga debe entrar como siempre y conectar el proveedor desde su perfil.
      if (!puedeUnirPorCorreo(ext) || taken.con) return { resultado: 'correo', usuario: null };
      await sql`
        insert into cuentas_externas (proveedor, cuenta_id, usuario_id, nombre) values (${ext.proveedor}, ${ext.id}, ${taken.id}, ${nombre})
        on conflict (proveedor, cuenta_id) do nothing`;
      if (!taken.foto) await copyPhoto(taken.id);
      return { resultado: 'listo', usuario: taken.id };
    }
  }
  const id = await sql.begin(async (tx) => {
    const [created] = await tx<{ id: string }[]>`
      insert into usuarios (nombre, correo) values (${nombre ?? ext.correo?.split('@')[0]?.slice(0, MAX_NAME) ?? 'Amigo'}, ${ext.correo})
      returning id`;
    await tx`insert into cuentas_externas (proveedor, cuenta_id, usuario_id, nombre) values (${ext.proveedor}, ${ext.id}, ${created.id}, ${nombre})`;
    return created.id;
  });
  await copyPhoto(id);
  return { resultado: 'creada', usuario: id };
}

/**
 * Todo /api/auth (vercel.json lo reescribe a /api/auth?ruta=…):
 * - ir?pase=…: la app abre esta dirección; gasta el pase, ata el viaje a este navegador con una cookie y manda al proveedor.
 * - callback/<proveedor>: la vuelta del proveedor, que resuelve Auth.js (api/_entrar.ts).
 * - listo: la página final; anota el viaje como cancelado si el proveedor volvió con un error.
 */
export async function authRoute(request: Request) {
  const url = new URL(request.url);
  const ruta = (url.searchParams.get('ruta') ?? url.pathname.replace(/^\/api\/auth\/?/, '')).replace(/^\/+|\/+$/g, '');
  url.searchParams.delete('ruta');
  const origin = url.origin;
  const volver = (modo?: string) => (modo === 'conectar' ? '/cuenta' : '/entrar');
  let sql: Sql;
  try {
    sql = await db();
  } catch {
    return paginaVuelta(false, 'No se pudo entrar', 'Vuelve a la app e inténtalo de nuevo.', '/entrar');
  }
  const navegador = cookieOf(request, VIAJE_COOKIE);
  const tripOf = async () =>
    navegador
      ? (
          await sql<{ estado_hash: string; proveedor: Proveedor; modo: string; nativo: boolean; usuario_id: string | null; resultado: string }[]>`
            select estado_hash, proveedor, modo, nativo, usuario_id, resultado from viajes_cuenta
            where navegador_hash = ${hash(navegador)} and creado > now() - make_interval(mins => ${VIAJE_MINUTOS})`
        )[0]
      : undefined;

  if (ruta === 'ir') {
    const pase = url.searchParams.get('pase') ?? '';
    const nuevo = randomBytes(24).toString('base64url');
    const [trip] = pase
      ? await sql<{ proveedor: Proveedor; modo: string; nativo: boolean }[]>`
          update viajes_cuenta set pase_hash = null, navegador_hash = ${hash(nuevo)}
          where pase_hash = ${hash(pase)} and resultado = 'pendiente' and creado > now() - make_interval(mins => ${VIAJE_MINUTOS})
          returning proveedor, modo, nativo`
      : [];
    if (!trip || !proveedoresListos()[trip.proveedor]) {
      return paginaVuelta(false, 'Este enlace ya se usó', 'Vuelve a la app y toca otra vez el botón para entrar.', volver(trip?.modo), trip?.nativo);
    }
    if (dentroDeApp(request.headers.get('user-agent'))) await contarUso(sql, `entrar:${trip.proveedor}:${trip.nativo ? 'app' : 'web'}:dentro-de-app`);
    const res = await authJs(
      new Request(`${origin}/api/auth/signin/${trip.proveedor}`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: request.headers.get('cookie') ?? '' },
        body: new URLSearchParams({ callbackUrl: `${origin}/api/auth/listo` }),
      }),
      async () => `${origin}/api/auth/listo`,
    );
    const headers = new Headers(res.headers);
    // En la app nativa se guarda, junto al viaje, cómo reconocer la vuelta aunque llegue a otro navegador del teléfono.
    const state = trip.nativo ? new URL(res.headers.get('location') ?? '', origin).searchParams.get('state') : null;
    const galletas = galletasDe(res.headers);
    if (state && galletas) {
      await sql`update viajes_cuenta set oauth_hash = ${hash(state)}, galletas = ${galletas} where navegador_hash = ${hash(nuevo)}`;
    }
    headers.append('Set-Cookie', `${VIAJE_COOKIE}=${nuevo}; Path=/api/auth; Max-Age=${VIAJE_MINUTOS * 60}; HttpOnly; Secure; SameSite=None`);
    headers.set('Cache-Control', 'no-store');
    return new Response(res.body, { status: res.status, headers });
  }

  if (ruta === 'listo') {
    const trip = await tripOf();
    const codigo = url.searchParams.get('codigo');
    if (!trip && codigo && /^[\w-]{20,64}$/.test(codigo)) {
      // Vuelta rescatada: la app de este teléfono recibe el código y con él recoge la sesión (proveedorResultado).
      return new Response(null, { status: 302, headers: { Location: `bibliadeestudio://vuelta?codigo=${codigo}`, 'Cache-Control': 'no-store' } });
    }
    if (!trip) {
      // La vuelta llegó sin la galleta del viaje: otro navegador, o una que se perdió por el camino.
      await contarUso(sql, 'entrar:sin-viaje');
      return paginaVuelta(false, 'No se pudo entrar', 'Empieza otra vez desde la app, en este mismo dispositivo.', '/entrar');
    }
    let resultado = trip.resultado;
    if (resultado === 'pendiente') {
      // El proveedor volvió con un error (la persona canceló) o Auth.js no pudo terminar.
      const error = url.searchParams.get('error');
      resultado = !error || error === 'OAuthCallbackError' || error === 'AccessDenied' ? 'cancelado' : 'error';
      await sql`update viajes_cuenta set resultado = ${resultado} where estado_hash = ${trip.estado_hash} and resultado = 'pendiente'`;
      await contarUso(sql, `entrar:${trip.proveedor}:${trip.nativo ? 'app' : 'web'}:${resultado}`);
    }
    // En la app nativa se vuelve con una redirección del servidor: el navegador del teléfono (Chrome Custom Tabs)
    // no deja que una página abra la app por su cuenta sin un toque, y la persona se quedaba en la página final.
    // La app recoge el resultado, o el error, con proveedorResultado.
    if (trip.nativo) return new Response(null, { status: 302, headers: { Location: 'bibliadeestudio://vuelta', 'Cache-Control': 'no-store' } });
    const [ok, titulo, texto] = textoVuelta(trip.proveedor, resultado);
    return paginaVuelta(ok, titulo, texto, volver(trip.modo));
  }

  if (!ruta.startsWith('callback/')) return new Response('No encontrado', { status: 404 });
  url.pathname = `/api/auth/${ruta}`;
  const body = request.method === 'POST' ? await request.text() : undefined;
  const headers = new Headers(request.headers);

  // Rescate: en Android la vuelta del proveedor a veces llega a otro navegador del teléfono, sin las galletas del viaje
  // (pasó con el grupo de Mike desde la app de Play, 2026-12-09). Si es un viaje de la app nativa, se reconoce por el
  // state de OAuth y se le ponen sus galletas, pero no se entra ni se conecta nada aquí: queda «confirmar» y solo lo
  // termina quien tenga el código que esta vuelta entrega a la app por bibliadeestudio://vuelta. Así, un enlace de
  // Google ajeno abierto en otro teléfono no le da a nadie la cuenta de quien lo abrió.
  const oauthState = request.method === 'GET' ? url.searchParams.get('state') : null;
  const rescate =
    !navegador && oauthState
      ? (
          await sql<{ estado_hash: string; proveedor: Proveedor; modo: string; usuario_id: string | null; galletas: string }[]>`
            update viajes_cuenta v set galletas = null from (select estado_hash, galletas from viajes_cuenta where oauth_hash = ${hash(oauthState)}) antes
            where v.estado_hash = antes.estado_hash and v.nativo and v.resultado = 'pendiente' and v.galletas is not null
              and v.creado > now() - make_interval(mins => ${VIAJE_MINUTOS})
            returning v.estado_hash, v.proveedor, v.modo, v.usuario_id, antes.galletas`
        )[0]
      : undefined;
  // Para Quilate (list_logs): en qué navegador llega la vuelta y con qué galletas del viaje, sin nada de la persona.
  if (!navegador || !/zarza-auth\.pkce=/.test(request.headers.get('cookie') ?? '')) {
    console.warn(
      `entrar: vuelta sin galletas · ${ruta} · navegador ${navegadorDe(request.headers.get('user-agent'))} · viaje ${navegador ? 'sí' : 'no'} · ` +
        `galletas ${galletasPresentes(request.headers.get('cookie'))} · state ${oauthState ? 'sí' : 'no'} · rescate ${rescate ? 'sí' : 'no'}`,
    );
  }
  if (rescate) {
    const antes = headers.get('cookie');
    headers.set('cookie', antes ? `${antes}; ${rescate.galletas}` : rescate.galletas);
    await contarUso(sql, `entrar:${rescate.proveedor}:app:rescate`);
  }

  return authJs(new Request(url, { method: request.method, headers, body }), async (ext) => {
    if (rescate) {
      if (rescate.proveedor !== ext.proveedor) return `${origin}/api/auth/listo?error=Viaje`;
      const codigo = randomBytes(24).toString('base64url');
      await sql`
        update viajes_cuenta set resultado = 'confirmar', codigo_hash = ${hash(codigo)}, externo = ${sql.json(ext as never)}
        where estado_hash = ${rescate.estado_hash} and resultado = 'pendiente'`;
      return `${origin}/api/auth/listo?codigo=${codigo}`;
    }
    const trip = await tripOf();
    if (!trip || trip.resultado !== 'pendiente' || trip.proveedor !== ext.proveedor) return `${origin}/api/auth/listo?error=Viaje`;
    const done = await terminarViaje(sql, trip, ext);
    await sql`update viajes_cuenta set resultado = ${done.resultado}, usuario_id = ${done.usuario} where estado_hash = ${trip.estado_hash}`;
    await contarUso(sql, `entrar:${trip.proveedor}:${trip.nativo ? 'app' : 'web'}:${done.resultado}`);
    return `${origin}/api/auth/listo`;
  });
}
