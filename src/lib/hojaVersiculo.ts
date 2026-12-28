// Traer un versículo a la hoja del Taller: su texto, en la versión que se lee (o la RV1909 si esa no se puede leer
// ahora), con su cita.
import { type Book, getChapter } from './data';
import { type Bloque, bloque } from './hoja';
import { type Pasaje, pasajeLabel } from './taller';

export async function versiculoParaHoja(p: Pasaje, books: Book[], version = 'rv1909'): Promise<Bloque> {
  const leer = (v: string) => getChapter(p.book, p.chapter, v);
  const versos = await leer(version).catch(() => (version === 'rv1909' ? [] : leer('rv1909').catch(() => [])));
  const desde = p.from ?? 1;
  const hasta = p.from ? (p.to ?? p.from) : Math.min(versos.length, 3);
  const texto = (versos ?? [])
    .filter(([n]) => n >= desde && n <= hasta)
    .map(([, t]) => t.replace(/<[^>]+>/g, '').trim())
    .join(' ');
  const cita = p.from ? pasajeLabel(p, books) : pasajeLabel({ ...p, from: desde, to: hasta > desde ? hasta : undefined }, books);
  return bloque('versiculo', texto, { cita });
}
