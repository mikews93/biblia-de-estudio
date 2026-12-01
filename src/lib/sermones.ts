// Sermones clásicos de dominio público (Spurgeon, Maclaren, Wesley, M'Cheyne, Moody, Ryle, puritanos y reformadores), traducidos al español la primera vez
// que alguien los abre y enlazados al pasaje que predican. Datos: pipeline/build_sermones.py; servidor: /api/comentario.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { type Estado, traducir } from './comentarios';
import { cambio, registrar } from './sincronia';

export { ORDEN_PREDICADORES, PREDICADORES } from './sermonesAutores';
export type { Predicador } from './sermonesAutores';

const API = process.env.EXPO_PUBLIC_API_URL ?? '';

export type SermonInfo = {
  id: string;
  autor: string;
  n: number;
  /** Título original en inglés. */
  titulo: string;
  /** Título en español (vacío si todavía no se tradujo). */
  es: string;
  /** «1864-01-03», «1862» o vacío. */
  fecha: string;
  lugar: string;
  libro: string;
  cap: number;
  v: number;
  cap2: number;
  v2: number;
  palabras: number;
};
export type ParteSermon = { parte: number; texto: string; estado: Estado };
export type Sermon = SermonInfo & {
  cabecera: string[];
  partes: number;
  /** El texto en inglés de cada parte, para «Ver original». */
  originales: string[];
  traducidas: ParteSermon[];
};

// ------------------------------------------------------------------------------------------------ índice y títulos

let indiceCache: Promise<SermonInfo[]> | null = null;

/** Todos los sermones, ordenados por pasaje (unos 800 KB; una vez por visita). */
export function getIndice(): Promise<SermonInfo[]> {
  indiceCache ??= fetch(`${API}/sermones/indice.json`)
    .then((res) => {
      if (!res.ok) throw new Error(`No se pudo cargar la lista de sermones (${res.status})`);
      return res.json() as Promise<SermonInfo[]>;
    })
    .catch((err) => {
      indiceCache = null;
      throw err instanceof TypeError ? new Error('Sin conexión. La lista de sermones necesita internet.') : err;
    });
  return indiceCache;
}

let diaCache: Promise<SermonInfo[]> | null = null;

/** El sermón de hoy para «Una palabra de…» en Hoy: uno por día del año (sermones/dia.json, unos 70 KB). */
export async function sermonDelDia(hoy = new Date()): Promise<SermonInfo | null> {
  diaCache ??= fetch(`${API}/sermones/dia.json`)
    .then((res) => (res.ok ? (res.json() as Promise<SermonInfo[]>) : []))
    .catch(() => {
      diaCache = null;
      return [];
    });
  const lista = await diaCache;
  if (!lista.length) return null;
  const inicio = new Date(hoy.getFullYear(), 0, 1);
  const dia = Math.floor((hoy.getTime() - inicio.getTime()) / 86_400_000);
  return lista[dia % lista.length];
}

/** El predicador de un sermón, por su id («spurgeon-228» → «spurgeon»). */
export const autorDe = (id: string) => id.split('-')[0];

/** ¿El sermón predica sobre este capítulo (o este versículo)? */
export function predicaSobre(s: SermonInfo, libro: string, cap: number, versiculo?: number) {
  if (s.libro !== libro || cap < s.cap || cap > s.cap2) return false;
  if (!versiculo || !s.v) return true;
  const desde = cap === s.cap ? s.v : 1;
  const hasta = cap === s.cap2 && s.v2 ? s.v2 : 999;
  return versiculo >= desde && versiculo <= hasta;
}

export async function sermonesDe(libro: string, cap: number, versiculo?: number) {
  return (await getIndice()).filter((s) => predicaSobre(s, libro, cap, versiculo));
}

const titulos = new Map<string, string>();
const TITULOS_KEY = 'sermones-titulos';
let titulosCargados: Promise<void> | null = null;
function cargarTitulos() {
  titulosCargados ??= AsyncStorage.getItem(TITULOS_KEY)
    .then((raw) => {
      if (raw) for (const [k, v] of Object.entries(JSON.parse(raw) as Record<string, string>)) titulos.set(k, v);
    })
    .catch(() => {});
  return titulosCargados;
}

/** El título en español si ya se conoce (del índice, de la memoria o del teléfono). */
export const tituloDe = (s: SermonInfo) => s.es || titulos.get(s.id) || '';

/** Pide los títulos en español que falten (el servidor traduce hasta 60 por vez y los guarda para todos). */
export async function cargarTitulosEs(lista: SermonInfo[]): Promise<number> {
  await cargarTitulos();
  const faltan = lista.filter((s) => !tituloDe(s)).map((s) => s.id);
  let nuevos = 0;
  for (let i = 0; i < faltan.length; i += 60) {
    const res = await fetch(`${API}/api/comentario`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ titulos: faltan.slice(i, i + 60) }),
    }).catch(() => null);
    if (!res?.ok) break;
    const body = (await res.json()) as { titulos: Record<string, string> };
    for (const [k, v] of Object.entries(body.titulos)) {
      if (!titulos.has(k)) nuevos++;
      titulos.set(k, v);
    }
  }
  if (nuevos) AsyncStorage.setItem(TITULOS_KEY, JSON.stringify(Object.fromEntries(titulos))).catch(() => {});
  return nuevos;
}

/** Los títulos en español de una lista, que se van llenando solos; devuelve un número que cambia al llegar. */
export function useTitulosEs(lista: SermonInfo[]) {
  const [tick, setTick] = useState(0);
  const clave = lista.map((s) => s.id).join(',');
  useEffect(() => {
    let alive = true;
    if (lista.length) cargarTitulosEs(lista).then(() => alive && setTick((t) => t + 1));
    return () => {
      alive = false;
    };
  }, [clave]);
  return tick;
}

// ----------------------------------------------------------------------------------------------------- un sermón

export async function getSermon(id: string): Promise<Sermon> {
  const res = await fetch(`${API}/api/comentario?sermon=${encodeURIComponent(id)}`).catch(() => {
    throw new Error('Sin conexión. Este sermón todavía no se puede leer sin internet.');
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `No se pudo cargar el sermón (${res.status})`);
  if (body.es) titulos.set(id, body.es);
  return body as Sermon;
}

/** Traduce una parte del sermón (o la trae si ya está) y llama a onUpdate con el texto que va llegando. */
export async function traducirParteSermon(
  id: string,
  parte: number,
  onUpdate: (text: string) => void,
  signal?: AbortSignal,
): Promise<ParteSermon> {
  const { texto, estado } = await traducir({ sermon: id, parte }, onUpdate, 'No se pudo traducir el sermón', signal);
  return { parte, texto, estado };
}

export type Resumen = { resumen: string; bosquejo: { punto: string; detalle: string }[] };

/** El resumen y el bosquejo en español (la IA los hace la primera vez y quedan para todos). */
export async function getResumen(id: string): Promise<Resumen> {
  const res = await fetch(`${API}/api/comentario`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resumen: id }),
  }).catch(() => {
    throw new Error('Sin conexión. El resumen necesita internet.');
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `No se pudo preparar el resumen (${res.status})`);
  return body as Resumen;
}

export async function reportarSermon(id: string, parte: number, nota: string) {
  const res = await fetch(`${API}/api/comentario`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reporte: { sermon: id, parte, nota } }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'No se pudo enviar el aviso');
}

/** 3688 → «3.688» (toLocaleString no pone el punto en todos los teléfonos). */
export const miles = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Minutos de lectura (unas 200 palabras por minuto, en español un poco más largo que en inglés). */
export const minutos = (palabras: number) => Math.max(1, Math.round((palabras * 1.1) / 200));

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** «3 de enero de 1864», «1862» o vacío. */
export function fechaLarga(fecha: string) {
  const m = fecha.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${Number(m[3])} de ${MESES[Number(m[2]) - 1]} de ${m[1]}` : fecha;
}

/** «Juan 3:16», «Mateo 17:19-21», «Salmos 23». */
export function pasajeDe(s: SermonInfo, nombreLibro: string) {
  if (!s.v) return `${nombreLibro} ${s.cap}${s.cap2 !== s.cap ? `-${s.cap2}` : ''}`;
  if (s.cap2 !== s.cap) return `${nombreLibro} ${s.cap}:${s.v}-${s.cap2}:${s.v2 || ''}`.replace(/:$/, '');
  return `${nombreLibro} ${s.cap}:${s.v}${s.v2 > s.v ? `-${s.v2}` : ''}`;
}

// ------------------------------------------------------------------------------- leídos y guardados (con la cuenta)

export type Marca = { visto: number; parte?: number; leido?: number; guardado?: number };
type Marcas = Record<string, Marca>;

const KEY = 'sermones';
let state: Marcas = {};
let loaded: Promise<void> | null = null;
const listeners = new Set<() => void>();

function load() {
  loaded ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      if (raw) state = JSON.parse(raw);
    })
    .catch(() => {})
    .then(() => listeners.forEach((l) => l()));
  return loaded;
}

function write(next: Marcas) {
  state = next;
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  listeners.forEach((l) => l());
}

registrar<Marcas>({
  nombre: 'sermones',
  leer: () => load().then(() => state),
  escribir: write,
  partir: (s) => s,
  unir: (m) => m as Marcas,
  hora: (v) => (v as Marca).visto,
});

async function marcar(id: string, cambiar: (m: Marca) => Marca) {
  await load();
  write({ ...state, [id]: cambiar({ ...(state[id] ?? { visto: Date.now() }), visto: Date.now() }) });
  cambio();
}

export const abrirSermon = (id: string, parte = 0) =>
  marcar(id, (m) => ({ ...m, parte: Math.max(m.parte ?? 0, parte) }));
export const marcarLeido = (id: string, leido: boolean) => marcar(id, (m) => ({ ...m, leido: leido ? Date.now() : undefined }));
export const marcarGuardado = (id: string, guardado: boolean) =>
  marcar(id, (m) => ({ ...m, guardado: guardado ? Date.now() : undefined }));

export function useMarcas(): Marcas {
  const [, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    listeners.add(l);
    load();
    return () => {
      listeners.delete(l);
    };
  }, []);
  return state;
}
