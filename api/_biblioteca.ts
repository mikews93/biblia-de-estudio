// Búsqueda por significado en toda la biblioteca de Zarza (pedido de Mike, 2026-12-13: «hacer RAG sobre toda la
// información, estamos perdiendo mucho»): los sermones clásicos, las obras de teología e historia (Padres, credos,
// concilios, apologética, Edersheim, Josefo), la ISBE y Torrey, en su inglés original.
// - pipeline/biblioteca/trozos.mjs parte cada documento en trozos de unas 220 palabras (párrafos enteros) y la acción
//   «Vectores de la biblioteca» calcula el vector de cada trozo con el modelo de la búsqueda rápida (multilingual-e5-small)
//   y lo publica en la versión «biblioteca-vectores-v1»; `npm run semantica` lo trae a dist/data/biblioteca/.
// - Aquí la consulta se convierte en vector (api/_semantica.ts) y se comparan todos los trozos (int8, ~200.000). Los
//   textos no se guardan dos veces: se leen de los mismos archivos de la web por sus párrafos.
// - Solo la función de búsqueda (api/buscar.ts, «modo: "biblioteca"») lleva los vectores y el modelo; las demás la
//   llaman con api/_bibliotecaCliente.ts para no cargar el modelo ni engordar.
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { ISBE, TORREY, leerLD, partes } from './_diccionario';
import { embedQuery } from './_semantica';
import { indice as indiceSermones, quien, sermonTexto } from './_sermones';
import { leerSeccion, lugar } from './_teologia';
import { type FuenteBiblioteca, type Hallado, type PedidoBiblioteca, FUENTES_BIBLIOTECA } from './_bibliotecaCliente';
import { lecturaHref } from '../src/lib/destinoFuente';

const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), 'dist', 'data');

type Indice = {
  dim: number;
  docs: [FuenteBiblioteca, string][];
  trozos: [number, number, number][];
  values: Int8Array;
  scales: Float32Array;
  /** La fuente de cada trozo (su posición en FUENTES_BIBLIOTECA), para filtrar sin mirar los documentos. */
  fuente: Uint8Array;
};

let indice: Promise<Indice | null> | null = null;

/** Los vectores de la biblioteca, o null si no están en esta instalación. */
export function cargarBiblioteca(): Promise<Indice | null> {
  indice ??= (async () => {
    const dir = path.join(DATA_DIR, 'biblioteca');
    const meta = JSON.parse(await readFile(path.join(dir, 'meta.json'), 'utf8')) as Pick<Indice, 'dim' | 'docs' | 'trozos'>;
    const [v, s] = await Promise.all([readFile(path.join(dir, 'vectores.i8')), readFile(path.join(dir, 'escalas.f32'))]);
    const values = new Int8Array(v.buffer, v.byteOffset, v.byteLength);
    const scales = new Float32Array(s.buffer.slice(s.byteOffset, s.byteOffset + s.byteLength));
    if (values.length !== meta.trozos.length * meta.dim || scales.length !== meta.trozos.length) return null;
    const porDoc = meta.docs.map(([f]) => FUENTES_BIBLIOTECA.indexOf(f));
    const fuente = Uint8Array.from(meta.trozos, ([d]) => porDoc[d]);
    return { ...meta, values, scales, fuente };
  })().catch((err) => {
    if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') console.error('biblioteca: no se pudo leer el índice', err);
    return null;
  });
  return indice;
}

/** Los trozos más parecidos a un vector entre los que pasan el filtro, del más al menos parecido. */
export function cercanos(v: Float32Array, ix: Indice, limite: number, pasa: (i: number) => boolean): { i: number; parecido: number }[] {
  const { dim, values, scales } = ix;
  const top: { i: number; parecido: number }[] = [];
  let piso = -Infinity;
  for (let i = 0; i < scales.length; i++) {
    if (!pasa(i)) continue;
    let d = 0;
    const o = i * dim;
    for (let k = 0; k < dim; k++) d += v[k] * values[o + k];
    const parecido = d * scales[i];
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
 * voces. Con «pasaje», solo los sermones predicados sobre ese pasaje. Null si el índice o el modelo no están.
 */
export async function buscarBiblioteca(request: Request, pedido: PedidoBiblioteca, vector?: Float32Array): Promise<Hallado[] | null> {
  const ix = await cargarBiblioteca();
  if (!ix) return null;
  const v = vector ?? (await embedQuery(pedido.consulta));
  if (!v) return null;
  const fuentes = new Set((pedido.fuentes?.length ? pedido.fuentes : FUENTES_BIBLIOTECA).map((f) => FUENTES_BIBLIOTECA.indexOf(f)));
  let pasa = (i: number) => fuentes.has(ix.fuente[i]);
  if (pedido.pasaje) {
    const ids = await sermonesDe(request, pedido.pasaje);
    const docs = new Set(ix.docs.flatMap(([f, k], d) => (f === 'sermon' && ids.has(k) ? [d] : [])));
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
