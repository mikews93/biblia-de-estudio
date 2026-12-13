// Búsqueda por significado en toda la biblioteca de Zarza (pedido de Mike, 2026-12-13: «hacer RAG sobre toda la
// información, estamos perdiendo mucho»): los sermones clásicos, las obras de teología e historia (Padres, credos,
// concilios, apologética, Edersheim, Josefo), la ISBE, Torrey y los comentarios libres, en su inglés original.
// - pipeline/biblioteca/trozos.mjs parte cada documento en trozos de unas 220 palabras (párrafos enteros) y la acción
//   «Vectores de la biblioteca» calcula el vector de cada trozo con el modelo de la búsqueda rápida (multilingual-e5-small)
//   y lo publica en la versión «biblioteca-vectores-v1»; `npm run semantica` lo trae a dist/data/biblioteca/.
// - Aquí la consulta se convierte en vector (api/_semantica.ts) y se comparan todos los trozos (4 bits por dimensión,
//   ~500.000; ver pipeline/biblioteca/unir.mjs). Los textos no se guardan dos veces: se leen de los mismos archivos de
//   la web por sus párrafos.
// - Solo la función de búsqueda (api/buscar.ts, «modo: "biblioteca"») lleva los vectores y el modelo; las demás la
//   llaman con api/_bibliotecaCliente.ts para no cargar el modelo ni engordar.
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { sections } from './_comentarios';
import { ISBE, TORREY, leerLD, partes } from './_diccionario';
import { embedQuery } from './_semantica';
import { indice as indiceSermones, quien, sermonTexto } from './_sermones';
import { leerSeccion, lugar } from './_teologia';
import { type FuenteBiblioteca, type Hallado, type PedidoBiblioteca, FUENTES_BIBLIOTECA } from './_bibliotecaCliente';
import { FUENTES as COMENTARIOS } from '../src/lib/comentarioFuentes';
import { lecturaHref } from '../src/lib/destinoFuente';
import { formatRef } from '../src/lib/refs';
import { verseHref } from '../src/lib/routes';

const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), 'dist', 'data');

type Indice = {
  dim: number;
  docs: [FuenteBiblioteca, string][];
  trozos: [number, number, number][];
  /** 4 bits por dimensión, dos dimensiones por byte: la dimensión k vale media[k] + paso[k] · (código − 7,5). */
  codigos: Uint8Array;
  media: Float32Array;
  paso: Float32Array;
  /** La fuente de cada trozo (su posición en FUENTES_BIBLIOTECA), para filtrar sin mirar los documentos. */
  fuente: Uint8Array;
};

let indice: Promise<Indice | null> | null = null;

/** Los vectores de la biblioteca, o null si no están en esta instalación. */
export function cargarBiblioteca(): Promise<Indice | null> {
  indice ??= (async () => {
    const dir = path.join(DATA_DIR, 'biblioteca');
    const meta = JSON.parse(await readFile(path.join(dir, 'meta.json'), 'utf8')) as Pick<Indice, 'dim' | 'docs' | 'trozos'> & { bits?: number };
    if (meta.bits !== 4) return null;
    const [v, c] = await Promise.all([readFile(path.join(dir, 'vectores.u4')), readFile(path.join(dir, 'cuant.f32'))]);
    const codigos = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
    const cuant = new Float32Array(c.buffer.slice(c.byteOffset, c.byteOffset + c.byteLength));
    if (codigos.length * 2 !== meta.trozos.length * meta.dim || cuant.length !== meta.dim * 2) return null;
    const porDoc = meta.docs.map(([f]) => FUENTES_BIBLIOTECA.indexOf(f));
    const fuente = Uint8Array.from(meta.trozos, ([d]) => porDoc[d]);
    return { dim: meta.dim, docs: meta.docs, trozos: meta.trozos, codigos, media: cuant.subarray(0, meta.dim), paso: cuant.subarray(meta.dim), fuente };
  })().catch((err) => {
    if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') console.error('biblioteca: no se pudo leer el índice', err);
    return null;
  });
  return indice;
}

/** Los trozos más parecidos a un vector entre los que pasan el filtro, del más al menos parecido. */
export function cercanos(v: Float32Array, ix: Indice, limite: number, pasa: (i: number) => boolean): { i: number; parecido: number }[] {
  const { dim, codigos, media, paso } = ix;
  // v · trozo = Σ v·media − 7,5 · Σ w + Σ w·código, con w = v·paso: lo que no depende del trozo se calcula una vez.
  const w = new Float32Array(dim);
  let base = 0;
  for (let k = 0; k < dim; k++) {
    w[k] = v[k] * paso[k];
    base += v[k] * media[k] - 7.5 * w[k];
  }
  const mitad = dim >> 1;
  const top: { i: number; parecido: number }[] = [];
  let piso = -Infinity;
  for (let i = 0; i < ix.trozos.length; i++) {
    if (!pasa(i)) continue;
    let d = base;
    const o = i * mitad;
    for (let j = 0; j < mitad; j++) {
      const x = codigos[o + j];
      d += w[2 * j] * (x & 15) + w[2 * j + 1] * (x >> 4);
    }
    const parecido = d;
    if (parecido <= piso) continue;
    top.push({ i, parecido });
    if (top.length > limite * 2) {
      top.sort((a, b) => b.parecido - a.parecido).length = limite;
      piso = top[limite - 1].parecido;
    }
  }
  return top.sort((a, b) => b.parecido - a.parecido).slice(0, limite);
}

const año = (fecha: string) => fecha.match(/\d{4}/)?.[0];

/** Los párrafos de una sección de comentario (igual que parrafosComentario en pipeline/biblioteca/trozos.mjs). */
export const parrafosComentario = (partes: string[]) =>
  partes
    .join('\n\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

let librosCache: Promise<{ id: string; name: string }[]> | null = null;
/** Los libros (books.json va dentro de la función de búsqueda). */
function libros(_request: Request) {
  librosCache ??= readFile(path.join(DATA_DIR, 'books.json'), 'utf8')
    .then((t) => JSON.parse(t) as { id: string; name: string }[])
    .catch(() => {
      librosCache = null;
      return [];
    });
  return librosCache;
}

/** El texto y la cita de un trozo, leídos de los archivos de la web. Null si el documento ya no está o cambió. */
async function leerTrozo(request: Request, fuente: FuenteBiblioteca, clave: string, desde: number, hasta: number) {
  if (fuente === 'sermon') {
    const [ix, t] = await Promise.all([indiceSermones(request), sermonTexto(request, clave)]);
    const s = ix.get(clave);
    if (!s || !t) return null;
    const ps = t.bloques.filter(([tipo]) => tipo === 'p').map(([, x]) => x);
    const quienes = quien(s.autor);
    const titulo = s.es || s.titulo;
    return {
      titulo: `${quienes}, «${titulo}» (sermón${año(s.fecha) ? `, ${año(s.fecha)}` : ''})`,
      etiqueta: `${quienes}, «${titulo}» (sermón)`,
      url: `/sermones/${clave}`,
      nota: `${quienes}${año(s.fecha) ? ` · ${año(s.fecha)}` : ''} · sermón de dominio público`,
      parrafos: ps.slice(desde, hasta),
      total: ps.length,
    };
  }
  if (fuente === 'teologia') {
    const [obra, parte] = clave.split('/');
    const h = await leerSeccion(request, obra, Number(parte));
    if (!h) return null;
    const where = lugar(h.titulo);
    return {
      titulo: `${h.obra.autor}, ${h.obra.titulo} (${h.obra.año}, ${h.obra.tradicion}) · ${h.titulo}`,
      etiqueta: `${h.obra.corto}${where ? `, ${where}` : ''}`,
      url: lecturaHref(h.obra.id, h.parte),
      nota: `${h.obra.autor} · ${h.obra.año < 1000 ? `hacia el año ${h.obra.año}` : h.obra.año} · ${h.obra.tradicion} · dominio público`,
      parrafos: h.parrafos.slice(desde, hasta),
      total: h.parrafos.length,
    };
  }
  if (fuente === 'comentario') {
    const [id, libro, cap, n] = clave.split('/');
    const f = COMENTARIOS.find((x) => x.id === id);
    const s = f && (await sections(request, f, libro, Number(cap)))[Number(n)];
    if (!f || !s) return null;
    const books = await libros(request);
    const nombre = books.find((b) => b.id === libro)?.name ?? libro;
    const donde = s.desde ? `${nombre} ${cap}:${s.desde}${s.hasta > s.desde ? `-${s.hasta}` : ''}` : `${nombre} ${cap}`;
    const ps = parrafosComentario(s.partes).map((p) =>
      // Las referencias ⟦jhn.3.16⟧ se leen como «Juan 3:16», como en la herramienta «comentarios».
      p.replace(/⟦([^⟧]+)⟧/g, (_, r: string) => {
        try {
          return formatRef(r, books);
        } catch {
          return '';
        }
      }),
    );
    return {
      titulo: `${f.obra}, ${f.autor} (${f.año}) · comentario sobre ${donde}${s.titulo ? ` · ${s.titulo}` : ''}`,
      etiqueta: `${f.nombre}, ${donde}`,
      url: verseHref(libro, Number(cap), Math.max(1, s.desde)),
      nota: `${f.obra} · ${f.autor} · ${f.año}`,
      parrafos: ps.slice(desde, hasta),
      total: ps.length,
    };
  }
  const texto = await leerLD(request, fuente, clave);
  if (!texto) return null;
  const obra = fuente === 'isbe' ? ISBE : TORREY;
  const ps = partes(texto);
  const tema = clave.replace(/\s*\(\d+\)$/, '');
  return {
    titulo: `${obra.corto} · ${tema}`,
    etiqueta: `${obra.corto}, «${tema}»`,
    url: lecturaHref(`dic-${fuente}`, clave),
    nota: obra.nota,
    parrafos: ps.slice(desde, hasta),
    total: ps.length,
  };
}

/** Si la sección de comentario «fuente/libro/cap/n» es del capítulo del pasaje (el índice no guarda sus versículos). */
export function comentaPasaje(clave: string, p: NonNullable<PedidoBiblioteca['pasaje']>) {
  const [, libro, cap] = clave.split('/');
  return libro === p.libro && Number(cap) === p.cap;
}

/** Los ids de los sermones cuyo texto incluye el pasaje (el versículo, si lo hay). */
async function sermonesDe(request: Request, p: NonNullable<PedidoBiblioteca['pasaje']>): Promise<Set<string>> {
  const out = new Set<string>();
  for (const s of (await indiceSermones(request)).values()) {
    if (s.libro !== p.libro || p.cap < s.cap || p.cap > s.cap2) continue;
    if (p.v) {
      const desde = p.cap === s.cap ? s.v || 1 : 1;
      const hasta = p.cap === s.cap2 && s.v2 ? s.v2 : 999;
      if (p.v < desde || p.v > hasta) continue;
    }
    out.add(s.id);
  }
  return out;
}

/**
 * Los trozos de la biblioteca que mejor responden a la consulta, como mucho «porDoc» de cada documento para oír varias
 * voces. Con «pasaje», solo los sermones predicados sobre ese pasaje y los comentarios de ese capítulo (las demás
 * fuentes no tienen pasaje). Null si el índice o el modelo no están.
 */
export async function buscarBiblioteca(request: Request, pedido: PedidoBiblioteca, vector?: Float32Array): Promise<Hallado[] | null> {
  const ix = await cargarBiblioteca();
  if (!ix) return null;
  const v = vector ?? (await embedQuery(pedido.consulta));
  if (!v) return null;
  const fuentes = new Set((pedido.fuentes?.length ? pedido.fuentes : FUENTES_BIBLIOTECA).map((f) => FUENTES_BIBLIOTECA.indexOf(f)));
  let pasa = (i: number) => fuentes.has(ix.fuente[i]);
  if (pedido.pasaje) {
    const p = pedido.pasaje;
    const ids = fuentes.has(FUENTES_BIBLIOTECA.indexOf('sermon')) ? await sermonesDe(request, p) : new Set<string>();
    const conComentarios = fuentes.has(FUENTES_BIBLIOTECA.indexOf('comentario'));
    const docs = new Set(
      ix.docs.flatMap(([f, k], d) => ((f === 'sermon' && ids.has(k)) || (conComentarios && f === 'comentario' && comentaPasaje(k, p)) ? [d] : [])),
    );
    pasa = (i: number) => docs.has(ix.trozos[i][0]);
  }
  const limite = Math.min(Math.max(pedido.limite ?? 6, 1), 12);
  const porDoc = Math.min(Math.max(pedido.porDoc ?? 1, 1), 3);
  const elegidos: { i: number; parecido: number }[] = [];
  const vistos = new Map<number, number>();
  for (const c of cercanos(v, ix, limite * 6, pasa)) {
    const d = ix.trozos[c.i][0];
    if ((vistos.get(d) ?? 0) >= porDoc) continue;
    vistos.set(d, (vistos.get(d) ?? 0) + 1);
    elegidos.push(c);
    if (elegidos.length >= limite) break;
  }
  const hallados = await Promise.all(
    elegidos.map(async ({ i, parecido }) => {
      const [d, desde, hasta] = ix.trozos[i];
      const [fuente, clave] = ix.docs[d];
      const t = await leerTrozo(request, fuente, clave, desde, hasta).catch(() => null);
      if (!t?.parrafos.length) return null;
      const { total, ...resto } = t;
      return { fuente, clave, ...resto, parte: [desde, hasta, total] as [number, number, number], parecido: Math.round(parecido * 1000) / 1000 };
    }),
  );
  return hallados.filter((h): h is Hallado => !!h);
}

/** Solo para las pruebas: vuelve a leer el índice. */
export function reiniciarBiblioteca() {
  indice = null;
}
