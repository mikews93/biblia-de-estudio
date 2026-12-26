// Revisa las citas bíblicas de una respuesta de la IA contra el texto de la Biblia: que el pasaje exista y que las
// palabras entre comillas digan de verdad lo que dice ese versículo. Es la queja más repetida de las apps con IA
// (investigación de 2026-10-30): citas inventadas o versículos que no dicen eso. Sin dependencias de React Native.

import { parseCita } from './cita';
import { parseRef } from './refs';
import type { Source } from './estudio';

type Libro = { id: string; name: string; abbr: string; chapters: number };

/** Un pasaje de un solo capítulo: «Juan 3:16-18» → jhn 3, del 16 al 18. */
export type Pasaje = { book: string; chapter: number; verse: number; verseEnd: number };

export type CitaEncontrada = {
  /** Cómo aparece en la respuesta («Juan 3:16», o la etiqueta de la fuente ⟦2⟧). */
  texto: string;
  pasaje: Pasaje;
  /** Las palabras entre comillas que van con esa cita, si las hay. */
  frase?: string;
  /** El capítulo no existe en ese libro («Juan 30:1»). */
  problema?: string;
  /** El número de la fuente ⟦n⟧ de donde sale, si sale de una. */
  fuente?: number;
  /** Dónde está en la respuesta (cada vez que aparece): la referencia y, si la hay, la frase con sus comillas. */
  en?: Donde[];
};

/** Un sitio de la respuesta donde está una cita. «marca»: es una fuente ⟦n⟧, no una referencia escrita. */
export type Donde = { at: number; fin: number; comillas?: [number, number]; marca?: boolean };

/**
 * ¿Es la fuente un pasaje de la Biblia («Romanos 11:28»)? Los comentarios («Scofield, Romanos 11:1»), las
 * teologías y el texto original («Griego de Juan 3:16») también llevan ref, pero lo que se cita junto a ellos son
 * palabras del comentarista o de otro versículo: compararlas con el versículo donde empieza la sección da avisos falsos.
 */
export const esPasaje = (s: Source, books: Libro[]) => !!s.ref && !s.nota && !!parseCita(s.label, books);

const quitarTildes = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '');
/** Para comparar: sin tildes ni signos, en minúsculas. «á» de la RV1909 queda en «a». */
export const normalizar = (t: string) =>
  quitarTildes(t)
    .toLowerCase()
    .replace(/[^a-zñ0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// «Juan 3:16», «1 Corintios 13:4-7», «Cantar de los Cantares 2:4», «Jn 3:16». Lo confirma parseCita.
const REF = /(?:\b([1-3])\s?)?([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s(?:de\s(?:los\s)?)?[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)?)\.?\s(\d{1,3}):(\d{1,3})(?:\s?[-–]\s?(\d{1,3}))?/g;
const COMILLAS = /«([^«»\n]{8,400})»|“([^“”\n]{8,400})”/g;

type Entrecomillado = { ini: number; fin: number; frase: string };

/**
 * Las comillas que dan el sentido de una palabra, no un versículo: «el hebreo usa *nasah*, que significa "probar" o
 * "poner a prueba"». Comparadas con el versículo no cuadraban y la corrección buscó «poner a prueba» en toda la
 * Biblia: cambió Deuteronomio 13:3 por 2 Corintios 8:8 (2026-12-25).
 */
const GLOSA = /(?:\bsignifica(?:n|ba)?|\bquiere decir|\btraduc(?:e|en|ido|ida|ción)|\bsentido de|\bequivale a|\bes decir|\bliteralmente)\b[^.!?\n]{0,40}$/i;
export const esGlosa = (linea: string, ini: number) => GLOSA.test(linea.slice(Math.max(0, ini - 80), ini));

/**
 * Las frases entre comillas de una línea. Las rectas (") no dicen cuál abre y cuál cierra, así que se emparejan en
 * orden: la 1.ª con la 2.ª, la 3.ª con la 4.ª. Con una expresión regular, en «"Verbo" y "Palabra" son nombres del
 * Hijo. Juan 1:1 dice "…"», las cortas no llegaban a 8 letras y la que cierra "Palabra" se tomaba como la que abre:
 * lo citado era «son nombres del Hijo. Juan 1:1 dice», no cuadraba y la corrección borraba las dos oraciones.
 */
export function entrecomillados(linea: string): Entrecomillado[] {
  const out: Entrecomillado[] = [];
  for (const q of linea.matchAll(COMILLAS)) out.push({ ini: q.index!, fin: q.index! + q[0].length, frase: q[1] ?? q[2] });
  // Las de dentro de «…» o “…” son parte de esa cita: no cuentan para emparejar las demás.
  const rectas = [...linea.matchAll(/"/g)].map((m) => m.index!).filter((at) => !out.some((o) => at > o.ini && at < o.fin));
  for (let i = 0; i + 1 < rectas.length; i += 2) {
    const [ini, cierre] = [rectas[i], rectas[i + 1]];
    const largo = cierre - ini - 1;
    if (largo < 8 || largo > 400 || out.some((o) => ini < o.fin && cierre >= o.ini)) continue;
    out.push({ ini, fin: cierre + 1, frase: linea.slice(ini + 1, cierre) });
  }
  return out.sort((a, b) => a.ini - b.ini);
}
const FUENTE = /⟦(\d+)⟧/g;
/** Hasta dónde puede estar la cita de unas comillas (en caracteres de la misma línea). */
const CERCA = 90;

export function pasajeDeFuente(ref: string): Pasaje | null {
  const { start, end } = parseRef(ref);
  if (!start.book || !start.chapter || !start.verse) return null;
  const mismo = end.book === start.book && end.chapter === start.chapter;
  return { book: start.book, chapter: start.chapter, verse: start.verse, verseEnd: mismo ? Math.max(end.verse, start.verse) : start.verse };
}

/**
 * Las citas de la respuesta: las escritas («Juan 3:16») y las fuentes ⟦n⟧ que son un pasaje. Las comillas se juntan
 * con la cita más cercana de su misma línea. Las marcas ⟪Juan 3:16⟫ no se revisan: su texto lo pone la app.
 */
export function buscarCitas(text: string, books: Libro[], sources: Source[] = []): CitaEncontrada[] {
  const citas: CitaEncontrada[] = [];
  const vistas = new Map<string, CitaEncontrada>();
  let base = -1;
  for (const linea of text.replace(/⟪[^⟪⟫\n]*⟫/g, (m) => ' '.repeat(m.length)).split('\n')) {
    base += 1;
    const inicio = base;
    base += linea.length;
    // «otra»: una fuente que no es un pasaje (un comentario). Se queda con las comillas que tiene al lado para que no
    // se las lleve otra cita, pero no se revisa.
    type Lugar = { at: number; fin: number; cita: CitaEncontrada; otra?: boolean; comillas?: [number, number] };
    const lugares: Lugar[] = [];
    for (const m of linea.matchAll(REF)) {
      let texto = m[0];
      let at = m.index!;
      let c = parseCita(texto, books);
      // «Luego Romanos 8:28» o «En Deuteronomio 13:3»: la primera palabra con mayúscula no era parte del libro. parseCita
      // a veces la acepta igual; si sin ella sale el mismo libro, se deja fuera, para que una corrección no se la lleve.
      if (!m[1] && m[2].includes(' ')) {
        const corte = texto.indexOf(' ') + 1;
        const corta = parseCita(texto.slice(corte), books);
        if (corta && (!c || corta.book === c.book)) {
          texto = texto.slice(corte);
          at += corte;
          c = corta;
        }
      }
      if (!c || c.verse === undefined) continue;
      const pasaje = { book: c.book, chapter: c.chapter, verse: c.verse, verseEnd: c.verseEnd ?? c.verse };
      lugares.push({ at, fin: m.index! + m[0].length, cita: { texto: texto.trim(), pasaje, problema: c.problem } });
    }
    for (const m of linea.matchAll(FUENTE)) {
      const s = sources.find((x) => x.n === Number(m[1]));
      const pasaje = s?.ref ? pasajeDeFuente(s.ref) : null;
      if (!s || !pasaje) continue;
      const lugar = { at: m.index!, fin: m.index! + m[0].length };
      if (esPasaje(s, books)) lugares.push({ ...lugar, cita: { texto: s.label, pasaje, fuente: s.n } });
      else lugares.push({ ...lugar, cita: { texto: s.label, pasaje }, otra: true });
    }
    if (!lugares.length) continue;

    // Cada frase entre comillas va con la cita más cercana: la de justo después («…» (Juan 3:16) o «…» ⟦2⟧)
    // o la de antes («Juan 3:16 dice: «…»»).
    const usadas = new Set<Lugar>();
    for (const q of entrecomillados(linea)) {
      const frase = q.frase.trim();
      if (normalizar(frase).split(' ').length < 3) continue; // «misericordia»: una palabra, no una cita
      const { ini, fin } = q;
      if (esGlosa(linea, ini)) continue;
      const distancia = (l: Lugar) => (l.at >= fin ? l.at - fin : ini >= l.fin ? ini - l.fin : 0);
      const cerca = lugares.filter((l) => !usadas.has(l) && distancia(l) <= CERCA).sort((a, b) => distancia(a) - distancia(b))[0];
      if (!cerca) continue;
      usadas.add(cerca);
      cerca.cita.frase = frase;
      cerca.comillas = [inicio + ini, inicio + fin];
    }
    for (const { cita, otra, at, fin, comillas } of lugares) {
      if (otra) continue;
      const p = cita.pasaje;
      const clave = `${p.book}.${p.chapter}.${p.verse}-${p.verseEnd}|${cita.frase ?? ''}`;
      const donde: Donde = { at: inicio + at, fin: inicio + fin, ...(comillas && { comillas }), ...(cita.fuente && { marca: true }) };
      // La misma cita, repetida en varias líneas, se cuenta una vez (pero se recuerda dónde está cada vez).
      const vista = vistas.get(clave);
      if (vista) {
        vista.en!.push(donde);
        continue;
      }
      cita.en = [donde];
      vistas.set(clave, cita);
      citas.push(cita);
    }
  }
  return citas;
}

export type Comparacion = 'igual' | 'casi' | 'distinta';

/**
 * ¿Dicen las palabras citadas lo que dice el texto? «igual»: cada trozo (separado por «…») está tal cual.
 * «casi»: casi todas sus palabras están (otra puntuación, otra versión cercana). «distinta»: no lo dice.
 */
export function comparar(frase: string, texto: string): Comparacion {
  const t = normalizar(texto);
  const trozos = frase
    .split(/…|\.\.\./)
    .map(normalizar)
    .filter((x) => x.split(' ').length >= 2);
  if (!trozos.length) return 'igual';
  if (trozos.every((x) => ` ${t} `.includes(` ${x} `))) return 'igual';
  // Casi todas sus palabras y buena parte de sus pares de palabras seguidas: así no pasa por buena una frase de
  // otro versículo que solo comparte «Dios», «su» y «mundo».
  const palabrasTexto = t.split(' ');
  const enTexto = new Set(palabrasTexto);
  const paresTexto = new Set(palabrasTexto.slice(1).map((w, i) => `${palabrasTexto[i]} ${w}`));
  const palabras = trozos.join(' ').split(' ');
  const pares = trozos.flatMap((x) => {
    const ws = x.split(' ');
    return ws.slice(1).map((w, i) => `${ws[i]} ${w}`);
  });
  const parte = (xs: string[], en: Set<string>) => (xs.length ? xs.filter((x) => en.has(x)).length / xs.length : 1);
  return parte(palabras, enTexto) >= 0.85 && parte(pares, paresTexto) >= 0.4 ? 'casi' : 'distinta';
}

export type Revision =
  | { estado: 'bien'; cita: CitaEncontrada; version: string }
  | { estado: 'existe'; cita: CitaEncontrada }
  | { estado: 'no-existe'; cita: CitaEncontrada; detalle: string }
  | { estado: 'otro-versiculo'; cita: CitaEncontrada; verso: number; version: string }
  | { estado: 'no-coincide'; cita: CitaEncontrada; texto: string; version: string };

type Capitulo = [number, string, ...unknown[]][];

/**
 * Revisa cada cita con el capítulo en las versiones dadas (la que lee la persona y la RV1909, que es con la que
 * trabaja la IA cuando la otra tiene derechos). Basta con que coincida en una.
 */
export async function revisarCitas(
  citas: CitaEncontrada[],
  capitulo: (book: string, chapter: number, version: string) => Promise<Capitulo>,
  versiones: string[],
  nombreLibro: (id: string) => string,
): Promise<Revision[]> {
  const leidos = new Map<string, Promise<Capitulo | null>>();
  const leer = (book: string, chapter: number, version: string) => {
    const k = `${version}/${book}/${chapter}`;
    if (!leidos.has(k)) leidos.set(k, capitulo(book, chapter, version).catch(() => null));
    return leidos.get(k)!;
  };
  return Promise.all(
    citas.map(async (cita): Promise<Revision> => {
      const p = cita.pasaje;
      if (cita.problema) return { estado: 'no-existe', cita, detalle: cita.problema };
      let alguno: { version: string; vs: Capitulo } | null = null;
      for (const version of versiones) {
        const vs = await leer(p.book, p.chapter, version);
        if (!vs?.length) continue;
        alguno ??= { version, vs };
        const ultimo = Math.max(...vs.map(([n]) => n));
        if (p.verse > ultimo) {
          return { estado: 'no-existe', cita, detalle: `${nombreLibro(p.book)} ${p.chapter} tiene ${ultimo} versículos.` };
        }
        if (!cita.frase) return { estado: 'existe', cita };
        const texto = vs.filter(([n]) => n >= p.verse && n <= p.verseEnd).map(([, t]) => t).join(' ');
        if (comparar(cita.frase, texto) !== 'distinta') return { estado: 'bien', cita, version };
      }
      if (!alguno) return { estado: 'existe', cita }; // sin conexión ni texto: no se puede decir nada
      // No está en el pasaje: ¿quizá en uno de al lado? Si no, se enseña lo que dice de verdad.
      for (const version of versiones) {
        const vs = await leer(p.book, p.chapter, version);
        const vecino = vs?.find(([n, t]) => (n < p.verse || n > p.verseEnd) && n >= p.verse - 3 && n <= p.verseEnd + 3 && comparar(cita.frase!, t) !== 'distinta');
        if (vecino) return { estado: 'otro-versiculo', cita, verso: vecino[0], version };
      }
      const texto = alguno.vs.filter(([n]) => n >= p.verse && n <= p.verseEnd).map(([, t]) => t).join(' ');
      return { estado: 'no-coincide', cita, texto, version: alguno.version };
    }),
  );
}

export const esProblema = (r: Revision) => r.estado === 'no-existe' || r.estado === 'no-coincide' || r.estado === 'otro-versiculo';

/**
 * Lo que se enseña como aviso: un problema con una referencia escrita en la respuesta. Las comillas junto a una
 * fuente ⟦n⟧ solo se revisan (el servidor intenta arreglarlas): lo citado ahí puede ser otra cosa que el versículo.
 */
export const esAviso = (r: Revision) => esProblema(r) && (r.cita.en ?? []).some((d) => !d.marca);

export const mismoPasaje = (a: Pasaje, b: Pasaje) =>
  a.book === b.book && a.chapter === b.chapter && a.verse === b.verse && a.verseEnd === b.verseEnd;

export const refDe = (p: Pasaje) => `${p.book}.${p.chapter}.${p.verse}` + (p.verseEnd > p.verse ? `-${p.book}.${p.chapter}.${p.verseEnd}` : '');
