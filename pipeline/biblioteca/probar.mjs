// Prueba a mano la búsqueda por significado de la biblioteca: los trozos más parecidos a cada consulta, con su texto.
//   node pipeline/biblioteca/probar.mjs <carpeta del índice> <textos.jsonl> "consulta" ["otra consulta"…]
// <carpeta del índice> es la de unir.mjs (meta.json, vectores.i8, escalas.f32); textos.jsonl, el de trozos.mjs.
// Con SEMANTICA_MODELOS=<carpeta> el modelo se lee de ahí.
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
const vb = readFileSync(path.join(dir, 'vectores.i8'));
const values = new Int8Array(vb.buffer, vb.byteOffset, vb.byteLength);
const sb = readFileSync(path.join(dir, 'escalas.f32'));
const scales = new Float32Array(sb.buffer.slice(sb.byteOffset, sb.byteOffset + sb.byteLength));
const textos = readFileSync(textosJsonl, 'utf8').split('\n').filter(Boolean);
const extract = await pipeline('feature-extraction', meta.model, { dtype: meta.dtype });
const K = Number(process.env.K ?? 5);
for (const c of consultas) {
  const v = (await extract([meta.query + c], { pooling: 'mean', normalize: true })).data;
  const t0 = performance.now();
  const top = [];
  for (let i = 0; i < scales.length; i++) {
    let d = 0;
    for (let k = 0; k < meta.dim; k++) d += v[k] * values[i * meta.dim + k];
    top.push([i, d * scales[i]]);
  }
  top.sort((a, b) => b[1] - a[1]);
  console.log(`\n## ${c}  (${Math.round(performance.now() - t0)} ms para ${scales.length} trozos)`);
  for (const [i, s] of top.slice(0, K)) {
    const [fuente, clave] = meta.docs[meta.trozos[i][0]];
    console.log(`  ${s.toFixed(3)} ${fuente}:${clave} — ${JSON.parse(textos[i]).slice(0, 160)}`);
  }
}
