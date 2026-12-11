// Cliente de /api/buscar: búsqueda de pasajes por idea, comprobada contra el texto de la versión que lee la persona.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { WordIndex, searchVersions } from './buscarPalabras';
import { aiDenied, aiHeaders } from './comunidad';
import { isOnline } from './conexion';
import { type Book, getChapter } from './data';
import { downloadsState, init as initDownloads, textPack } from './descargas';
import { licensedById } from './licenciadas';
import { formatRef, parseRef } from './refs';

const API = process.env.EXPO_PUBLIC_API_URL ?? '';

/** «version»: la versión de «text». Con una versión con derechos llega en RV1909 y la pantalla la cambia (ver withVersion). */
export type IdeaResult = { ref: string; label: string; text: string; reason: string; version: string };

export async function searchByIdea(
  query: string,
  version: string,
  signal?: AbortSignal,
): Promise<{ results: IdeaResult[]; note?: string }> {
  const res = await fetch(`${API}/api/buscar`, {
    method: 'POST',
    headers: await aiHeaders(),
    body: JSON.stringify({ query, version }),
    signal,
  });
  if (res.status === 401) aiDenied();
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `No se pudo hacer la búsqueda (${res.status})`);
  return body;
}

/**
 * Cómo salió una búsqueda rápida: «semantica» (con internet, por el sentido y las palabras), «palabras» (con internet,
 * pero el servidor no pudo usar el modelo) o «sin-conexion» (en el dispositivo, por palabras, en una versión descargada).
 */
export type QuickMode = 'semantica' | 'palabras' | 'sin-conexion';
export type TipoBusqueda = 'pregunta' | 'versiculo' | 'busqueda';

/** Sin conexión y sin ninguna versión descargada: no hay dónde buscar. */
export const NOTHING_DOWNLOADED = 'Sin conexión y sin versiones descargadas.';

const WARM_MS = 4 * 60_000;
let warmedAt = 0;

/** Despierta la búsqueda rápida del servidor al abrir el buscador, mientras la persona escribe (ver api/_semantica.ts warm). */
export function warmSearch() {
  // En la web se despierta igual: si el navegador se equivoca con «sin conexión», esta respuesta lo corrige (conexion.ts).
  if ((!isOnline() && Platform.OS !== 'web') || Date.now() - warmedAt < WARM_MS) return;
  warmedAt = Date.now();
  fetch(`${API}/api/buscar`, { cache: 'no-store' }).catch(() => {});
}

/**
 * Búsqueda rápida por idea o por palabras recordadas, sin IA ni cuenta. Con internet la hace el servidor (semántica +
 * palabras); sin conexión, o si el servidor no responde, el dispositivo busca por palabras en una versión descargada.
 * «floja»: el servidor no encontró nada claro y conviene que la IA la afine (api/_semantica.ts esFloja).
 * «tipo»: si lo escrito es una pregunta, un versículo recordado o una búsqueda (api/_tipo.ts); sin conexión no hay.
 */
export async function quickSearch(
  query: string,
  version: string,
  books: Book[],
  signal?: AbortSignal,
): Promise<{ results: IdeaResult[]; mode: QuickMode; floja?: boolean; tipo?: TipoBusqueda }> {
  // En la web se pregunta al servidor aunque el navegador diga «sin conexión»: a veces se equivoca (conexion.ts), y si de
  // verdad no hay red, fetch falla al instante y se busca en lo descargado.
  const online = isOnline();
  if (online || Platform.OS === 'web') {
    try {
      const res = await fetch(`${API}/api/buscar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, version, modo: 'rapido' }),
        signal,
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body) {
        const tipo = ['pregunta', 'versiculo', 'busqueda'].includes(body.tipo) ? (body.tipo as TipoBusqueda) : undefined;
        return { results: body.results, mode: body.semantica ? 'semantica' : 'palabras', floja: body.floja === true, tipo };
      }
      if (res.status === 400 && body?.error) throw new Error(body.error);
    } catch (e) {
      if (signal?.aborted || (e instanceof Error && !(e instanceof TypeError))) throw e;
    }
  }
  try {
    return { results: await searchOffline(query, version, books), mode: 'sin-conexion' };
  } catch (e) {
    // Con internet pero sin respuesta del servidor, y nada descargado: no es un problema de conexión
    if (isOnline() && e instanceof Error && e.message === NOTHING_DOWNLOADED) throw new Error('No se pudo hacer la búsqueda. Inténtalo de nuevo.');
    throw e;
  }
}

const indexes = new Map<string, Promise<WordIndex>>();

/**
 * Las versiones libres descargadas enteras en las que buscar sin conexión: la que se lee primero (si está), luego las
 * demás. Cada quien recuerda el versículo con las palabras de su versión, así que se busca en todas.
 */
export function offlineVersions(version: string, books: Book[]): string[] {
  const { index } = downloadsState();
  const whole = (v: string) => !licensedById(v) && books.length > 0 && books.every((b) => index[textPack(v)]?.includes(b.id));
  const all = Object.keys(index)
    .filter((p) => p.startsWith('texto:'))
    .map((p) => p.slice('texto:'.length));
  return [...new Set([version, 'rv1909', ...all])].filter(whole);
}

function wordIndex(v: string, books: Book[]): Promise<WordIndex> {
  let index = indexes.get(v);
  if (!index) {
    index = Promise.all(
      books.flatMap((b) =>
        Array.from({ length: b.chapters }, (_, i) =>
          getChapter(b.id, i + 1, v).then((vs) => vs.map(([n, t]) => ({ ref: `${b.id}.${i + 1}.${n}`, text: t }))),
        ),
      ),
    ).then((chapters) => new WordIndex(chapters.flat()));
    index.catch(() => indexes.delete(v));
    indexes.set(v, index);
  }
  return index;
}

/**
 * Búsqueda por palabras en el dispositivo, en todas las versiones descargadas (la que se lee pesa más). El índice de
 * cada versión se arma una vez (un par de segundos). El texto sale en la primera versión de la lista.
 */
export async function searchOffline(query: string, version: string, books: Book[], limit = 20): Promise<IdeaResult[]> {
  await initDownloads();
  const vs = offlineVersions(version, books);
  if (!vs.length) throw new Error(NOTHING_DOWNLOADED);
  const all = await Promise.all(vs.map(async (id) => ({ id, index: await wordIndex(id, books) })));
  const shown = all[0].index;
  return searchVersions(all, query, version)
    .slice(0, limit)
    .map((ref) => ({ ref, label: formatRef(ref, books), text: shown.text(ref), reason: '', version: vs[0] }))
    .filter((r) => r.text);
}

// Búsquedas recientes, guardadas solo en este dispositivo
const RECENT_KEY = 'busquedas';
const MAX_RECENT = 6;

export async function getRecent(): Promise<string[]> {
  const raw = await AsyncStorage.getItem(RECENT_KEY).catch(() => null);
  try {
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export async function addRecent(text: string): Promise<string[]> {
  const t = text.trim();
  const list = (await getRecent()).filter((r) => r.toLowerCase() !== t.toLowerCase());
  const next = [t, ...list].slice(0, MAX_RECENT);
  await AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next)).catch(() => {});
  return next;
}

export async function clearRecent() {
  await AsyncStorage.removeItem(RECENT_KEY).catch(() => {});
}

/**
 * Los resultados con el texto de una versión con derechos, pedido en el momento (su texto nunca pasa por la IA).
 * Bíblica pide no mostrar más de 25 versículos a la vez: los que no caben se quedan en la versión que llegó.
 */
export async function withVersion(
  results: IdeaResult[],
  version: string,
  getVerses: (book: string, chapter: number) => Promise<[number, string, ...unknown[]][]>,
  max = 25,
): Promise<IdeaResult[]> {
  let room = max;
  const plan = results.map((r) => {
    const { start, end } = parseRef(r.ref);
    const count = end.verse - start.verse + 1;
    if (r.version === version || count > room) return null;
    room -= count;
    return { start, last: end.verse };
  });
  return Promise.all(
    results.map(async (r, i) => {
      const p = plan[i];
      if (!p) return r;
      const verses = await getVerses(p.start.book, p.start.chapter).catch(() => null);
      const picked = verses?.filter(([n]) => n >= p.start.verse && n <= p.last) ?? [];
      if (!picked.length) return r;
      return { ...r, text: picked.map(([, t]) => t).join(' '), version };
    }),
  );
}
