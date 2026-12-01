// Leer los clásicos de apologética (src/lib/apologetica.ts) en español. pipeline/build_teologia.py deja en
// /teologia/apologetica.json los capítulos de cada obra (con su título en español y los números de sus partes); /api/comentario traduce cada sección la primera vez que alguien la abre y la guarda para todos.
import { traducir } from './comentarios';

const API = process.env.EXPO_PUBLIC_API_URL ?? '';

export type Capitulo = {
  /** Título en español. */
  t: string;
  /** Números de sus partes dentro de la obra (cada una de hasta unas 900 palabras). */
  s: number[];
  /** Palabras del original. */
  w: number;
};
export type ObraLeer = { id: string; url: string; capitulos: Capitulo[] };

let catalogo: Promise<Record<string, ObraLeer>> | null = null;

export function getCatalogo(): Promise<Record<string, ObraLeer>> {
  catalogo ??= fetch(`${API}/teologia/apologetica.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`apologetica.json ${r.status}`);
      return r.json() as Promise<{ obras: ObraLeer[] }>;
    })
    .then((j) => Object.fromEntries(j.obras.map((o) => [o.id, o])))
    .catch((e) => {
      catalogo = null;
      throw e;
    });
  return catalogo;
}

/** Minutos de lectura en español de un capítulo (unas 200 palabras por minuto). */
export const minutos = (palabras: number) => Math.max(1, Math.round((palabras * 1.1) / 200));

/** La traducción guardada de una parte, o texto null si nadie la ha abierto todavía. */
export async function getParte(obra: string, seccion: number): Promise<{ texto: string | null }> {
  const res = await fetch(`${API}/api/comentario?apologetica=${encodeURIComponent(obra)}&seccion=${seccion}`).catch(() => {
    throw new Error('Sin conexión. Los clásicos se leen con internet.');
  });
  if (!res.ok) throw new Error('No se pudo cargar esta parte.');
  return res.json();
}

export const traducirParte = (obra: string, seccion: number, onUpdate: (text: string) => void, signal?: AbortSignal) =>
  traducir({ apologetica: { obra, seccion } }, onUpdate, 'No se pudo preparar esta parte', signal);

export const obraHref = (id: string) => `/apologetica/${id}`;
export const capituloHref = (id: string, n: number) => `/apologetica/${id}/${n + 1}`;
