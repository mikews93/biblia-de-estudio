// Más fuentes para el estudio profundo (pedido de Mike, 2026-11-08: «hacerlo aún más detallado»). Además del texto,
// el original, las referencias de OpenBible, los comentarios y las fichas, el primer estudio recibe:
//   - los artículos del diccionario bíblico Tyndale en español que tratan el pasaje (diccionario-es/cap),
//   - el léxico de las Sociedades Bíblicas Unidas en español de las palabras del original (lexico/),
//   - las referencias del Treasury of Scripture Knowledge que OpenBible no trae (tsk/),
//   - las medidas antiguas y los objetos del capítulo que la app ya enseña en «Medidas» e «Imágenes» (contexto/).
// Las costumbres (Edersheim, Josefo), los temas de Nave y Torrey y la doctrina los busca la IA con sus herramientas
// antes de escribir (api/estudiar.ts, PROFUNDO_SYSTEM). El guion bajo hace que Vercel no la publique como función.

import { TYNDALE, textoTyndale } from './_diccionario';
import { indice, quien, sermonTexto } from './_sermones';
import { pedirBiblioteca } from './_bibliotecaCliente';
import { Biblia, Block, Book, Word, firstWords } from './_investigar';
import { leerJson } from './_teologia';
import { type EntradaLexico, type FilaDiccionario, LEXICO_UBS, claveLexico, diccionarioHref, sentidoEn, vecesSentido } from '../src/lib/fuentesAbiertas';

export type Fuente = { title: string; blocks: Block[] };

const DATA = (process.env.DATA_DIR as string | undefined) ?? undefined;
const leer = <T>(request: Request, rel: string) => leerJson<T>(request, 'data', rel, DATA);

// Palabras por artículo del diccionario: el estudio de un versículo va más a fondo, el de un capítulo trae más temas.
const DICC = { verso: { max: 5, palabras: 260 }, capitulo: { max: 7, palabras: 170 } };
// Palabras del original con su entrada del léxico. Las muy frecuentes («y», «el», «decir») no aportan.
const LEXICO = { verso: 10, capitulo: 8, frecuente: 1500 };
const TSK = { verso: 10, capitulo: 14 };

// Lo que más ayuda a entender el pasaje va primero: costumbres y objetos, términos clave, grupos; luego lugares y
// personas (que también tienen ficha).
const PRIORIDAD: Record<string, number> = { realia: 0, keyterm: 1, group: 2, flora: 3, fauna: 3, deity: 4, place: 5, person: 6 };

/** Los artículos de Tyndale del pasaje: los de ese versículo o los que más se repiten en el capítulo. */
export async function diccionarioDelPasaje(biblia: Biblia, book: Book, chapter: number, verse?: number): Promise<Fuente | null> {
  const cap = await leer<Record<string, FilaDiccionario[]>>(biblia.request, `diccionario-es/cap/${book.id}/${chapter}.json`);
  if (!cap) return null;
  // En un versículo, primero sus artículos y luego los de los dos de cada lado (el incienso de Lucas 1:10 explica 1:9).
  const filas = verse ? [0, -1, 1, -2, 2].flatMap((d) => cap[verse + d] ?? []) : Object.values(cap).flat();
  const veces = new Map<string, { fila: FilaDiccionario; n: number; primero: number }>();
  filas.forEach((f, i) => {
    const v = veces.get(f[0]);
    if (v) v.n++;
    else veces.set(f[0], { fila: f, n: 1, primero: i });
  });
  const { max, palabras } = verse ? DICC.verso : DICC.capitulo;
  const elegidos = [...veces.values()]
    .sort((a, b) =>
      verse
        ? a.primero - b.primero
        : (PRIORIDAD[a.fila[2]] ?? 5) - (PRIORIDAD[b.fila[2]] ?? 5) || b.n - a.n || a.primero - b.primero,
    )
    .slice(0, max);
  const articulos = await Promise.all(
    elegidos.map(({ fila: [id] }) => leer<{ t: string; x: string }>(biblia.request, `diccionario-es/a/${id}.json`)),
  );
  const blocks = articulos.flatMap((a, i) => {
    if (!a?.t || !a.x) return [];
    const meta = { label: `${TYNDALE.corto}, «${a.t}»`, url: diccionarioHref(elegidos[i].fila[0]), nota: TYNDALE.nota };
    return firstWords(textoTyndale(a.x, biblia.books), palabras).map((text, i) => ({ text: i ? text : `${a.t}: ${text}`, meta }));
  });
  if (!blocks.length) return null;
  return {
    title: `${TYNDALE.corto} (moderno, evangélico, en español): artículos sobre ${book.name} ${chapter}${verse ? `:${verse}` : ''}`,
    blocks,
  };
}

/**
 * ¿Sustantivo, verbo o adjetivo? Las preposiciones, conjunciones, artículos y partículas no aportan al estudio.
 * Griego (Robinson): «N-GSM», «V-AAI-3S», «A-NSN». Hebreo (STEPBible): «HNcmpa», «HR/Ncfsa», «HVqp3ms».
 */
export function contenido(morph: string): boolean {
  if (/^[HA][A-Z][a-z]/.test(morph) || morph.includes('/')) {
    const partes = morph.split('/');
    const ultima = partes.length === 1 ? morph.slice(1) : partes[partes.length - 1];
    return /^(?:Nc|V|A)/.test(ultima);
  }
  // Los nombres propios de personas (-P) y lugares (-L) ya tienen ficha y diccionario.
  return /^(?:N|V|A)-/.test(morph) && !/^N-PRI|^N-.*-[PL]$/.test(morph);
}

/**
 * El léxico UBS (en español) de las palabras del original: todas las de un versículo, o en un capítulo las que se
 * repiten o pesan más, con el sentido que UBS marca en ese pasaje.
 */
export async function lexicoDelPasaje(
  biblia: Biblia,
  book: Book,
  chapter: number,
  verse: number | undefined,
  interlinear: Record<string, Word[]>,
): Promise<Fuente | null> {
  const usos = new Map<string, { verso: number; lema: string; n: number }>();
  for (const [v, words] of Object.entries(interlinear)) {
    if (verse && Number(v) !== verse) continue;
    for (const w of words) {
      const k = claveLexico(w[6] ?? '');
      if (!k || !contenido(w[7] ?? '')) continue;
      const u = usos.get(k);
      if (u) u.n++;
      else usos.set(k, { verso: Number(v), lema: w[4], n: 1 });
    }
  }
  const claves = [...usos.keys()];
  const entradas = await Promise.all(claves.map((k) => leer<EntradaLexico[]>(biblia.request, `lexico/${k}.json`)));
  const candidatos = claves.flatMap((k, i) => {
    const e = Array.isArray(entradas[i]) ? entradas[i]![0] : undefined;
    if (!e?.s?.length) return [];
    const total = e.s.reduce((n, s) => n + vecesSentido(s), 0);
    // Las palabras de función («y», «hacia», «no»): UBS las define como «marcador de…» y no aportan al estudio.
    if (total > LEXICO.frecuente || e.s.every((x) => /^\(?[^)]*\)?\s*marcador\b/i.test(x[1]))) return [];
    const u = usos.get(k)!;
    const marcado = sentidoEn(e.s, book.id, chapter, u.verso);
    return [{ k, e, u, total, sentido: e.s[marcado >= 0 ? marcado : 0], marcado: marcado >= 0 }];
  });
  // En un capítulo pesan las que se repiten en él y las raras en la Biblia, que dicen más de este pasaje.
  const peso = (c: (typeof candidatos)[number]) => c.u.n * Math.log(4000 / (c.total + 1));
  const elegidos = verse ? candidatos.slice(0, LEXICO.verso) : candidatos.sort((a, b) => peso(b) - peso(a)).slice(0, LEXICO.capitulo);
  if (!elegidos.length) return null;
  const blocks = elegidos.map(({ k, e, u, total, sentido, marcado }) => {
    const [glosas, definicion, comentario] = sentido;
    const donde = verse ? '' : ` (${u.n === 1 ? `v. ${u.verso}` : `${u.n} veces en el capítulo`})`;
    const texto = [
      `${e.l} (${k})${donde}: «${glosas.join('», «')}»${marcado ? ', el sentido que tiene en este pasaje' : ''}.`,
      limpiar(definicion),
      limpiar(comentario),
      `${total} apariciones en la Biblia.`,
    ]
      .filter(Boolean)
      .join(' ');
    return { text: texto, meta: { label: `Léxico UBS, ${e.l}`, url: `/concordancia/${k}`, nota: 'Sociedades Bíblicas Unidas · 2023 · CC BY-SA 4.0' } };
  });
  return { title: `${LEXICO_UBS.nombre} (en español): las palabras del original de ${book.name} ${chapter}${verse ? `:${verse}` : ''}`, blocks };
}

// Algunas definiciones de UBS traen restos de su numeración pegados al final («negativas001»).
const limpiar = (t: string) => (t ?? '').replace(/([^\d\s])\d{3}\b/g, '$1').trim();

/** Las referencias del Treasury que no están ya entre las de OpenBible, con su texto. */
export async function treasuryDelPasaje(biblia: Biblia, book: Book, chapter: number, verse: number | undefined, ya: string[]): Promise<Fuente | null> {
  const tsk = await leer<Record<string, string[]>>(biblia.request, `tsk/${book.id}/${chapter}.json`);
  if (!tsk) return null;
  const vistas = new Set(ya.map((r) => r.split('-')[0]));
  // En un capítulo, las que apuntan al mismo capítulo no aportan: ya está entero en los documentos.
  const mismo = `${book.id}.${chapter}.`;
  const refs = (verse ? (tsk[verse] ?? []) : Object.values(tsk).flatMap((l) => l.filter((r) => !r.startsWith(mismo)).slice(0, 1))).filter((r) => {
    const k = r.split('-')[0];
    if (vistas.has(k) || k.startsWith(mismo)) return false;
    vistas.add(k);
    return true;
  });
  const elegidas = refs.slice(0, verse ? TSK.verso : TSK.capitulo);
  const blocks = (
    await Promise.all(
      elegidas.map(async (r): Promise<Block | null> => {
        const text = await biblia.refText(r).catch(() => '');
        const label = biblia.label(r);
        return text ? { text: `${label}: ${text}`, meta: { label, ref: r } } : null;
      }),
    )
  ).filter((b): b is Block => !!b);
  if (!blocks.length) return null;
  return { title: `Más referencias de ${book.name} ${chapter}${verse ? `:${verse}` : ''} (Treasury of Scripture Knowledge, 1836)`, blocks };
}

type Contexto = {
  medidas?: { id: string; name: string; kind: string; value: string; note: string; verses: number[] }[];
  imagenes?: { id: string; kind: string; title: string; caption: string; verses: number[] }[];
};

/** Las medidas antiguas y los objetos del capítulo que la app enseña en el estudio (pipeline/medidas.py, imagenes.py). */
export async function contextoDelPasaje(biblia: Biblia, book: Book, chapter: number, verse?: number): Promise<Fuente | null> {
  const c = await leer<Contexto>(biblia.request, `contexto/${book.id}/${chapter}.json`);
  if (!c) return null;
  const aqui = (vs: number[]) => !verse || vs.includes(verse);
  const meta = { label: `Medidas y objetos de ${book.name} ${chapter} (la app)`, nota: 'Valores aproximados de los diccionarios bíblicos; variaban según la época y la región' };
  const blocks: Block[] = [
    ...(c.medidas ?? []).filter((m) => aqui(m.verses)).map((m) => ({ text: `${m.name} (${m.kind.toLowerCase()}, v. ${m.verses.join(', ')}): ${m.value}. ${m.note}`, meta })),
    ...(c.imagenes ?? [])
      .filter((i) => i.kind === 'objeto' && aqui(i.verses))
      .map((i) => ({ text: `${i.title} (v. ${i.verses.join(', ')}): ${i.caption}`, meta })),
  ];
  return blocks.length ? { title: `Medidas antiguas y objetos de ${book.name} ${chapter} (la app los enseña con imágenes)`, blocks } : null;
}

// Sermones clásicos sobre el pasaje (pedido de Mike, 2026-11-30: que la IA del estudio también los use). Desde el
// 2026-12-13 («estamos perdiendo mucho»), con la búsqueda por significado de la biblioteca (api/_biblioteca.ts): de
// todos los sermones predicados sobre el pasaje, los párrafos que más tratan ese texto, y no solo el comienzo de dos.
// Sin la biblioteca, como antes: el comienzo de los sermones más ceñidos al pasaje.
const SERMONES = { max: 2, palabras: 380 };
const SERMONES_BIBLIOTECA = { trozos: 6, porSermon: 2 };

/** Cómo lo predicaron: lo que más trata el pasaje en los sermones clásicos cuyo texto es este pasaje. */
export async function sermonesDelPasaje(biblia: Biblia, book: Book, chapter: number, verse?: number): Promise<Fuente | null> {
  const todos = [...(await indice(biblia.request)).values()].filter((s) => s.libro === book.id && chapter >= s.cap && chapter <= s.cap2);
  if (!todos.length) return null;
  const title = `Sermones clásicos de dominio público sobre ${book.name} ${chapter}${verse ? `:${verse}` : ''} (en inglés; cómo lo predicaron)`;
  const porSentido = await sermonesPorSentido(biblia, book, chapter, verse, todos.length).catch(() => null);
  if (porSentido) return { title, blocks: porSentido };
  const exactos = verse
    ? todos.filter((s) => {
        const desde = chapter === s.cap ? s.v : 1;
        const hasta = chapter === s.cap2 && s.v2 ? s.v2 : 999;
        return s.v > 0 && verse >= desde && verse <= hasta;
      })
    : todos;
  // Un sermón por predicador, y antes los más cortos de pasaje (predican sobre ese texto y no sobre un capítulo entero)
  const vistos = new Set<string>();
  const elegidos = (exactos.length ? exactos : todos)
    .sort((a, b) => (a.cap2 - a.cap) * 100 + (a.v2 - a.v) - ((b.cap2 - b.cap) * 100 + (b.v2 - b.v)))
    .filter((s) => (vistos.has(s.autor) ? false : (vistos.add(s.autor), true)))
    .slice(0, SERMONES.max);
  if (!elegidos.length) return null;
  const textos = await Promise.all(elegidos.map((s) => sermonTexto(biblia.request, s.id)));
  const blocks = elegidos.flatMap((s, i) => {
    const t = textos[i];
    if (!t) return [];
    const meta = { label: `${quien(s.autor)}, «${s.es || s.titulo}» (sermón)`, url: `/sermones/${s.id}` };
    const paras = t.bloques.filter(([tipo]) => tipo === 'p').map(([, x]) => x);
    return firstWords(paras, SERMONES.palabras).map((text, j) => ({ text: j ? text : `${quien(s.autor)} predicó: ${text}`, meta }));
  });
  if (!blocks.length) return null;
  return { title, blocks };
}

/**
 * Los párrafos de los sermones del pasaje que más se parecen a su texto, por la biblioteca. Null si la biblioteca no
 * responde (entonces se usa el comienzo de los sermones).
 */
async function sermonesPorSentido(biblia: Biblia, book: Book, chapter: number, verse: number | undefined, cuantos: number): Promise<Block[] | null> {
  const versos = await biblia.chapter(book.id, chapter).catch(() => []);
  const texto = (verse ? versos.filter(([n]) => n === verse) : versos.slice(0, 12)).map(([, t]) => t).join(' ');
  if (!texto.trim()) return null;
  const found = await pedirBiblioteca(biblia.request, {
    consulta: `${book.name} ${chapter}${verse ? `:${verse}` : ''}: ${texto}`,
    pasaje: { libro: book.id, cap: chapter, v: verse },
    fuentes: ['sermon'],
    limite: Math.min(SERMONES_BIBLIOTECA.trozos, cuantos * SERMONES_BIBLIOTECA.porSermon),
    porDoc: SERMONES_BIBLIOTECA.porSermon,
  });
  if (!found?.length) return null;
  return found.flatMap((h) =>
    h.parrafos.map((text, j) => ({ text: j ? text : `${h.etiqueta.split(',')[0]} predicó: ${text}`, meta: { label: h.etiqueta, url: h.url, nota: h.nota } })),
  );
}

/** Todas las fuentes de más del estudio profundo; las que fallan se dejan fuera (son una ayuda, no un requisito). */
export async function fuentesDetalladas(
  biblia: Biblia,
  book: Book,
  chapter: number,
  verse: number | undefined,
  interlinear: Record<string, Word[]>,
  refsOpenBible: string[],
): Promise<Fuente[]> {
  const todas = await Promise.all([
    diccionarioDelPasaje(biblia, book, chapter, verse),
    lexicoDelPasaje(biblia, book, chapter, verse, interlinear),
    treasuryDelPasaje(biblia, book, chapter, verse, refsOpenBible),
    contextoDelPasaje(biblia, book, chapter, verse),
    sermonesDelPasaje(biblia, book, chapter, verse),
  ].map((p) =>
    p.catch((err) => {
      console.error('estudiar: fuentes del estudio profundo', err);
      return null;
    }),
  ));
  return todas.filter((f): f is Fuente => !!f);
}
