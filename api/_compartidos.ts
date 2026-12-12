// Estudios y conversaciones con la IA compartidos con un enlace: zarzabiblia.com/e/<id> (src/lib/compartirEstudio.ts).
//
// - Solo se publica lo que la persona elige en la hoja de compartir (sus preguntas privadas no salen si no las marca).
// - Cada respuesta de la IA llega con su firma (api/_firma.ts): si no cuadra, no se publica. La versión «En corto»
//   se arma aquí, sobre el texto firmado.
// - Lo mismo compartido dos veces da el mismo enlace. Quien lo compartió recibe una llave para dejar de compartirlo.
// - Como mucho POR_DIA enlaces nuevos al día por cuenta (o por conexión, sin cuenta).
//
// El guion bajo hace que Vercel no la publique como función: sus acciones van por /api/comunidades, y la página con su
// vista previa para WhatsApp e Instagram, por /api/pagina (?t=estudio).

import { createHash, createHmac, randomInt } from 'node:crypto';
import postgres from 'postgres';

import {
  type EstudioCompartido,
  type Forma,
  type PasajeCompartido,
  type TipoCompartido,
  type TurnoCompartido,
  ID_COMPARTIDO,
  MAX_TEXTO,
  MAX_TITULO,
  MAX_TURNOS,
  TIPOS,
  publicar,
} from '../src/lib/estudioCompartidoTexto';
import { firmaValida } from './_firma';

type Sql = ReturnType<typeof postgres>;
type Json = Record<string, unknown>;
type Ctx = { sql: Sql; body: Json; request: Request };
type Helpers = {
  /** La cuenta de quien pide, o null si no hay sesión (compartir no exige cuenta). */
  quien: (sql: Sql, request: Request) => Promise<{ id: string; nombre: string } | null>;
  fail: (message: string, status?: number) => Error;
};

const POR_DIA = 40;
const LETRAS = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const COMPARTIDOS_SCHEMA = `
create table if not exists estudios_compartidos (
  id text primary key,
  huella text not null unique,
  quien text not null,
  usuario_id uuid references usuarios on delete set null,
  tipo text not null,
  titulo text not null,
  forma text not null,
  pasaje jsonb,
  version text,
  turnos jsonb not null,
  autor text,
  vistas int not null default 0,
  creado timestamptz not null default now()
);
create index if not exists estudios_compartidos_quien on estudios_compartidos (quien, creado desc);
`;

const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const SECRETO = () => process.env.AUTH_SECRET || process.env.FIRMA_SECRETO || 'zarza-firma-local';
/** La llave para dejar de compartir: se deriva del id, así compartir lo mismo otra vez la devuelve igual. */
const llaveDe = (id: string) => createHmac('sha256', SECRETO()).update(`dejar:${id}`).digest('base64url').slice(0, 24);

function nuevoId() {
  let s = '';
  for (let i = 0; i < 8; i++) s += LETRAS[randomInt(LETRAS.length)];
  return s;
}

function ipDe(request: Request) {
  return (request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip') ?? '').split(',')[0].trim() || 'sin-ip';
}

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function pasajeDe(v: unknown): PasajeCompartido | null {
  if (!v || typeof v !== 'object') return null;
  const p = v as Record<string, unknown>;
  const entero = (x: unknown, max: number) => (typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= max ? x : undefined);
  const book = typeof p.book === 'string' && /^[1-3]?[a-z]{2,3}$/.test(p.book) ? p.book : null;
  const chapter = entero(p.chapter, 150);
  if (!book || !chapter) return null;
  const verse = entero(p.verse, 176);
  const hasta = verse ? entero(p.hasta, 176) : undefined;
  return { book, chapter, ...(verse && { verse }), ...(hasta && hasta > verse! && { hasta }) };
}

/** Las vueltas que llegan de la app, con cada respuesta comprobada por su firma. */
function turnosDe(v: unknown, fail: Helpers['fail']): TurnoCompartido[] {
  if (!Array.isArray(v) || !v.length || v.length > MAX_TURNOS) throw fail('No hay nada que compartir.');
  const turnos: TurnoCompartido[] = [];
  for (const t of v) {
    const x = (t ?? {}) as Record<string, unknown>;
    const text = typeof x.text === 'string' ? x.text : '';
    if (!text.trim() || text.length > MAX_TEXTO) throw fail('Una parte de la conversación no es válida.');
    if (x.role === 'user') {
      turnos.push({ role: 'user', text: text.trim().slice(0, 600) });
      continue;
    }
    if (x.role !== 'assistant') throw fail('Una parte de la conversación no es válida.');
    const sources = (Array.isArray(x.sources) ? x.sources : []).slice(0, 60).map((s) => {
      const f = (s ?? {}) as Record<string, unknown>;
      const str = (y: unknown) => (typeof y === 'string' ? y : undefined);
      return { n: Number(f.n), label: String(f.label ?? ''), ref: str(f.ref), url: str(f.url), nota: str(f.nota) };
    });
    if (!firmaValida(text, sources, x.firma)) {
      throw fail('Esta respuesta es de antes y no se puede compartir. Vuelve a pedirla y compártela de nuevo.', 422);
    }
    // Un enlace de una fuente solo puede llevar a la web (https), nunca a otra cosa.
    const limpias = sources.map((s) => ({ ...s, url: s.url && /^https:\/\//.test(s.url) ? s.url : undefined }));
    turnos.push({ role: 'assistant', text, sources: limpias });
  }
  if (!turnos.some((t) => t.role === 'assistant')) throw fail('Falta la respuesta de la IA.');
  return turnos;
}

type Fila = {
  id: string;
  tipo: TipoCompartido;
  titulo: string;
  forma: Forma;
  pasaje: PasajeCompartido | null;
  version: string | null;
  turnos: TurnoCompartido[];
  autor: string | null;
  creado: Date;
};

const comoEstudio = (f: Fila): EstudioCompartido => ({
  id: f.id,
  tipo: f.tipo,
  titulo: f.titulo,
  forma: f.forma,
  pasaje: f.pasaje,
  version: f.version,
  turnos: f.turnos,
  autor: f.autor,
  creado: new Date(f.creado).toISOString(),
});

/** Un estudio compartido, o null si no existe (o se dejó de compartir). */
export async function leerCompartido(sql: Sql, id: string): Promise<EstudioCompartido | null> {
  if (!ID_COMPARTIDO.test(id)) return null;
  const [f] = await sql<Fila[]>`
    select id, tipo, titulo, forma, pasaje, version, turnos, autor, creado from estudios_compartidos where id = ${id}`;
  return f ? comoEstudio(f) : null;
}

let conexion: Sql | null = null;
/** Para api/pagina.ts, que no tiene base propia: una conexión pequeña que se reutiliza. */
export function baseCompartidos(): Sql | null {
  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
  if (!url) return null;
  conexion ??= postgres(url, { max: 1, idle_timeout: 20, onnotice: () => {} });
  return conexion;
}

export function compartidosActions({ quien, fail }: Helpers) {
  return {
    /** Guarda lo que la persona eligió compartir y devuelve su enlace (el mismo si ya lo había compartido). */
    async compartirEstudio({ sql, body, request }: Ctx) {
      const tipo = TIPOS.includes(body.tipo as TipoCompartido) ? (body.tipo as TipoCompartido) : null;
      if (!tipo) throw fail('No se sabe qué se comparte.');
      const titulo = texto(body.titulo, MAX_TITULO);
      if (titulo.length < 2) throw fail('Falta el título.');
      const forma: Forma = body.forma === 'completo' ? 'completo' : 'corto';
      const turnos = publicar(turnosDe(body.turnos, fail), forma);
      const pasaje = pasajeDe(body.pasaje);
      const version = typeof body.version === 'string' && /^[a-z0-9-]{2,16}$/.test(body.version) ? body.version : null;
      const yo = await quien(sql, request);
      const autor = yo && body.conNombre === true ? yo.nombre.trim().split(/\s+/)[0].slice(0, 40) : null;
      const dueno = yo ? `u:${yo.id}` : `ip:${hash(ipDe(request)).slice(0, 24)}`;
      const huella = hash(JSON.stringify([dueno, tipo, titulo, forma, pasaje, version, autor, turnos]));

      const [ya] = await sql<{ id: string }[]>`select id from estudios_compartidos where huella = ${huella}`;
      if (ya) return { id: ya.id, llave: llaveDe(ya.id) };
      const [{ n }] = await sql<{ n: number }[]>`
        select count(*)::int as n from estudios_compartidos where quien = ${dueno} and creado > now() - interval '1 day'`;
      if (n >= POR_DIA) throw fail('Ya compartiste muchos estudios hoy. Vuelve a intentarlo mañana.', 429);

      for (let intento = 0; intento < 4; intento++) {
        const id = nuevoId();
        const filas = await sql<{ id: string }[]>`
          insert into estudios_compartidos (id, huella, quien, usuario_id, tipo, titulo, forma, pasaje, version, turnos, autor)
          values (${id}, ${huella}, ${dueno}, ${yo?.id ?? null}, ${tipo}, ${titulo}, ${forma},
                  ${pasaje ? sql.json(pasaje) : null}, ${version}, ${sql.json(turnos as unknown as postgres.JSONValue)}, ${autor})
          on conflict do nothing returning id`;
        if (filas[0]) return { id, llave: llaveDe(id) };
        const [otra] = await sql<{ id: string }[]>`select id from estudios_compartidos where huella = ${huella}`;
        if (otra) return { id: otra.id, llave: llaveDe(otra.id) };
      }
      throw fail('No se pudo crear el enlace. Inténtalo de nuevo.', 500);
    },

    /** Lo que ve quien abre el enlace. No pide cuenta. */
    async estudioCompartido({ sql, body }: Ctx) {
      const id = typeof body.id === 'string' ? body.id : '';
      const estudio = await leerCompartido(sql, id);
      if (!estudio) throw fail('Este estudio ya no está compartido.', 404);
      await sql`update estudios_compartidos set vistas = vistas + 1 where id = ${id}`.catch(() => {});
      return { estudio };
    },

    /** Quien lo compartió lo quita: el enlace deja de abrir. */
    async dejarDeCompartir({ sql, body }: Ctx) {
      const id = typeof body.id === 'string' ? body.id : '';
      if (!ID_COMPARTIDO.test(id) || typeof body.llave !== 'string' || body.llave !== llaveDe(id)) throw fail('No puedes quitar este enlace.', 403);
      await sql`delete from estudios_compartidos where id = ${id}`;
      return { ok: true };
    },
  };
}
