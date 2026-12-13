// Vectores de los trozos de la biblioteca (pipeline/biblioteca/trozos.mjs) con el mismo modelo de la búsqueda rápida
// (multilingual-e5-small, api/_semantica.ts). Son cientos de miles: la acción «Vectores de la biblioteca» los reparte
// en varias máquinas a la vez y cada una calcula su parte.
//   node pipeline/biblioteca/vectores.mjs <textos.jsonl> <salida> [parte] [partes]
// Escribe <salida>/vectores-<parte>.i8 y escalas-<parte>.f32 con los trozos de esa parte, en orden. Unidos en orden
// (pipeline/biblioteca/unir.mjs) son los de todos los trozos. Con SEMANTICA_MODELOS=<carpeta> el modelo se lee de ahí.
import { env, pipeline } from '@huggingface/transformers';
import { Buffer } from 'node:buffer';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const MODEL = 'Xenova/multilingual-e5-small';
const DTYPE = 'q8';
const PASSAGE = 'passage: ';
const BATCH = 16;

/** Los trozos de una parte: [desde, hasta) de un total repartido en partes casi iguales. */
export const rango = (total, parte, partes) => [Math.floor((total * parte) / partes), Math.floor((total * (parte + 1)) / partes)];

/** Un vector normalizado en int8 con su escala. */
export function cuantizar(v, values, scales, i) {
  const dim = v.length;
  let max = 0;
  for (let k = 0; k < dim; k++) max = Math.max(max, Math.abs(v[k]));
  const scale = max / 127 || 1;
  for (let k = 0; k < dim; k++) values[i * dim + k] = Math.round(v[k] / scale);
  scales[i] = scale;
}

const main = async () => {
  const [entrada, salida, p = '0', ps = '1'] = process.argv.slice(2);
  if (!entrada || !salida) throw new Error('uso: node pipeline/biblioteca/vectores.mjs <textos.jsonl> <salida> [parte] [partes]');
  if (process.env.SEMANTICA_MODELOS) {
    env.localModelPath = process.env.SEMANTICA_MODELOS;
    env.allowRemoteModels = false;
  }
  const parte = Number(p);
  const lineas = readFileSync(entrada, 'utf8').split('\n').filter(Boolean);
  const [desde, hasta] = rango(lineas.length, parte, Number(ps));
  const textos = lineas.slice(desde, hasta).map((l) => PASSAGE + JSON.parse(l));
  const extract = await pipeline('feature-extraction', MODEL, { dtype: DTYPE });
  const dim = 384;
  const values = new Int8Array(textos.length * dim);
  const scales = new Float32Array(textos.length);
  const t0 = Date.now();
  for (let i = 0; i < textos.length; i += BATCH) {
    const out = await extract(textos.slice(i, i + BATCH), { pooling: 'mean', normalize: true });
    for (let k = 0; k < out.dims[0]; k++) cuantizar(out.data.subarray(k * dim, (k + 1) * dim), values, scales, i + k);
    if (i % (BATCH * 100) === 0) console.log(`${i}/${textos.length} · ${Math.round((Date.now() - t0) / 1000)} s`);
  }
  mkdirSync(salida, { recursive: true });
  writeFileSync(path.join(salida, `vectores-${parte}.i8`), Buffer.from(values.buffer));
  writeFileSync(path.join(salida, `escalas-${parte}.f32`), Buffer.from(scales.buffer));
  console.log(`Parte ${parte}: trozos ${desde}-${hasta}, ${Math.round((Date.now() - t0) / 1000)} s`);
};

if (import.meta.url === `file://${process.argv[1]}`) await main();
