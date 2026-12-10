// Cliente de /api/comentario: comentarios bíblicos traducidos al español (ver comentarioFuentes.ts).

import { aRitmo } from './aRitmo';
import type { Explicacion } from './diccionario';
import { sessionKey } from './comunidad';
import { fetchPorPartes } from './porPartes';

export { ACTIVAS, FUENTES, comenta } from './comentarioFuentes';
export type { Fuente } from './comentarioFuentes';

// En web la función vive en el mismo dominio; en el teléfono, en la web publicada.
const API = process.env.EXPO_PUBLIC_API_URL ?? '';

/** traducido: con IA · revisado: con IA y revisado por otra pasada de IA · humano: revisado por una persona */
export type Estado = 'traducido' | 'revisado' | 'humano' | 'original';
export type Parte = { parte: number; texto: string; estado: Estado };
export type Seccion = { desde: number; hasta: number; partes: number; traducidas: Parte[] };
export type Comentario = { secciones: { desde: number; hasta: number; partes: number }[]; seccion: Seccion | null };

type Event = { type: 'text'; text: string } | { type: 'done'; estado: Estado } | { type: 'error'; message: string };

/**
 * Cabeceras para lo que la IA traduce o explica la primera vez: la llave va si hay sesión, porque sin cuenta hay un
 * tope de cosas nuevas al día (api/comentario.ts). Lo ya traducido se lee igual con o sin cuenta.
 */
export async function conLlave(): Promise<Record<string, string>> {
  const llave = await sessionKey().catch(() => null);
  return { 'Content-Type': 'application/json', ...(llave ? { Authorization: `Bearer ${llave}` } : {}) };
}

async function fail(res: Response, fallback: string): Promise<never> {
  const body = await res.json().catch(() => null);
  throw new Error(body?.error ?? fallback);
}

/** La sección del comentario que trata el versículo (0: introducción del capítulo), con lo ya traducido. */
export async function getComentario(fuente: string, book: string, chapter: number, verse: number) {
  const q = new URLSearchParams({ fuente, libro: book, capitulo: String(chapter), versiculo: String(verse) });
  // Sin conexión el service worker responde con los comentarios ya abiertos; los demás no se pueden traer.
  const res = await fetch(`${API}/api/comentario?${q}`).catch(() => {
    throw new Error('Sin conexión. Los comentarios que ya abriste se pueden leer sin internet; este todavía no.');
  });
  if (!res.ok) await fail(res, `No se pudo cargar el comentario (${res.status})`);
  return (await res.json()) as Comentario;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Traduce una parte (o la trae si ya está traducida) y llama a onUpdate con el texto que va llegando. */
export async function traducirParte(
  key: { fuente: string; libro: string; capitulo: number; desde: number; parte: number },
  onUpdate: (text: string) => void,
  signal?: AbortSignal,
): Promise<Parte> {
  const { texto, estado } = await traducir(key, onUpdate, 'No se pudo traducir el comentario', signal);
  return { parte: key.parte, texto, estado };
}

/** POST a /api/comentario que responde la traducción por partes (NDJSON). También la usan las fichas (fichas.ts). */
export async function traducir(
  body: object,
  onUpdate: (text: string) => void,
  fallback: string,
  signal?: AbortSignal,
): Promise<{ texto: string; estado: Estado }> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetchPorPartes(`${API}/api/comentario`, {
      method: 'POST',
      headers: await conLlave(),
      body: JSON.stringify(body),
      signal,
    });
    // Otra persona la está traduciendo en este momento: se espera y se vuelve a pedir.
    if (res.status === 409 && attempt < 40) {
      await wait(4000);
      continue;
    }
    if (!res.ok) await fail(res, `${fallback} (${res.status})`);

    let text = '';
    let estado: Estado = 'traducido';
    let failure: string | null = null;
    const handle = (line: string) => {
      if (!line.trim()) return;
      const event = JSON.parse(line) as Event;
      if (event.type === 'text') text += event.text;
      else if (event.type === 'done') estado = event.estado;
      else if (event.type === 'error') failure = event.message;
    };
    const avisar = aRitmo(onUpdate);
    const reader = res.body?.getReader?.();
    if (reader) {
      const decoder = new TextDecoder();
      let buffer = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        lines.forEach(handle);
        avisar(text);
      }
      avisar.cancelar();
      handle(buffer);
    } else {
      // Sin lectura por partes (no debería pasar: en el teléfono se usa expo/fetch): se muestra al terminar.
      (await res.text()).split('\n').forEach(handle);
    }
    if (failure) throw new Error(failure);
    onUpdate(text);
    return { texto: text, estado };
  }
}

export async function reportarError(
  key: { fuente: string; libro: string; capitulo: number; desde: number; parte: number },
  nota: string,
) {
  const res = await fetch(`${API}/api/comentario`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reporte: { ...key, nota } }),
  });
  if (!res.ok) await fail(res, 'No se pudo enviar el aviso');
}

/** Una línea de contexto para la imagen de un versículo, sacada de los comentarios (null si no hay notas). */
export async function getContexto(book: string, chapter: number, verse: number): Promise<string | null> {
  const res = await fetch(`${API}/api/comentario`, {
    method: 'POST',
    headers: await conLlave(),
    body: JSON.stringify({ contexto: { libro: book, capitulo: chapter, versiculo: verse } }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? 'No se pudo traer el contexto');
  return body?.texto ?? null;
}

const explicaciones = new Map<string, Promise<Explicacion | null>>();

/** La explicación en español de una palabra del diccionario bíblico (null si no hay fuentes). Una vez por visita. */
export function getExplicacion(id: string): Promise<Explicacion | null> {
  let p = explicaciones.get(id);
  if (!p) {
    p = conLlave()
      .then((headers) => fetch(`${API}/api/comentario`, { method: 'POST', headers, body: JSON.stringify({ diccionario: id }) }))
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok) throw new Error(body?.error ?? 'No se pudo abrir el diccionario');
        return (body?.explicacion as Explicacion | null) ?? null;
      });
    // Si falla, se puede volver a intentar.
    p.catch(() => explicaciones.delete(id));
    explicaciones.set(id, p);
  }
  return p;
}
