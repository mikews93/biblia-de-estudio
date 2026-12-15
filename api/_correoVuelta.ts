// El correo de regreso (src/lib/correoVueltaTexto.ts): a quien tiene cuenta, entró hace al menos 3 días y lleva
// DIAS_SIN_VOLVER días sin leer, sincronizar ni preguntar a la IA. Como mucho uno cada 30 días por persona.
//
// Nunca sale solo: lo envía quien cuida Zarza desde /cuidar → Correo, después de ver cuántas personas son y la vista
// previa, y de mandarse una prueba (Mike, 2026-12-15: ningún correo sin su OK). Quien cuida nunca lo recibe.
// La baja va con un enlace firmado (zarzabiblia.com/correos?u=…&f=…), sin entrar a la cuenta, y se puede deshacer.
//
// El guion bajo hace que Vercel no la publique como función: sus acciones van por /api/comunidades.

import { createHmac, timingSafeEqual } from 'node:crypto';

import type postgres from 'postgres';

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

const REMITENTE = 'Zarza <soporte@zarzabiblia.com>';

export const CORREO_VUELTA_SCHEMA = `
alter table usuarios add column if not exists sin_correos boolean not null default false;
create table if not exists correos_vuelta (
  usuario_id uuid not null references usuarios on delete cascade,
  enviado timestamptz not null default now(),
  resend_id text
);
create index if not exists correos_vuelta_usuario on correos_vuelta (usuario_id, enviado);`;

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
      and not (lower(u.correo) = any(${cuidadores()}::text[]))
      and u.creado < now() - interval '3 days'
      and greatest(coalesce(ultima.dia, ${sql.unsafe(diaSql('u.creado'))}), ${sql.unsafe(diaSql('u.creado'))}) <= ${hoy} - ${DIAS_SIN_VOLVER}::int
      and not exists (select 1 from correos_vuelta c where c.usuario_id = u.id and c.enviado > now() - make_interval(days => ${DIAS_ENTRE_CORREOS}))
    order by u.creado
    limit ${MAX_POR_ENVIO}`;
}

async function correoDe(
  persona: Pick<Elegible, 'id' | 'nombre' | 'libro' | 'capitulo'>,
  hoy: string,
  libros: () => Promise<{ id: string; name: string }[]>,
) {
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

const hoyDe = async (sql: Sql) => (await sql<{ hoy: string }[]>`select ${sql.unsafe(HOY_SQL)}::text as hoy`)[0].hoy;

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

      if (body.modo === 'enviar') {
        // Se envía solo a la lista que se vio: si cambió mientras tanto, hay que volver a mirarla.
        if (body.confirmar !== lista.length || !lista.length) throw deps.fail('La lista cambió. Vuelve a mirarla antes de enviar.', 409);
        let enviados = 0;
        for (let i = 0; i < lista.length; i += 50) {
          const tanda = lista.slice(i, i + 50);
          const correos = await Promise.all(
            tanda.map(async (p) => ({ to: p.correo, baja: enlaceBaja(p.id), ...(await correoDe(p, hoy, deps.books)) })),
          );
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
            throw deps.fail(`Se enviaron ${enviados} y luego falló Resend. Inténtalo de nuevo en un momento.`, 502);
          }
        }
        return { enviados };
      }

      return {
        personas: lista.length,
        enviados30,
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
