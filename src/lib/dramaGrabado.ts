// Cliente de /api/dramatizado: el capítulo dramatizado a pedido. La primera persona que lo pide lo prepara (unos
// minutos: guion, voces y mezcla) y desde ahí está listo para todos. Hay uno solo por capítulo (los nuevos en la PDT).
import { useCallback, useEffect, useRef, useState } from 'react';

import { aiDenied, aiHeaders } from './comunidad';

const API = process.env.EXPO_PUBLIC_API_URL ?? '';
const POLL_MS = 6000;

/** `soloVoces`: la misma grabación sin música, ambientes ni efectos (las hechas antes de noviembre de 2026 no la tienen). */
/** `anterior`: grabado antes de la dirección nueva (sin «solo voces»); quien cuida la app puede rehacerlo. */
/** `remezcla`: los sonidos que se le añadieron después sin regrabar las voces (quien cuida los puede deshacer). */
export type Anadido = { despues: number; sonido: string; dur: number; espera: boolean };
/** `version`: en qué versión está grabado (hay uno solo por capítulo: el de quien lee si existe, si no el de la PDT). */
export type Dramatizado = {
  version?: string;
  url: string;
  duracion: number;
  credito: string;
  tiempos: [number, number][];
  soloVoces?: string;
  anterior?: boolean;
  remezcla?: { anadidos: Anadido[]; pista: string };
};
export type FaseDrama = 'guion' | 'voces' | 'mezcla';
export type EstadoDrama =
  | { estado: 'cargando' }
  | { estado: 'ninguno' }
  | { estado: 'grabando'; version?: string; fase: FaseDrama; hechas: number; total: number; remezcla?: boolean }
  // «inicial»: ya estaba listo al preguntar por primera vez (no se preparó mientras se miraba).
  | ({ estado: 'listo'; inicial?: boolean } & Dramatizado)
  | { estado: 'error'; error: string };

type Answer = Exclude<EstadoDrama, { estado: 'cargando' }>;

const query = (book: string, chapter: number, version?: string) =>
  `book=${book}&chapter=${chapter}${version && version !== 'rv1909' ? `&version=${encodeURIComponent(version)}` : ''}`;

export async function consultarDrama(book: string, chapter: number, version?: string, signal?: AbortSignal): Promise<Answer> {
  const res = await fetch(`${API}/api/dramatizado?${query(book, chapter, version)}`, { signal });
  if (!res.ok) throw new Error(`No se pudo consultar el dramatizado (${res.status})`);
  const body = await res.json();
  // Una grabación que falló del todo se puede volver a pedir: para quien llega es como si no existiera.
  return body.estado === 'error' ? { estado: 'ninguno' } : body;
}

async function pedir(book: string, chapter: number, version?: string, rehacer = false): Promise<Answer> {
  const res = await fetch(`${API}/api/dramatizado`, {
    method: 'POST',
    headers: await aiHeaders(),
    body: JSON.stringify({ book, chapter, ...(version && version !== 'rv1909' && { version }), ...(rehacer && { rehacer }) }),
  });
  if (res.status === 401) aiDenied();
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `No se pudo dramatizar el capítulo (${res.status})`);
  return body;
}

/** El estado del dramatizado de un capítulo; mientras se prepara se pregunta cada pocos segundos. */
export function useDramaGrabado(book: string, chapter: number, version?: string) {
  const [state, setState] = useState<EstadoDrama>({ estado: 'cargando' });
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    const controller = new AbortController();
    setState({ estado: 'cargando' });
    consultarDrama(book, chapter, version, controller.signal)
      .then((a) => alive.current && setState(a.estado === 'listo' ? { ...a, inicial: true } : a))
      .catch(() => alive.current && setState({ estado: 'error', error: 'Sin conexión con el servidor. Inténtalo de nuevo con internet.' }));
    return () => {
      alive.current = false;
      controller.abort();
    };
  }, [book, chapter, version]);

  const grabando = state.estado === 'grabando';
  useEffect(() => {
    if (!grabando) return;
    const timer = setInterval(() => {
      consultarDrama(book, chapter, version)
        .then((a) => alive.current && setState(a))
        .catch(() => {});
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [grabando, book, chapter, version]);

  const record = useCallback(async (rehacer = false) => {
    setState({ estado: 'grabando', fase: 'guion', hechas: 0, total: 0 });
    try {
      const a = await pedir(book, chapter, version, rehacer);
      if (alive.current) setState(a);
    } catch (e) {
      if (alive.current) setState({ estado: 'error', error: e instanceof Error ? e.message : 'No se pudo dramatizar.' });
    }
  }, [book, chapter, version]);

  return { ...state, record } as EstadoDrama & { record: (rehacer?: boolean) => Promise<void> };
}

// ---------------------------------------------------------------- remezcla (solo quien cuida la app)

export type CapituloDramatizado = { libro: string; capitulo: number; version: string; remezcla: boolean; nueva: boolean };

/** Los capítulos ya dramatizados, y cuáles ya tienen sonidos añadidos. */
export async function listarDramatizados(): Promise<CapituloDramatizado[]> {
  const res = await fetch(`${API}/api/dramatizado?lista=1`);
  if (!res.ok) throw new Error(`No se pudo leer la lista (${res.status})`);
  return (await res.json()).capitulos ?? [];
}

/** Añade a un capítulo grabado los sonidos que le faltan (sin regrabar voces), o deshace lo añadido. */
export async function remezclar(book: string, chapter: number, version: string, como: { pista?: string } | 'deshacer'): Promise<Answer> {
  const res = await fetch(`${API}/api/dramatizado`, {
    method: 'POST',
    headers: await aiHeaders(),
    body: JSON.stringify({ book, chapter, version, ...(como === 'deshacer' ? { deshacer: true } : { remezclar: true, pista: como.pista ?? '' }) }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `No se pudo cambiar el capítulo (${res.status})`);
  return body;
}
