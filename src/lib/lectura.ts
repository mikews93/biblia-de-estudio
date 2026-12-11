// /lectura/<obra>/<clave>: la sección exacta de una obra que la IA citó (teología, historia, ISBE, Easton, Smith,
// Torrey), traducida una vez para todos por /api/comentario (api/_lectura.ts). Ver src/lib/destinoFuente.ts.
import { traducir } from './comentarios';

const API = process.env.EXPO_PUBLIC_API_URL ?? '';

export type LecturaInfo = {
  corto: string;
  autor: string;
  año: string;
  tradicion: string | null;
  enlace: string | null;
  partes: number;
  traducidas: (string | null)[];
  anterior: string | null;
  siguiente: string | null;
};

export async function getLectura(obra: string, clave: string): Promise<LecturaInfo | null> {
  const res = await fetch(`${API}/api/comentario?lectura=${encodeURIComponent(obra)}&clave=${encodeURIComponent(clave)}`).catch(() => {
    throw new Error('Sin conexión. Esta obra se lee con internet.');
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('No se pudo cargar esta parte de la obra.');
  return res.json();
}

export const traducirLectura = (obra: string, clave: string, parte: number, onUpdate: (text: string) => void, signal?: AbortSignal) =>
  traducir({ lectura: { obra, clave, parte } }, onUpdate, 'No se pudo preparar esta parte', signal);
