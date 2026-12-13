// Lo que la IA del estudio puede leer además del pasaje abierto: la versión que lee la persona y las herramientas
// con las que investiga otros pasajes y fuentes cuando responde una pregunta («¿cómo se definió el canon?»).
// El guion bajo hace que Vercel no la publique como función.
//
// Versiones: la IA solo recibe texto de versiones libres (pipeline/build_data.py VERSIONS). Si la persona lee una
// versión con derechos (src/lib/licenciadas.ts), sus licencias no permiten pasar el texto a la IA: la IA trabaja con
// la Reina-Valera 1909 y la app muestra cada cita en la versión de la persona al tocarla.
//
// Herramientas: cada resultado vuelve como bloques «search_result» con citas activadas, así que lo que la IA saca de
// ellos llega con sus números ⟦n⟧ igual que lo que saca de los documentos del pasaje.

import Anthropic from '@anthropic-ai/sdk';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { Section, sections } from './_comentarios';
import { ISBE, OBRAS, TORREY, TYNDALE, buscarEntradas, buscarLD, buscarTema, buscarTyndale, etiqueta, partes, textoTyndale } from './_diccionario';
import { AREAS, Area, buscarTeologia, lugar } from './_teologia';
import { type FuenteBiblioteca, pedirBiblioteca } from './_bibliotecaCliente';
import { parseCita } from '../src/lib/cita';
import { type CapituloRow, type FichaDatos, type IndiceRow, buscarNombre, citasDeFicha, datosDe, delTramo, enlaceFicha, momentoDe } from './_personajes';
import { ACTIVAS, Fuente, comenta } from '../src/lib/comentarioFuentes';
import { LICENSED } from '../src/lib/licenciadas';
import { describeMorph } from '../src/lib/morph';
import { original } from '../src/lib/original';
import { formatRef, parseRef } from '../src/lib/refs';
import { lecturaHref } from '../src/lib/destinoFuente';
import { diccionarioHref } from '../src/lib/fuentesAbiertas';

const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), 'dist', 'data');

export type Book = { id: string; name: string; abbr: string; chapters: number; testament: 'AT' | 'NT'; interlinear: boolean };
export type Verse = [number, string];
export type Word = [string, string, string, string, string, string, string, string];
// [referencia, forma original, glosa]: concordancia por número de Strong generada por el pipeline
export type Use = [string, string, string];
/** Cada bloque de un documento o resultado lleva su etiqueta y, si se puede abrir en la app, su referencia. */
export type BlockMeta = { label: string; ref?: string; url?: string; nota?: string };
export type Block = { text: string; meta: BlockMeta };

export async function load<T>(rel: string, fallback?: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path.join(DATA_DIR, rel), 'utf8')) as T;
  } catch (err) {
    if (fallback !== undefined) return fallback;
    throw err;
  }
}

// ---------------------------------------------------------------- La versión que lee la persona

/** La versión con la que trabaja la IA. `licensed`: la que lee la persona, si es una con derechos que la IA no recibe. */
export type Lectura = { id: string; abbr: string; name: string; licensed?: { id: string; abbr: string; name: string } };

export const RV1909: Lectura = { id: 'rv1909', abbr: 'RV1909', name: 'Reina-Valera 1909' };

/** La versión pedida, o null si no existe. Sin versión, la RV1909. */
export async function lectura(version: unknown): Promise<Lectura | null> {
  if (version === undefined || version === 'rv1909') return RV1909;
  if (typeof version !== 'string') return null;
  const free = (await load<{ id: string; abbr: string; name: string }[]>('versions.json', [])).find((v) => v.id === version);
  if (free) return { id: free.id, abbr: free.abbr, name: free.name };
  const licensed = LICENSED.find((v) => v.id === version);
  if (licensed) return { ...RV1909, licensed: { id: licensed.id, abbr: licensed.abbr, name: licensed.name } };
  return null;
}

/** Frase del sistema que dice que la respuesta usa marcas ⟪⟫ en vez de citar (api/_corregir.ts la busca). */
export const CON_MARCAS = 'La app pone en su lugar ese versículo en la';

/**
 * Instrucciones sobre la versión: se añaden al sistema cuando no es la RV1909. Con «marcas» (el estudio y las
 * preguntas, que se leen con src/components/StudyText.tsx) y una versión con derechos, la IA no copia versículos:
 * escribe ⟪Juan 3:16⟫ y la app pone ahí el versículo en la versión de la persona, pedido en el momento. Así su texto
 * nunca pasa por la IA ni se guarda con el estudio.
 */
export function versionSystem(l: Lectura, marcas = false): string {
  if (l.licensed && marcas) {
    const { abbr, name } = l.licensed;
    return `

Versión: la persona lee la Biblia en la versión «${name}» (${abbr}), que tiene derechos de autor: su texto no lo recibes porque su licencia no permite pasarlo a la IA. Trabajas con la Reina-Valera 1909, pero la persona no la lee: no copies sus palabras ni reproduzcas de memoria el texto de la ${abbr}. Cuando quieras mostrar un versículo, escribe en una línea aparte solo su marca entre ⟪ y ⟫ con el libro, el capítulo y el versículo, por ejemplo:

⟪Juan 3:16⟫

o un tramo del mismo capítulo de hasta tres versículos, como ⟪Romanos 8:28-30⟫. ${CON_MARCAS} ${abbr}. Úsala solo donde la cita ayude, como mucho cuatro veces por respuesta, y sigue escribiendo tus frases alrededor sin repetir lo que dice. No pongas entre comillas palabras de un versículo, ni de la RV1909 ni de memoria, y no uses sus giros («Jehová», «vosotros», «elegisteis»): di la idea con tus palabras y deja que la marca muestre el texto. Pon cada marca con los números de la RV1909 que te llegan: la app los pasa a la numeración de la ${abbr}. Para hablar de una palabra concreta, explica la del texto original (transliterada en *cursiva*) en vez de citar la traducción. Al tocar una cita ⟦n⟧, la app también le muestra ese versículo en su ${abbr}.`;
  }
  if (l.licensed) {
    const { abbr, name } = l.licensed;
    return `

Versión: la persona lee la Biblia en la versión «${name}» (${abbr}), que tiene derechos de autor: su texto no lo recibes porque su licencia no permite pasarlo a la IA. Trabajas con la Reina-Valera 1909: cuando copies palabras de un versículo, di que son de la RV1909 («en la RV1909: …»). No reproduzcas de memoria el texto de la ${abbr} ni digas cómo lo traduce. Al tocar una cita, la app le muestra ese versículo en su ${abbr}.`;
  }
  if (l.id === 'rv1909') return '';
  return `

Versión: la persona lee la Biblia en la versión «${l.name}» (${l.abbr}). El texto de los pasajes viene en esa versión: cuando copies palabras de un versículo, cópialas tal cual están en la ${l.abbr} y llámala por su sigla. Las glosas del texto original son literales y no siempre coinciden con sus palabras.`;
}

/** Capítulos ya leídos en esta petición. Las versiones que no van dentro de la función se piden a la web. */
export class Biblia {
  private chapters = new Map<string, Promise<Verse[]>>();

  constructor(
    readonly request: Request,
    readonly version: Lectura,
    readonly books: Book[],
  ) {}

  chapter(book: string, chapter: number): Promise<Verse[]> {
    const id = this.version.id;
    const key = `${id}/${book}/${chapter}`;
    let found = this.chapters.get(key);
    if (!found) {
      found = load<Verse[] | null>(`text/${key}.json`, null).then((local) => local ?? this.fetchChapter(key));
      this.chapters.set(key, found);
    }
    return found;
  }

  // Solo la RV1909 va dentro de la función (vercel.json); las demás versiones libres son archivos de la web.
  private async fetchChapter(key: string): Promise<Verse[]> {
    const cookie = this.request.headers.get('cookie');
    const pedir = () => fetch(new URL(`/data/text/${key}.json`, this.request.url), {
      headers: cookie ? { cookie } : {},
      signal: AbortSignal.timeout(8000),
    }).catch((error: unknown) => (error instanceof Error ? error.name : 'Error'));
    // Una falla pasajera (sin respuesta o un 5xx, como durante una publicación) se reintenta una vez; un 404 no.
    let res = await pedir();
    if (typeof res === 'string' || res.status >= 500) res = await pedir();
    if (typeof res === 'string') throw new Error(`No se pudo leer ${key} (sin respuesta: ${res})`);
    if (!res.ok) throw new Error(`No se pudo leer ${key} (${res.status})`);
    return (await res.json()) as Verse[];
  }

  /** Texto de una referencia (solo el tramo dentro del primer capítulo, para no cargar de más). */
  async refText(ref: string): Promise<string> {
    const { start, end } = parseRef(ref);
    const verses = await this.chapter(start.book, start.chapter).catch(() => [] as Verse[]);
    const last = end.book === start.book && end.chapter === start.chapter ? end.verse : start.verse;
    return verses
      .filter(([n]) => n >= start.verse && n <= last)
      .map(([, t]) => t)
      .join(' ');
  }

  label(ref: string) {
    return formatRef(ref, this.books);
  }

  /** Lee «Hechos 15:1-21», «Salmos 119» o «jhn.3.16». */
  cita(input: string): { book: Book; chapter: number; verse?: number; verseEnd?: number } | null {
    const text = input.trim();
    if (/^[0-9a-z]{3}\.\d+(\.\d+)?$/.test(text)) {
      const [b, c, v] = text.split('.');
      const book = this.books.find((x) => x.id === b);
      const chapter = Number(c);
      return book && chapter >= 1 && chapter <= book.chapters ? { book, chapter, verse: v ? Number(v) : undefined } : null;
    }
    const c = parseCita(text, this.books);
    const book = c && !c.problem ? this.books.find((b) => b.id === c.book) : undefined;
    return c && book ? { book, chapter: c.chapter, verse: c.verse, verseEnd: c.verseEnd } : null;
  }
}

// ---------------------------------------------------------------- Personajes, lugares y momento histórico

export const AVISO_FICHAS =
  'Datos de las fichas de personas y lugares de la app y de su línea de tiempo. La descripción de cada ficha (en inglés o ya traducida) la escribió un equipo de STEPBible: explícala en español con tus palabras, cita cada dato y no afirmes nada que no esté aquí o en el texto. Antes de citar un pasaje que aparece en la descripción, léelo.';

/**
 * Las fichas de un pasaje (o de un nombre) y el momento histórico del capítulo, listas para darlas a la IA como
 * resultado de herramienta o como documento del estudio (api/_personajes.ts).
 */
export async function fichasDe(
  biblia: Biblia,
  c: { book: Book; chapter: number; verse?: number; verseEnd?: number } | null,
  nombre = '',
  max = 6,
  /** Palabras de la descripción de cada ficha: menos en los documentos del pasaje, que van en cada estudio. */
  palabras = 260,
): Promise<{ title: string; source: string; blocks: Block[] }[]> {
  const ids: string[] = [];
  if (nombre) {
    const hit = buscarNombre(await load<IndiceRow[]>('fichas/indice.json', []), nombre);
    if (hit) ids.push(hit[0]);
  } else if (c) {
    const rows = await load<CapituloRow[]>(`fichas/cap/${c.book.id}/${c.chapter}.json`, []);
    ids.push(...delTramo(Array.isArray(rows) ? rows : [], c.verse, c.verseEnd ?? c.verse, max).map((r) => r[0]));
  }
  const fichas = (await Promise.all(ids.map((id) => load<FichaDatos | null>(`fichas/f/${id}.json`, null)))).filter((f): f is FichaDatos => !!f);
  const out = fichas.map((f) => {
    const meta = { label: `Ficha de ${f.nombre.split(' (')[0]} (STEPBible)`, url: enlaceFicha(f), nota: 'STEPBible TIPNR · CC BY 4.0' };
    const blocks = [...datosDe(f), ...firstWords(partes(citasDeFicha(f.es ?? f.en ?? '', (r) => biblia.label(r))), palabras)].map((text) => ({ text, meta }));
    return { title: `Ficha de ${f.nombre} (datos en español; la descripción, ${f.es ? 'traducida' : 'en inglés'})`, source: `ficha:${f.id}`, blocks };
  });
  const momento = c ? momentoDe(c.book.id, c.chapter) : null;
  if (momento) {
    const meta = { label: `Línea de tiempo de la app: ${momento.periodo.titulo}`, url: 'https://zarzabiblia.com/historia', nota: 'Cronología conservadora (éxodo c. 1446 a.C., reyes según Thiele)' };
    out.push({ title: `Momento histórico de ${c!.book.name} ${c!.chapter}: ${momento.periodo.titulo}`, source: `historia:${momento.periodo.id}`, blocks: momento.lineas.map((text) => ({ text, meta })) });
  }
  return out;
}

// ---------------------------------------------------------------- Comentarios

/** Los primeros párrafos de un texto hasta unas palabras; el último se corta en una frase si hace falta. */
export function firstWords(paras: string[], max: number) {
  const out: string[] = [];
  let left = max;
  for (const p of paras) {
    const words = p.split(/\s+/);
    if (words.length <= left) {
      out.push(p);
      left -= words.length;
      continue;
    }
    if (left >= 40 || out.length === 0) out.push(words.slice(0, Math.max(left, 40)).join(' ') + '…');
    break;
  }
  return out;
}

/** Lo que dicen de un pasaje los comentarios que la IA puede leer: un grupo de bloques por comentario. */
export async function commentaryBlocks(
  request: Request,
  book: Book,
  chapter: number,
  verse: number | undefined,
  books: Book[],
  budget: number,
  /** Varios versículos seguidos: las secciones que comentan cualquiera de verse a hasta. */
  hasta?: number,
): Promise<{ title: string; fuente: Fuente; blocks: Block[] }[]> {
  const fuentes = ACTIVAS.filter((f) => f.tipo !== 'enlace' && f.ia !== false && comenta(f, book));
  const found = await Promise.all(
    fuentes.map(async (f: Fuente) => {
      const all = await sections(request, f, book.id, chapter);
      // Un versículo: la sección que lo comenta (o la anterior más cercana, que suele cubrir un tramo).
      const tramo = verse && hasta && hasta > verse ? all.filter((s) => s.desde > 0 && s.desde <= hasta && s.hasta >= verse) : [];
      const picked = tramo.length
        ? tramo
        : verse
        ? [all.find((s) => s.desde <= verse && verse <= s.hasta) ?? all.filter((s) => s.desde > 0 && s.desde <= verse).at(-1)].filter(
            (s): s is Section => !!s,
          )
        : all;
      if (!picked.length) return null;
      const each = Math.max(60, Math.floor(budget / picked.length));
      const blocks = picked.flatMap((s) => {
        const where =
          s.desde === 0 ? `${book.name} ${chapter}` : `${book.name} ${chapter}:${s.desde}${s.hasta > s.desde ? `-${s.hasta}` : ''}`;
        const paras = s.partes.join('\n\n').split(/\n{2,}/);
        const text = firstWords(paras, each).map((p) =>
          // Las referencias ⟦jhn.3.16⟧ se leen como «Juan 3:16»: ⟦…⟧ marca las citas en la respuesta.
          p.replace(/⟦([^⟧]+)⟧/g, (_, r: string) => {
            try {
              return formatRef(r, books);
            } catch {
              return '';
            }
          }),
        );
        // La IA no nombra al comentarista en el texto: su nombre y su obra quedan en la cita, que se puede tocar.
        const meta = {
          label: `${f.nombre}, ${where}`,
          ref: `${book.id}.${chapter}.${Math.max(1, s.desde)}`,
          nota: `${f.obra} · ${f.autor} · ${f.año}`,
        };
        return text.map((t, i) => ({ text: i === 0 && s.titulo ? `${s.titulo}\n${t}` : t, meta }));
      });
      const title = `${f.obra}, ${f.autor}${f.año ? ` (${f.año})` : ''} · comentario sobre ${verse ? `${book.name} ${chapter}:${verse}${hasta && hasta > verse ? `-${hasta}` : ''}` : `${book.name} ${chapter}`}`;
      return { title, fuente: f, blocks };
    }),
  );
  return found.filter((d) => d !== null);
}

// ---------------------------------------------------------------- Búsqueda en toda la Biblia

const norm = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

type Indexed = { ref: string; book: string; text: string; plain: string };
let indexed: Promise<Indexed[]> | null = null;

/** Todos los versículos de la RV1909 (la única versión que va dentro de la función), leídos una vez por instancia. */
function rv1909Index(books: Book[]): Promise<Indexed[]> {
  indexed ??= Promise.all(
    books.flatMap((b) =>
      Array.from({ length: b.chapters }, (_, i) =>
        load<Verse[]>(`text/rv1909/${b.id}/${i + 1}.json`, []).then((vs) =>
          vs.map(([n, t]) => ({ ref: `${b.id}.${i + 1}.${n}`, book: b.id, text: t, plain: norm(t) })),
        ),
      ),
    ),
  )
    .then((chapters) => chapters.flat())
    .catch((err) => {
      indexed = null;
      throw err;
    });
  return indexed;
}

/** Versículos con todas las palabras (por su comienzo, sin tildes) o con la frase exacta si va entre comillas. */
export async function searchVerses(query: string, books: Book[], testamento?: 'AT' | 'NT') {
  const q = norm(query).trim();
  const phrase = q.match(/^["«“](.+)["»”]$/)?.[1];
  const terms = phrase ? [] : q.split(/[^a-zñ0-9]+/).filter((w) => w.length >= 2);
  if (!phrase && !terms.length) return { total: 0, hits: [] as Indexed[], byBook: [] as [string, number][] };
  const res = terms.map((t) => new RegExp(`(^|[^a-zñ])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  const testament = new Map(books.map((b) => [b.id, b.testament]));
  const all = (await rv1909Index(books)).filter(
    (v) =>
      (!testamento || testament.get(v.book) === testamento) &&
      (phrase ? v.plain.includes(phrase.replace(/\s+/g, ' ')) : res.every((re) => re.test(v.plain))),
  );
  const byBook = new Map<string, number>();
  for (const v of all) byBook.set(v.book, (byBook.get(v.book) ?? 0) + 1);
  // Una muestra repartida por toda la Biblia: no solo los primeros libros donde aparece.
  const max = 30;
  const step = Math.max(1, all.length / max);
  const hits = Array.from({ length: Math.min(max, all.length) }, (_, i) => all[Math.floor(i * step)]);
  return { total: all.length, hits, byBook: [...byBook].sort((a, b) => b[1] - a[1]) };
}

// ---------------------------------------------------------------- Las herramientas

export type Paso = {
  tipo: 'leer' | 'buscar' | 'referencias' | 'comentarios' | 'original' | 'concordancia' | 'teologia' | 'diccionario' | 'temas' | 'web' | 'personajes' | 'biblioteca';
  texto: string;
};

const cita = (description: string) => ({
  type: 'object' as const,
  properties: { cita: { type: 'string', description } },
  required: ['cita'],
  additionalProperties: false,
});

export const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: 'leer_pasaje',
    description:
      'Lee un pasaje de cualquier parte de la Biblia, en la versión con la que trabajas. Úsalo para ver el contexto de otro pasaje antes de hablar de él o citarlo. Un capítulo cada vez, hasta 60 versículos.',
    input_schema: cita('La cita en español, como «Hechos 15:1-21», «Salmos 119:1-16» o «1 Corintios 13».'),
    strict: true,
  },
  {
    name: 'buscar_en_la_biblia',
    description:
      'Busca en toda la Reina-Valera 1909 los versículos que contienen unas palabras y dice cuántos hay y en qué libros. Sirve para seguir un tema o una palabra por toda la Biblia. La RV1909 tiene ortografía antigua («Jehová», «á» como preposición, «mugeres»): busca por el comienzo de las palabras («escritur», «profet») y prueba sinónimos si no encuentras nada. Pon la frase entre comillas para buscarla exacta.',
    input_schema: {
      type: 'object',
      properties: {
        palabras: { type: 'string', description: 'Palabras o comienzos de palabras, todos deben estar en el versículo.' },
        testamento: { type: 'string', enum: ['AT', 'NT', 'todo'], description: 'Dónde buscar.' },
      },
      required: ['palabras', 'testamento'],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: 'referencias_cruzadas',
    description: 'Los pasajes relacionados con un versículo, votados por lectores (OpenBible.info), con su texto.',
    input_schema: cita('Un versículo, como «Romanos 3:23».'),
    strict: true,
  },
  {
    name: 'comentarios',
    description:
      'Lo que dicen de un pasaje los comentarios bíblicos de la app, en su inglés original (las notas de estudio de Tyndale, comentaristas clásicos como Matthew Henry, Calvino, Keil y Delitzsch o Spurgeon, y lo que dijeron del pasaje los padres de la Iglesia de los siglos II al VIII, como Ireneo, Atanasio, Agustín, Crisóstomo o Jerónimo). Para un versículo o un capítulo entero.',
    input_schema: cita('Un capítulo o un versículo, como «Romanos 9» o «2 Timoteo 3:16».'),
    strict: true,
  },
  {
    name: 'texto_original',
    description:
      'El hebreo, arameo o griego de un versículo palabra por palabra, con su glosa, su lema, su número de Strong y su gramática (STEPBible, Tyndale House).',
    input_schema: cita('Un versículo, como «Juan 1:1».'),
    strict: true,
  },
  {
    name: 'concordancia',
    description:
      'Dónde más aparece una palabra hebrea o griega en la Biblia, por su número de Strong (lo da texto_original), con una muestra de pasajes repartida por toda la Biblia.',
    input_schema: {
      type: 'object',
      properties: { strong: { type: 'string', description: 'El número de Strong, como «G0026» o «H2617».' } },
      required: ['strong'],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: 'teologia',
    description:
      'Busca en obras clásicas de teología y de historia de la Iglesia, de dominio público y en su inglés original: las teologías sistemáticas de Charles Hodge (presbiteriano, 1872), A. H. Strong (bautista, 1907), W. G. T. Shedd (presbiteriano, 1888) y John Miley (metodista arminiano, 1892), la Institución de Calvino, los credos y confesiones (Apostólico, Calcedonia, la Confesión y los catecismos Mayor y Menor de Westminster, Heidelberg, Belga, Treinta y Nueve Artículos, Dort, confesiones bautistas y metodistas), para la historia del canon la Historia eclesiástica de Eusebio, la Carta festal 39 de Atanasio, el fragmento de Muratori y la historia del canon del NT de Westcott, y para las herejías y los concilios la Historia de la Iglesia de Philip Schaff (capítulos de controversias: gnósticos, montanistas, monarquianos y modalistas, arrianos, apolinaristas, nestorianos, eutiquianos, pelagianos, monotelitas, adopcionistas; y en la Reforma anabaptistas, antitrinitarios, Socino y Servet), su historia de los credos y los concilios ecuménicos, y las refutaciones de los Padres: Ireneo (Contra las herejías), Tertuliano (Contra Práxeas), Hipólito (Contra Noeto) y Atanasio (Contra los arrianos), los siete concilios ecuménicos (de Nicea, 325, a Nicea II, 787: credos, definiciones de fe, cánones y extractos de las actas, ed. Percival, 1900), las obras de los padres de la Iglesia (padres apostólicos y la Didajé, Justino, Atanasio sobre la encarnación, las catequesis de Cirilo de Jerusalén, los discursos teológicos de Gregorio Nacianceno, Basilio sobre el Espíritu Santo, Hilario sobre la Trinidad, Agustín: Confesiones, La ciudad de Dios, La Trinidad, el Enquiridión y La doctrina cristiana, y la Exposición de la fe de Juan Damasceno), la Suma teológica de Tomás de Aquino (teólogo católico medieval, 1274; solo sus cuestiones sobre Dios, sus atributos y su existencia, la Trinidad, la creación y la ley), para defender la fe los clásicos de apologética de dominio público (William Paley: Teología natural, 1802, y Evidencias del cristianismo, 1794; Simon Greenleaf: El testimonio de los evangelistas examinado con las reglas de la prueba, 1846; Frank Morison: ¿Quién movió la piedra?, 1930, sobre la resurrección; J. Gresham Machen: Cristianismo y liberalismo, 1923; The Fundamentals, 1910-1915; R. A. Torrey: Dificultades y supuestos errores y contradicciones de la Biblia, 1907, para objeciones concretas como la esposa de Caín, los cananeos o las genealogías de Jesús; A. T. Pierson: Muchas pruebas indubitables, 1886; Joseph Butler: La analogía de la religión, 1736; y James Orr: La visión cristiana de Dios y del mundo, 1893), y para el trasfondo histórico y las costumbres del tiempo de la Biblia Alfred Edersheim (Vida y tiempos de Jesús el Mesías, El templo y sus servicios, La vida social judía en tiempos de Cristo) y Flavio Josefo (Antigüedades y Guerras de los judíos, historiador judío del siglo I; no es Escritura y a veces exagera cifras). Úsala para preguntas de doctrina o de historia (cómo se definió el canon, qué es la justificación, cómo se entiende la Trinidad, qué es el modalismo, qué decidió Nicea, qué enseñaban los primeros cristianos, cómo se argumenta que Dios existe, qué pruebas hay de la resurrección, si los evangelios son confiables) y para el contexto de un pasaje (cómo era una boda judía, qué pasaba en el templo en la Pascua, quiénes eran los fariseos, quién fue Herodes). Devuelve hasta tres secciones, como mucho una por obra.',
    input_schema: {
      type: 'object',
      properties: {
        tema: { type: 'string', description: 'El tema en español, corto, para enseñárselo a la persona: «el canon del Nuevo Testamento».' },
        busqueda: {
          type: 'string',
          description: 'Palabras clave en inglés, como las escribirían esos autores: «canon New Testament disputed books», «justification imputation righteousness», «Trinity eternal generation Son», «Sabellius modalism Praxeas Patripassian», «Nicaea canon Easter bishops», «first cause motion God exist», «watch contrivance design eye», «stone tomb women guard body», «witnesses credibility evangelists», «baptism catechumens Eucharist», «marriage betrothal bridegroom wedding feast», «Herod Antipas Galilee».',
        },
        area: {
          type: 'string',
          enum: [...AREAS, 'todo'],
          description:
            'sistematicas: las teologías y Calvino; canon: Eusebio, Atanasio, Muratori y Westcott; credos: credos y confesiones; herejias: herejías y controversias (Schaff y los Padres que las refutaron); concilios: lo que dijo y decidió cada concilio ecuménico, con sus cánones y actas; padres: las obras de los padres de la Iglesia de los siglos I al VIII; filosofia: argumentos sobre Dios, fe y razón y ley natural (Tomás de Aquino); apologetica: defensa de la fe, el diseño, los milagros, la resurrección, los evangelios como testimonio y la fe frente al liberalismo (Paley, Greenleaf, Morison, Machen, The Fundamentals); historia: trasfondo histórico y costumbres judías (Edersheim y Josefo); todo: todas.',
        },
      },
      required: ['tema', 'busqueda', 'area'],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: 'biblioteca',
    description:
      'Busca por el sentido, no por palabras exactas, en toda la biblioteca de la app en su inglés original: más de 5.300 sermones clásicos de dominio público (Spurgeon, Maclaren, Wesley, Whitefield, Edwards, M\'Cheyne, Moody, Ryle, Owen, Latimer, Watson, Lutero), las obras de teología e historia de la herramienta «teologia» (teologías sistemáticas, Calvino, credos y catecismos, padres de la Iglesia, concilios, Schaff, apologética, Edersheim, Josefo), la enciclopedia ISBE (1915), el índice de temas de Torrey y los comentarios bíblicos de la herramienta «comentarios» de todos los pasajes (Tyndale, Matthew Henry, JFB, Clarke, Barnes, Calvino, Keil y Delitzsch, Tesoro de David, Wesley, Scofield). Devuelve los párrafos que más se parecen a lo que buscas, de cualquier documento, cada uno con su cita. Úsala cuando lo que buscas es una idea y no un término (cómo predicaron la paciencia de Job en el sufrimiento, quién ya notó que las edades de Génesis 5 bajan después del diluvio, cómo explicaron que Dios se arrepintió, ilustraciones sobre el perdón), para saber quién ya notó o explicó algo, para encontrar sermones sobre un tema aunque no prediquen sobre el pasaje, para ver qué pasajes comentan los comentaristas a propósito de una idea, y cuando «teologia» no encuentra nada con palabras clave.',
    input_schema: {
      type: 'object',
      properties: {
        tema: { type: 'string', description: 'Lo que buscas, en español y corto, para enseñárselo a la persona: «las edades de los patriarcas».' },
        consulta: {
          type: 'string',
          description:
            'Lo que buscas en inglés, como una frase entera que diría uno de esos autores (busca por el sentido, no por palabras sueltas): «why the lives of the patriarchs before the flood were so long and grew shorter afterwards», «God repenting that he made man, how can an unchanging God repent», «comfort for the believer who doubts his salvation».',
        },
        fuentes: {
          type: 'string',
          enum: ['todo', 'sermones', 'teologia', 'diccionarios', 'comentarios'],
          description:
            'sermones: solo sermones clásicos; teologia: solo las obras de teología e historia; diccionarios: ISBE y Torrey; comentarios: solo los comentarios bíblicos, de cualquier pasaje (para lo que dice un comentario del pasaje que estudias, usa «comentarios»); todo: todo junto.',
        },
      },
      required: ['tema', 'consulta', 'fuentes'],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: 'diccionario',
    description:
      'Busca una palabra en diccionarios bíblicos: el diccionario bíblico Tyndale (moderno, evangélico, ya en español, por el «tema») y tres clásicos de dominio público en su inglés original, la International Standard Bible Encyclopedia (ISBE, 1915), el de Easton (1897) y el de Smith (1863), por el «termino». Explican personas, lugares, objetos, costumbres y palabras de la Biblia (Getsemaní, el maná, los fariseos, el efod, la gracia) con su trasfondo histórico y sus pasajes. Úsalo cuando la pregunta trate de algo concreto de la Biblia que convenga explicar.',
    input_schema: {
      type: 'object',
      properties: {
        tema: { type: 'string', description: 'La palabra en español como entrada de diccionario, en singular: «Getsemaní», «Maná», «Fariseos», «Efod», «Gracia».' },
        termino: { type: 'string', description: 'La palabra en inglés, como entrada de diccionario: «Gethsemane», «Manna», «Pharisees», «Ephod», «Grace».' },
      },
      required: ['tema', 'termino'],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: 'personajes_y_lugares',
    description:
      'Las fichas de la app de las personas, pueblos y lugares de un pasaje (STEPBible), unidas entre sí: de dónde viene cada persona (su tribu o pueblo, su ciudad), su familia, su papel y su época, los lugares donde aparece y con quién; de cada lugar, qué era, quiénes vivieron allí y qué hay cerca. Trae también el momento histórico del capítulo (el periodo bíblico con sus fechas y lo que pasaba en el mundo en esos años). Úsalo para entender el entorno de los protagonistas: si venían de un pueblo pequeño o despreciado, a qué familia pertenecían, qué imperio gobernaba. Con «nombre» vacío da las del pasaje; con un nombre, la ficha de esa persona o lugar.',
    input_schema: {
      type: 'object',
      properties: {
        cita: { type: 'string', description: 'El pasaje, como «Mateo 14:22-33» o «Rut 1».' },
        nombre: { type: 'string', description: 'Una persona o lugar concreto, como en la RV1909 («Pedro», «Belén», «Moab»), o vacío para todos los del pasaje.' },
      },
      required: ['cita', 'nombre'],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: 'temas_biblicos',
    description:
      'Los índices por temas de Nave (1896) y de Torrey (1897), de dominio público: para un tema, sus aspectos en inglés y los pasajes de toda la Biblia que tratan cada uno, con el texto de una muestra. Sirve para responder «¿qué dice la Biblia sobre…?» reuniendo los pasajes de un tema (la oración, el perdón, la ansiedad, el matrimonio).',
    input_schema: {
      type: 'object',
      properties: {
        tema: { type: 'string', description: 'El tema en español, corto, para enseñárselo a la persona: «la oración».' },
        termino: { type: 'string', description: 'El tema en inglés, una o dos palabras como en un índice: «Prayer», «Forgiveness», «Anxiety», «Marriage».' },
      },
      required: ['tema', 'termino'],
      additionalProperties: false,
    },
    strict: true,
  },
];

export type Resultado = {
  content: Anthropic.Beta.BetaToolResultBlockParam['content'];
  /** Las etiquetas de los bloques de cada search_result, en orden. */
  results: BlockMeta[][];
  paso: Paso;
  error?: boolean;
};

const MAX_READ = 60;
const COMMENT_TOOL_WORDS = 600;
const DICCIONARIO_WORDS = 450;

function result(title: string, source: string, blocks: Block[]): { param: Anthropic.Beta.BetaSearchResultBlockParam; metas: BlockMeta[] } {
  return {
    param: {
      type: 'search_result',
      source,
      title,
      content: blocks.map((b) => ({ type: 'text' as const, text: b.text })),
      citations: { enabled: true },
    },
    metas: blocks.map((b) => b.meta),
  };
}

// Las fuentes de la herramienta «biblioteca» (api/_biblioteca.ts); «todo» no filtra.
const FUENTES_TOOL: Record<string, FuenteBiblioteca[] | undefined> = {
  sermones: ['sermon'],
  teologia: ['teologia'],
  diccionarios: ['isbe', 'torrey'],
  comentarios: ['comentario'],
};
const AVISO_BIBLIOTECA =
  'Párrafos de obras humanas de dominio público, en inglés, elegidos por parecerse a lo buscado (pueden no responder del todo: usa solo los que de verdad tratan la pregunta). Explícalos en español con tus palabras, sin traducir párrafos enteros ni nombrar al autor en el texto: la cita ya dice de quién es. No los pongas al nivel de la Escritura.';

const fail = (paso: Paso, message: string): Resultado => ({ content: message, results: [], paso, error: true });

/** Qué va a hacer la herramienta, para enseñarlo mientras busca. */
export function pasoDe(name: string, input: Record<string, unknown>, biblia: Biblia): Paso {
  const raw = String(input.cita ?? input.palabras ?? input.strong ?? input.tema ?? '').slice(0, 80);
  const c = typeof input.cita === 'string' ? biblia.cita(input.cita) : null;
  const where = c ? `${c.book.name} ${c.chapter}${c.verse ? `:${c.verse}${c.verseEnd ? `-${c.verseEnd}` : ''}` : ''}` : raw;
  switch (name) {
    case 'leer_pasaje':
      return { tipo: 'leer', texto: where };
    case 'buscar_en_la_biblia':
      return { tipo: 'buscar', texto: `«${raw.replace(/[«»"“”]/g, '')}»` };
    case 'referencias_cruzadas':
      return { tipo: 'referencias', texto: where };
    case 'comentarios':
      return { tipo: 'comentarios', texto: where };
    case 'texto_original':
      return { tipo: 'original', texto: where };
    case 'teologia':
      return { tipo: 'teologia', texto: raw };
    case 'diccionario':
      return { tipo: 'diccionario', texto: raw };
    case 'temas_biblicos':
      return { tipo: 'temas', texto: raw };
    case 'biblioteca':
      return { tipo: 'biblioteca', texto: raw };
    case 'personajes_y_lugares':
      return { tipo: 'personajes', texto: typeof input.nombre === 'string' && input.nombre.trim() ? `${input.nombre.trim().slice(0, 40)} (${where})` : where };
    default:
      return { tipo: 'concordancia', texto: raw.toUpperCase() };
  }
}

/** Ejecuta una herramienta. Los errores vuelven a la IA como texto para que pruebe otra cosa. */
export async function investigar(name: string, input: Record<string, unknown>, biblia: Biblia): Promise<Resultado> {
  const paso = pasoDe(name, input, biblia);
  const books = biblia.books;
  const v = biblia.version;
  try {
    if (name === 'buscar_en_la_biblia') {
      const palabras = String(input.palabras ?? '').slice(0, 120);
      const t = input.testamento === 'AT' || input.testamento === 'NT' ? input.testamento : undefined;
      const { total, hits, byBook } = await searchVerses(palabras, books, t);
      const shown = palabras.replace(/[«»"“”]/g, '');
      if (!total) return { content: `Ningún versículo de la RV1909 tiene «${shown}». Prueba con el comienzo de la palabra o con sinónimos.`, results: [], paso };
      const name = new Map(books.map((b) => [b.id, b.name]));
      const summary = `«${shown}» aparece en ${total} ${total === 1 ? 'versículo' : 'versículos'} de la RV1909${t ? ` (${t === 'AT' ? 'Antiguo' : 'Nuevo'} Testamento)` : ''}. Por libros: ${byBook
        .slice(0, 12)
        .map(([b, n]) => `${name.get(b)} ${n}`)
        .join(', ')}${byBook.length > 12 ? '…' : ''}.${total > hits.length ? ` Muestra de ${hits.length}, repartida por toda la Biblia:` : ''}`;
      const r = result(
        `Búsqueda de «${shown}» en la Reina-Valera 1909`,
        `buscar:${palabras}`,
        hits.map((h) => ({ text: `${biblia.label(h.ref)}: ${h.text}`, meta: { label: biblia.label(h.ref), ref: h.ref } })),
      );
      return { content: [{ type: 'text', text: summary }, r.param], results: [r.metas], paso };
    }

    if (name === 'teologia') {
      const busqueda = String(input.busqueda ?? '').slice(0, 200);
      const area = (AREAS.includes(input.area as Area) ? input.area : 'todo') as Area | 'todo';
      const found = await buscarTeologia(biblia.request, busqueda, area);
      if (!found) return fail(paso, 'Las obras de teología no están disponibles ahora. Sigue con lo que tienes.');
      if (!found.length) return { content: `Nada en esas obras sobre «${busqueda}». Prueba con otras palabras en inglés o con otra área.`, results: [], paso };
      const rs = found.map((h) => {
        const where = lugar(h.titulo);
        const label = `${h.obra.corto}${where ? `, ${where}` : ''}`;
        const nota = `${h.obra.autor} · ${h.obra.año < 1000 ? `hacia el año ${h.obra.año}` : h.obra.año} · ${h.obra.tradicion} · dominio público`;
        return result(
          `${h.obra.autor}, ${h.obra.titulo} (${h.obra.año}, ${h.obra.tradicion}) · ${h.titulo}`,
          h.url,
          h.parrafos.map((p) => ({ text: p, meta: { label, url: lecturaHref(h.obra.id, h.parte), nota } })),
        );
      });
      const aviso =
        'Obras humanas de dominio público, en inglés: explícalas en español con tus palabras, sin traducir párrafos enteros, di de quién es cada idea y su tradición, y no las pongas al nivel de la Escritura.';
      return { content: [{ type: 'text', text: aviso }, ...rs.map((r) => r.param)], results: rs.map((r) => r.metas), paso };
    }

    if (name === 'biblioteca') {
      const consulta = String(input.consulta ?? '').slice(0, 400);
      const fuentes = FUENTES_TOOL[String(input.fuentes)] ?? undefined;
      const found = await pedirBiblioteca(biblia.request, { consulta, fuentes, limite: 8, porDoc: 1 });
      if (!found) return fail(paso, 'La búsqueda en la biblioteca no está disponible ahora. Usa «teologia» o «comentarios» y sigue con lo que tienes.');
      if (!found.length) return { content: `Nada en la biblioteca sobre «${consulta}». Prueba a decirlo de otra forma, en inglés.`, results: [], paso };
      const rs = found.map((h) => result(h.titulo, h.url, h.parrafos.map((p) => ({ text: p, meta: { label: h.etiqueta, url: h.url, nota: h.nota } }))));
      return { content: [{ type: 'text', text: AVISO_BIBLIOTECA }, ...rs.map((r) => r.param)], results: rs.map((r) => r.metas), paso };
    }

    if (name === 'diccionario') {
      const termino = String(input.termino ?? '').slice(0, 80);
      const tema = String(input.tema ?? termino).slice(0, 80);
      const [found, tyndale, isbe] = await Promise.all([
        buscarEntradas(biblia.request, termino),
        buscarTyndale(biblia.request, tema),
        buscarLD(biblia.request, 'isbe', termino),
      ]);
      if (!found && !tyndale && !isbe) return fail(paso, 'Los diccionarios bíblicos no están disponibles ahora. Sigue con lo que tienes.');
      if (!found?.length && !tyndale?.length && !isbe?.length)
        return { content: `Los diccionarios no tienen «${tema}» ni «${termino}». Prueba con otra palabra (singular, o el nombre como en la RV1909 y la KJV).`, results: [], paso };
      const ts = (tyndale ?? []).map((a) => {
        const meta = { label: `${TYNDALE.corto}, «${a.t}»`, url: diccionarioHref(a.id), nota: TYNDALE.nota };
        return result(`${TYNDALE.corto} (en español) · ${a.t}`, `diccionario:tyndale:${a.id}`, firstWords(textoTyndale(a.x, books), DICCIONARIO_WORDS).map((t) => ({ text: t, meta })));
      });
      const is = (isbe ?? []).map((e) => {
        const meta = { label: `${ISBE.corto}, «${tema}»`, url: lecturaHref('dic-isbe', e.clave), nota: ISBE.nota };
        return result(`${ISBE.corto} (en inglés) · ${e.clave}`, `diccionario:isbe:${e.clave}`, firstWords(partes(e.texto), DICCIONARIO_WORDS).map((t) => ({ text: t, meta })));
      });
      const rs = [...ts, ...is, ...(found ?? []).flatMap((e) =>
        (['easton', 'smith'] as const).flatMap((id) => {
          const texto = id === 'easton' ? e.easton : e.smith;
          if (!texto) return [];
          const obra = OBRAS[id];
          const meta = { label: `${obra.corto}, «${tema}»`, url: lecturaHref(`dic-${id}`, e.clave), nota: obra.nota };
          return [result(`${obra.corto} (en inglés) · ${e.clave}`, `diccionario:${id}:${e.clave}`, firstWords(partes(texto), DICCIONARIO_WORDS).map((t) => ({ text: t, meta })))];
        }),
      )];
      const aviso =
        'El diccionario Tyndale es moderno y ya está en español: puedes apoyarte primero en él. La ISBE (1915) es más amplia y académica. La ISBE, Easton y Smith son antiguos y en inglés: explícalos en español con tus palabras y sin traducir párrafos enteros; sus datos de arqueología y geografía pueden estar superados. No pongas ningún diccionario al nivel de la Escritura.';
      return { content: [{ type: 'text', text: aviso }, ...rs.map((r) => r.param)], results: rs.map((r) => r.metas), paso };
    }

    if (name === 'personajes_y_lugares') {
      const c = biblia.cita(String(input.cita ?? ''));
      const nombre = String(input.nombre ?? '').slice(0, 60).trim();
      if (!c && !nombre) return fail(paso, 'No entendí la cita. Escríbela como «Mateo 14:22-33».');
      const found = await fichasDe(biblia, c, nombre);
      if (!found.length) return { content: `No hay fichas${nombre ? ` de «${nombre}»` : ' de ese pasaje'}. Prueba con el nombre como en la RV1909, o usa el diccionario.`, results: [], paso };
      const rs = found.map((f) => result(f.title, f.source, f.blocks));
      return { content: [{ type: 'text', text: AVISO_FICHAS }, ...rs.map((r) => r.param)], results: rs.map((r) => r.metas), paso };
    }

    if (name === 'temas_biblicos') {
      const termino = String(input.termino ?? '').slice(0, 80);
      const tema = String(input.tema ?? termino).slice(0, 80);
      const [found, torrey] = await Promise.all([buscarTema(biblia.request, termino), buscarLD(biblia.request, 'torrey', termino)]);
      if (found === null && !torrey) return fail(paso, 'El índice por temas no está disponible ahora. Sigue con lo que tienes.');
      // Torrey: sus aspectos y pasajes en inglés, tal como vienen («- Is by Christ / Joh 10:7,9; 14:6»).
      const t = torrey?.[0];
      const rt = t && result(`${TORREY.corto}: ${tema} (${t.clave})`, `torrey:${t.clave}`, firstWords(partes(t.texto), 400).map((x) => ({ text: x, meta: { label: `${TORREY.corto}, «${tema}»`, url: lecturaHref('dic-torrey', t.clave), nota: TORREY.nota } })));
      if (!found) {
        if (rt) return { content: [{ type: 'text', text: `El índice de Nave no tiene «${termino}»; este es el tema de Torrey, en inglés. Antes de citar un pasaje, léelo con leer_pasaje.` }, rt.param], results: [rt.metas], paso };
        return { content: `Los índices de Nave y Torrey no tienen «${termino}». Prueba con otra palabra en inglés, en singular.`, results: [], paso };
      }
      const lineas = found.lineas.slice(0, 60);
      const resumen = lineas
        .map(([nivel, t, refs]) => `${'  '.repeat(nivel)}- ${t}${refs.length ? `: ${refs.slice(0, 8).map((r) => etiqueta(r, books)).join('; ')}${refs.length > 8 ? '…' : ''}` : ''}`)
        .join('\n');
      // Una muestra para citar: el primer versículo de cada aspecto, hasta 12.
      const muestra = lineas.flatMap(([, t, refs]) => (refs[0]?.split('.').length === 3 || refs[0]?.includes('-') ? [[t, refs[0]] as const] : [])).slice(0, 12);
      const blocks = await Promise.all(
        muestra.map(async ([t, r]) => ({ text: `${t} · ${biblia.label(r)}: ${firstWords([await biblia.refText(r)], 70)[0] ?? ''}`, meta: { label: biblia.label(r), ref: r } })),
      );
      const r = result(`${OBRAS.nave.corto}: ${tema} (${found.clave}) · muestra de pasajes`, `nave:${found.clave}`, blocks);
      return {
        content: [{ type: 'text', text: `Índice de Nave, tema ${found.clave}, en inglés (los aspectos con sus pasajes):\n${resumen}${found.lineas.length > lineas.length ? '\n…' : ''}\n\nAntes de citar un pasaje que no esté en la muestra, léelo con leer_pasaje.` }, r.param, ...(rt ? [rt.param] : [])],
        results: rt ? [r.metas, rt.metas] : [r.metas],
        paso,
      };
    }

    if (name === 'concordancia') {
      const strong = String(input.strong ?? '')
        .toUpperCase()
        .replace(/^([GH])(\d{1,4})([A-Z]?)$/, (_, l: string, n: string, s: string) => `${l}${n.padStart(4, '0')}${s}`);
      if (!/^[GH]\d{4}[A-Z]?$/.test(strong)) return fail(paso, 'Número de Strong no válido. Usa la forma «G0026» o «H2617».');
      const entry = await load<{ lemma?: string; meaning?: string; uses: Use[] } | Use[] | null>(`concordance/${strong}.json`, null);
      if (!entry) return fail(paso, `La concordancia de la app no tiene ${strong}.`);
      const uses = Array.isArray(entry) ? entry : entry.uses;
      const head = Array.isArray(entry) ? strong : `${entry.lemma} (${strong}) «${entry.meaning}»`;
      const step = Math.max(1, uses.length / 24);
      const picked = Array.from({ length: Math.min(24, uses.length) }, (_, i) => uses[Math.floor(i * step)]);
      const blocks = await Promise.all(
        picked.map(async ([ref, form, gloss]) => ({
          text: `${biblia.label(ref)}: ${form} «${gloss}». ${v.abbr}: ${await biblia.refText(ref)}`,
          meta: { label: biblia.label(ref), ref },
        })),
      );
      const r = result(`Concordancia de ${head}: ${uses.length} apariciones`, `concordancia:${strong}`, blocks);
      return { content: [{ type: 'text', text: `${head} aparece ${uses.length} veces. Muestra repartida:` }, r.param], results: [r.metas], paso };
    }

    const c = biblia.cita(String(input.cita ?? ''));
    if (!c) return fail(paso, `No entendí la cita «${String(input.cita ?? '')}». Escríbela como «Hechos 15:1-21».`);
    const { book, chapter } = c;

    if (name === 'leer_pasaje') {
      const verses = await biblia.chapter(book.id, chapter);
      const from = c.verse ?? 1;
      const wanted = c.verseEnd ?? (c.verse ?? verses.length);
      const to = Math.min(wanted, from + MAX_READ - 1);
      const picked = verses.filter(([n]) => n >= from && n <= to);
      if (!picked.length) return fail(paso, `${book.name} ${chapter} no tiene el versículo ${from}.`);
      const cut = wanted > to;
      const r = result(
        `${book.name} ${chapter}:${from}${to > from ? `-${to}` : ''} · ${v.name}`,
        `${book.id}.${chapter}.${from}-${book.id}.${chapter}.${to}`,
        picked.map(([n, t]) => ({ text: `${chapter}:${n} ${t}`, meta: { label: `${book.name} ${chapter}:${n}`, ref: `${book.id}.${chapter}.${n}` } })),
      );
      const content: Resultado['content'] = [r.param];
      if (cut) content.push({ type: 'text', text: `Recortado en el versículo ${to}: pide el resto aparte si lo necesitas.` });
      return { content, results: [r.metas], paso };
    }

    if (name === 'referencias_cruzadas') {
      if (!c.verse) return fail(paso, 'Las referencias cruzadas son de un versículo: indica cuál.');
      const xrefs = await load<Record<string, [string, number][]>>(`xrefs/${book.id}/${chapter}.json`, {});
      const refs = (xrefs[c.verse] ?? []).slice(0, 12).map(([r]) => r);
      if (!refs.length) return { content: `No hay referencias cruzadas para ${book.name} ${chapter}:${c.verse}.`, results: [], paso };
      const blocks = await Promise.all(refs.map(async (r) => ({ text: `${biblia.label(r)}: ${await biblia.refText(r)}`, meta: { label: biblia.label(r), ref: r } })));
      const r = result(`Referencias cruzadas de ${book.name} ${chapter}:${c.verse} (OpenBible.info)`, `xrefs:${book.id}.${chapter}.${c.verse}`, blocks);
      return { content: [r.param], results: [r.metas], paso };
    }

    if (name === 'comentarios') {
      const found = await commentaryBlocks(biblia.request, book, chapter, c.verse, books, COMMENT_TOOL_WORDS);
      if (!found.length) return { content: `Los comentarios de la app no tienen nada sobre ${book.name} ${chapter}${c.verse ? `:${c.verse}` : ''}.`, results: [], paso };
      const rs = found.map((f) => result(f.title, `comentario:${f.fuente.id}:${book.id}.${chapter}`, f.blocks));
      return { content: rs.map((r) => r.param), results: rs.map((r) => r.metas), paso };
    }

    if (name === 'texto_original') {
      if (!c.verse) return fail(paso, 'El texto original se pide por versículo: indica cuál.');
      const interlinear = await load<Record<string, Word[]>>(`interlinear/${book.id}/${chapter}.json`, {});
      const words = interlinear[c.verse];
      if (!words?.length) return fail(paso, `La app no tiene el texto original de ${book.name} ${chapter}:${c.verse}.`);
      const lang = original(book);
      const r = result(`${book.name} ${chapter}:${c.verse} en ${lang.name} (STEPBible ${lang.source})`, `original:${book.id}.${chapter}.${c.verse}`, [
        {
          text: words
            .map(([g, tr, es, , lemma, lemmaGloss, strong, morph]) => `${g} (${tr}) «${es}»: lema ${lemma} «${lemmaGloss}», ${strong}, ${describeMorph(morph)}`)
            .join('; '),
          meta: { label: `${lang.name[0].toUpperCase()}${lang.name.slice(1)} de ${book.name} ${chapter}:${c.verse}`, ref: `${book.id}.${chapter}.${c.verse}` },
        },
      ]);
      return { content: [r.param], results: [r.metas], paso };
    }
    return fail(paso, `No conozco la herramienta ${name}.`);
  } catch (err) {
    console.error('estudiar: herramienta', name, err);
    return fail(paso, 'No se pudo consultar esa fuente ahora. Sigue con lo que tienes.');
  }
}
