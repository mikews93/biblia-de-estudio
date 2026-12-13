// Une las partes de los vectores de la biblioteca (pipeline/biblioteca/vectores.mjs) en el índice que lee
// api/_biblioteca.ts: meta.json (modelo, prefijo de la consulta, documentos y trozos), vectores.i8 y escalas.f32.
//   node pipeline/biblioteca/unir.mjs <trozos.json> <carpeta de las partes> <partes> <salida>
import { Buffer } from 'node:buffer';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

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
const values = Buffer.concat(vs);
const scales = Buffer.concat(es);
if (values.length !== trozos.length * dim || scales.length !== trozos.length * 4)
  throw new Error(`no cuadra: ${trozos.length} trozos, ${values.length / dim} vectores, ${scales.length / 4} escalas`);
mkdirSync(salida, { recursive: true });
const meta = { model: 'Xenova/multilingual-e5-small', dtype: 'q8', query: 'query: ', dim, palabras, docs, trozos };
writeFileSync(path.join(salida, 'meta.json'), JSON.stringify(meta));
writeFileSync(path.join(salida, 'vectores.i8'), values);
writeFileSync(path.join(salida, 'escalas.f32'), scales);
console.log(`Biblioteca: ${trozos.length} trozos de ${docs.length} documentos, ${(values.length / 1e6).toFixed(1)} MB`);
