// Retos de preguntas en comunidad (src/lib/retoTexto.ts): un repaso de opción múltiple y una pregunta abierta que una
// iglesia, un grupo o toda la comunidad hacen juntos. Sin ranking: cada uno ve solo su resultado; de los demás, solo
// números de 3 o más y nombres de amigos.
//
// - «mensaje»: lo crea quien predica desde el Taller, con las preguntas que la IA sacó de su bosquejo y la tarea de la
//   semana. Se abre con zarzabiblia.com/r/CODIGO o el QR al terminar de presentar; también lo encuentra la congregación
//   desde la página del evento.
// - «semana»: el de Zarza, un capítulo por semana. Lo crea el primer pedido de la semana con el repaso que la IA ya
//   preparó para ese capítulo (herramientas_ia, api/estudiar.ts). Si aún no está, la app con cuenta lo pide y vuelve.
// - «grupo»: alguien del grupo lo crea sobre un capítulo, con ese mismo repaso.
// - «dia»: el de cada día de «La Biblia en un año, juntos» (src/lib/retoDelDia.ts). Lo crea el primero que termina la
//   lectura de ese día, con el repaso y un juego de sus capítulos; si falta alguno, la app con cuenta lo pide y vuelve.
//   No sale en las tarjetas de retos ni manda el repaso de mitad de semana: se llega a él desde el plan.
//
// Se puede hacer sin cuenta (con el id del teléfono de los eventos, src/lib/eventos.ts participanteId). Crear, ver
// «Cómo va» y ocultar respuestas piden cuenta.
//
// El guion bajo hace que Vercel no la publique como función: sus acciones (las que empiezan por «reto») van por
// /api/comunidades, con la misma base de Neon (el tope de funciones del plan ya se alcanzó).

import { randomInt } from 'node:crypto';
import type postgres from 'postgres';

import { parseRepaso, type PreguntaRepaso } from '../src/lib/repaso';
import {
  type ComoVa,
  type RespuestaMuro,
  type ResultadoPregunta,
  type RetoBreve,
  type RetoVista,
  type TipoReto,
  CODIGO_RETO,
  DIAS_RETO,
  LETRAS_RETO,
  MAX_ABIERTA,
  MAX_TAREA,
  MAX_TITULO_RETO,
  abiertaDe,
  colectivo,
  limpiarPreguntas,
  MOMENTOS,
  type Momento,
  momentoDe,
  mensajePregunta,
  retoSemana,
  sinRespuesta,
  tareaDe,
} from '../src/lib/retoTexto';
import {
  type FuenteDia,
  abiertaDelDia,
  anioValido,
  armarPreguntasDia,
  capitulosDelDia,
  codigoRetoDia,
  diaValido,
  fuentesDelDia,
  hastaRetoDia,
  pasajeDelDia,
  tituloRetoDia,
} from '../src/lib/retoDelDia';
import { notifyUser, type Aviso } from './_push';
import { revisarTexto } from './_moderar';

export const RETOS_SCHEMA = `
create table if not exists retos (
  codigo text primary key,
  tipo text not null,
  titulo text not null,
  pasaje text,
  libro text,
  capitulo int,
  preguntas jsonb not null,
  abierta text not null,
  tarea text,
  de text not null,
  autor_id uuid references usuarios on delete set null,
  grupo_id uuid references grupos on delete cascade,
  grupos uuid[] not null default '{}',
  evento text,
  mensaje text,
  hasta timestamptz not null,
  creado timestamptz not null default now()
);
create index if not exists retos_autor on retos (autor_id) where autor_id is not null;
create index if not exists retos_evento on retos (evento) where evento is not null;
create table if not exists reto_respuestas (
  id bigserial unique,
  reto text not null references retos on delete cascade,
  quien text not null,
  usuario_id uuid references usuarios on delete cascade,
  elecciones jsonb not null default '[]',
  aciertos int not null default 0,
  abierta text,
  anonima boolean not null default false,
  oculta boolean not null default false,
  sumado boolean not null default false,
  recordado boolean not null default false,
  momento text,
  repasado boolean not null default false,
  terminado timestamptz,
  creado timestamptz not null default now(),
  primary key (reto, quien)
);
create index if not exists reto_respuestas_usuario on reto_respuestas (usuario_id) where usuario_id is not null;
alter table reto_respuestas add column if not exists momento text;
alter table reto_respuestas add column if not exists repasado boolean not null default false;
-- Quién le pasó el reto (su enlace con ?por=CODIGO, o «Hazlo con un amigo»): para avisarle y contarle cuántos lo hicieron por él.
alter table reto_respuestas add column if not exists invitado_por uuid references usuarios on delete set null;
create table if not exists reto_invitaciones (
  reto text not null references retos on delete cascade,
  de uuid not null references usuarios on delete cascade,
  para uuid not null references usuarios on delete cascade,
  creado timestamptz not null default now(),
  primary key (reto, de, para)
);
`;

type Sql = ReturnType<typeof postgres>;
type Json = Record<string, unknown>;
type Yo = { id: string; nombre: string; iglesia?: string | null };
type Ctx = { sql: Sql; body: Json; request: Request };
type Helpers = {
  auth: (sql: Sql, request: Request) => Promise<Yo>;
  /** La cuenta de quien pide, o null si no hay sesión (el reto se hace sin cuenta). */
  quien: (sql: Sql, request: Request) => Promise<Yo | null>;
  fail: (message: string, status?: number) => Error;
  /** El código de amistad de una cuenta (se crea la primera vez): va en el enlace del reto que comparte. */
  codigoDe: (sql: Sql, userId: string) => Promise<string>;
  /** Los libros (books.json), para el nombre del pasaje del reto del día. */
  libros?: () => Promise<{ id: string; name: string }[]>;
};

type Fila = {
  codigo: string;
  tipo: TipoReto;
  titulo: string;
  pasaje: string | null;
  libro: string | null;
  capitulo: number | null;
  preguntas: PreguntaRepaso[];
  abierta: string;
  tarea: string | null;
  de: string;
  autor_id: string | null;
  grupo_id: string | null;
  grupos: string[];
  evento: string | null;
  mensaje: string | null;
  hasta: Date;
  creado: Date;
};
type Mia = {
  id: string;
  elecciones: number[];
  aciertos: number;
  abierta: string | null;
  sumado: boolean;
  momento: string | null;
  terminado: Date | null;
  invitado_por: string | null;
};

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+\n/g, '\n').trim().slice(0, max) : '');
const nombreCorto = (n: string) => n.trim().split(/\s+/)[0] ?? n;

function nuevoCodigo() {
  let s = '';
  for (let i = 0; i < 6; i++) s += LETRAS_RETO[randomInt(LETRAS_RETO.length)];
  return s;
}

/** Quién responde: la cuenta, o el id del teléfono (el mismo de los eventos) sin cuenta. */
function quienDe(yo: Yo | null, body: Json, fail: Helpers['fail']) {
  if (yo) return `u:${yo.id}`;
  const p = typeof body.participante === 'string' ? body.participante : '';
  if (!/^[A-Za-z0-9-]{8,64}$/.test(p)) throw fail('Falta el id del teléfono', 400);
  return `p:${p}`;
}

/** El repaso (o un juego) que la IA ya preparó para un capítulo (api/estudiar.ts), o null si aún no está. */
async function repasoGuardado(sql: Sql, libro: string, capitulo: number, herramienta = 'repaso', minimo = 3) {
  try {
    const [row] = await sql<{ texto: string }[]>`
      select texto from herramientas_ia where herramienta = ${herramienta} and libro = ${libro} and capitulo = ${capitulo}`;
    const qs = row ? parseRepaso(row.texto).filter((q) => q.correcta >= 0 && q.opciones.length >= 2) : [];
    return qs.length >= minimo ? qs.slice(0, 6) : null;
  } catch {
    return null; // la tabla la crea api/estudiar.ts: en una base nueva puede no estar
  }
}

/**
 * El reto de un día de La Biblia en un año: lo crea el primer pedido con el repaso y el juego que la IA ya preparó.
 * Si falta alguno, dice cuáles (la app con cuenta los pide y vuelve). Con `sinJuego`, se arma sin la pregunta especial
 * (si la IA no pudo preparar el juego, el día no se queda sin preguntas).
 */
async function asegurarDia(
  sql: Sql,
  anio: number,
  dia: number,
  libros: Helpers['libros'],
  sinJuego: boolean,
): Promise<{ codigo: string } | { pendientes: FuenteDia[] }> {
  const codigo = codigoRetoDia(anio, dia);
  const [ya] = await sql<{ codigo: string }[]>`select codigo from retos where codigo = ${codigo}`;
  if (ya) return ya;
  const fuentes = fuentesDelDia(dia);
  const listas = await Promise.all(fuentes.map((f) => repasoGuardado(sql, f.libro, f.capitulo, f.herramienta, f.herramienta === 'repaso' ? 3 : 1)));
  const pendientes = fuentes.filter((f, i) => !listas[i] && !(sinJuego && f.herramienta !== 'repaso'));
  if (pendientes.length) return { pendientes };
  const nombres = new Map((libros ? await libros().catch(() => []) : []).map((b) => [b.id, b.name]));
  const nombre = (id: string) => nombres.get(id) ?? id;
  const repasos = fuentes.flatMap((f, i) => (f.herramienta === 'repaso' ? [listas[i] ?? []] : []));
  const juego = listas[fuentes.findIndex((f) => f.herramienta !== 'repaso')] ?? null;
  const qs = armarPreguntasDia(dia, repasos, juego, nombre);
  const [libro, capitulo] = capitulosDelDia(dia)[0];
  await sql`
    insert into retos (codigo, tipo, titulo, pasaje, libro, capitulo, preguntas, abierta, tarea, de, hasta)
    values (${codigo}, 'dia', ${tituloRetoDia(dia)}, ${pasajeDelDia(dia, nombre)}, ${libro}, ${capitulo}, ${sql.json(qs as never)},
      ${abiertaDelDia(dia)}, null, 'Zarza', ${hastaRetoDia(anio)})
    on conflict (codigo) do nothing`;
  return { codigo };
}

/** El reto de esta semana: lo crea el primer pedido. Si el repaso del capítulo no está, dice cuál falta. */
async function asegurarSemana(sql: Sql, hoy: string): Promise<{ codigo: string } | { pendiente: { libro: string; capitulo: number } }> {
  const s = retoSemana(hoy);
  const [ya] = await sql<{ codigo: string }[]>`select codigo from retos where codigo = ${s.codigo}`;
  if (ya) return ya;
  const qs = await repasoGuardado(sql, s.libro, s.capitulo);
  if (!qs) return { pendiente: { libro: s.libro, capitulo: s.capitulo } };
  await sql`
    insert into retos (codigo, tipo, titulo, pasaje, libro, capitulo, preguntas, abierta, tarea, de, hasta)
    values (${s.codigo}, 'semana', ${s.nombre}, ${s.nombre}, ${s.libro}, ${s.capitulo}, ${sql.json(qs as never)},
      ${abiertaDe(s.nombre)}, ${tareaDe(s.nombre)}, 'Zarza', ${s.hasta})
    on conflict (codigo) do nothing`;
  return { codigo: s.codigo };
}

async function fila(sql: Sql, codigo: unknown, fail: Helpers['fail']) {
  const c = typeof codigo === 'string' ? codigo.toUpperCase() : '';
  if (!CODIGO_RETO.test(c)) throw fail('Ese reto no existe', 404);
  const [r] = await sql<Fila[]>`select * from retos where codigo = ${c}`;
  if (!r) throw fail('Ese reto no existe', 404);
  return r;
}

async function mia(sql: Sql, reto: string, quien: string) {
  const [m] = await sql<Mia[]>`
    select id::text, elecciones, aciertos, abierta, sumado, momento, terminado, invitado_por from reto_respuestas where reto = ${reto} and quien = ${quien}`;
  return m ?? null;
}

/** Los votos de una pregunta: cuántos eligieron cada opción. */
async function votosDe(sql: Sql, r: Fila, i: number) {
  const rows = await sql<{ e: number; n: number }[]>`
    select (elecciones->>(${i}::int))::int as e, count(*)::int as n from reto_respuestas
    where reto = ${r.codigo} and jsonb_array_length(elecciones) > ${i} group by 1`;
  const votos = r.preguntas[i].opciones.map(() => 0);
  for (const { e, n } of rows) if (e >= 0 && e < votos.length) votos[e] = n;
  return votos;
}

function resultado(r: Fila, i: number, elegida: number, votos: number[]): ResultadoPregunta {
  const q = r.preguntas[i];
  const total = votos.reduce((a, b) => a + b, 0);
  return {
    correcta: q.correcta,
    elegida,
    solucion: q.solucion ?? null,
    cita: q.cita,
    votos: colectivo(total) === null ? null : votos,
    mensaje: mensajePregunta(elegida === q.correcta, i),
  };
}

/** Amigos (aceptados) de una cuenta: sus ids. */
const amigosDe = (sql: Sql, me: string) => sql`
  select case when de = ${me} then para else de end from amistades where aceptada and (de = ${me} or para = ${me})`;

async function presencia(sql: Sql, r: Fila, yo: Yo | null, quien: string): Promise<RetoVista['presencia']> {
  const [p] = await sql<{ total: number; ultimo: Date | null }[]>`
    select count(*) filter (where terminado is not null)::int as total,
      max(terminado) filter (where quien <> ${quien}) as ultimo
    from reto_respuestas where reto = ${r.codigo}`;
  const amigos = yo
    ? await sql<{ nombre: string }[]>`
        select u.nombre from reto_respuestas x join usuarios u on u.id = x.usuario_id
        where x.reto = ${r.codigo} and x.terminado is not null and x.usuario_id in (${amigosDe(sql, yo.id)})
        order by x.terminado desc limit 3`
    : [];
  return {
    total: colectivo(p.total),
    amigos: amigos.map((a) => nombreCorto(a.nombre)),
    haceMin: p.ultimo ? Math.max(0, Math.floor((Date.now() - new Date(p.ultimo).getTime()) / 60_000)) : null,
  };
}

/** El muro de la pregunta abierta: lo que no está oculto, sin bloqueados, lo más nuevo primero. */
async function muro(sql: Sql, r: Fila, yo: Yo | null, quien: string, conOcultas = false) {
  const bloqueo = yo
    ? sql`and (x.usuario_id is null or not exists (select 1 from bloqueos b where (b.de = ${yo.id} and b.a = x.usuario_id) or (b.de = x.usuario_id and b.a = ${yo.id})))`
    : sql``;
  const rows = await sql<{ id: string; nombre: string | null; abierta: string; quien: string; oculta: boolean; anonima: boolean }[]>`
    select x.id::text, case when x.anonima then null else u.nombre end as nombre, x.abierta, x.quien, x.oculta, x.anonima
    from reto_respuestas x left join usuarios u on u.id = x.usuario_id
    where x.reto = ${r.codigo} and x.abierta is not null ${conOcultas ? sql`` : sql`and (not x.oculta or x.quien = ${quien})`} ${bloqueo}
    order by (x.quien = ${quien}) desc, x.terminado desc nulls last limit 100`;
  return rows.map((m) => ({
    id: Number(m.id),
    nombre: m.nombre ? nombreCorto(m.nombre) : null,
    texto: m.abierta,
    mia: m.quien === quien,
    oculta: m.oculta,
    anonima: m.anonima,
  }));
}

async function sumados(sql: Sql, r: Fila) {
  const [s] = await sql<{ n: number }[]>`select count(*)::int as n from reto_respuestas where reto = ${r.codigo} and sumado`;
  return colectivo(s.n);
}

/** Quién me retó: por el código de su enlace (antes de empezar) o el que quedó guardado al empezar. */
async function retadorDe(sql: Sql, m: Mia | null, por: unknown, yo: Yo | null) {
  const codigo = typeof por === 'string' ? por.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
  const [u] = m?.invitado_por
    ? await sql<{ id: string; nombre: string }[]>`select id, nombre from usuarios where id = ${m.invitado_por}`
    : codigo
      ? await sql<{ id: string; nombre: string }[]>`select id, nombre from usuarios where codigo = ${codigo}`
      : [];
  return u && u.id !== yo?.id ? u : null;
}

/** Cuántos terminaron el reto por mí (solo lo veo yo) y los nombres de los que son mis amigos (máx. 3). */
async function porMi(sql: Sql, r: Fila, yo: Yo | null) {
  if (!yo) return null;
  const filas = await sql<{ nombre: string | null }[]>`
    select case when x.usuario_id in (${amigosDe(sql, yo.id)}) then u.nombre end as nombre
    from reto_respuestas x left join usuarios u on u.id = x.usuario_id
    where x.reto = ${r.codigo} and x.invitado_por = ${yo.id} and x.terminado is not null
    order by x.terminado desc`;
  return { total: filas.length, amigos: filas.flatMap((f) => (f.nombre ? [nombreCorto(f.nombre)] : [])).slice(0, 3) };
}

async function vista(
  sql: Sql,
  r: Fila,
  yo: Yo | null,
  quien: string,
  extra: { por?: unknown; codigoDe?: Helpers['codigoDe'] } = {},
): Promise<RetoVista> {
  const m = await mia(sql, r.codigo, quien);
  const retador = await retadorDe(sql, m, extra.por, yo);
  const elecciones = m?.elecciones ?? [];
  const resultados = await Promise.all(
    r.preguntas.map(async (_, i) => (i < elecciones.length ? resultado(r, i, elecciones[i], await votosDe(sql, r, i)) : null)),
  );
  const mio = !!yo && r.autor_id === yo.id;
  return {
    codigo: r.codigo,
    tipo: r.tipo,
    titulo: r.titulo,
    pasaje: r.pasaje,
    libro: r.libro,
    capitulo: r.capitulo,
    de: r.de,
    preguntas: sinRespuesta(r.preguntas),
    abierta: r.abierta,
    tarea: r.tarea,
    hasta: new Date(r.hasta).toISOString(),
    terminado: new Date(r.hasta).getTime() < Date.now(),
    mio,
    presencia: await presencia(sql, r, yo, quien),
    yo: { resultados, abierta: m?.abierta ?? null, sumado: !!m?.sumado, momento: momentoDe(m?.momento), terminado: !!m?.terminado },
    muro: m?.abierta || mio ? (await muro(sql, r, yo, quien)).map(({ id, nombre, texto: t, mia: x }): RespuestaMuro => ({ id, nombre, texto: t, mia: x })) : null,
    sumados: await sumados(sql, r),
    retador: retador ? nombreCorto(retador.nombre) : null,
    porMi: await porMi(sql, r, yo),
    miCodigo: yo && extra.codigoDe ? await extra.codigoDe(sql, yo.id).catch(() => null) : null,
  };
}

async function breve(sql: Sql, r: Fila, yo: Yo | null, quien: string): Promise<RetoBreve> {
  const m = await mia(sql, r.codigo, quien);
  return {
    codigo: r.codigo,
    tipo: r.tipo,
    titulo: r.titulo,
    pasaje: r.pasaje,
    de: r.de,
    preguntas: r.preguntas.length + 1,
    hasta: new Date(r.hasta).toISOString(),
    presencia: await presencia(sql, r, yo, quien),
    hecho: !!m?.terminado,
    tarea: m?.sumado ? r.tarea : null,
  };
}

/** ¿Está abierto? Responder un reto que terminó no cuenta (pero se puede mirar). */
function abierto(r: Fila, fail: Helpers['fail']) {
  if (new Date(r.hasta).getTime() < Date.now()) throw fail('Este reto ya terminó. Puedes mirar las respuestas.', 409);
}

async function avisarGrupos(sql: Sql, r: Fila, yo: Yo, grupos: string[]) {
  if (!grupos.length) return;
  const rows = await sql<{ usuario_id: string; nombre: string }[]>`
    select distinct on (m.usuario_id) m.usuario_id, g.nombre from miembros m join grupos g on g.id = m.grupo_id
    where m.grupo_id = any(${grupos}::uuid[]) and m.usuario_id <> ${yo.id} and m.avisos`;
  await Promise.all(
    rows.map((x) =>
      notifyUser(sql, x.usuario_id, {
        title: r.tipo === 'mensaje' ? `Reto del mensaje · ${r.titulo}` : `Reto en ${x.nombre} · ${r.titulo}`,
        body: `${nombreCorto(yo.nombre)} preparó ${r.preguntas.length + 1} preguntas para hacer juntos. Al responder ves lo que eligieron los demás.`,
        url: `/r/${r.codigo}`,
        tag: `reto-${r.codigo}`,
      }),
    ),
  );
}

/**
 * El recordatorio de la tarea a mitad del reto, para quien se sumó con cuenta (api/notificaciones.ts, con el aviso
 * diario). Se manda una vez por reto.
 */
export async function avisoTareaReto(sql: Sql, userId: string, momento: Momento | null = null): Promise<Aviso | null> {
  // Con «momento», el recordatorio de quien eligió esa hora; sin él, el de quien no eligió (sale con el aviso diario).
  const cuando = momento ? sql`= ${momento}` : sql`is null`;
  try {
    const [t] = await sql<{ reto: string; titulo: string; tarea: string }[]>`
      update reto_respuestas x set recordado = true
      from retos r
      where x.reto = r.codigo and x.usuario_id = ${userId} and x.sumado and not x.recordado and r.tarea is not null
        and x.momento ${cuando}
        and now() < r.hasta and now() >= r.creado + (r.hasta - r.creado) / 2
        and x.ctid = (
          select y.ctid from reto_respuestas y join retos z on z.codigo = y.reto
          where y.usuario_id = ${userId} and y.sumado and not y.recordado and z.tarea is not null and y.momento ${cuando}
            and now() < z.hasta and now() >= z.creado + (z.hasta - z.creado) / 2
          order by z.hasta limit 1)
      returning r.codigo as reto, r.titulo, r.tarea`;
    if (!t) return null;
    const hoy = MOMENTOS.find((m) => m.id === momento)?.hoy;
    return {
      title: hoy ? `Tu tarea de ${hoy} · ${t.titulo}` : `Tu tarea de la semana · ${t.titulo}`,
      body: t.tarea.length > 140 ? `${t.tarea.slice(0, 139)}…` : t.tarea,
      url: `/r/${t.reto}`,
      tag: `reto-tarea-${t.reto}`,
    };
  } catch {
    return null; // sin las tablas de los retos (una base nueva), no hay nada que recordar
  }
}

/**
 * Quién tiene pendiente el recordatorio de su tarea a una hora elegida (ya va por la mitad del reto): usuario → minuto
 * local del recordatorio. Lo usa la agenda de api/notificaciones.ts para despertar la base solo a esa hora.
 */
export async function tareasConMomento(sql: Sql): Promise<Map<string, number>> {
  try {
    const rows = await sql<{ usuario_id: string; momento: Momento }[]>`
      select distinct on (x.usuario_id) x.usuario_id, x.momento from reto_respuestas x join retos r on r.codigo = x.reto
      where x.usuario_id is not null and x.sumado and not x.recordado and x.momento is not null and r.tarea is not null
        and now() < r.hasta and now() >= r.creado + (r.hasta - r.creado) / 2
      order by x.usuario_id, r.hasta`;
    return new Map(rows.map((r) => [r.usuario_id, MOMENTOS.find((m) => m.id === r.momento)?.minuto ?? 0]));
  } catch {
    return new Map(); // sin las tablas de los retos
  }
}

/**
 * El repaso de mitad de semana: dos días después de terminar un reto, dos de sus preguntas otra vez (recordar días
 * después fija lo aprendido). Sale en lugar del aviso diario, una vez por reto, mientras el reto siga abierto.
 */
export async function avisoRepasoReto(sql: Sql, userId: string): Promise<Aviso | null> {
  try {
    const [t] = await sql<{ reto: string; titulo: string; tipo: TipoReto }[]>`
      update reto_respuestas x set repasado = true
      from retos r
      where x.reto = r.codigo and x.usuario_id = ${userId} and not x.repasado and x.terminado is not null
        and x.terminado <= now() - interval '2 days' and now() < r.hasta and r.tipo <> 'dia'
        and x.ctid = (
          select y.ctid from reto_respuestas y join retos z on z.codigo = y.reto
          where y.usuario_id = ${userId} and not y.repasado and y.terminado is not null
            and y.terminado <= now() - interval '2 days' and now() < z.hasta and z.tipo <> 'dia'
          order by y.terminado desc limit 1)
      returning r.codigo as reto, r.titulo, r.tipo`;
    if (!t) return null;
    return {
      title: `Repaso · ${t.titulo}`,
      body: t.tipo === 'mensaje' ? '¿Te acuerdas? Dos preguntas del mensaje, en un minuto.' : '¿Te acuerdas? Dos preguntas del capítulo, en un minuto.',
      url: `/reto/${t.reto}?repaso=1`,
      tag: `reto-repaso-${t.reto}`,
    };
  } catch {
    return null;
  }
}

export function retosActions({ auth, quien: quienEs, fail, codigoDe, libros }: Helpers) {
  return {
    /**
     * El reto de un día de La Biblia en un año ({ anio, dia } desde 0): su código, o los capítulos que aún no tienen
     * preguntas. Sin cuenta también: solo lo busca o lo arma con lo que ya está.
     */
    async retoDelDia({ sql, body }: Ctx) {
      if (!anioValido(body.anio) || !diaValido(body.dia)) throw fail('Ese día no existe', 400);
      return asegurarDia(sql, body.anio, body.dia, libros, body.sinJuego === true);
    },

    /** Un reto: lo que ve la persona según su avance. Sin cuenta, con el id del teléfono. */
    async retoVer({ sql, body, request }: Ctx) {
      const yo = await quienEs(sql, request);
      const q = quienDe(yo, body, fail);
      const r = await fila(sql, body.codigo, fail);
      return { reto: await vista(sql, r, yo, q, { por: body.por, codigoDe }) };
    },

    /** Los retos abiertos que me tocan: el de la semana, los de mis grupos, los que empecé y los míos. */
    async retosParaMi({ sql, body, request }: Ctx) {
      const yo = await quienEs(sql, request);
      const q = quienDe(yo, body, fail);
      const hoy = typeof body.hoy === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.hoy) ? body.hoy : new Date().toISOString().slice(0, 10);
      const semana = await asegurarSemana(sql, hoy);
      const filas = await sql<Fila[]>`
        select * from retos r where r.hasta > now() and r.tipo <> 'dia' and (
          ${'codigo' in semana ? sql`r.codigo = ${semana.codigo} or` : sql``}
          exists (select 1 from reto_respuestas x where x.reto = r.codigo and x.quien = ${q})
          ${
            yo
              ? sql`or r.autor_id = ${yo.id}
                  or r.grupo_id in (select grupo_id from miembros where usuario_id = ${yo.id})
                  or r.grupos && array(select grupo_id from miembros where usuario_id = ${yo.id})`
              : sql``
          }
        ) order by (r.tipo = 'semana'), r.creado desc limit 6`;
      return {
        retos: await Promise.all(filas.map((r) => breve(sql, r, yo, q))),
        // Para retar desde la tarjeta: el enlace lleva mi código y así me avisa cuando alguien lo hace por mí.
        miCodigo: yo ? await codigoDe(sql, yo.id).catch(() => null) : null,
        ...('pendiente' in semana && { pendiente: semana.pendiente }),
      };
    },

    /** Responder una pregunta (en orden): vuelve la correcta, el versículo, los votos (3 o más) y el mensaje. */
    async retoResponder({ sql, body, request }: Ctx) {
      const yo = await quienEs(sql, request);
      const q = quienDe(yo, body, fail);
      const r = await fila(sql, body.codigo, fail);
      abierto(r, fail);
      const i = Number(body.pregunta);
      const opcion = Number(body.opcion);
      if (!Number.isInteger(i) || i < 0 || i >= r.preguntas.length) throw fail('Pregunta no válida');
      if (!Number.isInteger(opcion) || opcion < 0 || opcion >= r.preguntas[i].opciones.length) throw fail('Opción no válida');
      if (i === 0) {
        // Al empezar queda quién me lo pasó: su enlace (?por=) o, si no, el amigo que me invitó con un aviso.
        const retador = await retadorDe(sql, null, body.por, yo);
        const [invito] =
          retador || !yo
            ? []
            : await sql<{ de: string }[]>`
                select de from reto_invitaciones where reto = ${r.codigo} and para = ${yo.id} order by creado limit 1`;
        await sql`
          insert into reto_respuestas (reto, quien, usuario_id, invitado_por)
          values (${r.codigo}, ${q}, ${yo?.id ?? null}, ${retador?.id ?? invito?.de ?? null})
          on conflict (reto, quien) do update set invitado_por = coalesce(reto_respuestas.invitado_por, excluded.invitado_por)`;
      } else {
        await sql`
          insert into reto_respuestas (reto, quien, usuario_id) values (${r.codigo}, ${q}, ${yo?.id ?? null})
          on conflict (reto, quien) do nothing`;
      }
      const acierto = opcion === r.preguntas[i].correcta ? 1 : 0;
      // Solo la siguiente que falta: lo respondido no se cambia (y responder dos veces devuelve lo mismo).
      const [x] = await sql<{ elecciones: number[] }[]>`
        update reto_respuestas set elecciones = elecciones || ${sql.json([opcion])}, aciertos = aciertos + ${acierto}
        where reto = ${r.codigo} and quien = ${q} and jsonb_array_length(elecciones) = ${i}
        returning elecciones`;
      const elecciones = x?.elecciones ?? (await mia(sql, r.codigo, q))?.elecciones ?? [];
      if (elecciones.length <= i) throw fail('Responde las preguntas en orden', 409);
      return { resultado: resultado(r, i, elecciones[i], await votosDe(sql, r, i)) };
    },

    /** La pregunta abierta: guarda la mía, termina el reto y abre el muro. */
    async retoAbierta({ sql, body, request }: Ctx) {
      const yo = await quienEs(sql, request);
      const q = quienDe(yo, body, fail);
      const r = await fila(sql, body.codigo, fail);
      abierto(r, fail);
      const t = texto(body.texto, MAX_ABIERTA);
      if (!t) throw fail('Escribe tu respuesta');
      // Lo que no puede ir no se guarda; lo que suena a riesgo se guarda solo para quien lo escribió.
      const revision = await revisarTexto(sql, t, 'reto', (msg) => fail(msg, 400));
      const m = await mia(sql, r.codigo, q);
      if ((m?.elecciones.length ?? 0) < r.preguntas.length) throw fail('Responde primero las preguntas', 409);
      // Sin cuenta no hay nombre que mostrar: va como «Alguien».
      const anonima = !yo || body.anonima === true;
      await sql`
        update reto_respuestas set abierta = ${t}, anonima = ${anonima}, terminado = coalesce(terminado, now()),
          oculta = oculta or ${revision.tipo === 'riesgo'}
        where reto = ${r.codigo} and quien = ${q}`;
      // La primera vez que lo termina, le aviso a quien se lo pasó (una vez por persona) con cuántos van por él.
      if (m && !m.terminado && m.invitado_por && m.invitado_por !== yo?.id) {
        const [{ n }] = await sql<{ n: number }[]>`
          select count(*)::int as n from reto_respuestas where reto = ${r.codigo} and invitado_por = ${m.invitado_por} and terminado is not null`;
        // Su nombre solo si son amigos (como en todo Zarza); si no, «Alguien».
        const [amigo] = yo && !anonima ? await sql`select 1 where ${m.invitado_por}::uuid in (${amigosDe(sql, yo.id)})` : [];
        await notifyUser(sql, m.invitado_por, {
          title: `${yo && amigo ? nombreCorto(yo.nombre) : 'Alguien'} hizo el reto que le pasaste`,
          body: n > 1 ? `«${r.titulo}»: ya van ${n} personas que lo hicieron por ti.` : `«${r.titulo}»: entra a ver lo que respondió la comunidad.`,
          url: `/r/${r.codigo}`,
          tag: `reto-por-ti-${r.codigo}`,
        }).catch(() => {});
      }
      return { reto: await vista(sql, r, yo, q, { codigoDe }) };
    },

    /** «Me sumo» a la tarea de la semana (o ya no). */
    async retoSumarse({ sql, body, request }: Ctx) {
      const yo = await quienEs(sql, request);
      const q = quienDe(yo, body, fail);
      const r = await fila(sql, body.codigo, fail);
      if (!r.tarea) throw fail('Este reto no tiene tarea');
      const sumado = body.sumado !== false;
      // Cuándo la hará (mañana, mediodía o noche): el recordatorio llega a esa hora. Sin «momento», se queda el que tenía.
      const momento = sumado ? momentoDe(body.momento) : null;
      await sql`
        insert into reto_respuestas (reto, quien, usuario_id, sumado, momento) values (${r.codigo}, ${q}, ${yo?.id ?? null}, ${sumado}, ${momento})
        on conflict (reto, quien) do update set sumado = excluded.sumado,
          momento = ${'momento' in body || !sumado ? sql`excluded.momento` : sql`reto_respuestas.momento`}`;
      return { sumados: await sumados(sql, r), sumado, momento };
    },

    /**
     * «Hazlo con un amigo»: le llega un aviso a un amigo (con amistad aceptada) para hacer el mismo reto. Una vez por
     * reto y amigo, y nunca a quien ya lo terminó.
     */
    async retoInvitar({ sql, body, request }: Ctx) {
      const yo = await auth(sql, request);
      const r = await fila(sql, body.codigo, fail);
      abierto(r, fail);
      const para = typeof body.amigo === 'string' ? body.amigo : '';
      const [amigo] = await sql<{ id: string }[]>`
        select u.id from usuarios u where u.id::text = ${para} and u.id in (${amigosDe(sql, yo.id)})`;
      if (!amigo) throw fail('Solo puedes invitar a tus amigos', 403);
      const [ya] = await sql`select 1 from reto_respuestas where reto = ${r.codigo} and usuario_id = ${amigo.id} and terminado is not null`;
      if (ya) return { invitado: false, yaLoHizo: true };
      const [nueva] = await sql`
        insert into reto_invitaciones (reto, de, para) values (${r.codigo}, ${yo.id}, ${amigo.id}) on conflict do nothing returning 1`;
      if (nueva)
        await notifyUser(sql, amigo.id, {
          title: `${nombreCorto(yo.nombre)} te invita a un reto`,
          body: `«${r.titulo}»: ${r.preguntas.length + 1} preguntas para hacer juntos esta semana.`,
          url: `/r/${r.codigo}`,
          tag: `reto-invita-${r.codigo}`,
        }).catch(() => {});
      return { invitado: true, yaLoHizo: false };
    },

    /** El reto del mensaje de un evento (la congregación lo ve al final, sin cuenta). */
    async retoDeEvento({ sql, body }: Ctx) {
      const ev = typeof body.evento === 'string' ? body.evento.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
      if (!ev) return { reto: null };
      const [r] = await sql<{ codigo: string; titulo: string; preguntas: number }[]>`
        select codigo, titulo, jsonb_array_length(preguntas) + 1 as preguntas from retos
        where evento = ${ev} and hasta > now() order by creado desc limit 1`;
      return { reto: r ?? null };
    },

    /**
     * Crear (o, con «codigo», cambiar) un reto del mensaje o de un grupo. El del grupo toma las preguntas del repaso
     * del capítulo que la IA ya preparó; si no está, responde «pendiente» para que la app lo pida y vuelva.
     */
    async retoCrear({ sql, body, request }: Ctx) {
      const yo = await auth(sql, request);
      const tipo = body.tipo === 'grupo' ? 'grupo' : body.tipo === 'mensaje' ? 'mensaje' : null;
      if (!tipo) throw fail('Tipo de reto no válido');
      const mios = Array.isArray(body.grupos) ? body.grupos.filter((g): g is string => typeof g === 'string').slice(0, 20) : [];
      const grupos = mios.length
        ? (
            await sql<{ grupo_id: string }[]>`
              select grupo_id from miembros where usuario_id = ${yo.id} and grupo_id::text = any(${mios}::text[])`
          ).map((g) => g.grupo_id)
        : [];
      let preguntas: PreguntaRepaso[] | null;
      let libro: string | null = null;
      let capitulo: number | null = null;
      let pasaje = texto(body.pasaje, 60) || null;
      let grupoId: string | null = null;
      let de: string;
      if (tipo === 'grupo') {
        grupoId = grupos[0] ?? null;
        if (!grupoId) throw fail('Elige uno de tus grupos');
        libro = typeof body.libro === 'string' ? body.libro.toLowerCase().slice(0, 8) : '';
        capitulo = Number(body.capitulo);
        if (!libro || !Number.isInteger(capitulo) || capitulo < 1) throw fail('Elige un capítulo');
        preguntas = await repasoGuardado(sql, libro, capitulo);
        if (!preguntas) return { pendiente: { libro, capitulo } };
        const [g] = await sql<{ nombre: string }[]>`select nombre from grupos where id = ${grupoId}`;
        de = g?.nombre ?? nombreCorto(yo.nombre);
      } else {
        preguntas = limpiarPreguntas(body.preguntas);
        if (!preguntas) throw fail('El reto necesita de 3 a 8 preguntas, cada una con su respuesta correcta.');
        de = texto(body.de, 60) || yo.iglesia?.trim() || yo.nombre;
      }
      const titulo = texto(body.titulo, MAX_TITULO_RETO) || pasaje || 'Reto';
      pasaje ??= titulo;
      const abiertaTexto = texto(body.abierta, MAX_ABIERTA) || abiertaDe(pasaje);
      const tarea = body.tarea === null ? null : texto(body.tarea, MAX_TAREA) || (tipo === 'grupo' ? tareaDe(pasaje) : null);
      const dias = Math.min(DIAS_RETO.max, Math.max(DIAS_RETO.min, Math.round(Number(body.dias) || DIAS_RETO.porDefecto)));
      const evento = typeof body.evento === 'string' ? body.evento.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || null : null;
      const mensaje = texto(body.mensaje, 64) || null;

      // Cambiar uno mío: mismas respuestas guardadas; si cambian las preguntas, las elecciones viejas ya no sirven.
      if (typeof body.codigo === 'string' && body.codigo) {
        const r = await fila(sql, body.codigo, fail);
        if (r.autor_id !== yo.id) throw fail('Solo quien creó el reto puede cambiarlo', 403);
        const cambianPreguntas = JSON.stringify(r.preguntas) !== JSON.stringify(preguntas);
        await sql.begin(async (tx) => {
          await tx`
            update retos set titulo = ${titulo}, pasaje = ${pasaje}, preguntas = ${tx.json(preguntas as never)}, abierta = ${abiertaTexto},
              tarea = ${tarea}, de = ${de}, grupos = ${grupos}::uuid[], evento = coalesce(${evento}, evento),
              hasta = greatest(hasta, creado + ${`${dias} days`}::interval)
            where codigo = ${r.codigo}`;
          if (cambianPreguntas) await tx`update reto_respuestas set elecciones = '[]', aciertos = 0, terminado = null where reto = ${r.codigo}`;
        });
        const nuevos = grupos.filter((g) => !r.grupos.includes(g));
        if (nuevos.length) await avisarGrupos(sql, (await fila(sql, r.codigo, fail)), yo, nuevos);
        return { codigo: r.codigo };
      }

      for (let intento = 0; intento < 5; intento++) {
        const codigo = nuevoCodigo();
        const [r] = await sql<Fila[]>`
          insert into retos (codigo, tipo, titulo, pasaje, libro, capitulo, preguntas, abierta, tarea, de, autor_id, grupo_id, grupos, evento, mensaje, hasta)
          values (${codigo}, ${tipo}, ${titulo}, ${pasaje}, ${libro}, ${capitulo}, ${sql.json(preguntas as never)}, ${abiertaTexto}, ${tarea},
            ${de}, ${yo.id}, ${grupoId}, ${grupos}::uuid[], ${evento}, ${mensaje}, now() + ${`${dias} days`}::interval)
          on conflict (codigo) do nothing returning *`;
        if (!r) continue;
        await avisarGrupos(sql, r, yo, grupos);
        return { codigo };
      }
      throw fail('No se pudo crear el reto. Inténtalo de nuevo.', 500);
    },

    /** «Cómo va» para quien lo creó: cuántos, cada pregunta con sus votos y todas las respuestas (también ocultas). */
    async retoComoVa({ sql, body, request }: Ctx) {
      const yo = await auth(sql, request);
      const r = await fila(sql, body.codigo, fail);
      if (r.autor_id !== yo.id) throw fail('Solo quien creó el reto ve cómo va', 403);
      const [c] = await sql<{ participantes: number; terminaron: number; sumados: number; abiertas: number }[]>`
        select count(*)::int as participantes, count(terminado)::int as terminaron, count(*) filter (where sumado)::int as sumados,
          count(abierta)::int as abiertas
        from reto_respuestas where reto = ${r.codigo} and (jsonb_array_length(elecciones) > 0 or sumado)`;
      const como: ComoVa = {
        ...c,
        preguntas: await Promise.all(
          r.preguntas.map(async (q, i) => ({ texto: q.texto, opciones: q.opciones, correcta: q.correcta, votos: await votosDe(sql, r, i) })),
        ),
        muro: await muro(sql, r, yo, `u:${yo.id}`, true),
        original: { preguntas: r.preguntas, abierta: r.abierta, tarea: r.tarea },
      };
      return { reto: await vista(sql, r, yo, `u:${yo.id}`), comoVa: como };
    },

    /** Quien creó el reto oculta (o vuelve a mostrar) una respuesta del muro. */
    async retoOcultar({ sql, body, request }: Ctx) {
      const yo = await auth(sql, request);
      const r = await fila(sql, body.codigo, fail);
      if (r.autor_id !== yo.id) throw fail('Solo quien creó el reto puede ocultar respuestas', 403);
      await sql`update reto_respuestas set oculta = ${body.oculta !== false} where reto = ${r.codigo} and id = ${Number(body.id)}`;
      return { ok: true };
    },

    /** Quien lo creó lo cierra antes de tiempo. */
    async retoCerrar({ sql, body, request }: Ctx) {
      const yo = await auth(sql, request);
      const r = await fila(sql, body.codigo, fail);
      if (r.autor_id !== yo.id) throw fail('Solo quien creó el reto puede cerrarlo', 403);
      await sql`update retos set hasta = least(hasta, now()) where codigo = ${r.codigo}`;
      return { ok: true };
    },
  };
}
