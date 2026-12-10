// Comprobación de la cuenta para las funciones con IA (/api/estudiar y /api/buscar). El guion bajo hace
// que Vercel no la publique como función. Las cuentas y sesiones son las de /api/comunidades: la app manda
// la misma llave de sesión como "Authorization: Bearer <llave>" y aquí solo se busca su hash.

import { createHash } from 'node:crypto';
import postgres from 'postgres';

import { migrar } from './_esquema';
import { IGLESIAS_SCHEMA } from './_iglesias';
import { MODELO_BASE, modeloDe, topeCon } from './_sembrar';
import { esCuidador } from './_senales';

const DB_URL = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;

let sql: ReturnType<typeof postgres> | null = null;

/** Devuelve una respuesta de error si la petición no trae una sesión válida, o null si puede seguir. */
export async function needsAccount(request: Request): Promise<Response | null> {
  const key = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!key) return Response.json({ error: 'Necesitas una cuenta', cuenta: true }, { status: 401 });
  if (!DB_URL) return Response.json({ error: 'Falta conectar la base de datos en el servidor.' }, { status: 503 });
  sql ??= postgres(DB_URL, { max: 2, idle_timeout: 20, onnotice: () => {} });
  try {
    const hash = createHash('sha256').update(key).digest('hex');
    const [row] = await sql`select 1 from sesiones where llave_hash = ${hash}`;
    if (!row) return Response.json({ error: 'Tu sesión terminó. Vuelve a entrar.', cuenta: true }, { status: 401 });
    return null;
  } catch (err) {
    console.error('cuenta', err);
    return Response.json({ error: 'No se pudo comprobar tu cuenta. Inténtalo de nuevo.' }, { status: 503 });
  }
}

/** El id de la cuenta de la sesión, o null. */
export async function usuarioDe(request: Request): Promise<string | null> {
  const key = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!key || !DB_URL) return null;
  sql ??= postgres(DB_URL, { max: 2, idle_timeout: 20, onnotice: () => {} });
  const hash = createHash('sha256').update(key).digest('hex');
  const [row] = await sql<{ usuario_id: string }[]>`select usuario_id from sesiones where llave_hash = ${hash}`;
  return row?.usuario_id ?? null;
}

/** El modelo de IA para quien hace la petición (api/_sembrar.ts → modeloDe). */
export async function modeloPara(request: Request): Promise<string> {
  try {
    const usuario = await usuarioDe(request);
    return usuario && sql ? await modeloDe(sql, usuario) : MODELO_BASE;
  } catch (err) {
    console.error('modelo', err);
    return MODELO_BASE;
  }
}

// La lámpara diaria: cuántas preguntas propias a la IA (seguimientos, Taller, semana) puede hacer cada cuenta al día.
// Lo que se guarda para todos (el primer estudio de un pasaje, las herramientas) no la gasta. El día es el del servidor.
// Los miembros de una iglesia anfitriona activa (api/_iglesias.ts) tienen el tope de su iglesia, y quienes cuidan
// Zarza (los correos de CUIDADORES en Vercel) no tienen tope: son quienes pagan las claves.
const LAMPARA = Number(process.env.LAMPARA_DIA ?? 15);
const lamparaVacia = (n: number, iglesia: string | null) =>
  `Tu lámpara de hoy ya dio su luz: hiciste ${n} preguntas a la IA. Mañana se vuelve a llenar. Mientras, los estudios ya preparados siguen abiertos.` +
  (iglesia ? '' : ' Si tu iglesia es anfitriona de Zarza, entra con su código y tendrás más preguntas al día.');
let lamparaLista: Promise<unknown> | null = null;

/** Suma una pregunta a la lámpara de hoy; devuelve un 429 amable si ya se gastó, o null si puede seguir. */
export async function gastarLampara(request: Request): Promise<Response | null> {
  const key = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!key || !sql || !(LAMPARA > 0)) return null;
  try {
    // migrar (api/_esquema.ts): una sola vez y con candado, sin chocar con otras instancias (deadlock).
    lamparaLista ??= migrar(
      sql,
      `create table if not exists lampara (
          usuario_id uuid not null references usuarios on delete cascade,
          dia date not null,
          n int not null default 0,
          primary key (usuario_id, dia)
        );` + IGLESIAS_SCHEMA,
      )
      .catch((err) => {
        lamparaLista = null;
        throw err;
      });
    await lamparaLista;
    const hash = createHash('sha256').update(key).digest('hex');
    const [row] = await sql<{ usuario_id: string; n: number; tope: number | null; iglesia: string | null; correo: string | null }[]>`
      with yo as (select usuario_id from sesiones where llave_hash = ${hash}),
      suma as (
        insert into lampara (usuario_id, dia, n) select usuario_id, current_date, 1 from yo
        on conflict (usuario_id, dia) do update set n = lampara.n + 1
        returning usuario_id, n
      )
      select s.usuario_id, s.n, i.lampara as tope, i.nombre as iglesia, u.correo from suma s
      join usuarios u on u.id = s.usuario_id
      left join iglesia_miembros m on m.usuario_id = s.usuario_id
      left join iglesias_anfitrionas i on i.id = m.iglesia_id and i.activa`;
    if (!row || esCuidador(row.correo)) return null;
    let tope = Math.max(LAMPARA, row.tope ?? 0);
    if (row.n <= tope) return null;
    // Quien siembra (api/_sembrar.ts) tiene más preguntas: solo se mira al pasar el tope de todos.
    const conSembrar = await topeCon(sql, row.usuario_id, tope, 'preguntas');
    const sembrador = conSembrar > tope;
    tope = conSembrar;
    if (row.n > tope) return Response.json({ error: lamparaVacia(tope, row.iglesia), lampara: true, sembrar: !sembrador }, { status: 429 });
    return null;
  } catch (err) {
    // Si la cuenta de la lámpara falla, la pregunta sigue: es una ayuda para cuidar el gasto, no un requisito.
    console.error('lámpara', err);
    return null;
  }
}

// Los estudios nuevos que se guardan para todos (el primer estudio, devocional o pódcast de un pasaje, la historia de
// una palabra, una pregunta preparada) no gastan la lámpara, pero son lo más caro de la IA (0,20 a 1 USD cada uno).
// Cada cuenta puede preparar PREPARAR_DIA al día y toda la app PREPARAR_APP_DIA; lo ya preparado se sigue leyendo
// gratis. Las iglesias anfitrionas suben el tope de la cuenta a su lámpara; quienes cuidan Zarza no tienen tope.
const PREPARAR = Number(process.env.PREPARAR_DIA ?? 10);
const PREPARAR_APP = Number(process.env.PREPARAR_APP_DIA ?? 150);
const preparadosCuenta = (n: number) =>
  `Por hoy ya preparaste ${n} estudios nuevos con IA. Cada uno le cuesta a Zarza unos centavos, por eso hay un tope al día. ` +
  'Mañana se vuelve a llenar; mientras, todo lo que ya está preparado sigue abierto.';
const PREPARADOS_APP =
  'Hoy ya se prepararon todos los estudios nuevos que Zarza puede pagar en un día. Mañana hay más; mientras, todo lo que ya está preparado sigue abierto.';
let preparadosListo: Promise<unknown> | null = null;

/** Suma un estudio nuevo compartido a la cuenta; devuelve un 429 amable si llegó al tope (suyo o de la app), o null. */
export async function gastarPreparado(request: Request): Promise<Response | null> {
  const key = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!key || !DB_URL || !(PREPARAR > 0)) return null;
  sql ??= postgres(DB_URL, { max: 2, idle_timeout: 20, onnotice: () => {} });
  try {
    // migrar (api/_esquema.ts): una sola vez y con candado, sin chocar con otras instancias (deadlock).
    preparadosListo ??= migrar(
      sql,
      `create table if not exists preparados_ia (
          usuario_id uuid not null references usuarios on delete cascade,
          dia date not null,
          n int not null default 0,
          primary key (usuario_id, dia)
        );` + IGLESIAS_SCHEMA,
      )
      .catch((err) => {
        preparadosListo = null;
        throw err;
      });
    await preparadosListo;
    const hash = createHash('sha256').update(key).digest('hex');
    const [row] = await sql<{ usuario_id: string; n: number; total: number; tope: number | null; correo: string | null }[]>`
      with yo as (select usuario_id from sesiones where llave_hash = ${hash}),
      suma as (
        insert into preparados_ia (usuario_id, dia, n) select usuario_id, current_date, 1 from yo
        on conflict (usuario_id, dia) do update set n = preparados_ia.n + 1
        returning usuario_id, n
      )
      select s.usuario_id, s.n, (select coalesce(sum(n), 0)::int from preparados_ia where dia = current_date) as total,
        i.lampara as tope, u.correo from suma s
      join usuarios u on u.id = s.usuario_id
      left join iglesia_miembros m on m.usuario_id = s.usuario_id
      left join iglesias_anfitrionas i on i.id = m.iglesia_id and i.activa`;
    if (!row || esCuidador(row.correo)) return null;
    // El total que se lee no incluye aún esta suma (misma instantánea), así que se le suma la de ahora.
    const total = row.total + 1;
    let tope = Math.max(PREPARAR, row.tope ?? 0);
    // Quien siembra (api/_sembrar.ts) prepara más estudios al día: solo se mira al pasar el tope de todos.
    const conSembrar = row.n > tope ? await topeCon(sql, row.usuario_id, tope, 'estudios') : tope;
    const sembrador = conSembrar > tope;
    tope = conSembrar;
    const lleno = row.n > tope ? preparadosCuenta(tope) : PREPARAR_APP > 0 && total > PREPARAR_APP ? PREPARADOS_APP : null;
    if (!lleno) return null;
    // Lo que no se llegó a preparar no cuenta.
    await sql`update preparados_ia set n = n - 1 where dia = current_date and usuario_id = (select usuario_id from sesiones where llave_hash = ${hash})`;
    return Response.json({ error: lleno, tope: row.n > tope ? 'cuenta' : 'app', sembrar: !sembrador }, { status: 429 });
  } catch (err) {
    // Como la lámpara: si la cuenta falla, el estudio sigue.
    console.error('preparados', err);
    return null;
  }
}
