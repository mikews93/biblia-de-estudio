// Publicaciones de Zarza en Comunidad (src/lib/zarzaOficial.ts): la cuenta oficial «Zarza» publica sola una cosa por
// día (versículo, reflexión o pregunta, y cada pocos días un video, historia o carrusel de las redes), y el muro solo
// las muestra mientras faltan publicaciones reales. Se siembra al pedir el muro, sin cron: el primer pedido del día
// crea la de hoy (y las de los días anteriores que falten), y las siguientes consultas ya no tocan nada.
//
// Los videos e imágenes de Rvela llegan con enlaces que vencen en horas: quien cuida Zarza los pega en /cuidar y el
// servidor los copia a Vercel Blob (público) antes de guardarlos.
//
// El guion bajo hace que Vercel no la publique como función: sus acciones van por /api/comunidades.

import { put } from '@vercel/blob';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type postgres from 'postgres';

import { AVISO_SEMBRAR, DIAS_ZARZA, ZARZA_ID, ZARZA_NOMBRE, esDiaDeMedio, fechasASembrar, semillaDelDia } from '../src/lib/zarzaOficial';
import { esCuidador } from './_senales';

type Sql = ReturnType<typeof postgres>;
type Json = Record<string, unknown>;
type Ctx = { sql: Sql; body: Json; request: Request };
type Cita = { version: string; cita: string };
type Helpers = {
  auth: (sql: Sql, request: Request) => Promise<{ id: string; correo: string | null }>;
  fail: (message: string, status?: number) => Error;
  verso: (libro: string, capitulo: number, versiculo: number) => Promise<Cita>;
};

export const ZARZA_SCHEMA = `
alter table usuarios add column if not exists oficial boolean not null default false;
create table if not exists zarza_medios (
  id uuid primary key default gen_random_uuid(),
  tipo text not null,
  urls jsonb not null,
  texto text,
  formato text not null default 'historia',
  publicado date,
  veces int not null default 0,
  creado timestamptz not null default now()
);
`;

const BLOB_TOKEN = process.env.BLOB_READ_WRITE_TOKEN ?? Object.entries(process.env).find(([k, v]) => /^BLOB.*READ_WRITE_TOKEN$/.test(k) && v)?.[1];
// Para las pruebas: guarda los medios en una carpeta (servida en FOTOS_URL) en vez de Vercel Blob.
const STORE_DIR = process.env.FOTOS_STORE_DIR;
const STORE_URL = process.env.FOTOS_URL ?? '/fotos';

/** De dónde se aceptan enlaces para copiar: el almacén de Rvela (y, en pruebas, lo que diga la variable). */
const ORIGENES = (process.env.ZARZA_MEDIOS_ORIGENES ?? 'storage.googleapis.com').split(',').map((s) => s.trim());
/** Los videos de Rvela ya comprimidos (720p, unos 3 MB) se dejan un rato en una rama de este repositorio para copiarlos. */
const REPO_PROPIO = 'https://raw.githubusercontent.com/mikews93/biblia-de-estudio/';

export function origenPermitido(enlace: string) {
  return ORIGENES.includes(new URL(enlace).host) || enlace.startsWith(REPO_PROPIO);
}
const MAX_VIDEO = 60_000_000;
const MAX_IMAGEN = 8_000_000;
const MAX_TEXTO = 600;
export const TIPOS_MEDIO = ['video', 'carrusel', 'historia'] as const;
type TipoMedio = (typeof TIPOS_MEDIO)[number];

/** La fecha de hoy en Bogotá (donde vive la mayoría de quienes usan Zarza), «AAAA-MM-DD». */
export function hoyBogota(ahora = Date.now()) {
  return new Date(ahora - 5 * 3_600_000).toISOString().slice(0, 10);
}

// Una vez sembrado el día en esta instancia, no se vuelve a preguntar a la base.
let sembrado: string | null = null;

/** Crea la cuenta oficial si falta y las publicaciones de Zarza de los últimos días que todavía no existan. */
export async function sembrarZarza(sql: Sql, verso: Helpers['verso'], ahora = Date.now()) {
  const hoy = hoyBogota(ahora);
  if (sembrado === hoy) return;
  // Sin correo ni clave: nadie puede entrar como Zarza.
  await sql`
    insert into usuarios (id, nombre, oficial) values (${ZARZA_ID}, ${ZARZA_NOMBRE}, true)
    on conflict (id) do update set oficial = true, nombre = ${ZARZA_NOMBRE}`;
  const fechas = fechasASembrar(hoy);
  const hechas = new Set(
    (
      await sql<{ clave: string }[]>`
        select clave from publicaciones where usuario_id = ${ZARZA_ID} and clave = any(${fechas.map((f) => `zarza:${f}`)})`
    ).map((r) => r.clave),
  );
  for (const f of fechas) {
    if (hechas.has(`zarza:${f}`)) continue;
    // 6 de la mañana en Bogotá, o ahora si todavía no son las 6.
    const cuando = new Date(Math.min(Date.parse(`${f}T11:00:00Z`), ahora)).toISOString();
    if (esDiaDeMedio(f) && (await publicarMedio(sql, f, cuando))) continue;
    const s = semillaDelDia(f);
    const v = s.ref ? await verso(...s.ref).catch(() => null) : null;
    await sql`
      insert into publicaciones (usuario_id, tipo, audiencia, libro, capitulo, versiculo, version, cita, texto, datos, clave, creado, actualizado)
      values (${ZARZA_ID}, ${s.tipo}, 'todos', ${v ? s.ref![0] : null}, ${v ? s.ref![1] : null}, ${v ? s.ref![2] : null},
        ${v?.version ?? null}, ${v?.cita ?? null}, ${s.texto ?? null},
        ${sql.json({ etiqueta: s.etiqueta, ...(s.tipo === 'resaltado' ? { color: 'amarillo' } : {}) })},
        ${`zarza:${f}`}, ${cuando}, ${cuando})
      on conflict (usuario_id, clave) do nothing`;
  }
  sembrado = hoy;
}

/** Publica el video, historia o carrusel que menos veces ha salido (los nuevos primero). Devuelve si hubo alguno. */
async function publicarMedio(sql: Sql, f: string, cuando: string) {
  const [m] = await sql<
    {
      id: string;
      tipo: TipoMedio;
      urls: string[];
      texto: string | null;
      formato: string;
    }[]
  >`
    select id, tipo, urls, texto, formato from zarza_medios
    where publicado is null or publicado < ${f}::date - ${DIAS_ZARZA * 3}::int
    order by veces, random() limit 1`;
  if (!m) return false;
  const etiqueta = m.tipo === 'video' ? 'Video de Zarza' : m.tipo === 'historia' ? 'Historia de Zarza' : 'Carrusel de Zarza';
  await sql`
    insert into publicaciones (usuario_id, tipo, audiencia, texto, datos, clave, creado, actualizado)
    values (${ZARZA_ID}, ${m.tipo === 'video' ? 'video' : 'carrusel'}, 'todos', ${m.texto},
      ${sql.json({ etiqueta, medios: m.urls, forma: m.formato, medio: m.id })}, ${`zarza:${f}`}, ${cuando}, ${cuando})
    on conflict (usuario_id, clave) do nothing`;
  await sql`update zarza_medios set publicado = ${f}, veces = veces + 1 where id = ${m.id}`;
  return true;
}

/**
 * Las publicaciones de Zarza que se pueden ver ahora, como condición sobre `p`: solo las `cuantas` más recientes de
 * los últimos días. Lo demás del muro no cambia.
 */
export function filtroZarza(sql: Sql, cuantas: number) {
  return sql`(p.usuario_id <> ${ZARZA_ID} or p.id in (
    select z.id from publicaciones z where z.usuario_id = ${ZARZA_ID} and z.creado > now() - ${`${DIAS_ZARZA} days`}::interval
      and coalesce(z.clave, '') not like 'medio:%' and coalesce(z.clave, '') not like 'aviso:%'
    order by z.creado desc limit ${cuantas}))`;
}

/**
 * El aviso fijado que invita a sembrar (AVISO_SEMBRAR en src/lib/zarzaOficial.ts), creado la primera vez que alguien
 * abre el muro con el aviso vigente. Fuera del relleno del día (filtroZarza lo deja fuera): el muro lo pone arriba.
 */
export async function asegurarAvisoSembrar(sql: Sql, clave: string) {
  await sql`insert into usuarios (id, nombre, oficial) values (${ZARZA_ID}, ${ZARZA_NOMBRE}, true) on conflict (id) do nothing`;
  const desde = `${clave.slice('aviso:sembrar:'.length)}T11:00:00Z`;
  const cuando = new Date(Math.min(Date.parse(desde), Date.now())).toISOString();
  await sql`
    insert into publicaciones (usuario_id, tipo, audiencia, texto, datos, clave, creado, actualizado)
    values (${ZARZA_ID}, 'reflexion', 'todos', ${AVISO_SEMBRAR.texto},
      ${sql.json({ etiqueta: AVISO_SEMBRAR.etiqueta, fijado: true, enlace: '/sostener', enlaceTexto: 'Sembrar en Zarza' })},
      ${clave}, ${cuando}, ${cuando})
    on conflict (usuario_id, clave) do nothing`;
}

/**
 * Cada video o carrusel de /cuidar → Redes tiene una publicación propia de Zarza (clave «medio:<id>») que guarda sus
 * reacciones y comentarios cuando sale en «Más de Zarza» o en zarzabiblia.com/video/<id>. No sale en el muro
 * (filtroZarza la deja fuera); se borra con el medio (cuidarQuitarMedio busca datos->>'medio').
 */
export async function asegurarPublicacionesMedios(sql: Sql) {
  await sql`insert into usuarios (id, nombre, oficial) values (${ZARZA_ID}, ${ZARZA_NOMBRE}, true) on conflict (id) do nothing`;
  await sql`
    insert into publicaciones (usuario_id, tipo, audiencia, texto, datos, clave, creado, actualizado)
    select ${ZARZA_ID}, case when m.tipo = 'video' then 'video' else 'carrusel' end, 'todos', m.texto,
      jsonb_build_object(
        'etiqueta', case m.tipo when 'video' then 'Video de Zarza' when 'historia' then 'Historia de Zarza' else 'Carrusel de Zarza' end,
        'medios', m.urls, 'forma', m.formato, 'medio', m.id::text, 'descubrir', true),
      'medio:' || m.id::text, m.creado, m.creado
    from zarza_medios m
    where not exists (select 1 from publicaciones p where p.usuario_id = ${ZARZA_ID} and p.clave = 'medio:' || m.id::text)
    on conflict (usuario_id, clave) do nothing`;
}

async function guardar(nombre: string, bytes: Uint8Array, tipo: string) {
  if (STORE_DIR) {
    await mkdir(path.join(STORE_DIR, 'zarza'), { recursive: true });
    await writeFile(path.join(STORE_DIR, 'zarza', nombre), bytes);
    return `${STORE_URL}/zarza/${nombre}`;
  }
  if (!BLOB_TOKEN) throw new Error('Falta conectar Vercel Blob para guardar videos e imágenes.');
  const blob = await put(`zarza/${nombre}`, Buffer.from(bytes), {
    access: 'public',
    contentType: tipo,
    addRandomSuffix: false,
    token: BLOB_TOKEN,
  });
  return blob.url;
}

/** Saca los enlaces https de un texto pegado (uno por línea, o como vengan). */
export function enlacesDe(texto: string) {
  return [...texto.matchAll(/https:\/\/[^\s"'<>]+/g)].map((m) => m[0]);
}

export function zarzaActions({ auth, fail }: Helpers): Record<string, (ctx: Ctx) => Promise<Json>> {
  async function cuidador(sql: Sql, request: Request) {
    const yo = await auth(sql, request);
    if (!esCuidador(yo.correo)) throw fail('Solo quienes cuidan Zarza pueden ver esto.', 403);
    return yo;
  }

  return {
    async cuidarMedios({ sql, request }) {
      await cuidador(sql, request);
      const medios = await sql`
        select id, tipo, urls, texto, formato, publicado, veces, creado from zarza_medios order by creado desc limit 60`;
      return { medios };
    },

    /** Copia a Blob un video (un enlace) o las imágenes de una historia o carrusel (hasta 10, en orden). */
    async cuidarSubirMedio({ sql, body, request }) {
      await cuidador(sql, request);
      const tipo = TIPOS_MEDIO.includes(body.tipo as TipoMedio) ? (body.tipo as TipoMedio) : null;
      if (!tipo) throw fail('Elige si es un video, una historia o un carrusel.');
      const enlaces = enlacesDe(String(body.enlaces ?? ''));
      if (!enlaces.length) throw fail('Pega el enlace del video o de las imágenes.');
      if (tipo === 'video' && enlaces.length > 1) throw fail('Un video a la vez.');
      if (enlaces.length > 10) throw fail('Como máximo 10 imágenes.');
      for (const e of enlaces) {
        if (!origenPermitido(e)) throw fail('Ese enlace no viene de Rvela.');
      }
      const texto = typeof body.texto === 'string' && body.texto.trim() ? body.texto.trim().slice(0, MAX_TEXTO) : null;
      const formato = body.formato === 'cuadrado' || body.formato === 'vertical' ? body.formato : tipo === 'carrusel' ? 'vertical' : 'historia';
      const id = randomUUID();
      const urls: string[] = [];
      for (const [i, e] of enlaces.entries()) {
        const r = await fetch(e);
        if (!r.ok) throw fail('No se pudo descargar: el enlace de Rvela puede haber vencido. Pide uno nuevo.', 502);
        const ct = (r.headers.get('content-type') ?? '').split(';')[0];
        const esVideo = ct.startsWith('video/') || /\.mp4(\?|$)/.test(e);
        if (tipo === 'video' ? !esVideo : !(ct.startsWith('image/') || /\.(jpe?g|png|webp)(\?|$)/.test(e))) {
          throw fail(tipo === 'video' ? 'Ese enlace no es un video.' : 'Ese enlace no es una imagen.');
        }
        const bytes = new Uint8Array(await r.arrayBuffer());
        if (bytes.length > (tipo === 'video' ? MAX_VIDEO : MAX_IMAGEN)) throw fail('El archivo es demasiado grande.');
        const ext = esVideo ? 'mp4' : /png/.test(ct) ? 'png' : /webp/.test(ct) ? 'webp' : 'jpg';
        urls.push(await guardar(`${id}/${i + 1}.${ext}`, bytes, esVideo ? 'video/mp4' : ct || 'image/jpeg'));
      }
      await sql`
        insert into zarza_medios (id, tipo, urls, texto, formato) values (${id}, ${tipo}, ${sql.json(urls)}, ${texto}, ${formato})`;
      return { id, urls };
    },

    async cuidarQuitarMedio({ sql, body, request }) {
      await cuidador(sql, request);
      const id = String(body.id ?? '');
      await sql`delete from zarza_medios where id::text = ${id}`;
      // Si ya salió en el muro, también se quita de ahí.
      await sql`delete from publicaciones where usuario_id = ${ZARZA_ID} and datos->>'medio' = ${id}`;
      return {};
    },
  };
}
