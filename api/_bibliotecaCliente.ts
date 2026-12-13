// Pedir a la búsqueda por significado de la biblioteca (api/_biblioteca.ts) desde cualquier función. Los vectores y el
// modelo solo viajan en api/buscar.ts; las demás funciones (estudiar, comentario…) la llaman por la web con este
// archivo, que no importa el modelo para no engordarlas.

import { herramientaApagada } from './_evaluar';

export const FUENTES_BIBLIOTECA = ['sermon', 'teologia', 'isbe', 'torrey', 'comentario'] as const;
export type FuenteBiblioteca = (typeof FUENTES_BIBLIOTECA)[number];

export type PedidoBiblioteca = {
  /** Lo que se busca, mejor en inglés (la biblioteca está en su inglés original) y con frases enteras. */
  consulta: string;
  fuentes?: FuenteBiblioteca[];
  /** Solo los sermones predicados sobre este pasaje y los comentarios de él (libro como en books.json). */
  pasaje?: { libro: string; cap: number; v?: number };
  /** Cuántos trozos (1 a 12, 6 si no se dice). */
  limite?: number;
  /** Cuántos trozos de un mismo documento (1 a 3, 1 si no se dice). */
  porDoc?: number;
};

export type Hallado = {
  fuente: FuenteBiblioteca;
  clave: string;
  /** Para la IA: obra o sermón, autor, año y sección. */
  titulo: string;
  /** Para la cita tocable (como las demás fuentes de la IA). */
  etiqueta: string;
  url: string;
  nota: string;
  parrafos: string[];
  /** [primer párrafo, último + 1, total de párrafos del documento]. */
  parte: [number, number, number];
  /** Coseno con la consulta (0 a 1). */
  parecido: number;
};

const MAX_CONSULTA = 2000;

/** Valida un pedido que llega por la web. Null si no sirve. */
export function pedidoValido(body: unknown): PedidoBiblioteca | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const consulta = String(b.consulta ?? '').trim().slice(0, MAX_CONSULTA);
  if (consulta.length < 3) return null;
  const fuentes = Array.isArray(b.fuentes) ? b.fuentes.filter((f): f is FuenteBiblioteca => FUENTES_BIBLIOTECA.includes(f as FuenteBiblioteca)) : undefined;
  const p = b.pasaje as Record<string, unknown> | undefined;
  const pasaje =
    p && typeof p === 'object' && typeof p.libro === 'string' && /^[0-9a-z]{3}$/.test(p.libro) && Number.isInteger(p.cap)
      ? { libro: p.libro, cap: Number(p.cap), v: Number.isInteger(p.v) ? Number(p.v) : undefined }
      : undefined;
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);
  return { consulta, fuentes, pasaje, limite: num(b.limite), porDoc: num(b.porDoc) };
}

/**
 * Busca en la biblioteca por la función de búsqueda de esta misma web. Null si no responde a tiempo o aún no tiene el
 * índice (quien llama sigue sin estas fuentes, como con las demás ayudas).
 */
export async function pedirBiblioteca(request: Request, pedido: PedidoBiblioteca, espera = 15000): Promise<Hallado[] | null> {
  // Una evaluación de Quilate con la biblioteca apagada compara las respuestas sin ella (api/_evaluar.ts).
  if (herramientaApagada('biblioteca')) return null;
  // En las vistas previas protegidas de Vercel la cookie de quien pregunta abre también la función.
  const cookie = request.headers.get('cookie');
  const base = process.env.BIBLIOTECA_URL ?? request.url;
  const res = await fetch(new URL('/api/buscar', base), {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify({ modo: 'biblioteca', ...pedido }),
    signal: AbortSignal.timeout(espera),
  }).catch((err) => {
    console.error('biblioteca: no respondió', err);
    return null;
  });
  if (!res?.ok) return null;
  const data = (await res.json().catch(() => null)) as { resultados?: Hallado[] } | null;
  return data?.resultados ?? null;
}
