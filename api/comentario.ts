// Función de Vercel: comentarios bíblicos en español.
// Las fuentes en inglés (Tyndale Open Study Notes, Matthew Henry, Calvino…; ver comentarioFuentes.ts) vienen por
// secciones de pipeline/build_comentarios.py (ver _comentarios.ts). Cada parte se traduce con IA la primera vez que
// alguien la abre, se guarda en la base de datos y después otra pasada de la IA la revisa contra el original. Las
// fuentes que ya están en español (con licencia, como la Biblia del Diario Vivir si llega) se sirven sin traducir.
//
// GET  ?fuente=mhc&libro=jhn&capitulo=3&versiculo=16
//      -> { secciones: [{ desde, hasta, partes }], seccion: { desde, hasta, partes, traducidas: [{ parte, texto, estado }] } }
// POST { fuente, libro, capitulo, desde, parte }  traduce esa parte y la envía por partes como NDJSON:
//      {"type":"text","text":"…"} | {"type":"done","estado":"traducido"} | {"type":"error","message":"…"}
//      Si otra persona la está traduciendo en ese momento: 409 { enCurso: true }.
// POST { reporte: { fuente, libro, capitulo, desde, parte, nota } }  avisa de un error en una traducción.
//
// Fichas de personas y lugares (pipeline/fichas.py): el artículo de STEPBible TIPNR viene en inglés y se traduce igual,
// una vez para todos. Van aquí y no en una función aparte porque el plan Hobby de Vercel admite 12 funciones.
// GET  ?ficha=h1732  -> { texto, estado } o { texto: null }
// POST { contexto: { libro, capitulo, versiculo } }  -> { texto, fuente } o { texto: null }: una línea de contexto para
//      la imagen de un versículo («Pablo lo escribe desde la cárcel»), sacada de los comentarios y guardada para todos.
// POST { ficha: 'h1732' }  traduce el artículo y lo envía por partes como NDJSON, igual que un comentario.
//
// Plantas, animales y objetos de la Biblia (Flora, Fauna and Realia de UBS, CC BY-SA 4.0; pipeline/build_fuentes_abiertas.py):
// GET  ?objeto=flora-5.2.4  -> { texto, estado } o { texto: null };  POST { objeto }  lo traduce como una ficha.
//
// «Del diccionario bíblico» en el buscador (src/lib/diccionario.ts): una palabra se explica en español desde Easton,
// Smith y Nave (api/_diccionario.ts), con IA la primera vez, y queda guardada para todos.
// POST { diccionario: 'getsemani' }  -> { explicacion: Explicacion } o { explicacion: null } si no hay fuentes.
// Clásicos de apologética (src/lib/apologetica.ts, área «apologetica» de api/_teologia.ts):
// GET  ?apologetica=morison&seccion=12 (número de la parte dentro de la obra)  -> { texto, estado } o { texto: null };  POST { apologetica: { obra, seccion } }
//      traduce esa parte una vez para todos, como una ficha.
//
// La sección exacta que la IA citó como fuente (teología, historia, ISBE, Easton, Smith, Torrey; api/_lectura.ts), en /lectura:
// GET  ?lectura=hodge&clave=120  -> { corto, autor, año, tradicion, enlace, partes: n, traducidas: [texto|null], anterior, siguiente }
// POST { lectura: { obra, clave, parte } }  traduce esa parte una vez para todos, como una ficha.
//
// Sermones clásicos de dominio público (Spurgeon, Maclaren, Wesley, M'Cheyne, Ryle, puritanos y reformadores; pipeline/build_sermones.py, _sermones.ts):
// GET  ?sermon=spurgeon-547  -> { partes: n, originales: [texto en inglés por parte], cabecera, traducidas: [...] }
// POST { sermon, parte }      traduce esa parte por partes (NDJSON), igual que un comentario, y queda para todos.
// POST { titulos: [ids] }     -> { titulos: { id: 'título en español' } }; los que faltan se traducen juntos y se guardan.

import Anthropic from '@anthropic-ai/sdk';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import postgres from 'postgres';

import { Section, sections } from './_comentarios';
import {
  RESUMEN_SERMON,
  REVISAR_SERMON,
  SERMON_ID,
  SermonInfo,
  TITULOS,
  TRADUCIR_SERMON,
  indice,
  partes as partesSermon,
  quien,
  sermonEs,
  sermonTexto,
} from './_sermones';
import { entrada, etiqueta, tema } from './_diccionario';
import { leerSeccion, traducidaDeAntemano } from './_teologia';
import { leerLectura } from './_lectura';
import { conClaude } from './_quilate';
import { modeloPara, usuarioDe } from './_cuenta';
import { aplicarCorrecciones, FORMATO_CORRECCIONES, leerCorrecciones } from './_correcciones';
import { waitUntil } from './_seguir';
import { ACTIVAS, Fuente } from '../src/lib/comentarioFuentes';
import { type Explicacion, palabraPorId } from '../src/lib/diccionario';
import { SIN_BUFFER } from './_porPartes';
import { migrar } from './_esquema';

const MODEL = process.env.COMENTARIO_MODEL ?? 'claude-sonnet-5-5';
const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), 'dist', 'data');
const DB_URL = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
// Tope de partes nuevas traducidas al día entre todos (lo ya traducido no cuenta): protege la cuenta de la IA.
const PER_DAY = Number(process.env.COMENTARIO_PARTES_DIA ?? 400);
// Si una traducción lleva más de esto «en curso», se da por perdida y otra petición puede tomarla.
const LOCK_MINUTES = 4;
const MAX_NOTE = 500;
// Tope de fichas nuevas traducidas al día entre todos.
const FICHAS_PER_DAY = Number(process.env.FICHAS_DIA ?? 300);
const FICHA_ID = /^[gh]\d{4}[a-z]?$/;
const OBJETO_ID = /^(flora|fauna|realia)-\d+(\.\d+){0,4}$/;
// Clásicos de apologética (src/lib/apologetica.ts): obra y número de sección del índice de /teologia.
const APOLOGETICA_ID = /^[a-z][a-z-]{1,30}$/;

const SCHEMA = `
create table if not exists comentarios_es (
  fuente text not null,
  libro text not null,
  capitulo int not null,
  desde int not null,
  parte int not null,
  texto text,
  estado text not null default 'en_curso',
  modelo text,
  creado timestamptz not null default now(),
  revisado timestamptz,
  primary key (fuente, libro, capitulo, desde, parte)
);
create table if not exists comentarios_uso (
  dia date primary key,
  n int not null default 0
);
create table if not exists fichas_es (
  id text primary key,
  texto text,
  estado text not null default 'en_curso',
  modelo text,
  creado timestamptz not null default now()
);
create table if not exists fichas_uso (
  dia date primary key,
  n int not null default 0
);
create table if not exists contexto_es (
  libro text not null,
  capitulo int not null,
  versiculo int not null,
  texto text not null,
  fuente text not null,
  creado timestamptz not null default now(),
  primary key (libro, capitulo, versiculo)
);
create table if not exists contexto_uso (
  dia date primary key,
  n int not null default 0
);
create table if not exists diccionario_es (
  id text primary key,
  datos jsonb not null,
  modelo text,
  creado timestamptz not null default now()
);
create table if not exists diccionario_uso (
  dia date primary key,
  n int not null default 0
);
create table if not exists sermones_uso (
  dia date primary key,
  n int not null default 0
);
create table if not exists sermones_resumen (
  id text primary key,
  resumen text not null,
  bosquejo jsonb not null,
  creado timestamptz not null default now()
);
create table if not exists sermones_titulos (
  id text primary key,
  es text not null,
  creado timestamptz not null default now()
);
create table if not exists comentarios_reportes (
  id bigserial primary key,
  fuente text not null,
  libro text not null,
  capitulo int not null,
  desde int not null,
  parte int not null,
  nota text not null,
  creado timestamptz not null default now()
);
`;

const TRANSLATE = `Traduces al español comentarios bíblicos clásicos de dominio público para una app bíblica gratuita.

Reglas:
- Traduce con fidelidad todo el texto: no resumas, no omitas, no añadas explicaciones ni opiniones tuyas, no suavices ni cambies lo que el autor afirma.
- Usa un español claro y actual, neutro para Latinoamérica y España. Moderniza el inglés antiguo, pero conserva el tono pastoral del autor.
- Mantén la estructura: los mismos párrafos, la numeración del autor (I., II., 1., (1.), [1.]), las **negritas** y las *cursivas*.
- Las marcas de referencia como ⟦jhn.3.16⟧ o ⟦rom.8.1-rom.8.4⟧ van exactamente iguales, sin traducirlas ni moverlas de su frase. La app las muestra como «Juan 3:16».
- Cuando el autor cite un versículo del pasaje, usa las palabras de la Reina-Valera 1909 que se te dan. Para otras citas bíblicas, traduce la cita con naturalidad.
- Usa los términos de la tradición cristiana histórica en español: gracia, cruz, expiación, justificación, santificación, arrepentimiento, Espíritu Santo, el Señor.
- En las notas de JFB, el encabezado de cada nota («**3. Except, &c.—**») se traduce como «**3. Si no…—**» siguiendo la RV1909.
- Responde solo con la traducción, sin comentarios antes ni después.`;

const REVIEW = `Revisas traducciones al español de comentarios bíblicos clásicos (dominio público) para una app bíblica gratuita.

Compara la traducción con el original en inglés y corrígela:
- Nada omitido, añadido ni resumido; el sentido teológico del autor intacto.
- Términos de la tradición cristiana histórica bien traducidos; citas del pasaje con las palabras de la Reina-Valera 1909 que se te dan.
- Las marcas ⟦…⟧ idénticas al original; la numeración, las negritas y las cursivas en su sitio.
- Español natural y correcto (ortografía, concordancia, falsos amigos).

${FORMATO_CORRECCIONES}`;

const TRANSLATE_FICHA = `Traduces al español las fichas de personas y lugares de la Biblia de STEPBible (Tyndale House) para una app bíblica gratuita.

Reglas:
- Traduce con fidelidad todo el texto: no resumas, no omitas, no añadas datos ni opiniones tuyas.
- Usa un español claro y actual, neutro para Latinoamérica y España.
- Escribe los nombres como la Reina-Valera 1909: usa los del glosario que se te da (Jesse → Isaí). Para los demás nombres bíblicos, la forma habitual en las Biblias españolas.
- Las marcas de referencia como ⟦jhn.3.16⟧ o ⟦rom.8.1-rom.8.4⟧ van exactamente iguales, sin traducirlas ni moverlas de su frase. Las citas sin marca («Génesis 35:19; 48:7») se traducen con los nombres de los libros en español.
- Usa los términos de la tradición cristiana histórica en español: gracia, cruz, expiación, justificación, arrepentimiento, Espíritu Santo, el Señor.
- Mantén los mismos párrafos, separados por una línea en blanco.
- Responde solo con la traducción, sin comentarios antes ni después.`;

const TRANSLATE_OBJETO = `Traduces al español los manuales de plantas, animales y objetos de la Biblia de las Sociedades Bíblicas Unidas (Flora, Fauna and Realia Handbooks, licencia CC BY-SA 4.0) para una app bíblica gratuita.

Reglas:
- La primera línea es «# » y el nombre en español de la planta, el animal o el objeto, como lo llama la Reina-Valera 1909 si aparece así (Marjoram → Hisopo).
- Los manuales se escribieron para traductores. Tradúcelo para lectores de la Biblia: conserva con fidelidad todo lo que explica qué era, cómo era, cómo se usaba y qué significa en los pasajes; deja fuera solo los consejos a los traductores sobre cómo verterlo en otras lenguas y las listas de cómo lo traducen otras versiones inglesas o francesas.
- No resumas lo demás, no añadas datos ni opiniones tuyas.
- Usa un español claro y actual, neutro para Latinoamérica y España, y los nombres de la Reina-Valera 1909.
- Las marcas de referencia como ⟦jhn.19.29⟧ van exactamente iguales. Los títulos «## …» se traducen y quedan como títulos; las *cursivas* y **negritas** en su sitio.
- Mantén los párrafos separados por una línea en blanco. Responde solo con la traducción.`;

const TRANSLATE_APOLOGETICA = `Traduces al español clásicos de dominio público que defienden la fe cristiana (Paley, Greenleaf, Morison, Machen, The Fundamentals) para una app bíblica gratuita. Se leen por partes: te llega una parte de un capítulo.

Reglas:
- Traduce con fidelidad todo el texto: no resumas, no omitas, no añadas explicaciones ni opiniones tuyas, no suavices ni cambies lo que el autor afirma ni sus argumentos.
- Usa un español claro y actual, neutro para Latinoamérica y España. Moderniza el inglés antiguo, pero conserva la voz del autor: el razonamiento paso a paso de Paley, el tono de jurista de Greenleaf, el de periodista de Morison.
- El texto viene de libros escaneados: si una palabra quedó mal leída o partida, tradúcela por la que el sentido pide, sin avisar. Deja fuera números de página, encabezados de página repetidos y llamadas de notas sueltas.
- Un párrafo de la traducción por cada párrafo del original, separados por una línea en blanco. Si el original trae una lista numerada o títulos internos, consérvalos (los títulos con «## »).
- Las citas bíblicas, con las palabras de la Reina-Valera 1909 cuando las conozcas con seguridad; si no, tradúcelas con naturalidad. Los libros de la Biblia con su nombre en español y la referencia como «Juan 20:27».
- Usa los términos de la tradición cristiana histórica en español: gracia, cruz, expiación, resurrección, Espíritu Santo, el Señor, los apóstoles.
- Los nombres de personas y lugares antiguos como en español (Pilato, Caifás, José de Arimatea, Tácito, Josefo); los de autores modernos, como están.
- Responde solo con la traducción, sin comentarios antes ni después.`;

const TRANSLATE_LECTURA = `Traduces al español obras cristianas de dominio público (teologías sistemáticas, padres de la Iglesia, credos y concilios, historia de la Iglesia, Edersheim, Josefo, diccionarios y enciclopedias bíblicas como la ISBE, Easton y Smith, el índice de temas de Torrey) para una app bíblica gratuita. Alguien tocó esta fuente en una respuesta y quiere leer lo que dice la obra.

Reglas:
- Traduce con fidelidad todo el texto: no resumas, no omitas, no añadas explicaciones ni opiniones tuyas, no cambies lo que el autor afirma.
- Usa un español claro y actual, neutro para Latinoamérica y España. Moderniza el inglés antiguo, pero conserva la voz y el razonamiento del autor.
- El texto viene de libros escaneados o de módulos antiguos: si una palabra quedó mal leída o partida, tradúcela por la que el sentido pide, sin avisar. Deja fuera números de página, encabezados repetidos y llamadas de notas sueltas.
- Un párrafo de la traducción por cada párrafo del original, separados por una línea en blanco. Conserva listas, esquemas y títulos internos (los títulos con «## »). En un índice de temas, cada aspecto en su línea con sus pasajes.
- Las citas bíblicas con el nombre del libro en español y la referencia como «Juan 20:27» (también las abreviadas del inglés, como «Joh 10:7» o «1Co 13:4»); el texto citado, con las palabras de la Reina-Valera 1909 cuando las conozcas con seguridad.
- Las palabras en griego, hebreo o latín, como vienen, con su sentido en español la primera vez si el autor lo da.
- Usa los términos de la tradición cristiana histórica en español: gracia, justificación, expiación, Trinidad, Espíritu Santo, los apóstoles.
- Los nombres de personas y lugares antiguos como en español (Pilato, Caifás, Agustín, Atanasio, Josefo); los de autores modernos, como están.
- Responde solo con la traducción, sin comentarios antes ni después.`;

const CONTEXTO = `Escribes una línea de contexto para la imagen de un versículo que alguien va a compartir en sus redes, en una app bíblica gratuita.

Reglas:
- Una sola frase en español, de 90 caracteres como mucho, sin comillas y sin punto final.
- Solo el contexto histórico o literario del versículo: quién habla o escribe, a quién, dónde o en qué situación. Por ejemplo: «Pablo lo escribe desde la cárcel a la iglesia de Filipos».
- Sácalo de las notas del comentario que se te dan. No inventes datos ni fechas que no estén ahí.
- No apliques el versículo, no prediques, no expliques su significado teológico, no opines.
- Escribe los nombres como la Reina-Valera 1909.
- Responde solo con la frase.`;

const DICCIONARIO = `Explicas palabras de la Biblia para el buscador de una app bíblica gratuita, a partir de dos diccionarios bíblicos del siglo XIX (Easton, Smith) y un índice por temas (Nave), de dominio público y en inglés.

Reglas:
- Escribe en español claro y cálido, para alguien que no ha estudiado teología: frases cortas, sin tecnicismos o explicándolos.
- Usa solo lo que dicen las fuentes y los pasajes que se te dan. No inventes datos, fechas ni lugares. Lo que las fuentes dan de arqueología o geografía de su época, dilo con prudencia («según la tradición», «probablemente»).
- Explica desde la lectura evangélica del texto bíblico. Si las fuentes mencionan tradiciones o prácticas católicas u ortodoxas, déjalas fuera.
- No nombres a los autores de las fuentes en el texto: la app las acredita aparte.
- Escribe los nombres como la Reina-Valera 1909 (Getsemaní, Gólgota, Melquisedec).
- No prediques ni apliques: explica qué es y qué dice la Biblia de ello.
- En los pasajes, usa solo citas de la lista que se te da, con su código tal cual («luk.22.39»), y pon a cada grupo un título corto en español.`;

const DICCIONARIO_TOOL: Anthropic.Tool = {
  name: 'explicar',
  description: 'La explicación de la palabra para la tarjeta del buscador. Responde siempre llamando a esta herramienta, sin texto aparte.',
  strict: true,
  input_schema: {
    type: 'object',
    properties: {
      breve: { type: 'string', description: 'Dos o tres frases sencillas: qué es y por qué importa en la Biblia. Hasta 320 caracteres.' },
      mas: { type: 'array', items: { type: 'string' }, description: 'De dos a cuatro párrafos cortos (hasta 450 caracteres cada uno) con lo más útil de las fuentes.' },
      pasajes: {
        type: 'array',
        description: 'De dos a cuatro grupos de pasajes clave, el más importante primero.',
        items: {
          type: 'object',
          properties: {
            tema: { type: 'string', description: 'Título corto en español: «Jesús ora antes de la cruz».' },
            refs: { type: 'array', items: { type: 'string' }, description: 'De una a tres citas de la lista, con su código.' },
          },
          required: ['tema', 'refs'],
          additionalProperties: false,
        },
      },
    },
    required: ['breve', 'mas', 'pasajes'],
    additionalProperties: false,
  },
};
const DICCIONARIO_DIA = Number(process.env.DICCIONARIO_DIA ?? 150);
// Tope de partes de sermón nuevas al día (un sermón de Spurgeon tiene unas 7) y de títulos nuevos por petición.
const SERMONES_PER_DAY = Number(process.env.SERMONES_PARTES_DIA ?? 150);
const TITULOS_POR_PETICION = 60;

// Fuentes para la línea de contexto, en orden: notas modernas primero, después los clásicos.
const FUENTES_CONTEXTO = ['tosn', 'jfb', 'mhc'];
const CONTEXTO_DIA = Number(process.env.CONTEXTO_DIA ?? 300);
const MAX_CONTEXTO = 110;

type Book = { id: string; name: string; chapters: number };
type Verse = [number, string];
type Sql = ReturnType<typeof postgres>;
// Un sermón se guarda en comentarios_es como fuente «sermon», libro = id del sermón, capítulo 0 y sección 0.
type Key = { fuente: Fuente; libro: Book; capitulo: number; seccion: Section; parte: number; sermon?: SermonInfo };

// Sin cuenta, cada dispositivo (por su IP, guardada solo como hash) puede pedir pocas traducciones o explicaciones
// nuevas al día; lo ya traducido se lee sin límite. Con cuenta solo cuentan los topes de toda la app (Mike, 2026-12-10).
const SIN_CUENTA_DIA = Number(process.env.TRADUCIR_SIN_CUENTA_DIA ?? 5);
const SIN_CUENTA_MENSAJE =
  `Sin cuenta se pueden traducir ${SIN_CUENTA_DIA} textos nuevos al día. Entra o crea tu cuenta gratis para seguir; ` +
  'lo que ya está traducido se sigue leyendo sin límite.';
let sinCuentaLista: Promise<unknown> | null = null;

/** Cuenta una traducción nueva pedida sin cuenta; lanza un 429 amable si este dispositivo ya llegó al tope de hoy. */
export async function gastarSinCuenta(sql: Sql, request: Request) {
  if (!(SIN_CUENTA_DIA > 0)) return;
  if (await usuarioDe(request).catch(() => null)) return;
  const ip = request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (!ip) return;
  const quien = createHash('sha256').update(`zarza-sin-cuenta:${ip}`).digest('hex').slice(0, 32);
  sinCuentaLista ??= sql
    .unsafe(
      `create table if not exists traducir_sin_cuenta (quien text not null, dia date not null, n int not null default 0, primary key (quien, dia));
       delete from traducir_sin_cuenta where dia < current_date - 2;`,
    )
    .catch((err) => {
      sinCuentaLista = null;
      throw err;
    });
  await sinCuentaLista;
  const [{ n }] = await sql<{ n: number }[]>`
    insert into traducir_sin_cuenta (quien, dia, n) values (${quien}, current_date, 1)
    on conflict (quien, dia) do update set n = traducir_sin_cuenta.n + 1 returning n`;
  if (n <= SIN_CUENTA_DIA) return;
  await sql`update traducir_sin_cuenta set n = n - 1 where quien = ${quien} and dia = current_date`;
  throw new Fail(SIN_CUENTA_MENSAJE, 429);
}

class Fail extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const client = new Anthropic();
let sql: Sql | null = null;
let ready: Promise<unknown> | null = null;
let booksCache: Promise<Book[]> | null = null;

async function db() {
  if (!DB_URL) throw new Fail('Falta conectar la base de datos en el servidor.', 503);
  sql ??= postgres(DB_URL, { max: 3, idle_timeout: 20, onnotice: () => {} });
  ready ??= migrar(sql, SCHEMA).catch((err) => {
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

/** Valida fuente, libro y capítulo, y devuelve las secciones del capítulo. */
async function chapter(request: Request, q: { fuente?: unknown; libro?: unknown; capitulo?: unknown }) {
  const fuente = ACTIVAS.find((f) => f.id === q.fuente && f.tipo !== 'enlace');
  const libro = (await books()).find((b) => b.id === q.libro);
  const capitulo = Number(q.capitulo);
  if (!fuente || !libro || !Number.isInteger(capitulo) || capitulo < 1 || capitulo > libro.chapters) {
    throw new Fail('Comentario no válido');
  }
  return { fuente, libro, capitulo, secciones: await sections(request, fuente, libro.id, capitulo) };
}

async function key(request: Request, body: Record<string, unknown>): Promise<Key> {
  const { fuente, libro, capitulo, secciones } = await chapter(request, body);
  const seccion = secciones.find((s) => s.desde === body.desde);
  const parte = Number(body.parte);
  if (!seccion || !Number.isInteger(parte) || parte < 0 || parte >= seccion.partes.length) {
    throw new Fail('Parte del comentario no válida');
  }
  return { fuente, libro, capitulo, seccion, parte };
}

function source(k: Key) {
  const text = k.seccion.partes[k.parte];
  // El título de la sección va con la primera parte, como encabezado.
  return k.parte === 0 && k.seccion.titulo ? `## ${k.seccion.titulo}\n\n${text}` : text;
}

/** El pasaje en la RV1909, para que las citas del autor usen esas palabras. */
async function passage(k: Key) {
  const verses = JSON.parse(
    await readFile(path.join(DATA_DIR, 'text', 'rv1909', k.libro.id, `${k.capitulo}.json`), 'utf8'),
  ) as Verse[];
  const from = Math.max(1, k.seccion.desde);
  const to = k.seccion.desde === 0 ? verses.length : k.seccion.hasta;
  return verses
    .filter(([n]) => n >= from && n <= to)
    .map(([n, t]) => `${n} ${t}`)
    .join('\n');
}

function context(k: Key, rv: string) {
  const ref = `${k.libro.name} ${k.capitulo}${k.seccion.desde ? `:${k.seccion.desde}-${k.seccion.hasta}` : ''}`;
  return `Comentario: ${k.fuente.obra}, de ${k.fuente.autor}. Pasaje: ${ref}.\n\nReina-Valera 1909:\n${rv}`;
}

const marks = (s: string) => (s.match(/⟦[^⟧]*⟧/g) ?? []).sort().join(' ');

async function getHandler(request: Request) {
  const q = Object.fromEntries(new URL(request.url).searchParams);
  if (q.ficha) return getFicha(q.ficha);
  if (q.sermon) return getSermon(request, q.sermon);
  if (q.objeto) return getObjeto(q.objeto);
  if (q.apologetica) return getApologetica(request, q.apologetica, q.seccion);
  if (q.lectura) return getLectura(request, q.lectura, q.clave);
  const { fuente, libro, capitulo, secciones } = await chapter(request, q);
  const verse = Number(q.versiculo ?? 0);
  const seccion =
    secciones.find((s) => s.desde <= verse && verse <= s.hasta && (verse > 0 || s.desde === 0)) ??
    secciones.find((s) => s.desde > verse) ??
    null;
  let traducidas: { parte: number; texto: string; estado: string }[] = [];
  if (seccion) {
    if (fuente.idioma === 'es') {
      traducidas = seccion.partes.map((texto, parte) => ({ parte, texto, estado: 'original' }));
    } else {
      const sql = await db();
      traducidas = await sql<{ parte: number; texto: string; estado: string }[]>`
        select parte, texto, estado from comentarios_es
        where fuente = ${fuente.id} and libro = ${libro.id} and capitulo = ${capitulo} and desde = ${seccion.desde}
          and texto is not null
        order by parte`;
      // Lo traducido de antemano (pipeline/traducciones_comentarios.py) completa lo que no está en la base.
      const pre = seccion.es ?? [];
      for (const [parte, texto] of pre.entries()) {
        if (texto && !traducidas.some((t) => t.parte === parte)) traducidas.push({ parte, texto, estado: 'revisado' });
      }
      traducidas.sort((a, b) => a.parte - b.parte);
    }
  }
  return Response.json(
    {
      secciones: secciones.map((s) => ({ desde: s.desde, hasta: s.hasta, partes: s.partes.length })),
      seccion: seccion && { desde: seccion.desde, hasta: seccion.hasta, partes: seccion.partes.length, traducidas },
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

/** Reserva la parte para traducirla. Devuelve false si otra petición la está traduciendo. */
async function claim(sql: Sql, k: Key, request: Request) {
  const where = sql`fuente = ${k.fuente.id} and libro = ${k.libro.id} and capitulo = ${k.capitulo}
    and desde = ${k.seccion.desde} and parte = ${k.parte}`;
  const [done] = await sql`select texto, estado from comentarios_es where ${where} and texto is not null`;
  if (done) return done as { texto: string; estado: string };
  if (k.sermon) {
    const [usage] = await sql`select n from sermones_uso where dia = current_date`;
    if (usage && usage.n >= SERMONES_PER_DAY) {
      throw new Fail('Hoy ya se tradujeron muchos sermones nuevos. Vuelve mañana o lee uno de los que ya están en español.', 429);
    }
  } else {
    const [usage] = await sql`select n from comentarios_uso where dia = current_date`;
    if (usage && usage.n >= PER_DAY) {
      throw new Fail('Hoy ya se tradujeron muchos comentarios nuevos. Vuelve mañana o lee este pasaje en Enduring Word.', 429);
    }
  }
  await gastarSinCuenta(sql, request);
  const inserted = await sql`
    insert into comentarios_es (fuente, libro, capitulo, desde, parte)
    values (${k.fuente.id}, ${k.libro.id}, ${k.capitulo}, ${k.seccion.desde}, ${k.parte})
    on conflict do nothing returning 1`;
  if (inserted.length) return null;
  const stale = await sql`
    update comentarios_es set creado = now()
    where ${where} and texto is null and creado < now() - make_interval(mins => ${LOCK_MINUTES}) returning 1`;
  if (stale.length) return null;
  return false;
}

async function release(sql: Sql, k: Key) {
  await sql`delete from comentarios_es where fuente = ${k.fuente.id} and libro = ${k.libro.id}
    and capitulo = ${k.capitulo} and desde = ${k.seccion.desde} and parte = ${k.parte} and texto is null`;
}

/** Segunda pasada: otra IA compara con el original y corrige. Se ejecuta después de responder. */
async function review(sql: Sql, k: Key, original: string, draft: string, ctx: string, revisor: string) {
  try {
    const res = await conClaude('Revisar traducción del comentario', { fn: 'comentario', model: revisor, input: draft }, () =>
      client.messages.create({
        model: revisor,
        max_tokens: 16000,
        system: k.sermon ? REVISAR_SERMON : REVIEW,
        messages: [
          {
            role: 'user',
            content: `${ctx}\n\n<original>\n${original}\n</original>\n\n<traduccion>\n${draft}\n</traduccion>`,
          },
        ],
      }),
    );
    const out = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('').trim();
    if (res.stop_reason !== 'end_turn' || !out) return;
    // Solo los fragmentos que cambian (api/_correcciones.ts), no la traducción entera otra vez.
    const correcciones = leerCorrecciones(out);
    if (!correcciones) {
      console.error('comentario: revisión sin el formato de correcciones', out.slice(0, 200));
      return;
    }
    const { texto } = aplicarCorrecciones(draft, correcciones);
    // Si la revisión pierde referencias o recorta el texto, se queda la primera traducción.
    if (marks(texto) !== marks(original) || texto.length < draft.length * 0.8) return;
    await sql`update comentarios_es set texto = ${texto}, estado = 'revisado', revisado = now()
      where fuente = ${k.fuente.id} and libro = ${k.libro.id} and capitulo = ${k.capitulo}
        and desde = ${k.seccion.desde} and parte = ${k.parte} and estado = 'traducido'`;
  } catch (err) {
    console.error('comentario: revisión', err);
  }
}

async function translate(request: Request, body: Record<string, unknown>) {
  const sermon = body.sermon !== undefined ? await sermonKey(request, body) : null;
  const k = sermon?.k ?? (await key(request, body));
  if (k.fuente.idioma === 'es') throw new Fail('Este comentario ya está en español');
  // Traducida de antemano: se envía sin llamar a la IA.
  const pre = k.seccion.es?.[k.parte];
  if (pre) {
    const lines = [{ type: 'text', text: pre }, { type: 'done', estado: 'revisado' }];
    return new Response(lines.map((l) => JSON.stringify(l) + '\n').join(''), {
      headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', ...SIN_BUFFER },
    });
  }
  const sql = await db();
  const claimed = await claim(sql, k, request);
  if (claimed === false) return Response.json({ enCurso: true }, { status: 409 });

  const encoder = new TextEncoder();
  // La segunda pasada usa el modelo de quien la pidió (api/_sembrar.ts → modeloDe).
  const revisor = claimed ? '' : await modeloPara(request);
  if (claimed) {
    // Ya estaba traducida: se envía de una vez.
    const lines = [{ type: 'text', text: claimed.texto }, { type: 'done', estado: claimed.estado }];
    return new Response(lines.map((l) => JSON.stringify(l) + '\n').join(''), {
      headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', ...SIN_BUFFER },
    });
  }

  const original = sermon ? sermon.original : source(k);
  const ctx = sermon ? sermon.ctx : context(k, await passage(k));
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: object) => controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'));
      let saved = false;
      try {
        let texto = '';
        const final = await conClaude('Traducir comentario', { fn: 'comentario', model: MODEL, input: original }, async () => {
          const response = client.messages.stream({
            model: MODEL,
            max_tokens: 16000,
            system: k.sermon ? TRADUCIR_SERMON : TRANSLATE,
            messages: [{ role: 'user', content: `${ctx}\n\nTraduce:\n\n${original}` }],
          });
          for await (const event of response) {
            if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
              texto += event.delta.text;
              send({ type: 'text', text: event.delta.text });
            }
          }
          return response.finalMessage();
        });
        texto = texto.trim();
        if (final.stop_reason !== 'end_turn' || !texto) throw new Error(`traducción incompleta: ${final.stop_reason}`);
        await sql`update comentarios_es set texto = ${texto}, estado = 'traducido', modelo = ${MODEL}, creado = now()
          where fuente = ${k.fuente.id} and libro = ${k.libro.id} and capitulo = ${k.capitulo}
            and desde = ${k.seccion.desde} and parte = ${k.parte}`;
        if (k.sermon) {
          await sql`insert into sermones_uso (dia, n) values (current_date, 1)
            on conflict (dia) do update set n = sermones_uso.n + 1`;
        } else {
          await sql`insert into comentarios_uso (dia, n) values (current_date, 1)
            on conflict (dia) do update set n = comentarios_uso.n + 1`;
        }
        saved = true;
        send({ type: 'done', estado: 'traducido' });
        waitUntil(review(sql, k, original, texto, ctx, revisor));
      } catch (err) {
        console.error('comentario', err);
        const message =
          err instanceof Anthropic.RateLimitError
            ? 'Hay muchas consultas ahora mismo. Inténtalo en un momento.'
            : err instanceof Anthropic.AuthenticationError
              ? 'Falta configurar la clave de la IA en el servidor.'
              : k.sermon
                ? 'No se pudo traducir el sermón. Inténtalo de nuevo.'
                : 'No se pudo traducir el comentario. Inténtalo de nuevo.';
        send({ type: 'error', message });
      } finally {
        if (!saved) await release(sql, k).catch(() => {});
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', ...SIN_BUFFER },
  });
}

// ------------------------------------------------------------------------------------------- Sermones clásicos

async function sermonDe(request: Request, id: unknown) {
  if (typeof id !== 'string' || !SERMON_ID.test(id)) throw new Fail('Sermón no válido');
  const info = (await indice(request)).get(id);
  const texto = info && (await sermonTexto(request, id));
  if (!info || !texto) throw new Fail('Sermón no encontrado', 404);
  return { info, texto, partes: partesSermon(texto) };
}

/** La clave para traducir una parte de un sermón con las mismas funciones que un comentario. */
async function sermonKey(request: Request, body: Record<string, unknown>) {
  const { info, partes } = await sermonDe(request, body.sermon);
  const parte = Number(body.parte);
  if (!Number.isInteger(parte) || parte < 0 || parte >= partes.length) throw new Fail('Parte del sermón no válida');
  const libro = (await books()).find((b) => b.id === info.libro);
  if (!libro) throw new Fail('Sermón no válido');
  const fuente = { id: 'sermon', obra: info.titulo, autor: quien(info.autor), idioma: 'en' } as unknown as Fuente;
  const k: Key = {
    fuente,
    libro: { ...libro, id: info.id },
    capitulo: 0,
    seccion: { desde: 0, hasta: 0, titulo: '', partes, es: await sermonEs(request, info.id, partes.length) },
    parte,
    sermon: info,
  };
  // El texto del sermón en la RV1909, para que las citas usen esas palabras.
  const verses = JSON.parse(
    await readFile(path.join(DATA_DIR, 'text', 'rv1909', info.libro, `${info.cap}.json`), 'utf8').catch(() => '[]'),
  ) as Verse[];
  const hasta = info.cap2 === info.cap && info.v2 ? info.v2 : info.v || verses.length;
  const rv = verses
    .filter(([n]) => n >= (info.v || 1) && n <= hasta)
    .map(([n, t]) => `${n} ${t}`)
    .join('\n');
  const ref = `${libro.name} ${info.cap}${info.v ? `:${info.v}${hasta > info.v ? `-${hasta}` : ''}` : ''}`;
  const ctx = `Sermón «${info.titulo}», de ${quien(info.autor)}${info.fecha ? ` (${info.fecha.slice(0, 4)})` : ''}. Parte ${parte + 1} de ${partes.length}. Texto del sermón: ${ref}.\n\nReina-Valera 1909:\n${rv}`;
  return { k, original: partes[parte], ctx };
}

async function getSermon(request: Request, id: string) {
  const { info, texto, partes } = await sermonDe(request, id);
  const sql = await db();
  const traducidas = await sql<{ parte: number; texto: string; estado: string }[]>`
    select parte, texto, estado from comentarios_es
    where fuente = 'sermon' and libro = ${info.id} and capitulo = 0 and desde = 0 and texto is not null
    order by parte`;
  // Lo traducido de antemano (pipeline/traducciones_sermones.py) va primero; la base completa lo que falte.
  for (const [parte, texto] of (await sermonEs(request, info.id, partes.length)).entries()) {
    if (!texto) continue;
    const i = traducidas.findIndex((t) => t.parte === parte);
    if (i >= 0) traducidas[i] = { parte, texto, estado: 'revisado' };
    else traducidas.push({ parte, texto, estado: 'revisado' });
  }
  traducidas.sort((a, b) => a.parte - b.parte);
  const [titulo] = await sql<{ es: string }[]>`select es from sermones_titulos where id = ${info.id}`;
  return Response.json(
    { ...info, es: titulo?.es ?? info.es, cabecera: texto.cabecera, partes: partes.length, originales: partes, traducidas },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

/** Los títulos en español de varios sermones; los que faltan se traducen juntos, una vez para todos. */
async function titulosSermones(request: Request, ids: unknown) {
  if (!Array.isArray(ids) || ids.length > 400 || ids.some((i) => typeof i !== 'string' || !SERMON_ID.test(i))) {
    throw new Fail('Lista de sermones no válida');
  }
  const todos = await indice(request);
  const pedidos = [...new Set(ids as string[])].filter((i) => todos.has(i));
  const sql = await db();
  const hechos = pedidos.length
    ? await sql<{ id: string; es: string }[]>`select id, es from sermones_titulos where id in ${sql(pedidos)}`
    : [];
  const titulos: Record<string, string> = Object.fromEntries(hechos.map((t) => [t.id, t.es]));
  // Los que ya trae el índice (traducidos al generar) no se piden a la IA.
  for (const i of pedidos) if (!titulos[i] && todos.get(i)!.es) titulos[i] = todos.get(i)!.es;
  const faltan = pedidos.filter((i) => !titulos[i]).slice(0, TITULOS_POR_PETICION);
  if (faltan.length) {
    try {
      const lista = Object.fromEntries(faltan.map((i) => [i, todos.get(i)!.titulo]));
      const res = await conClaude('Traducir títulos de sermones', { fn: 'comentario', model: MODEL, input: JSON.stringify(lista) }, () =>
        client.messages.create({
          model: MODEL,
          max_tokens: 8000,
          system: TITULOS,
          messages: [{ role: 'user', content: JSON.stringify(lista, null, 1) }],
        }),
      );
      const out = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
      const json = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)) as Record<string, unknown>;
      const nuevos = faltan
        .map((i) => ({ id: i, es: typeof json[i] === 'string' ? (json[i] as string).trim().slice(0, 200) : '' }))
        .filter((t) => t.es);
      if (nuevos.length) {
        await sql`insert into sermones_titulos ${sql(nuevos, 'id', 'es')} on conflict (id) do nothing`;
        for (const t of nuevos) titulos[t.id] = t.es;
      }
    } catch (err) {
      // Sin títulos nuevos la lista se ve en inglés; no es motivo para fallar.
      console.error('sermones: títulos', err);
    }
  }
  return Response.json({ titulos }, { headers: { 'Cache-Control': 'no-store' } });
}

type Bosquejo = { punto: string; detalle: string }[];

/** El resumen y el bosquejo de un sermón en español: se hacen una vez con el texto en inglés y se guardan para todos. */
async function resumenSermon(request: Request, id: unknown) {
  if (typeof id !== 'string' || !SERMON_ID.test(id)) throw new Fail('Sermón no válido');
  const sql = await db();
  const [hecho] = await sql<{ resumen: string; bosquejo: Bosquejo }[]>`select resumen, bosquejo from sermones_resumen where id = ${id}`;
  if (hecho) return Response.json(hecho, { headers: { 'Cache-Control': 'public, max-age=3600' } });
  const { info, partes } = await sermonDe(request, id);
  // Cuenta como una parte traducida para el tope diario de sermones
  const [usage] = await sql`select n from sermones_uso where dia = current_date`;
  if (usage && usage.n >= SERMONES_PER_DAY) throw new Fail('Hoy ya se prepararon muchos sermones nuevos. Vuelve mañana.', 429);
  await gastarSinCuenta(sql, request);
  const texto = partes.join('\n\n');
  const res = await conClaude('Resumir sermón', { fn: 'comentario', model: MODEL, input: id }, () =>
    client.messages.create({
      model: MODEL,
      max_tokens: 3000,
      system: RESUMEN_SERMON,
      messages: [{ role: 'user', content: `Sermón «${info.titulo}», de ${quien(info.autor)}.\n\n${texto}` }],
    }),
  );
  const out = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
  let json: { resumen?: unknown; bosquejo?: unknown };
  try {
    json = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
  } catch {
    throw new Fail('No se pudo resumir el sermón. Inténtalo de nuevo.', 502);
  }
  const resumen = typeof json.resumen === 'string' ? json.resumen.trim().slice(0, 1500) : '';
  const bosquejo: Bosquejo = Array.isArray(json.bosquejo)
    ? json.bosquejo
        .filter((p): p is { punto: string; detalle?: string } => !!p && typeof (p as { punto?: unknown }).punto === 'string')
        .slice(0, 8)
        .map((p) => ({ punto: p.punto.trim().slice(0, 200), detalle: typeof p.detalle === 'string' ? p.detalle.trim().slice(0, 400) : '' }))
    : [];
  if (!resumen || !bosquejo.length) throw new Fail('No se pudo resumir el sermón. Inténtalo de nuevo.', 502);
  await sql`insert into sermones_resumen (id, resumen, bosquejo) values (${id}, ${resumen}, ${sql.json(bosquejo)}) on conflict (id) do nothing`;
  await sql`insert into sermones_uso (dia, n) values (current_date, 1) on conflict (dia) do update set n = sermones_uso.n + 1`;
  return Response.json({ resumen, bosquejo }, { headers: { 'Cache-Control': 'no-store' } });
}

type FichaSource = { id: string; nombre: string; en: string; es?: string; glosario?: Record<string, string> };

/** El artículo en inglés de la ficha, de los archivos de la web (como los comentarios libres, ver _comentarios.ts). */
async function fichaSource(request: Request, id: unknown): Promise<FichaSource> {
  if (typeof id !== 'string' || !FICHA_ID.test(id)) throw new Fail('Ficha no válida');
  const rel = `fichas/f/${id}.json`;
  const local = await readFile(path.join(DATA_DIR, rel), 'utf8').catch(() => null);
  if (local) return JSON.parse(local) as FichaSource;
  const cookie = request.headers.get('cookie');
  const res = await fetch(new URL(`/data/${rel}`, request.url), {
    headers: cookie ? { cookie } : {},
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!res?.ok) throw new Fail('Ficha no encontrada', 404);
  return (await res.json()) as FichaSource;
}

async function getFicha(id: string) {
  if (!FICHA_ID.test(id)) throw new Fail('Ficha no válida');
  const sql = await db();
  const [row] = await sql<{ texto: string; estado: string }[]>`
    select texto, estado from fichas_es where id = ${id} and texto is not null`;
  return Response.json(row ?? { texto: null }, { headers: { 'Cache-Control': 'no-store' } });
}

type ObjetoSource = { t: string; tipo: string; en: string; refs: string[] };

async function objetoSource(request: Request, id: unknown): Promise<ObjetoSource & { id: string }> {
  if (typeof id !== 'string' || !OBJETO_ID.test(id)) throw new Fail('Entrada no válida');
  const rel = `objetos/a/${id}.json`;
  const local = await readFile(path.join(DATA_DIR, rel), 'utf8').catch(() => null);
  if (local) return { id, ...(JSON.parse(local) as ObjetoSource) };
  const cookie = request.headers.get('cookie');
  const res = await fetch(new URL(`/data/${rel}`, request.url), {
    headers: cookie ? { cookie } : {},
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!res?.ok) throw new Fail('Entrada no encontrada', 404);
  return { id, ...((await res.json()) as ObjetoSource) };
}

// Se guardan en la misma tabla que las fichas, con «obj:» delante, y cuentan en el mismo tope diario.
async function getObjeto(id: string) {
  if (!OBJETO_ID.test(id)) throw new Fail('Entrada no válida');
  const sql = await db();
  const [row] = await sql<{ texto: string; estado: string }[]>`
    select texto, estado from fichas_es where id = ${`obj:${id}`} and texto is not null`;
  return Response.json(row ?? { texto: null }, { headers: { 'Cache-Control': 'no-store' } });
}

async function translateObjeto(request: Request, id: unknown) {
  const o = await objetoSource(request, id);
  return translateGuardado(request, `obj:${o.id}`, TRANSLATE_OBJETO, `Entrada: ${o.t} (${o.tipo}).\n\nTraduce:\n\n${o.en}`, 'objeto');
}

/** Un texto traducido de antemano, con la misma forma que una traducción en vivo. */
function yaTraducido(texto: string) {
  const lines = [{ type: 'text', text: texto }, { type: 'done', estado: 'revisado' }];
  return new Response(lines.map((l) => JSON.stringify(l) + '\n').join(''), {
    headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', ...SIN_BUFFER },
  });
}

async function translateFicha(request: Request, id: unknown) {
  const ficha = await fichaSource(request, id);
  if (!ficha.en) throw new Fail('Esta ficha no tiene descripción');
  // Traducida de antemano (pipeline/traducciones_fichas.py): la app nueva ni llama, pero las versiones viejas sí.
  if (ficha.es) return yaTraducido(ficha.es);
  const glosario = Object.entries(ficha.glosario ?? {})
    .map(([en, es]) => `${en} → ${es}`)
    .join('\n');
  return translateGuardado(
    request,
    ficha.id,
    TRANSLATE_FICHA,
    `Ficha: ${ficha.nombre}.\n\nGlosario de nombres (inglés → Reina-Valera 1909):\n${glosario}\n\nTraduce:\n\n${ficha.en}`,
    'ficha',
  );
}

// Las partes de los clásicos de apologética, en la misma tabla que las fichas («apo:<obra>:<sección>») y con su tope.
function apologeticaClave(obra: unknown, seccion: unknown) {
  const n = Number(seccion);
  if (typeof obra !== 'string' || !APOLOGETICA_ID.test(obra) || !Number.isInteger(n) || n < 0) throw new Fail('Parte no válida');
  return { obra, n, clave: `apo:${obra}:${n}` };
}

async function getApologetica(request: Request, obra: string, seccion: unknown) {
  const { n, clave } = apologeticaClave(obra, seccion);
  const antes = await traducidaDeAntemano(request, obra, n);
  if (antes) return Response.json({ texto: antes, estado: 'revisado' }, { headers: { 'Cache-Control': 'no-store' } });
  const sql = await db();
  const [row] = await sql<{ texto: string; estado: string }[]>`
    select texto, estado from fichas_es where id = ${clave} and texto is not null`;
  return Response.json(row ?? { texto: null }, { headers: { 'Cache-Control': 'no-store' } });
}

async function translateApologetica(request: Request, body: unknown) {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const { obra, n, clave } = apologeticaClave(b.obra, b.seccion);
  const antes = await traducidaDeAntemano(request, obra, n);
  if (antes) return yaTraducido(antes);
  const s = await leerSeccion(request, obra, n);
  if (!s) throw new Fail('Parte no encontrada', 404);
  const cabeza = `Obra: ${s.obra.autor}, ${s.obra.titulo} (${s.obra.año}). Capítulo: ${s.titulo}.`;
  return translateGuardado(request, clave, TRANSLATE_APOLOGETICA, `${cabeza}\n\nTraduce:\n\n${s.parrafos.join('\n\n')}`, 'apologetica');
}

async function lecturaDe(request: Request, obra: unknown, clave: unknown) {
  if (typeof obra !== 'string' || typeof clave !== 'string') throw new Fail('Dirección no válida');
  const l = await leerLectura(request, obra, clave).catch((e: Error) => {
    if (e.message === 'Dirección no válida') throw new Fail(e.message);
    throw e;
  });
  if (!l) throw new Fail('No encontramos esta parte de la obra', 404);
  return l;
}

async function getLectura(request: Request, obra: string, clave: unknown) {
  const l = await lecturaDe(request, obra, clave);
  const antes = l.apologetica ? await traducidaDeAntemano(request, obra, Number(clave)) : null;
  const sql = await db();
  const filas = await sql<{ id: string; texto: string }[]>`
    select id, texto from fichas_es where id in ${sql(l.claves)} and texto is not null`;
  const hechas = new Map(filas.map((f) => [f.id, f.texto]));
  return Response.json(
    {
      corto: l.corto,
      autor: l.autor,
      año: l.año,
      tradicion: l.tradicion ?? null,
      enlace: l.enlace ?? null,
      partes: l.partes.length,
      traducidas: l.claves.map((k) => antes ?? hechas.get(k) ?? null),
      anterior: l.anterior ?? null,
      siguiente: l.siguiente ?? null,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

async function translateLectura(request: Request, body: unknown) {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const l = await lecturaDe(request, b.obra, b.clave);
  const parte = Number(b.parte ?? 0);
  if (!Number.isInteger(parte) || parte < 0 || parte >= l.partes.length) throw new Fail('Parte no válida');
  const antes = l.apologetica ? await traducidaDeAntemano(request, l.obra, Number(b.clave)) : null;
  if (antes) return yaTraducido(antes);
  const total = l.partes.length > 1 ? ` Parte ${parte + 1} de ${l.partes.length}.` : '';
  return translateGuardado(
    request,
    l.claves[parte],
    l.apologetica ? TRANSLATE_APOLOGETICA : TRANSLATE_LECTURA,
    `${l.cabeza}${total}\n\nTraduce:\n\n${l.partes[parte]}`,
    'lectura',
  );
}

/** Traduce un texto una vez para todos (tabla fichas_es) y lo envía por partes como NDJSON. */
async function translateGuardado(request: Request, clave: string, system: string, content: string, etiqueta: string) {
  const ficha = { id: clave };
  const sql = await db();
  const [done] = await sql<{ texto: string; estado: string }[]>`
    select texto, estado from fichas_es where id = ${ficha.id} and texto is not null`;
  const ndjson = { 'Content-Type': 'application/x-ndjson; charset=utf-8', ...SIN_BUFFER };
  if (done) {
    const lines = [{ type: 'text', text: done.texto }, { type: 'done', estado: done.estado }];
    return new Response(lines.map((l) => JSON.stringify(l) + '\n').join(''), { headers: ndjson });
  }
  const [usage] = await sql`select n from fichas_uso where dia = current_date`;
  if (usage && usage.n >= FICHAS_PER_DAY) {
    throw new Fail('Hoy ya se tradujeron muchas fichas nuevas. Vuelve mañana para leer esta descripción.', 429);
  }
  await gastarSinCuenta(sql, request);
  // Reserva: si otra petición la está traduciendo, 409 y el cliente espera.
  const inserted = await sql`insert into fichas_es (id) values (${ficha.id}) on conflict do nothing returning 1`;
  if (!inserted.length) {
    const stale = await sql`update fichas_es set creado = now()
      where id = ${ficha.id} and texto is null and creado < now() - make_interval(mins => ${LOCK_MINUTES}) returning 1`;
    if (!stale.length) return Response.json({ enCurso: true }, { status: 409 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: object) => controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'));
      let saved = false;
      try {
        let texto = '';
        const final = await conClaude('Traducir ficha', { fn: etiqueta, model: MODEL, input: content }, async () => {
          const response = client.messages.stream({
            model: MODEL,
            max_tokens: 8000,
            system,
            messages: [{ role: 'user', content }],
          });
          for await (const event of response) {
            if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
              texto += event.delta.text;
              send({ type: 'text', text: event.delta.text });
            }
          }
          return response.finalMessage();
        });
        texto = texto.trim();
        if (final.stop_reason !== 'end_turn' || !texto) throw new Error(`traducción incompleta: ${final.stop_reason}`);
        await sql`update fichas_es set texto = ${texto}, estado = 'traducido', modelo = ${MODEL}, creado = now()
          where id = ${ficha.id}`;
        await sql`insert into fichas_uso (dia, n) values (current_date, 1)
          on conflict (dia) do update set n = fichas_uso.n + 1`;
        saved = true;
        send({ type: 'done', estado: 'traducido' });
      } catch (err) {
        console.error(etiqueta, err);
        send({
          type: 'error',
          message:
            err instanceof Anthropic.RateLimitError
              ? 'Hay muchas consultas ahora mismo. Inténtalo en un momento.'
              : 'No se pudo traducir la descripción. Inténtalo de nuevo.',
        });
      } finally {
        if (!saved) await sql`delete from fichas_es where id = ${ficha.id} and texto is null`.catch(() => {});
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: ndjson });
}

/**
 * Una línea de contexto para la imagen de un versículo, sacada de los comentarios. Se escribe una vez con IA y queda
 * guardada para todos.
 */
async function contexto(request: Request, body: Record<string, unknown>) {
  const libro = (await books()).find((b) => b.id === body.libro);
  const capitulo = Number(body.capitulo);
  const versiculo = Number(body.versiculo);
  if (!libro || !Number.isInteger(capitulo) || capitulo < 1 || capitulo > libro.chapters || !Number.isInteger(versiculo) || versiculo < 1) {
    throw new Fail('Versículo no válido');
  }
  const sql = await db();
  const [hecho] = await sql<{ texto: string; fuente: string }[]>`
    select texto, fuente from contexto_es where libro = ${libro.id} and capitulo = ${capitulo} and versiculo = ${versiculo}`;
  if (hecho) return Response.json(hecho);

  let notas = '';
  let fuente: Fuente | undefined;
  for (const id of FUENTES_CONTEXTO) {
    const f = ACTIVAS.find((x) => x.id === id);
    if (!f) continue;
    const seccion = (await sections(request, f, libro.id, capitulo)).find((x) => x.desde > 0 && x.desde <= versiculo && versiculo <= x.hasta);
    if (!seccion) continue;
    notas = `${seccion.titulo ? `## ${seccion.titulo}\n\n` : ''}${seccion.partes.join('\n\n')}`.slice(0, 6000);
    fuente = f;
    break;
  }
  if (!fuente) return Response.json({ texto: null });

  const [uso] = await sql`select n from contexto_uso where dia = current_date`;
  if (uso && uso.n >= CONTEXTO_DIA) throw new Fail('Hoy ya se escribieron muchas líneas de contexto. Vuelve mañana o escribe la tuya.', 429);
  await gastarSinCuenta(sql, request);
  await sql`insert into contexto_uso (dia, n) values (current_date, 1) on conflict (dia) do update set n = contexto_uso.n + 1`;

  const verses = JSON.parse(await readFile(path.join(DATA_DIR, 'text', 'rv1909', libro.id, `${capitulo}.json`), 'utf8')) as Verse[];
  const texto = verses.find(([n]) => n === versiculo)?.[1] ?? '';
  const res = await conClaude('Línea de contexto', { fn: 'contexto', model: MODEL, input: `${libro.name} ${capitulo}:${versiculo}` }, () =>
    client.messages.create({
      model: MODEL,
      max_tokens: 200,
      system: CONTEXTO,
      messages: [
        {
          role: 'user',
          content: `Versículo: ${libro.name} ${capitulo}:${versiculo} (Reina-Valera 1909): ${texto}\n\nNotas de ${fuente.obra}, de ${fuente.autor}:\n${notas}`,
        },
      ],
    }),
  );
  const linea = res.content
    .flatMap((b) => (b.type === 'text' ? [b.text] : []))
    .join(' ')
    .replace(/^[«"“\s]+|[»"”.\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, MAX_CONTEXTO);
  if (!linea) return Response.json({ texto: null });
  await sql`insert into contexto_es (libro, capitulo, versiculo, texto, fuente)
    values (${libro.id}, ${capitulo}, ${versiculo}, ${linea}, ${fuente.id}) on conflict do nothing`;
  return Response.json({ texto: linea, fuente: fuente.id });
}

/**
 * La explicación en español de una palabra del diccionario: escrita una vez con IA desde Easton, Smith y Nave, y
 * guardada para todos.
 */
async function diccionario(request: Request, id: unknown) {
  const palabra = typeof id === 'string' ? palabraPorId(id) : undefined;
  if (!palabra) throw new Fail('Palabra no válida');
  const sql = await db();
  const [hecha] = await sql<{ datos: Explicacion }[]>`select datos from diccionario_es where id = ${palabra.id}`;
  if (hecha) return Response.json({ explicacion: hecha.datos });

  const [e, t] = await Promise.all([
    palabra.entrada ? entrada(request, palabra.entrada) : undefined,
    palabra.tema ? tema(request, palabra.tema) : undefined,
  ]);
  if (e === null || t === null) throw new Fail('El diccionario no está disponible ahora. Inténtalo en un momento.', 503);
  if (!e && !t) return Response.json({ explicacion: null });

  const [uso] = await sql`select n from diccionario_uso where dia = current_date`;
  if (uso && uso.n >= DICCIONARIO_DIA) throw new Fail('Hoy ya se explicaron muchas palabras nuevas. Vuelve mañana.', 429);
  await gastarSinCuenta(sql, request);
  await sql`insert into diccionario_uso (dia, n) values (current_date, 1) on conflict (dia) do update set n = diccionario_uso.n + 1`;

  const libros = await books();
  const citas = new Set<string>();
  const lista = (refs: string[]) =>
    refs
      .filter((r) => r.split('.').length >= 3)
      .slice(0, 10)
      .map((r) => {
        citas.add(r);
        return `${r} (${etiqueta(r, libros)})`;
      })
      .join(', ');
  const partes: string[] = [];
  if (e?.easton) partes.push(`Diccionario de Easton (1897):\n${e.easton}`);
  if (e?.smith) partes.push(`Diccionario de Smith (1863):\n${e.smith}`);
  if (e?.refs.length) partes.push(`Pasajes que citan los diccionarios: ${lista(e.refs.slice(0, 24))}`);
  if (t) {
    const lineas = t.lineas
      .filter(([, , refs]) => refs.length)
      .slice(0, 40)
      .map(([nivel, label, refs]) => `${'  '.repeat(nivel)}- ${label}: ${lista(refs)}`);
    partes.push(`Índice por temas de Nave (1896), tema ${t.clave}:\n${lineas.join('\n')}`);
  }
  const res = await conClaude('Explicar palabra', { fn: 'diccionario', model: MODEL, input: palabra.nombre }, () =>
    client.messages.create({
      model: MODEL,
      max_tokens: 2000,
      system: DICCIONARIO,
      tools: [DICCIONARIO_TOOL],
      // Opus 5.5 y Sonnet 5.5 rechazan tool_choice «tool»/«any» (400): se pide la herramienta en la descripción y strict
      // garantiza que la entrada cumpla el esquema.
      tool_choice: { type: 'auto', disable_parallel_tool_use: true },
      messages: [{ role: 'user', content: `Palabra: ${palabra.nombre}\n\n${partes.join('\n\n')}`.slice(0, 24000) }],
    }),
  );
  const out = res.content.find((b) => b.type === 'tool_use')?.input as Partial<Explicacion> | undefined;
  const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const breve = texto(out?.breve, 500);
  if (!breve) throw new Fail('No se pudo explicar esta palabra. Inténtalo de nuevo.', 502);
  const explicacion: Explicacion = {
    breve,
    mas: (Array.isArray(out?.mas) ? out.mas : []).map((p) => texto(p, 700)).filter(Boolean).slice(0, 4),
    // Solo citas de las fuentes: la IA no añade pasajes por su cuenta.
    pasajes: (Array.isArray(out?.pasajes) ? out.pasajes : [])
      .map((g) => ({ tema: texto(g?.tema, 80), refs: (Array.isArray(g?.refs) ? g.refs : []).filter((r) => citas.has(r)).slice(0, 3) }))
      .filter((g) => g.tema && g.refs.length)
      .slice(0, 4),
    fuentes: [...(e?.easton ? ['easton' as const] : []), ...(e?.smith ? ['smith' as const] : []), ...(t ? ['nave' as const] : [])],
  };
  await sql`insert into diccionario_es (id, datos, modelo) values (${palabra.id}, ${sql.json(explicacion)}, ${MODEL})
    on conflict do nothing`;
  return Response.json({ explicacion });
}

async function report(request: Request, body: Record<string, unknown>) {
  const k = body.sermon !== undefined ? (await sermonKey(request, body)).k : await key(request, body);
  const nota = typeof body.nota === 'string' ? body.nota.trim().slice(0, MAX_NOTE) : '';
  if (!nota) throw new Fail('Escribe qué está mal');
  const sql = await db();
  await sql`insert into comentarios_reportes (fuente, libro, capitulo, desde, parte, nota)
    values (${k.fuente.id}, ${k.libro.id}, ${k.capitulo}, ${k.seccion.desde}, ${k.parte}, ${nota})`;
  return Response.json({ ok: true });
}

function failure(err: unknown) {
  if (err instanceof Fail) return Response.json({ error: err.message }, { status: err.status });
  console.error('comentario', err);
  return Response.json({ error: 'Algo salió mal. Inténtalo de nuevo.' }, { status: 500 });
}

export async function GET(request: Request) {
  try {
    return await getHandler(request);
  } catch (err) {
    return failure(err);
  }
}

export async function POST(request: Request) {
  try {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      throw new Fail('JSON no válido');
    }
    if (body.reporte && typeof body.reporte === 'object') return await report(request, body.reporte as Record<string, unknown>);
    if (body.ficha !== undefined) return await translateFicha(request, body.ficha);
    if (body.titulos !== undefined) return await titulosSermones(request, body.titulos);
    if (body.resumen !== undefined) return await resumenSermon(request, body.resumen);
    if (body.objeto !== undefined) return await translateObjeto(request, body.objeto);
    if (body.apologetica !== undefined) return await translateApologetica(request, body.apologetica);
    if (body.lectura !== undefined) return await translateLectura(request, body.lectura);
    if (body.diccionario !== undefined) return await diccionario(request, body.diccionario);
    if (body.contexto && typeof body.contexto === 'object') return await contexto(request, body.contexto as Record<string, unknown>);
    return await translate(request, body);
  } catch (err) {
    return failure(err);
  }
}
