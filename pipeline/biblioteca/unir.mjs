// Une las partes de los vectores de la biblioteca (pipeline/biblioteca/vectores.mjs) en el índice que lee
// api/_biblioteca.ts: meta.json (modelo, prefijo de la consulta, documentos y trozos), vectores.u4 y cuant.f32.
//   node pipeline/biblioteca/unir.mjs <trozos.json> <carpeta de las partes> <partes> <salida>
// Con los comentarios son medio millón de trozos: en int8 no cabrían en la función de Vercel (250 MB con el motor del
// modelo), así que cada dimensión se guarda en 4 bits. Antes se le resta la media de esa dimensión en toda la biblioteca
// y se divide por un paso propio (3 desviaciones a cada lado): así los 16 niveles caen donde están los valores. Con los
// 208.000 trozos de la primera fase, los 10 primeros resultados coinciden en un 83 % con los de int8, y lo demás son
// casi empates.
import { Buffer } from 'node:buffer';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const DESVIACIONES = 3;

/**
 * vectores (int8 con escala por vector) → { codigos: 2 dimensiones por byte, media, paso }. El valor de la dimensión k
 * de un trozo es media[k] + paso[k] * (código − 7,5).
 */
export function cuantizar4(values, scales, dim) {
  const n = scales.length;
  const media = new Float64Array(dim);
  const desv = new Float64Array(dim);
  for (let i = 0; i < n; i++) for (let k = 0; k < dim; k++) media[k] += (values[i * dim + k] * scales[i]) / n;
  for (let i = 0; i < n; i++)
    for (let k = 0; k < dim; k++) {
      const d = values[i * dim + k] * scales[i] - media[k];
      desv[k] += (d * d) / n;
    }
  const paso = Float32Array.from(desv, (d) => (DESVIACIONES * Math.sqrt(d) || 1e-6) / 7.5);
  const codigos = new Uint8Array((n * dim) / 2);
  const codigo = (i, k) => Math.max(0, Math.min(15, Math.round((values[i * dim + k] * scales[i] - media[k]) / paso[k] + 7.5)));
  for (let i = 0; i < n; i++) for (let k = 0; k < dim; k += 2) codigos[(i * dim + k) >> 1] = codigo(i, k) | (codigo(i, k + 1) << 4);
  return { codigos, media: Float32Array.from(media), paso };
}

const main = () => {
  const [trozosJson, dir, ps, salida] = process.argv.slice(2);
  if (!trozosJson || !dir || !ps || !salida) throw new Error('uso: node pipeline/biblioteca/unir.mjs <trozos.json> <partes/> <partes> <salida>');
  const { palabras, docs, trozos } = JSON.parse(readFileSync(trozosJson, 'utf8'));
  const dim = 384;
  const vs = [];
  const es = [];
  for (let p = 0; p < Number(ps); p++) {
    vs.push(readFileSync(path.join(dir, `vectores-${p}.i8`)));
    es.push(readFileSync(path.join(dir, `escalas-${p}.f32`)));
  }
  const v = Buffer.concat(vs);
  const e = Buffer.concat(es);
  if (v.length !== trozos.length * dim || e.length !== trozos.length * 4)
    throw new Error(`no cuadra: ${trozos.length} trozos, ${v.length / dim} vectores, ${e.length / 4} escalas`);
  const values = new Int8Array(v.buffer, v.byteOffset, v.byteLength);
  const scales = new Float32Array(e.buffer.slice(e.byteOffset, e.byteOffset + e.byteLength));
  const { codigos, media, paso } = cuantizar4(values, scales, dim);
  mkdirSync(salida, { recursive: true });
  const meta = { model: 'Xenova/multilingual-e5-small', dtype: 'q8', query: 'query: ', dim, bits: 4, palabras, docs, trozos };
  writeFileSync(path.join(salida, 'meta.json'), JSON.stringify(meta));
  writeFileSync(path.join(salida, 'vectores.u4'), codigos);
  writeFileSync(path.join(salida, 'cuant.f32'), Buffer.from(Float32Array.from([...media, ...paso]).buffer));
  console.log(`Biblioteca: ${trozos.length} trozos de ${docs.length} documentos, ${(codigos.length / 1e6).toFixed(1)} MB`);
};

if (import.meta.url === `file://${process.argv[1]}`) main();
