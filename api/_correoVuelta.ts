// El correo de regreso (src/lib/correoVueltaTexto.ts): a quien tiene cuenta, entró hace al menos 3 días y lleva
// DIAS_SIN_VOLVER días sin leer, sincronizar ni preguntar a la IA. Como mucho uno cada 30 días por persona.
//
// Sale solo una vez al día, desde las 10 a. m. de Colombia, en la ronda de avisos (api/notificaciones.ts) (Mike,
// 2026-12-15: «no debería esperar por mí»). Desde /cuidar → Uso se ve la vista previa, se manda una prueba y se puede
// adelantar el envío del día. Quien cuida nunca lo recibe. A quien no vuelve, como mucho tres seguidos y nunca más.
// La baja va con un enlace firmado (zarzabiblia.com/correos?u=…&f=…), sin entrar a la cuenta, y se puede deshacer.
//
// El guion bajo hace que Vercel no la publique como función: sus acciones van por /api/comunidades.

import { createHmac, timingSafeEqual } from 'node:crypto';

import type postgres from 'postgres';

import { correoNavidad } from '../src/lib/correoNavidadTexto';
import { correoVuelta, SITIO } from '../src/lib/correoVueltaTexto';
import { chapterHref } from '../src/lib/routes';
import { diaSql, HOY_SQL } from './_dia';
import { cuidadores, esCuidador } from './_senales';

type Sql = ReturnType<typeof postgres>;
type Json = Record<string, unknown>;
type Ctx = { sql: Sql; body: Json; request: Request };
type Yo = { id: string; correo: string | null };

/** Días sin actividad para recibir el correo. */
export const DIAS_SIN_VOLVER = 7;
/** Días mínimos entre dos correos de regreso a la misma persona. */
export const DIAS_ENTRE_CORREOS = 30;
/** Tope por envío (el plan gratis de Resend deja 100 correos al día). */
export const MAX_POR_ENVIO = 90;
/** Correos seguidos sin que la persona vuelva: después de estos, ya no se le escribe más. */
export const MAX_SIN_RESPUESTA = 3;
/** Hora de Colombia desde la que sale el envío automático del día. */
export const HORA_AUTOMATICO = 10;

const REMITENTE = 'Zarza <soporte@zarzabiblia.com>';

/** Los correos de un solo envío (Navidad): quién ya lo recibió. */
const TABLA_ESPECIALES = `
create table if not exists correos_especiales (
  usuario_id uuid not null references usuarios on delete cascade,
  clave text not null,
  enviado timestamptz not null default now(),
  resend_id text,
  primary key (usuario_id, clave)
);`;

export const CORREO_VUELTA_SCHEMA = `
alter table usuarios add column if not exists sin_correos boolean not null default false;
alter table usuarios add column if not exists idioma text not null default 'es';
create table if not exists correos_vuelta (
  usuario_id uuid not null references usuarios on delete cascade,
  enviado timestamptz not null default now(),
  resend_id text
);
create index if not exists correos_vuelta_usuario on correos_vuelta (usuario_id, enviado);
${TABLA_ESPECIALES}`;


/**
 * El correo de Navidad (src/lib/correoNavidadTexto.ts, Mike 2026-12-23): una vez a cada cuenta, el 25 de diciembre.
 * Lo mandan los crons del correo de regreso (vercel.json): 15:05 UTC (10:05 a. m.) y, como Resend gratis deja 100
 * correos al día (por día UTC), el resto a las 00:05 UTC del 26 (7:05 p. m. del 25 en Colombia).
 */
export const NAVIDAD = { clave: 'navidad-2026', dia: '2026-12-25' };
/** Días en que no sale el correo de regreso, para no mandar dos correos ni pasar el tope de Resend. */
export const SIN_CORREO_VUELTA = new Set(['2026-12-25', '2026-12-26']);

const SECRETO = () => process.env.AUTH_SECRET || process.env.FIRMA_SECRETO || 'zarza-firma-local';

/** La firma del enlace de baja de una cuenta: solo quien recibió el correo puede darse de baja. */
export const firmaBaja = (usuario: string) => createHmac('sha256', SECRETO()).update(`baja-correos:${usuario}`).digest('base64url').slice(0, 24);

function bajaValida(usuario: unknown, firma: unknown): usuario is string {
  if (typeof usuario !== 'string' || !/^[0-9a-f-]{36}$/i.test(usuario) || typeof firma !== 'string') return false;
  const a = Buffer.from(firmaBaja(usuario));
  const b = Buffer.from(firma);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const enlaceBaja = (usuario: string) => `${SITIO}/correos?u=${usuario}&f=${firmaBaja(usuario)}`;

type Elegible = { id: string; nombre: string; correo: string; libro: string | null; capitulo: number | null };

/** Quienes recibirían el correo hoy: con correo, sin baja, no cuidadores, con días sin volver y sin correo reciente. */
export async function elegibles(sql: Sql): Promise<Elegible[]> {
  const hoy = sql.unsafe(HOY_SQL);
  // La actividad: leer, sincronizar el progreso o preguntar a la IA (lo mismo que «activas» en /cuidar).
  const fuentes: string[] = [];
  for (const [tabla, dia] of [
    ['lecturas', 'dia'],
    ['lampara', 'dia'],
    ['datos', diaSql('to_timestamp(t / 1000.0)')],
  ] as const) {
    const ok = await sql.unsafe(`select 1 from ${tabla} limit 0`).then(
      () => true,
      () => false,
    );
    if (ok) fuentes.push(`select usuario_id, ${dia} as dia from ${tabla}`);
  }
  const actividad = sql.unsafe(fuentes.length ? fuentes.join(' union all ') : 'select null::uuid as usuario_id, null::date as dia where false');
  return sql<Elegible[]>`
    with a as (${actividad}), ultima as (select usuario_id, max(dia) as dia from a group by 1)
    select u.id, u.nombre, u.correo, l.libro, l.capitulo
    from usuarios u
    left join ultima on ultima.usuario_id = u.id
    left join lateral (select libro, capitulo from lecturas where usuario_id = u.id order by dia desc limit 1) l on true
    where u.correo is not null and u.correo like '%@%' and not u.sin_correos
      -- Solo en español por ahora: el correo muestra estudios y datos que aún no están traducidos.
      and u.idioma = 'es'
      and not (lower(u.correo) = any(${cuidadores()}::text[]))
      and u.creado < now() - interval '3 days'
      and greatest(coalesce(ultima.dia, ${sql.unsafe(diaSql('u.creado'))}), ${sql.unsafe(diaSql('u.creado'))}) <= ${hoy} - ${DIAS_SIN_VOLVER}::int
      and not exists (select 1 from correos_vuelta c where c.usuario_id = u.id and c.enviado > now() - make_interval(days => ${DIAS_ENTRE_CORREOS}))
      and (select count(*) from correos_vuelta c where c.usuario_id = u.id
        and c.enviado >= coalesce(ultima.dia, ${sql.unsafe(diaSql('u.creado'))})) < ${MAX_SIN_RESPUESTA}
    order by u.creado
    limit ${MAX_POR_ENVIO}`;
}

async function correoDe(persona: Pick<Elegible, 'id' | 'nombre' | 'libro' | 'capitulo'>, hoy: string, libros: () => Promise<{ id: string; name: string }[]>) {
  let lectura: { titulo: string; url: string } | null = null;
  if (persona.libro && persona.capitulo) {
    const libro = (await libros().catch(() => [])).find((b) => b.id === persona.libro);
    // Si terminó el libro, igual le ofrecemos el último que leyó: siempre se puede volver a escuchar.
    if (libro) lectura = { titulo: `${libro.name} ${persona.capitulo}`, url: chapterHref(libro.id, persona.capitulo) };
  }
  return correoVuelta({ nombre: persona.nombre, lectura, hoy, baja: enlaceBaja(persona.id) });
}

async function enviarResend(correos: { to: string; subject: string; text: string; html: string; baja: string }[]) {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error('Falta RESEND_API_KEY');
  const res = await fetch('https://api.resend.com/emails/batch', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(
      correos.map((c) => ({
        from: process.env.RESEND_FROM || REMITENTE,
        to: [c.to],
        subject: c.subject,
        text: c.text,
        html: c.html,
        // Para el botón «Cancelar suscripción» de Gmail y otros.
        headers: { 'List-Unsubscribe': `<${c.baja}>, <mailto:soporte@zarzabiblia.com?subject=Baja>` },
      })),
    ),
  });
  if (!res.ok) throw new Error(`Resend respondió ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const json = (await res.json().catch(() => ({}))) as { data?: { id: string }[] };
  return json.data ?? [];
}

type Destino = { id: string; nombre: string; correo: string };

/** Quienes aún no reciben el correo de Navidad: todas las cuentas en español con correo y sin baja. */
const pendientesNavidad = (sql: Sql, limite: number) => sql<Destino[]>`
  select u.id, u.nombre, u.correo from usuarios u
  where u.correo is not null and u.correo like '%@%' and not u.sin_correos and u.idioma = 'es'
    and not exists (select 1 from correos_especiales c where c.usuario_id = u.id and c.clave = ${NAVIDAD.clave})
  order by u.creado
  limit ${limite}`;

/**
 * Envía el correo de Navidad a quienes falten, hasta MAX_POR_ENVIO por llamada. Cada persona se aparta en
 * correos_especiales antes de enviar (on conflict: dos llamadas a la vez no repiten), y si Resend falla se suelta.
 */
export async function correoNavidadAutomatico(sql: Sql, horaDePrueba?: { hoy: string; hora: number }) {
  if (!process.env.RESEND_API_KEY) return null;
  const [ahora] = horaDePrueba
    ? [horaDePrueba]
    : await sql<{ hoy: string; hora: number }[]>`
      select ${sql.unsafe(HOY_SQL)}::text as hoy, extract(hour from now() at time zone 'America/Bogota')::int as hora`;
  if (ahora.hoy !== NAVIDAD.dia || ahora.hora < 9) return null;
  // El cron no pasa por la migración de api/comunidades: la tabla se asegura aquí.
  await sql.unsafe(TABLA_ESPECIALES);
  const lista = await pendientesNavidad(sql, MAX_POR_ENVIO);
  let enviados = 0;
  for (let i = 0; i < lista.length; i += 50) {
    const apartados = await sql<{ usuario_id: string }[]>`
      insert into correos_especiales ${sql(lista.slice(i, i + 50).map((p) => ({ usuario_id: p.id, clave: NAVIDAD.clave })))}
      on conflict do nothing returning usuario_id`;
    const tanda = lista.slice(i, i + 50).filter((p) => apartados.some((a) => a.usuario_id === p.id));
    if (!tanda.length) continue;
    try {
      const ids = await enviarResend(tanda.map((p) => ({ to: p.correo, baja: enlaceBaja(p.id), ...correoNavidad({ nombre: p.nombre, baja: enlaceBaja(p.id) }) })));
      enviados += tanda.length;
      for (const [j, r] of ids.entries()) {
        if (r?.id) await sql`update correos_especiales set resend_id = ${r.id} where usuario_id = ${tanda[j].id} and clave = ${NAVIDAD.clave}`;
      }
    } catch (err) {
      console.error('correo de Navidad', err);
      await sql`delete from correos_especiales where clave = ${NAVIDAD.clave} and resend_id is null and usuario_id = any(${tanda.map((p) => p.id)}::uuid[])`;
      break;
    }
  }
  const faltan = (await pendientesNavidad(sql, 10000)).length;
  console.warn(`correo de Navidad: ${enviados} enviados, faltan ${faltan}`);
  return { enviados, faltan };
}

const hoyDe = async (sql: Sql) => (await sql<{ hoy: string }[]>`select ${sql.unsafe(HOY_SQL)}::text as hoy`)[0].hoy;

type Libros = () => Promise<{ id: string; name: string }[]>;

/** Envía el correo a una lista, en tandas de 50, y anota cada envío. Si Resend falla, para y deshace la tanda. */
async function enviarLista(sql: Sql, lista: Elegible[], hoy: string, libros: Libros) {
  let enviados = 0;
  for (let i = 0; i < lista.length; i += 50) {
    const tanda = lista.slice(i, i + 50);
    const correos = await Promise.all(tanda.map(async (p) => ({ to: p.correo, baja: enlaceBaja(p.id), ...(await correoDe(p, hoy, libros)) })));
    // Se anotan antes de enviar: si algo falla, mejor un correo de menos que uno repetido.
    await sql`insert into correos_vuelta ${sql(tanda.map((p) => ({ usuario_id: p.id })))}`;
    try {
      const ids = await enviarResend(correos);
      enviados += tanda.length;
      for (const [j, r] of ids.entries()) {
        if (r?.id) await sql`update correos_vuelta set resend_id = ${r.id} where usuario_id = ${tanda[j].id} and resend_id is null`;
      }
    } catch (err) {
      console.error('correo de regreso', err);
      await sql`delete from correos_vuelta where usuario_id = any(${tanda.map((p) => p.id)}::uuid[]) and resend_id is null and enviado > now() - interval '5 minutes'`;
      return { enviados, error: true };
    }
  }
  return { enviados, error: false };
}

/**
 * El envío automático: una vez al día, desde las HORA_AUTOMATICO de Colombia, a quienes toque. Lo llama cada ronda
 * de avisos; casi siempre sale enseguida porque ya se hizo hoy. Si Resend falla, se intenta en la ronda siguiente.
 */
export async function correoVueltaAutomatico(sql: Sql, libros: Libros, horaDePrueba?: number) {
  if (!process.env.RESEND_API_KEY) return null;
  const [ahora] = await sql<{ hoy: string; hora: number }[]>`
    select ${sql.unsafe(HOY_SQL)}::text as hoy, extract(hour from now() at time zone 'America/Bogota')::int as hora`;
  if ((horaDePrueba ?? ahora.hora) < HORA_AUTOMATICO) return null;
  if (SIN_CORREO_VUELTA.has(ahora.hoy)) return null;
  // Una sola vez al día aunque haya dos rondas a la vez: quien gana la fila hace el envío.
  const [turno] = await sql`
    insert into ajustes (clave, valor) values ('correo_vuelta_dia', ${ahora.hoy})
    on conflict (clave) do update set valor = excluded.valor where ajustes.valor <> excluded.valor
    returning 1`;
  if (!turno) return null;
  let r = { enviados: 0, error: false, personas: 0 };
  try {
    const lista = await elegibles(sql);
    r = { personas: lista.length, ...(lista.length ? await enviarLista(sql, lista, ahora.hoy, libros) : { enviados: 0, error: false }) };
  } catch (err) {
    console.error('correo de regreso automático: falló antes de enviar', err);
    r.error = true;
  }
  // Lo que hizo hoy, para verlo en /cuidar y en los registros (Quilate).
  await anotarUltimo(sql, { dia: ahora.hoy, personas: r.personas, enviados: r.enviados, error: r.error });
  console.warn(`correo de regreso automático: ${r.enviados} de ${r.personas} enviados${r.error ? ' (falló)' : ''}`);
  // Si algo falló, se suelta el día para reintentar en la próxima ronda (lo ya enviado no se repite: quedó anotado).
  if (r.error) await sql`update ajustes set valor = '' where clave = 'correo_vuelta_dia'`;
  return r;
}

export type UltimoAutomatico = { dia: string; personas: number; enviados: number; error: boolean; hora?: string };

async function anotarUltimo(sql: Sql, u: UltimoAutomatico) {
  const valor = JSON.stringify({ ...u, hora: new Date().toISOString() });
  await sql`insert into ajustes (clave, valor) values ('correo_vuelta_ultimo', ${valor}) on conflict (clave) do update set valor = excluded.valor`;
}

async function leerUltimo(sql: Sql): Promise<UltimoAutomatico | null> {
  const [row] = await sql<{ valor: string }[]>`select valor from ajustes where clave = 'correo_vuelta_ultimo'`.catch(() => []);
  try {
    return row ? (JSON.parse(row.valor) as UltimoAutomatico) : null;
  } catch {
    return null;
  }
}

export function correoVueltaActions(deps: {
  auth: (sql: Sql, request: Request) => Promise<Yo>;
  fail: (message: string, status?: number) => Error;
  books: () => Promise<{ id: string; name: string; chapters: number }[]>;
}): Record<string, (ctx: Ctx) => Promise<Json>> {
  async function cuidador(sql: Sql, request: Request) {
    const yo = await deps.auth(sql, request);
    if (!esCuidador(yo.correo)) throw deps.fail('Solo quienes cuidan Zarza pueden ver esto.', 403);
    return yo;
  }

  return {
    /**
     * /cuidar → Correo. modo «ver»: cuántas personas lo recibirían y la vista previa (con los datos de la primera, o de
     * ejemplo). «probar»: se lo manda a quien cuida. «enviar» (con confirmar = cuántas vio): a todas las de la lista.
     */
    async cuidarCorreoVuelta({ sql, body, request }) {
      const yo = await cuidador(sql, request);
      const hoy = await hoyDe(sql);
      const lista = await elegibles(sql);
      const [{ enviados30 }] = await sql<{ enviados30: number }[]>`
        select count(*)::int as "enviados30" from correos_vuelta where enviado > now() - interval '30 days'`;
      const [{ bajas }] = await sql<{ bajas: number }[]>`select count(*)::int as bajas from usuarios where sin_correos`;
      const ejemplo = lista[0] ?? { id: yo.id, nombre: 'Ana', libro: 'jhn', capitulo: 3 };
      const vista = await correoDe(ejemplo, hoy, deps.books);

      if (body.modo === 'probar') {
        if (!yo.correo) throw deps.fail('Tu cuenta no tiene correo.');
        const [mio] = await sql<{ nombre: string }[]>`select nombre from usuarios where id = ${yo.id}`;
        const c = await correoDe({ id: yo.id, nombre: mio?.nombre ?? '', libro: 'jhn', capitulo: 3 }, hoy, deps.books);
        await enviarResend([{ to: yo.correo, ...c, subject: `[Prueba] ${c.subject}`, baja: enlaceBaja(yo.id) }]).catch((err) => {
          console.error('correo de regreso (prueba)', err);
          throw deps.fail('No se pudo enviar la prueba. Revisa la clave de Resend.', 502);
        });
        return { probado: yo.correo };
      }

      if (body.modo === 'probarNavidad') {
        if (!yo.correo) throw deps.fail('Tu cuenta no tiene correo.');
        const [mio] = await sql<{ nombre: string }[]>`select nombre from usuarios where id = ${yo.id}`;
        const c = correoNavidad({ nombre: mio?.nombre ?? '', baja: enlaceBaja(yo.id) });
        await enviarResend([{ to: yo.correo, ...c, subject: `[Prueba] ${c.subject}`, baja: enlaceBaja(yo.id) }]).catch((err) => {
          console.error('correo de Navidad (prueba)', err);
          throw deps.fail('No se pudo enviar la prueba. Revisa la clave de Resend.', 502);
        });
        return { probado: yo.correo };
      }

      if (body.modo === 'enviar') {
        // Se envía solo a la lista que se vio: si cambió mientras tanto, hay que volver a mirarla.
        if (body.confirmar !== lista.length || !lista.length) throw deps.fail('La lista cambió. Vuelve a mirarla antes de enviar.', 409);
        const r = await enviarLista(sql, lista, hoy, deps.books);
        if (r.error) throw deps.fail(`Se enviaron ${r.enviados} y luego falló Resend. Inténtalo de nuevo en un momento.`, 502);
        const enviados = r.enviados;
        return { enviados };
      }

      return {
        personas: lista.length,
        enviados30,
        ultimoAutomatico: await leerUltimo(sql),
        horaAutomatico: HORA_AUTOMATICO,
        maxSinRespuesta: MAX_SIN_RESPUESTA,
        bajas,
        diasSinVolver: DIAS_SIN_VOLVER,
        diasEntre: DIAS_ENTRE_CORREOS,
        vista: { asunto: vista.subject, texto: vista.text, html: vista.html },
      };
    },

    /** La baja desde el enlace del correo (zarzabiblia.com/correos), sin cuenta. `volver` la deshace. */
    async correosBaja({ sql, body }) {
      if (!bajaValida(body.u, body.f)) throw deps.fail('Este enlace no es válido.', 400);
      const sin = body.volver !== true;
      const rows = await sql`update usuarios set sin_correos = ${sin} where id = ${body.u} returning 1`;
      if (!rows.length) throw deps.fail('Esta cuenta ya no existe.', 404);
      return { sinCorreos: sin };
    },
  };
}
