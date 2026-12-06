// Las palabras del griego y del hebreo que la IA (o quien predica) escribe en un texto: «el griego dice *dianoigon*»,
// «la palabra *jésed*», «λόγος». Aquí se encuentran en el texto y se buscan en el interlineal de los versículos que
// el texto cita, para poder tocarlas y ver su ficha como en el lector. Sin dependencias de React Native.
//
// La clave (canon) tiene que ser la misma que usa pipeline/build_data.py (build_originales) para el índice de
// respaldo originales/<letra>.json: no cambiar una sin la otra.

import { parseCita } from './cita';
import type { Book, Word } from './data';

/**
 * La clave con que se comparan transliteraciones escritas de distintas maneras: «jésed» y «chesed», «járis» y
 * «charis», «rúaj» y «ruach», «agápe» y «agapē», «shalóm» y «shalom». Sin tildes ni signos, con «ch/kh» como «j»,
 * «ph» como «f», sin haches (el espíritu áspero que unos escriben y otros no) y sin letras dobles.
 */
export function canon(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z]/g, '')
    .replace(/[ck]h/g, 'j')
    .replace(/ph/g, 'f')
    .replace(/sh/g, 's')
    .replace(/tz/g, 'ts')
    .replace(/qu/g, 'k')
    .replace(/c/g, 'k')
    .replace(/gg/g, 'ng')
    .replace(/gk/g, 'nk')
    .replace(/y/g, 'u')
    .replace(/w/g, 'v')
    .replace(/v/g, 'b')
    .replace(/h/g, '')
    .replace(/(.)\1+/g, '$1');
}

// Letras griegas (con las acentuadas) y hebreas (con sus puntos).
const GRIEGA = /[Ͱ-Ͽἀ-῿]/;
const HEBREA = /[֐-׿]/;
const ESCRITA = /[Ͱ-Ͽἀ-῿֐-׿ְ-ׇ]+/g;
// *cursiva*: así escribe la IA las palabras del original transliteradas (ver los prompts de api/estudiar.ts).
const CURSIVA = /(?<!\*)\*([^*\n]{2,40})\*(?!\*)/g;

/** Para comparar griego o hebreo escrito: sin acentos, puntos ni signos, con la sigma final como las demás. */
export const sinSignos = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-֑ͯ-ׇ]/g, '')
    .replace(/[^Ͱ-Ͽἀ-῿א-ת]/g, '')
    .replace(/ς/g, 'σ')
    .toLowerCase();

export type Candidata = {
  /** Dónde está en el texto (con los asteriscos, si los lleva). */
  i: number;
  fin: number;
  /** La palabra como se ve, sin asteriscos. */
  texto: string;
  /** Con qué se busca: la clave de la transliteración, o el griego/hebreo sin signos. */
  clave: string;
  escritura: 'latina' | 'griega' | 'hebrea';
  /** Iba entre asteriscos: se muestra en cursiva. */
  cursiva: boolean;
};

/**
 * Las palabras de un texto que pueden ser del original: lo escrito en cursiva (*dianoigon*, una o dos palabras) y lo
 * escrito con letras griegas o hebreas. Que de verdad lo sean lo dice la búsqueda en el interlineal.
 */
export function candidatas(texto: string): Candidata[] {
  const out: Candidata[] = [];
  for (const m of texto.matchAll(CURSIVA)) {
    const dentro = m[1].trim();
    if (!dentro || dentro.split(/\s+/).length > 2) {
      // Una frase en cursiva: no se busca, pero se muestra en cursiva y sin asteriscos.
      out.push({ i: m.index!, fin: m.index! + m[0].length, texto: m[1], clave: '', escritura: 'latina', cursiva: true });
      continue;
    }
    const escritura = HEBREA.test(dentro) ? 'hebrea' : GRIEGA.test(dentro) ? 'griega' : 'latina';
    out.push({
      i: m.index!,
      fin: m.index! + m[0].length,
      texto: m[1],
      clave: escritura === 'latina' ? canon(dentro) : sinSignos(dentro),
      escritura,
      cursiva: true,
    });
  }
  for (const m of texto.matchAll(ESCRITA)) {
    const i = m.index!;
    if (out.some((c) => i < c.fin && i + m[0].length > c.i)) continue;
    const clave = sinSignos(m[0]);
    if (clave.length < 2) continue;
    out.push({ i, fin: i + m[0].length, texto: m[0], clave, escritura: HEBREA.test(m[0]) ? 'hebrea' : 'griega', cursiva: false });
  }
  return out.sort((a, b) => a.i - b.i);
}

/** ¿Habla el texto del original? Sin esto, una cursiva suelta no se busca en el índice de toda la Biblia. */
export const hablaDelOriginal = (texto: string) =>
  /griego|hebreo|arameo|original|palabra|t[ée]rmino|verbo|sustantivo|ra[íi]z|literalmente|significa|traduce|vocablo|expresi[óo]n|strong/i.test(texto);

/** Un pasaje del que se leen las palabras del original: un capítulo, o unos versículos de él. */
export type Lugar = { book: string; chapter: number; from?: number; to?: number };

// Citas escritas: «Hechos 17:3», «1 Juan 4:8», «Griego de Hechos 17:3» (la fuente del texto original).
const CITA = /(?:\b[1-3]\s?)?[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{2,}\.?\s+\d{1,3}(?:\s*[:.]\s*\d{1,3}(?:\s*[-–]\s*\d{1,3})?)?/g;

/** Los pasajes citados en un texto, en el orden en que aparecen y sin repetir. */
export function lugaresEn(texto: string, books: Book[]): Lugar[] {
  const out: Lugar[] = [];
  for (const [c] of texto.matchAll(CITA)) {
    const cita = parseCita(c, books);
    if (!cita || cita.problem) continue;
    const l: Lugar = { book: cita.book, chapter: cita.chapter, ...(cita.verse !== undefined && { from: cita.verse, to: cita.verseEnd ?? cita.verse }) };
    if (!out.some((x) => x.book === l.book && x.chapter === l.chapter && x.from === l.from && x.to === l.to)) out.push(l);
  }
  return out;
}

/** «jhn.3.16» o «jhn.3.16-jhn.3.18» → el pasaje. */
export function lugarDeRef(ref: string): Lugar | null {
  const [a, b = a] = ref.split('-');
  const [book, ch, v] = a.split('.');
  const [, ch2, v2] = b.split('.');
  const chapter = Number(ch);
  if (!book || !chapter) return null;
  const from = Number(v) || undefined;
  return { book, chapter, ...(from && { from, to: Number(ch2) === chapter ? Number(v2) || from : from }) };
}

/** Una palabra del interlineal con su versículo. */
export type EnVerso = { book: string; chapter: number; verse: number; index: number; word: Word };

function distancia(a: string, b: string, tope: number): number {
  if (Math.abs(a.length - b.length) > tope) return tope + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Qué tan bien una palabra del interlineal es la que se escribió: 0 si es igual, 1 si se parece (una letra distinta,
 * o con un prefijo hebreo delante: «veruach» por «ruaj»), null si no es. Se compara con la forma del versículo y
 * con la de diccionario.
 */
export function parecido(c: Pick<Candidata, 'clave' | 'escritura'>, w: Word): number | null {
  if (!c.clave) return null;
  if (c.escritura !== 'latina') {
    const forma = sinSignos(w[0]);
    if (forma === c.clave || sinSignos(w[4]) === c.clave) return 0;
    return c.clave.length >= 4 && forma.endsWith(c.clave) && forma.length - c.clave.length <= 2 ? 1 : null;
  }
  if (c.clave.length < 3) return null;
  const k = canon(w[1]);
  if (!k) return null;
  if (k === c.clave) return 0;
  if (c.clave.length >= 4 && k.endsWith(c.clave) && k.length - c.clave.length <= 3) return 1;
  if (c.clave.length >= 5 && distancia(k, c.clave, 1) <= 1) return 1;
  return null;
}

/** La palabra del interlineal que mejor corresponde a lo escrito, en el primer pasaje donde esté. */
export function buscarEnVersos(c: Pick<Candidata, 'clave' | 'escritura'>, versos: EnVerso[]): EnVerso | null {
  let mejor: { v: EnVerso; p: number } | null = null;
  for (const v of versos) {
    const p = parecido(c, v.word);
    if (p === null) continue;
    if (p === 0) return v;
    if (!mejor) mejor = { v, p };
  }
  return mejor?.v ?? null;
}

/** Los versículos de un capítulo del interlineal que caen en el pasaje, con sus palabras en orden. */
export function versosDe(l: Lugar, capitulo: Record<string, Word[]>): EnVerso[] {
  const out: EnVerso[] = [];
  for (const [n, words] of Object.entries(capitulo)) {
    const verse = Number(n);
    if (!Array.isArray(words) || (l.from !== undefined && (verse < l.from || verse > (l.to ?? l.from)))) continue;
    words.forEach((word, index) => out.push({ book: l.book, chapter: l.chapter, verse, index, word }));
  }
  return out.sort((a, b) => a.verse - b.verse || a.index - b.index);
}

/** El archivo del índice de respaldo donde está una clave: originales/<primera letra>.json. */
export const archivoIndice = (clave: string) => `originales/${clave[0]}.json`;

/**
 * Un texto partido en trozos para mostrarlo: lo normal, las cursivas (sin asteriscos) y las palabras que pueden ser
 * del original. Así no se ven asteriscos sueltos («(*dianoigon*)») aunque la palabra no se encuentre.
 */
export type TrozoOriginal = { texto: string; candidata?: Candidata };

export function trozosOriginales(texto: string): TrozoOriginal[] {
  const out: TrozoOriginal[] = [];
  let at = 0;
  for (const c of candidatas(texto)) {
    if (c.i > at) out.push({ texto: texto.slice(at, c.i) });
    out.push({ texto: c.texto, candidata: c });
    at = c.fin;
  }
  if (at < texto.length) out.push({ texto: texto.slice(at) });
  return out;
}

/**
 * Quita la cita repetida que dejaba el borrador del Taller al pasar las fuentes ⟦n⟧ a texto: «?» (Lucas 24:32)
 * Lucas 24:32.» o «Lucas 24:32 (Lucas 24:32)». Se queda una sola vez.
 */
export function sinCitaRepetida(texto: string): string {
  return texto
    .replace(/\(\s*([^()\n]{3,60}?)\s*\)(\s*)\1(?=[\s.,;:!?»)]|$)/g, '$1')
    .replace(/([^()\s][^()\n]{2,59}?)\s*\(\s*\1\s*\)/g, (m, a: string) => (/\d/.test(a) ? a : m));
}
