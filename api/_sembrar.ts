// Sembradores: quien aporta a Zarza (Google Play en Android, Stripe en la web) recibe más de lo que cuesta dinero
// mientras su aporte esté vigente (Mike, 2026-12-09). Un aporte mensual vale mientras se renueve; uno de una vez,
// DIAS_UNA_VEZ días. Los topes por nivel están abajo (NIVELES) y se usan en api/_cuenta.ts, api/podcast-grabado.ts y
// api/dramatizado.ts. El tope de toda la app no cambia: lo pagan los mismos aportes.
//
// - Google Play: la app manda el token de la compra («sembrarPlay») y aquí se comprueba con la API de Google Play
//   (cuenta de servicio en GOOGLE_PLAY_CUENTA_SERVICIO, el JSON entero). La compra lleva el id ofuscado de la cuenta
//   (cuentaPlay), así que un token de otra cuenta no sirve. Sin esa variable se acepta a prueba (verificado = false)
//   y se avisa en los registros.
// - Stripe: los enlaces de pago llevan ?client_reference_id=<id de la cuenta> y Stripe avisa a
//   /api/comunidades?stripe=1 (firma con STRIPE_WEBHOOK_SECRET). Los eventos: checkout.session.completed (aporte
//   nuevo), invoice.paid (renovación) y customer.subscription.deleted (fin).
//
// El guion bajo hace que Vercel no la publique como función.

import { createHash, createHmac, createSign, timingSafeEqual } from 'node:crypto';
import type postgres from 'postgres';

import { migrar } from './_esquema';
import { premioDe } from './_premiosAnio';
import { esCuidador } from './_senales';

type Sql = ReturnType<typeof postgres>;
type Json = Record<string, unknown>;
type Ctx = { sql: Sql; body: Json; request: Request };
type User = { id: string };

/** Días que vale un aporte de una vez. */
export const DIAS_UNA_VEZ = Number(process.env.SEMBRADOR_DIAS_UNA_VEZ ?? 30);
/** Días de gracia tras el fin del periodo de un aporte mensual (los cobros a veces llegan tarde). */
const GRACIA_DIAS = 3;

/**
 * Lo que tiene un sembrador cada día según su aporte vigente más alto (Mike, 2026-12-10: el tope crece con el aporte).
 * Quien no siembra: 15 preguntas, 10 estudios, 3 pódcasts y 1 dramatizado. Un aporte vigente sin monto anotado cuenta
 * como el de 1 USD. src/lib/sostener.ts (NIVELES) lo repite para la página de sembrar: si se cambia aquí, allí también.
 */
export const NIVELES = [
  { desde: 5, preguntas: 40, estudios: 20, podcast: 8, dramatizado: 3 },
  { desde: 3, preguntas: 30, estudios: 15, podcast: 5, dramatizado: 2 },
  { desde: 0, preguntas: 20, estudios: 12, podcast: 3, dramatizado: 1 },
] as const;
export type Tope = 'preguntas' | 'estudios' | 'podcast' | 'dramatizado';

const PAQUETE = 'com.migueblanco.zarza';
const UNA_VEZ = new Set(['sembrar_1', 'sembrar_3', 'sembrar_5']);
const MENSUAL = new Set(['sembrar_mes_1', 'sembrar_mes_3', 'sembrar_mes_5']);

export const SEMBRAR_SCHEMA = `
create table if not exists sembradores (
  referencia text primary key,
  usuario_id uuid not null references usuarios on delete cascade,
  fuente text not null,
  producto text,
  mensual boolean not null default false,
  hasta timestamptz not null,
  verificado boolean not null default true,
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
create index if not exists sembradores_usuario on sembradores (usuario_id, hasta);
alter table sembradores add column if not exists monto numeric not null default 0;
`;

let listo: Promise<unknown> | null = null;
const asegurar = (sql: Sql) =>
  (listo ??= migrar(sql, SEMBRAR_SCHEMA).catch((err) => {
    listo = null;
    throw err;
  }));

/** Hasta cuándo siembra esta cuenta, o null si no tiene un aporte vigente. */
export async function sembradorHasta(sql: Sql, usuarioId: string): Promise<Date | null> {
  try {
    await asegurar(sql);
    const [row] = await sql<{ hasta: Date | null }[]>`
      select max(hasta) as hasta from sembradores where usuario_id = ${usuarioId} and hasta > now()`;
    return row?.hasta ?? null;
  } catch (err) {
    // Si falla, la persona tiene el tope de todos: es un regalo, no un requisito.
    console.error('sembradores', err);
    return null;
  }
}

/** El aporte vigente más alto de esta cuenta, en USD (0 si no siembra). */
export async function sembradorMonto(sql: Sql, usuarioId: string): Promise<number> {
  try {
    await asegurar(sql);
    const [row] = await sql<{ monto: string | null }[]>`
      select max(monto) as monto from sembradores where usuario_id = ${usuarioId} and hasta > now()`;
    return Number(row?.monto ?? 0);
  } catch (err) {
    console.error('sembradores', err);
    return 0;
  }
}

/** Monto en USD de un producto de Play: sembrar_3, sembrar_mes_5… */
export const montoPlay = (producto: string) => Number(/_(\d+)$/.exec(producto)?.[1] ?? 0);

/**
 * El tope del día para esta cuenta: el de todos, el de su nivel de sembrador si su aporte está vigente, o el que regala
 * La Biblia en un año por sus etapas (api/_premiosAnio.ts), el más alto.
 */
export async function topeCon(sql: Sql, usuarioId: string | null | undefined, base: number, cual: Tope) {
  if (!usuarioId) return base;
  const premio = await premioDe(sql, usuarioId);
  let tope = Math.max(base, premio?.[cual] ?? 0);
  if (!(await sembradorHasta(sql, usuarioId))) return tope;
  const monto = await sembradorMonto(sql, usuarioId);
  const nivel = NIVELES.find((n) => monto >= n.desde) ?? NIVELES[NIVELES.length - 1];
  tope = Math.max(tope, nivel[cual]);
  return tope;
}

// El modelo de la IA según quién la pide (Mike, 2026-12-10): Opus para quien siembra y para quienes cuidan Zarza
// (CUIDADORES); Sonnet, a mitad de precio, para el resto y para quien no tiene cuenta. Lo que se guarda para todos
// queda con el modelo de quien lo pidió primero.
export const MODELO_ALTO = process.env.MODELO_ALTO ?? 'claude-opus-5-5';
export const MODELO_BASE = process.env.MODELO_BASE ?? 'claude-sonnet-5-5';

/** El modelo de IA para esta cuenta: MODELO_ALTO si siembra o cuida Zarza, si no MODELO_BASE. */
export async function modeloDe(sql: Sql, usuarioId: string | null | undefined): Promise<string> {
  if (!usuarioId) return MODELO_BASE;
  try {
    const [u] = await sql<{ correo: string | null }[]>`select correo from usuarios where id = ${usuarioId}`;
    if (esCuidador(u?.correo)) return MODELO_ALTO;
  } catch (err) {
    console.error('modelo', err);
  }
  if ((await premioDe(sql, usuarioId))?.modeloAlto) return MODELO_ALTO;
  return (await sembradorHasta(sql, usuarioId)) ? MODELO_ALTO : MODELO_BASE;
}

/** El id que va en la compra de Google Play (obfuscatedAccountId): no deja ver el de la cuenta. */
export const cuentaPlay = (usuarioId: string) => createHash('sha256').update(`zarza:${usuarioId}`).digest('hex');

// --- Google Play ---

let tokenGoogle: { valor: string; vence: number } | null = null;

/** Un token de acceso para la API de Google Play con la cuenta de servicio, o null si no está configurada. */
async function accesoGoogle(): Promise<string | null> {
  const raw = process.env.GOOGLE_PLAY_CUENTA_SERVICIO;
  if (!raw) return null;
  if (tokenGoogle && tokenGoogle.vence > Date.now() + 60_000) return tokenGoogle.valor;
  const cuenta = JSON.parse(raw) as { client_email: string; private_key: string };
  const ahora = Math.floor(Date.now() / 1000);
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const sinFirma = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: cuenta.client_email,
    scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: 'https://oauth2.googleapis.com/token',
    iat: ahora,
    exp: ahora + 3600,
  })}`;
  const firma = createSign('RSA-SHA256').update(sinFirma).sign(cuenta.private_key, 'base64url');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${sinFirma}.${firma}` }),
  });
  if (!res.ok) throw new Error(`Google OAuth ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const json = (await res.json()) as { access_token: string; expires_in: number };
  tokenGoogle = { valor: json.access_token, vence: Date.now() + json.expires_in * 1000 };
  return tokenGoogle.valor;
}

type CompraPlay = { valida: boolean; hasta: Date; cuenta?: string | null };

/** Comprueba la compra con Google Play: si vale, de qué cuenta es y hasta cuándo da el beneficio. */
async function comprobarPlay(producto: string, token: string, acceso: string): Promise<CompraPlay> {
  const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PAQUETE}/purchases`;
  const headers = { Authorization: `Bearer ${acceso}` };
  if (MENSUAL.has(producto)) {
    const res = await fetch(`${base}/subscriptionsv2/tokens/${encodeURIComponent(token)}`, { headers });
    if (!res.ok) throw new Error(`Google Play ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const s = (await res.json()) as {
      subscriptionState?: string;
      lineItems?: { productId: string; expiryTime?: string }[];
      externalAccountIdentifiers?: { obfuscatedExternalAccountId?: string };
    };
    const linea = s.lineItems?.find((l) => l.productId === producto);
    const vence = linea?.expiryTime ? new Date(linea.expiryTime) : new Date(0);
    // Cancelada sigue valiendo hasta el fin del periodo pagado; en espera o vencida, no.
    const estados = ['SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', 'SUBSCRIPTION_STATE_CANCELED'];
    return {
      valida: !!linea && estados.includes(s.subscriptionState ?? ''),
      hasta: new Date(vence.getTime() + GRACIA_DIAS * 86_400_000),
      cuenta: s.externalAccountIdentifiers?.obfuscatedExternalAccountId,
    };
  }
  const res = await fetch(`${base}/products/${producto}/tokens/${encodeURIComponent(token)}`, { headers });
  if (!res.ok) throw new Error(`Google Play ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const p = (await res.json()) as { purchaseState?: number; purchaseTimeMillis?: string; obfuscatedExternalAccountId?: string };
  const cuando = Number(p.purchaseTimeMillis ?? Date.now());
  return { valida: p.purchaseState === 0, hasta: new Date(cuando + DIAS_UNA_VEZ * 86_400_000), cuenta: p.obfuscatedExternalAccountId };
}

// --- Stripe ---

/** Comprueba la firma de Stripe (cabecera Stripe-Signature: t=…,v1=…) sobre el cuerpo tal cual llegó. */
export function firmaStripeValida(cuerpo: string, cabecera: string | null, secreto: string, ahora = Date.now()) {
  if (!cabecera) return false;
  const partes = Object.fromEntries(cabecera.split(',').map((p) => p.split('=') as [string, string]));
  const t = Number(partes.t);
  if (!t || Math.abs(ahora / 1000 - t) > 600) return false;
  const esperada = createHmac('sha256', secreto).update(`${t}.${cuerpo}`).digest();
  return cabecera
    .split(',')
    .filter((p) => p.startsWith('v1='))
    .some((p) => {
      const dada = Buffer.from(p.slice(3), 'hex');
      return dada.length === esperada.length && timingSafeEqual(dada, esperada);
    });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lo que Stripe manda a /api/comunidades?stripe=1. Responde 200 a todo lo que no toca, para que Stripe no reintente. */
export async function webhookStripe(sql: Sql, request: Request): Promise<Response> {
  const secreto = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secreto) return Response.json({ error: 'Falta STRIPE_WEBHOOK_SECRET' }, { status: 503 });
  const cuerpo = await request.text();
  if (!firmaStripeValida(cuerpo, request.headers.get('stripe-signature'), secreto)) {
    return Response.json({ error: 'Firma no válida' }, { status: 400 });
  }
  await asegurar(sql);
  const evento = JSON.parse(cuerpo) as { type: string; data: { object: Json } };
  const o = evento.data.object;
  if (evento.type === 'checkout.session.completed') {
    const usuario = typeof o.client_reference_id === 'string' && UUID.test(o.client_reference_id) ? o.client_reference_id : null;
    if (!usuario || o.payment_status === 'unpaid') return Response.json({ ok: true, ignorado: 'sin cuenta' });
    const mensual = o.mode === 'subscription' && typeof o.subscription === 'string';
    const referencia = mensual ? (o.subscription as string) : String(o.id);
    const dias = mensual ? 31 + GRACIA_DIAS : DIAS_UNA_VEZ;
    // Los enlaces de Zarza cobran en USD; otra moneda cuenta solo para la IA.
    const monto = o.currency === 'usd' && typeof o.amount_total === 'number' ? o.amount_total / 100 : 0;
    await sql`
      insert into sembradores (referencia, usuario_id, fuente, producto, mensual, hasta, monto)
      select ${referencia}, ${usuario}, 'stripe', ${mensual ? 'mensual' : 'una_vez'}, ${mensual},
        now() + make_interval(days => ${dias}), ${monto}
      where exists (select 1 from usuarios where id = ${usuario})
      on conflict (referencia) do update set hasta = greatest(sembradores.hasta, excluded.hasta), actualizado = now()`;
  } else if (evento.type === 'invoice.paid') {
    // Desde la API 2025-03-31.basil la suscripción va en parent.subscription_details (el webhook usa 2026-02-25.clover).
    const padre = (o.parent as { subscription_details?: { subscription?: unknown } } | undefined)?.subscription_details?.subscription;
    const sub = typeof padre === 'string' ? padre : typeof o.subscription === 'string' ? o.subscription : null;
    const lineas = (o.lines as { data?: { period?: { end?: number } }[] } | undefined)?.data ?? [];
    const fin = Math.max(0, ...lineas.map((l) => l.period?.end ?? 0));
    if (sub && fin) {
      await sql`update sembradores set hasta = greatest(hasta, to_timestamp(${fin}) + make_interval(days => ${GRACIA_DIAS})),
        actualizado = now() where referencia = ${sub}`;
    }
  } else if (evento.type === 'customer.subscription.deleted') {
    await sql`update sembradores set hasta = least(hasta, now()), actualizado = now() where referencia = ${String(o.id)}`;
  }
  return Response.json({ ok: true });
}

// --- Acciones de /api/comunidades ---

export function sembrarActions({
  auth,
  fail,
}: {
  auth: (sql: Sql, request: Request) => Promise<User>;
  fail: (message: string, status?: number) => Error;
}): Record<string, (ctx: Ctx) => Promise<Json>> {
  return {
    /** La app de Android manda cada compra de Google Play (también las que recupera al abrir). */
    async sembrarPlay({ sql, body, request }) {
      const yo = await auth(sql, request);
      const producto = typeof body.producto === 'string' ? body.producto : '';
      const token = typeof body.token === 'string' ? body.token.slice(0, 2000) : '';
      if (!token || (!UNA_VEZ.has(producto) && !MENSUAL.has(producto))) throw fail('Compra no válida');
      await asegurar(sql);
      const mensual = MENSUAL.has(producto);
      const acceso = await accesoGoogle().catch((err) => {
        console.error('sembrarPlay acceso', err);
        return null;
      });
      let hasta: Date;
      let verificado = true;
      if (acceso) {
        const compra = await comprobarPlay(producto, token, acceso);
        if (!compra.valida) throw fail('Google Play no reconoce esta compra como vigente.', 402);
        if (compra.cuenta && compra.cuenta !== cuentaPlay(yo.id)) throw fail('Esta compra es de otra cuenta de Zarza.', 403);
        hasta = compra.hasta;
      } else {
        console.warn('sembrarPlay: sin GOOGLE_PLAY_CUENTA_SERVICIO, se acepta la compra sin comprobar');
        verificado = false;
        hasta = new Date(Date.now() + (mensual ? 31 + GRACIA_DIAS : DIAS_UNA_VEZ) * 86_400_000);
      }
      // El token de Play es largo: se guarda su hash como referencia.
      const referencia = `play:${createHash('sha256').update(token).digest('hex')}`;
      const [fila] = await sql<{ usuario_id: string; hasta: Date }[]>`
        insert into sembradores (referencia, usuario_id, fuente, producto, mensual, hasta, verificado, monto)
        values (${referencia}, ${yo.id}, 'play', ${producto}, ${mensual}, ${hasta}, ${verificado}, ${montoPlay(producto)})
        on conflict (referencia) do update set
          hasta = case when sembradores.mensual then excluded.hasta else sembradores.hasta end,
          verificado = sembradores.verificado or excluded.verificado, actualizado = now()
        returning usuario_id, hasta`;
      if (fila.usuario_id !== yo.id) throw fail('Esta compra ya está unida a otra cuenta de Zarza.', 403);
      return { sembrador: { hasta: fila.hasta.toISOString() } };
    },
  };
}
