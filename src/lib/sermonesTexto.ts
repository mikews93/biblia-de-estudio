// El texto traducido de un sermón: bloques (## título, > cita, párrafo) y las referencias bíblicas en español
// («1 Timoteo 1:15», «Salmo 23:1-3») para poder tocarlas.

export type Bloque = { tipo: 'h' | 'c' | 'p'; texto: string };
export type Trozo = { texto: string; ref?: { book: string; chapter: number; verse: number } };

export function bloques(texto: string): Bloque[] {
  return texto
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) =>
      b.startsWith('## ')
        ? { tipo: 'h' as const, texto: b.slice(3).trim() }
        : b.startsWith('> ')
          ? { tipo: 'c' as const, texto: b.replace(/^> ?/gm, '').trim() }
          : { tipo: 'p' as const, texto: b },
    );
}

const ALIAS: Record<string, string> = { salmo: 'psa', 'cantar de los cantares': 'sng', 'hechos de los apóstoles': 'act', apocalipsis: 'rev' };
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const cache = new Map<string, { rx: RegExp; ids: Map<string, string> }>();

function patron(books: { id: string; name: string }[]) {
  const clave = books.map((b) => b.id).join();
  let p = cache.get(clave);
  if (!p) {
    const ids = new Map<string, string>(Object.entries(ALIAS));
    for (const b of books) ids.set(b.name.toLowerCase(), b.id);
    const nombres = [...ids.keys()].sort((a, b) => b.length - a.length).map(esc);
    p = { rx: new RegExp(`(?<![\\p{L}\\d])(${nombres.join('|')})\\s+(\\d{1,3}):(\\d{1,3})(?:[-–]\\d{1,3})?`, 'giu'), ids };
    cache.set(clave, p);
  }
  return p;
}

/** Parte el texto en trozos; los que son una referencia («Juan 3:16») llevan a dónde apuntan. */
export function enlazar(texto: string, books: { id: string; name: string; chapters?: number }[]): Trozo[] {
  if (!books.length) return [{ texto }];
  const { rx, ids } = patron(books);
  const out: Trozo[] = [];
  let i = 0;
  for (const m of texto.matchAll(rx)) {
    const book = ids.get(m[1].toLowerCase());
    const libro = books.find((b) => b.id === book);
    const chapter = Number(m[2]);
    if (!book || (libro?.chapters && chapter > libro.chapters)) continue;
    if (m.index! > i) out.push({ texto: texto.slice(i, m.index) });
    out.push({ texto: m[0], ref: { book, chapter, verse: Number(m[3]) } });
    i = m.index! + m[0].length;
  }
  if (i < texto.length) out.push({ texto: texto.slice(i) });
  return out;
}
