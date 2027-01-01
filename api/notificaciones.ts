// Función de Vercel para las notificaciones push (de la web y de la app nativa): guarda la suscripción de cada dispositivo con
// sus preferencias, y manda el recordatorio diario a la hora que cada quien eligió.
//
// Funciona sin cuenta (el recordatorio de lectura es para todos). Si la petición trae la llave de sesión,
// la suscripción queda unida a la cuenta y recibe también los avisos de la comunidad (api/comunidades.ts).
// La dirección de la suscripción (endpoint) es secreta y sirve de identificador del dispositivo.
//
// Todo va por POST con {"accion": "...", ...}. El recordatorio diario lo dispara un programador externo cada
// 15 minutos con GET /api/notificaciones?accion=enviar (o POST {"accion":"enviar"}): se puede llamar de más sin
// problema, porque cada dispositivo recibe un solo recordatorio al día.
//
// El despertador («Despertar con la Biblia», src/lib/despertarTexto.ts) sale en la misma ronda: a su hora, en
// sus días, con prioridad alta, y otra vez si la persona tocó «10 minutos más». Para que suene a su minuto
// el programador debe llamar cada minuto (cada 15 minutos puede llegar hasta 15 minutos tarde).

import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import postgres from 'postgres';

import { dailyMessage, DiaReto, enSilencio, EstadoAvisos, HORA_POR_DEFECTO, horaLabel, isDue, localNow, validZone } from '../src/lib/avisosTexto';
import { especialToca } from '../src/lib/avisoEspecial';
import { despertarDue, despertarMessage, POSPONER_MINUTOS, validDias } from '../src/lib/despertarTexto';
import { proximoAviso, rachaToca, REVISAR_CADA, tareaToca } from '../src/lib/avisosAgenda';
import { MOMENTOS } from '../src/lib/retoTexto';
import { enRiesgo, FINAL_MAXIMO, FINAL_MINIMO, HORA_FINAL, rachaMessage, rachasDe, TIPOS_RACHA } from '../src/lib/rachaTexto';
import { isExpoToken, PUSH_SCHEMA, sendMany, sendPush, Suscripcion, validEndpoint, vapid } from './_push';
import { correoNavidadAutomatico, correoVueltaAutomatico } from './_correoVuelta';
import { avisoSemana, esDomingo } from './_semana';
import { avisoRepasoReto, avisoTareaReto, tareasConMomento } from './_retos';
import { migrar } from './_esquema';
import { idiomaDe } from './_idioma';
// Sus avisos y errores también quedan en los registros de Quilate (30 días).
import './_quilate';

const DB_URL = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;

type Sql = ReturnType<typeof postgres>;
type Json = Record<string, unknown>;
type Fila = Suscripcion & {
  zona: string;
  hora: number;
  lectura: boolean;
  tarjetas: boolean;
  reto: boolean;
  racha: boolean;
  estado: EstadoAvisos;
  enviado: string | null;
  racha_enviado: string | null;
  racha_habitual: boolean;
  racha_final: number | null;
  racha_final_enviado: string | null;
  diario_enviado: string | null;
  despertar: number | null;
  despertar_dias: number;
  despertar_enviado: string | null;
  pospuesto: Date | null;
  silencio_desde: number | null;
  silencio_hasta: number | null;
  usuario_id: string | null;
  comunidad: boolean;
  tarea_minuto?: number | null;
  especiales?: Set<string>;
};

class Fail extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/**
 * Hasta cuándo (ms) no toca ningún aviso, según la última ronda de esta instancia. Mientras tanto, la llamada de cada
 * minuto del programador no toca la base, y Neon puede dormirse (src/lib/avisosAgenda.ts). Cualquier cambio de avisos
 * que pase por esta instancia la borra; los que pasen por otra se ven a más tardar en REVISAR_CADA minutos.
 */
// Los nombres de los libros, para el «Seguir con Juan 3» del correo de regreso.
const DATA_DIR = process.env.DATA_DIR ?? join(process.cwd(), 'dist', 'data');
let librosCache: Promise<{ id: string; name: string }[]> | null = null;
const libros = () => (librosCache ??= readFile(join(DATA_DIR, 'books.json'), 'utf8').then((raw) => JSON.parse(raw) as { id: string; name: string }[]));

let nadaHasta = 0;

/** Para las pruebas, que cambian la base por detrás: la próxima ronda vuelve a mirarla. */
export const olvidarAgenda = () => void (nadaHasta = 0);

let sql: Sql | null = null;
let ready: Promise<unknown> | null = null;

async function db() {
  if (!DB_URL) throw new Fail('Falta conectar la base de datos en el servidor.', 503);
  sql ??= postgres(DB_URL, { max: 3, idle_timeout: 20, onnotice: () => {} });
  ready ??= migrar(sql, PUSH_SCHEMA).catch((err) => {
    ready = null;
    throw err;
  });
  await ready;
  return sql;
}

/** La cuenta de la llave de sesión, si viene y es válida (sin cuenta también se puede suscribir). */
async function accountOf(sql: Sql, request: Request): Promise<string | null> {
  const key = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!key) return null;
  try {
    const [row] = await sql<{ usuario_id: string }[]>`
      select usuario_id from sesiones where llave_hash = ${createHash('sha256').update(key).digest('hex')}`;
    return row?.usuario_id ?? null;
  } catch {
    // Aún no existen las tablas de la comunidad: nadie tiene cuenta todavía.
    return null;
  }
}

function endpointOf(value: unknown) {
  if (!validEndpoint(value)) throw new Fail('Este navegador no dio una suscripción válida');
  return value;
}

/** Claves de la suscripción: p256dh es un punto P-256 sin comprimir (65 bytes) y auth, 16 bytes. */
function keysOf(value: unknown) {
  const k = (value ?? {}) as Json;
  const bytes = (v: unknown) => (typeof v === 'string' && /^[A-Za-z0-9_-]+=*$/.test(v) ? Buffer.from(v, 'base64url') : null);
  const p256dh = bytes(k.p256dh);
  const auth = bytes(k.auth);
  if (!p256dh || p256dh.length !== 65 || p256dh[0] !== 4 || !auth || auth.length !== 16) {
    throw new Fail('Este navegador no dio una suscripción válida');
  }
  return { p256dh: p256dh.toString('base64url'), auth: auth.toString('base64url') };
}

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isMinute = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 1440;

/** El horario de silencio que manda el dispositivo: {desde, hasta}, o null si está apagado. */
function silencioOf(v: unknown): { desde: number; hasta: number } | null {
  const s = (v ?? {}) as Json;
  if (s.activo !== true || !isMinute(s.desde) || !isMinute(s.hasta) || s.desde === s.hasta) return null;
  return { desde: s.desde, hasta: s.hasta };
}

/** El despertador que manda el dispositivo: {hora, dias}, o null si está apagado. */
function despertarOf(v: unknown): { hora: number; dias: number } | null {
  const d = (v && typeof v === 'object' ? v : {}) as Json;
  if (d.activo === false || !isMinute(d.hora)) return null;
  return { hora: d.hora, dias: validDias(d.dias) ? d.dias : 127 };
}
/** El último aviso de la racha: un minuto entre las 7 y las 11:30 de la noche, null si está apagado. Sin dato (apps viejas), a las 10. */
function finalOf(v: unknown): number | null {
  if (v === null) return null;
  return isMinute(v) && v >= FINAL_MINIMO && v <= FINAL_MAXIMO ? v : HORA_FINAL;
}
const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
/** Solo rutas de la propia app («/juan/3»): el aviso no debe poder abrir otro sitio. */
const path = (v: unknown) => (typeof v === 'string' && /^\/(?!\/)[^\s\\]{0,199}$/.test(v) ? v : undefined);

/** Lo que manda el dispositivo, limpio y con tamaños acotados. */
export function cleanEstado(raw: unknown): EstadoAvisos {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Json;
  const out: EstadoAvisos = {};
  if (isDate(r.leido)) out.leido = r.leido;
  const lectura = (r.lectura ?? {}) as Json;
  const lt = str(lectura.titulo, 60);
  const lu = path(lectura.url);
  if (lt && lu) out.lectura = { titulo: lt, url: lu };
  const plan = (r.plan ?? null) as Json | null;
  const pt = plan && str(plan.titulo, 60);
  const pl = plan && str(plan.lectura, 60);
  const pu = plan && path(plan.url);
  if (plan && pt && pl && pu) {
    const n = (v: unknown) => (Number.isInteger(v) && (v as number) > 0 && (v as number) < 2000 ? (v as number) : undefined);
    const dia = n(plan.dia);
    const de = n(plan.de);
    out.plan = { titulo: pt, lectura: pl, url: pu, ...(dia && de && dia <= de ? { dia, de } : {}), ...(isDate(plan.hecho) ? { hecho: plan.hecho } : {}) };
  }
  if (Array.isArray(r.tarjetas)) out.tarjetas = r.tarjetas.filter(isDate).sort().slice(0, 500);
  const reto = (r.reto ?? null) as Json | null;
  const rt = reto && str(reto.titulo, 60);
  const ru = reto && path(reto.url);
  if (reto && rt && ru && Array.isArray(reto.dias)) {
    const dias: DiaReto[] = (reto.dias as Json[])
      .filter((d) => d && isDate(d.fecha) && Number.isInteger(d.dia) && (d.dia as number) > 0 && (d.dia as number) < 400)
      .slice(0, 60)
      .map((d) => ({ fecha: d.fecha as string, dia: d.dia as number, titulo: str(d.titulo, 80), lectura: str(d.lectura, 60) }));
    out.reto = { titulo: rt, icono: str(reto.icono, 4), url: ru, dias };
  }
  const racha = (r.racha ?? null) as Json | null;
  if (racha && Number.isInteger(racha.dias) && (racha.dias as number) > 0 && (racha.dias as number) < 100_000 && isDate(racha.vence)) {
    out.racha = { dias: racha.dias as number, vence: racha.vence };
  }
  if (Array.isArray(r.rachas)) {
    out.rachas = (r.rachas as Json[])
      .filter((x) => x && TIPOS_RACHA.includes(x.tipo as never) && Number.isInteger(x.dias) && (x.dias as number) > 0 && (x.dias as number) < 100_000 && isDate(x.vence))
      .slice(0, TIPOS_RACHA.length)
      .map((x) => ({ dias: x.dias as number, vence: x.vence as string, tipo: x.tipo as (typeof TIPOS_RACHA)[number] }));
  }
  if (isMinute(r.habitual)) out.habitual = r.habitual;
  if (isDate(r.abierta)) out.abierta = r.abierta;
  return out;
}

type Action = (ctx: { sql: Sql; body: Json; request: Request }) => Promise<Json>;

const actions: Record<string, Action> = {
  async clave({ sql }) {
    return { clave: (await vapid(sql)).publicKey };
  },

  /** Crea o cambia la suscripción de este dispositivo con sus preferencias. */
  async guardar({ sql, body, request }) {
    const sub = (body.suscripcion ?? {}) as Json;
    const endpoint = endpointOf(sub.endpoint);
    // El token de Expo de la app nativa no lleva claves: el servicio de Expo cifra por su cuenta.
    const { p256dh, auth } = isExpoToken(endpoint) ? { p256dh: '', auth: '' } : keysOf(sub.keys);
    const zona = validZone(body.zona) ? body.zona : 'UTC';
    const hora = isMinute(body.hora) ? body.hora : HORA_POR_DEFECTO;
    const despertar = despertarOf(body.despertar);
    const silencio = silencioOf(body.silencio);
    const avisos = (body.avisos ?? {}) as Json;
    const flag = (k: string) => avisos[k] !== false;
    const estado = cleanEstado(body.estado);
    const rachaHabitual = body.rachaHabitual !== false;
    const rachaFinal = finalOf(body.rachaFinal);
    const usuario = await accountOf(sql, request);
    const idioma = idiomaDe(request);
    // Si la hora elegida ya pasó hoy, el primer recordatorio llega mañana (no justo al activarlas).
    const [prev] = await sql<{ hora: number; enviado: string | null; despertar: number | null; despertar_enviado: string | null }[]>`
      select hora, enviado::text as enviado, despertar, despertar_enviado::text as despertar_enviado
      from suscripciones where endpoint = ${endpoint}`;
    const now = localNow(zona);
    const enviado = prev && prev.hora === hora ? prev.enviado : now.minutos >= hora ? now.fecha : null;
    // Igual con el despertador: si su hora ya pasó hoy, el primero suena mañana.
    const despertarEnviado = !despertar
      ? null
      : prev && prev.despertar === despertar.hora
        ? prev.despertar_enviado
        : now.minutos >= despertar.hora
          ? now.fecha
          : null;
    await sql`
      insert into suscripciones (endpoint, p256dh, auth, usuario_id, zona, hora, lectura, tarjetas, reto, racha, comunidad, estado, enviado,
        despertar, despertar_dias, despertar_enviado, silencio_desde, silencio_hasta, racha_habitual, racha_final, idioma)
      values (${endpoint}, ${p256dh}, ${auth}, ${usuario}, ${zona}, ${hora}, ${flag('lectura')}, ${flag('tarjetas')},
        ${flag('reto')}, ${flag('racha')}, ${flag('comunidad')}, ${sql.json(estado as postgres.JSONValue)}, ${enviado},
        ${despertar?.hora ?? null}, ${despertar?.dias ?? 127}, ${despertarEnviado}, ${silencio?.desde ?? null}, ${silencio?.hasta ?? null},
        ${rachaHabitual}, ${rachaFinal}, ${idioma})
      on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, usuario_id = excluded.usuario_id,
        zona = excluded.zona, hora = excluded.hora, lectura = excluded.lectura, tarjetas = excluded.tarjetas,
        reto = excluded.reto, racha = excluded.racha, comunidad = excluded.comunidad, estado = excluded.estado, enviado = excluded.enviado,
        despertar = excluded.despertar, despertar_dias = excluded.despertar_dias, despertar_enviado = excluded.despertar_enviado,
        silencio_desde = excluded.silencio_desde, silencio_hasta = excluded.silencio_hasta,
        racha_habitual = excluded.racha_habitual, racha_final = excluded.racha_final, idioma = excluded.idioma,
        pospuesto = case when excluded.despertar is null then null else suscripciones.pospuesto end,
        actualizado = now()`;
    return { cuenta: Boolean(usuario) };
  },

  /** Las preferencias guardadas de un dispositivo, para recuperarlas si la app perdió sus datos. */
  async leer({ sql, body }) {
    const [s] = await sql<
      {
        hora: number;
        lectura: boolean;
        tarjetas: boolean;
        reto: boolean;
        racha: boolean;
        comunidad: boolean;
        despertar: number | null;
        despertar_dias: number;
        silencio_desde: number | null;
        silencio_hasta: number | null;
        racha_habitual: boolean;
        racha_final: number | null;
      }[]
    >`
      select hora, lectura, tarjetas, reto, racha, comunidad, despertar, despertar_dias, silencio_desde, silencio_hasta,
        racha_habitual, racha_final
      from suscripciones where endpoint = ${endpointOf(body.endpoint)}`;
    if (!s) return { existe: false };
    const { hora, despertar, despertar_dias, silencio_desde, silencio_hasta, racha_habitual, racha_final, ...avisos } = s;
    return {
      existe: true,
      hora,
      rachaHabitual: racha_habitual,
      rachaFinal: racha_final,
      avisos,
      despertar: despertar == null ? null : { hora: despertar, dias: despertar_dias },
      silencio: silencio_desde == null || silencio_hasta == null ? null : { desde: silencio_desde, hasta: silencio_hasta },
    };
  },

  /** Al leer, repasar o cambiar de plan, el dispositivo pone al día lo que sabe el servidor. */
  async estado({ sql, body, request }) {
    const endpoint = endpointOf(body.endpoint);
    // También el idioma: al cambiarlo en la app, la app se recarga y manda el estado, y los avisos siguen ese idioma.
    const rows = await sql`
      update suscripciones set estado = ${sql.json(cleanEstado(body.estado) as postgres.JSONValue)}, idioma = ${idiomaDe(request)}, actualizado = now()
      where endpoint = ${endpoint} returning 1`;
    return { existe: rows.length > 0 };
  },

  /** «10 minutos más» desde el aviso del despertador (lo pide el service worker). */
  async posponer({ sql, body }) {
    const rows = await sql`
      update suscripciones set pospuesto = now() + make_interval(mins => ${POSPONER_MINUTOS})
      where endpoint = ${endpointOf(body.endpoint)} and despertar is not null returning 1`;
    if (!rows.length) throw new Fail('Este dispositivo no tiene despertador', 404);
    return { minutos: POSPONER_MINUTOS };
  },

  async quitar({ sql, body }) {
    await sql`delete from suscripciones where endpoint = ${endpointOf(body.endpoint)}`;
    return {};
  },

  async probar({ sql, body }) {
    const endpoint = endpointOf(body.endpoint);
    const [s] = await sql<Fila[]>`select endpoint, p256dh, auth, idioma, hora from suscripciones where endpoint = ${endpoint}`;
    if (!s) throw new Fail('Primero activa las notificaciones', 404);
    const { hora, parte } = horaLabel(s.hora);
    const result = await sendPush(
      s,
      { title: '¡Listo! Las notificaciones funcionan', body: `Te recordaremos tu lectura cada día a las ${hora} ${parte}.`, url: '/notificaciones', tag: 'prueba' },
      await vapid(sql),
    );
    if (result === 'caducada') {
      await sql`delete from suscripciones where endpoint = ${endpoint}`;
      throw new Fail('El navegador dio de baja este dispositivo. Vuelve a activarlas.', 410);
    }
    if (result !== 'ok') throw new Fail('No se pudo enviar la prueba. Inténtalo en un momento.', 502);
    return { enviado: true };
  },

  /** El recordatorio diario de quien ya llegó a su hora. Se puede llamar de más: uno por día y dispositivo. */
  async enviar({ sql }) {
    // Una sola ronda a la vez aunque el programador llame dos veces seguidas.
    const [turn] = await sql`
      insert into ajustes (clave, valor) values ('ultimo_envio', now()::text)
      on conflict (clave) do update set valor = now()::text where ajustes.valor::timestamptz < now() - interval '50 seconds'
      returning 1`;
    if (!turn) {
      // Otra instancia hizo la ronda hace menos de un minuto: aquí se vuelve a mirar en un rato.
      nadaHasta = Date.now() + 5 * 60_000;
      return { enviados: 0, pausa: true };
    }
    // «enviado» como texto: es una fecha local y no debe moverse con la zona del servidor.
    const subs = await sql<Fila[]>`
      select endpoint, p256dh, auth, idioma, zona, hora, lectura, tarjetas, reto, racha, estado, enviado::text as enviado,
        racha_enviado::text as racha_enviado, racha_habitual, racha_final, racha_final_enviado::text as racha_final_enviado, diario_enviado::text as diario_enviado, despertar, despertar_dias, despertar_enviado::text as despertar_enviado, pospuesto,
        silencio_desde, silencio_hasta, usuario_id, comunidad
      from suscripciones where lectura or tarjetas or reto or racha or despertar is not null or pospuesto is not null`;
    // Quien eligió a qué hora hará la tarea de un reto: ese recordatorio va a esa hora (y la agenda despierta la base).
    const tareas = await tareasConMomento(sql);
    for (const s of subs) s.tarea_minuto = s.usuario_id && s.comunidad ? (tareas.get(s.usuario_id) ?? null) : null;
    // Los avisos especiales (Año Nuevo) que ya recibió cada dispositivo.
    const especiales = await sql<{ endpoint: string; clave: string }[]>`select endpoint, clave from avisos_especiales`;
    for (const s of subs) s.especiales = new Set();
    const porEndpoint = new Map(subs.map((s) => [s.endpoint, s]));
    for (const e of especiales) porEndpoint.get(e.endpoint)?.especiales?.add(e.clave);
    const now = new Date();
    const keys = await vapid(sql);
    let enviados = 0;
    let despertados = 0;
    let rachas = 0;
    let especialesEnviados = 0;
    for (let i = 0; i < subs.length; i += 50) {
      await Promise.all(
        subs.slice(i, i + 50).map(async (s) => {
          const alarma = despertarDue(s, now);
          if (alarma.due) {
            // Como el recordatorio: se marca antes de enviar, para que nunca suene dos veces.
            await sql`
              update suscripciones set pospuesto = null,
                despertar_enviado = ${alarma.pospuesto ? sql`despertar_enviado` : alarma.fecha}
              where endpoint = ${s.endpoint}`;
            // La fila en memoria queda como en la base, para calcular bien la agenda.
            s.pospuesto = null;
            if (!alarma.pospuesto) s.despertar_enviado = alarma.fecha;
            const aviso = despertarMessage({ lectura: s.estado?.lectura?.titulo, pospuesto: alarma.pospuesto });
            // Media hora de vida: un despertador que llega tarde ya no sirve.
            const r = await sendPush(s, aviso, keys, 30 * 60, 'high');
            if (r === 'caducada') return void (await sql`delete from suscripciones where endpoint = ${s.endpoint}`);
            if (r === 'ok') despertados++;
          }
          // El último día de una racha, si aún no la cuidó: a su hora de siempre y, el último, antes de dormir.
          const local = localNow(s.zona, now);
          // Los avisos de la racha no suenan en el horario de silencio (el recordatorio y el despertador van a la hora elegida).
          const momento = s.racha && !enSilencio(local.minutos, s.silencio_desde, s.silencio_hasta) ? rachaToca(s, local) : null;
          if (momento) {
            // El último aviso también cierra el de su hora: nunca llegan los dos juntos.
            await sql`
              update suscripciones set racha_enviado = ${local.fecha}
                ${momento === 'final' ? sql`, racha_final_enviado = ${local.fecha}` : sql``}
              where endpoint = ${s.endpoint}`;
            s.racha_enviado = local.fecha;
            if (momento === 'final') s.racha_final_enviado = local.fecha;
            // Máximo dos avisos al día: si el recordatorio ya llegó hoy, el de su hora sobra (queda el último, antes de dormir).
            const sobra = momento === 'habitual' && s.diario_enviado === local.fecha;
            const aviso = sobra ? null : rachaMessage(rachasDe(s.estado), momento, local.fecha, s.estado?.lectura);
            const [r] = aviso ? await sendMany(sql, [s], aviso) : [];
            if (r === 'ok') rachas++;
          }
          // La tarea del reto, a la hora que eligió (una vez por reto; en otro dispositivo ya no queda nada que mandar).
          if (s.usuario_id && tareaToca(s, local)) {
            const momento = MOMENTOS.find((m) => m.minuto === s.tarea_minuto)?.id ?? null;
            s.tarea_minuto = null;
            const aviso = momento ? await avisoTareaReto(sql, s.usuario_id, momento) : null;
            if (aviso) await sendMany(sql, [s], aviso);
          }
          // El saludo de una fecha especial, una sola vez. Si su recordatorio toca ahora mismo, el saludo lo reemplaza.
          const especial = especialToca(s, local, s.especiales ?? new Set());
          if (especial) {
            const [marcado] = await sql`
              insert into avisos_especiales (endpoint, clave) values (${s.endpoint}, ${especial.clave})
              on conflict do nothing returning 1`;
            s.especiales?.add(especial.clave);
            if (marcado) {
              const diario = (s.lectura || s.tarjetas || s.reto) && isDue(s, now);
              if (diario && diario.due) {
                await sql`update suscripciones set enviado = ${diario.fecha}, diario_enviado = ${diario.fecha} where endpoint = ${s.endpoint}`;
                s.enviado = diario.fecha;
              }
              const [r] = await sendMany(sql, [s], especial.aviso);
              if (r === 'ok') especialesEnviados++;
              if (diario && diario.due) return;
            }
          }
          if (!(s.lectura || s.tarjetas || s.reto)) return;
          const { due, fecha } = isDue(s, now);
          if (!due) return;
          // Se marca antes de enviar: si algo falla, mejor un aviso de menos que uno repetido.
          await sql`update suscripciones set enviado = ${fecha} where endpoint = ${s.endpoint}`;
          s.enviado = fecha;
          // Máximo dos avisos al día. El día que una racha se puede perder queda guardado el último de la racha: si el de su
          // hora ya llegó, este recordatorio sobra, y el resumen del domingo espera a la semana siguiente.
          const riesgo = s.racha && enRiesgo(rachasDe(s.estado), fecha).length > 0;
          if (riesgo && s.racha_enviado === fecha) return;
          // El domingo, con el recordatorio, el resumen de la semana en Comunidad (un aviso en vez de muchos sueltos).
          if (!riesgo && s.usuario_id && s.comunidad && esDomingo(fecha)) {
            const semana = await avisoSemana(sql, s.usuario_id);
            if (semana) await sendMany(sql, [s], semana);
          }
          // A mitad de un reto, a quien se sumó a su tarea: el recordatorio de hoy es la tarea (uno en vez de dos).
          // Si no, dos días después de terminar un reto, el repaso: dos de sus preguntas otra vez.
          const tarea = s.usuario_id && s.comunidad ? await avisoTareaReto(sql, s.usuario_id) : null;
          const repaso = !tarea && s.usuario_id && s.comunidad ? await avisoRepasoReto(sql, s.usuario_id) : null;
          const aviso = tarea ?? repaso ?? dailyMessage(s.estado ?? {}, s, fecha, (s.idioma ?? 'es') === 'es');
          if (!aviso) return;
          await sql`update suscripciones set diario_enviado = ${fecha} where endpoint = ${s.endpoint}`;
          const [r] = await sendMany(sql, [s], aviso);
          if (r === 'ok') enviados++;
        }),
      );
    }
    // El correo de regreso sale solo, una vez al día, en la primera ronda desde las 10 a. m. de Colombia.
    const correos = await correoVueltaAutomatico(sql, libros).catch((err) => {
      console.error('correo de regreso automático', err);
      return null;
    });
    // Hasta el próximo aviso (o REVISAR_CADA minutos) las llamadas del programador no despiertan la base.
    nadaHasta = proximoAviso(subs, now, now.getTime() + REVISAR_CADA * 60_000);
    return { enviados, despertados, rachas, especiales: especialesEnviados, revisados: subs.length, correos: correos?.enviados ?? 0, proximo: new Date(nadaHasta).toISOString() };
  },
};

async function run(accion: unknown, body: Json, request: Request) {
  const action = typeof accion === 'string' && Object.hasOwn(actions, accion) ? actions[accion] : undefined;
  if (!action) return Response.json({ error: 'Acción no válida' }, { status: 400 });
  if (accion === 'enviar') {
    if (Date.now() < nadaHasta) return Response.json({ enviados: 0, dormida: true }, { headers: { 'Cache-Control': 'no-store' } });
  } else if (accion !== 'leer' && accion !== 'probar') {
    // guardar, estado, posponer o quitar pueden adelantar el próximo aviso: la siguiente ronda mira la base.
    nadaHasta = 0;
  }
  try {
    const result = await action({ sql: await db(), body, request });
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    if (err instanceof Fail) return Response.json({ error: err.message }, { status: err.status });
    console.error('notificaciones', accion, err);
    return Response.json({ error: 'Algo falló en el servidor. Inténtalo de nuevo.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let body: Json;
  try {
    body = (await request.json()) as Json;
  } catch {
    return Response.json({ error: 'JSON no válido' }, { status: 400 });
  }
  return run(body.accion, body, request);
}

/** Para el programador: GET /api/notificaciones?accion=enviar. */
export async function GET(request: Request) {
  const accion = new URL(request.url).searchParams.get('accion');
  if (accion === 'correoVuelta') return correoDelDia();
  if (accion !== 'enviar') return Response.json({ error: 'Acción no válida' }, { status: 400 });
  return run(accion, {}, request);
}

/**
 * El correo de regreso del día, desde el cron de Vercel (vercel.json, 15:05 UTC = 10:05 a. m. de Colombia).
 * La ronda de avisos corre en Cloud Run (servidor/), que no tiene la llave de Resend: por eso el correo sale de aquí.
 * Llamarla de más no hace daño: el candado `correo_vuelta_dia` deja un solo envío al día.
 */
async function correoDelDia() {
  try {
    const sql = await db();
    // El 25 de diciembre, antes, el saludo de Navidad (ese día y el 26 no sale el de regreso).
    const navidad = await correoNavidadAutomatico(sql).catch((err) => {
      console.error('correo de Navidad', err);
      return { error: true };
    });
    const r = await correoVueltaAutomatico(sql, libros);
    return Response.json({ ...(r ?? { enviados: 0, omitido: true }), ...(navidad ? { navidad } : {}) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('correo de regreso automático', err);
    return Response.json({ error: 'Algo falló en el servidor.' }, { status: 500 });
  }
}
