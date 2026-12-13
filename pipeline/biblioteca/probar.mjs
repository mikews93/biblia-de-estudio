// Prueba a mano la búsqueda por significado de la biblioteca: los trozos más parecidos a cada consulta, con su texto.
//   node pipeline/biblioteca/probar.mjs <carpeta del índice> <textos.jsonl> "consulta" ["otra consulta"…]
// <carpeta del índice> es la de unir.mjs (meta.json, vectores.u4, cuant.f32); textos.jsonl, el de trozos.mjs.
// Con SEMANTICA_MODELOS=<carpeta> el modelo se lee de ahí; con FUENTE=comentario (u otra) solo mira esa fuente.
import { env, pipeline } from '@huggingface/transformers';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const [dir, textosJsonl, ...consultas] = process.argv.slice(2);
if (!dir || !textosJsonl || !consultas.length) throw new Error('uso: node pipeline/biblioteca/probar.mjs <índice> <textos.jsonl> "consulta"…');
if (process.env.SEMANTICA_MODELOS) {
  env.localModelPath = process.env.SEMANTICA_MODELOS;
  env.allowRemoteModels = false;
}
const meta = JSON.parse(readFileSync(path.join(dir, 'meta.json'), 'utf8'));
const codigos = readFileSync(path.join(dir, 'vectores.u4'));
const cb = readFileSync(path.join(dir, 'cuant.f32'));
const cuant = new Float32Array(cb.buffer.slice(cb.byteOffset, cb.byteOffset + cb.byteLength));
const [media, paso] = [cuant.subarray(0, meta.dim), cuant.subarray(meta.dim)];
const n = meta.trozos.length;
const fuente = process.env.FUENTE;
const textos = readFileSync(textosJsonl, 'utf8').split('\n').filter(Boolean);
const extract = await pipeline('feature-extraction', meta.model, { dtype: meta.dtype });
const K = Number(process.env.K ?? 5);
for (const c of consultas) {
  const v = (await extract([meta.query + c], { pooling: 'mean', normalize: true })).data;
  const t0 = performance.now();
  // Como cercanos() en api/_biblioteca.ts.
  const w = Float32Array.from(v, (x, k) => x * paso[k]);
  let base = 0;
  for (let k = 0; k < meta.dim; k++) base += v[k] * media[k] - 7.5 * w[k];
  const mitad = meta.dim / 2;
  const top = [];
  for (let i = 0; i < n; i++) {
    if (fuente && meta.docs[meta.trozos[i][0]][0] !== fuente) continue;
    let d = base;
    for (let j = 0; j < mitad; j++) {
      const x = codigos[i * mitad + j];
      d += w[2 * j] * (x & 15) + w[2 * j + 1] * (x >> 4);
    }
    top.push([i, d]);
  }
  top.sort((a, b) => b[1] - a[1]);
  console.log(`\n## ${c}  (${Math.round(performance.now() - t0)} ms para ${n} trozos)`);
  for (const [i, s] of top.slice(0, K)) {
    const [fuente, clave] = meta.docs[meta.trozos[i][0]];
    console.log(`  ${s.toFixed(3)} ${fuente}:${clave} — ${JSON.parse(textos[i]).slice(0, 160)}`);
  }
}
