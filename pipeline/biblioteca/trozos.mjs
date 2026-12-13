// Trozos de la biblioteca para la búsqueda por significado (api/_biblioteca.ts): sermones clásicos, obras de teología e
// historia (Padres, credos, concilios, apologética, Edersheim, Josefo), ISBE y Torrey, todos en su inglés original.
//   node pipeline/biblioteca/trozos.mjs <salida>
// Lee lo que dejan `npm run sermones` (public/sermones), `npm run teologia` (public/teologia) y `npm run libros`
// (public/data/isbe, public/data/torrey). Escribe:
//   <salida>/trozos.json: { docs: [[fuente, clave]], trozos: [[doc, primer párrafo, último párrafo + 1]] }, lo único
//     que va al servidor (los textos se leen de los mismos archivos de la web, por sus párrafos);
//   <salida>/textos.jsonl: el texto de cada trozo con su título, para calcular los vectores (no se publica).
// Un trozo junta párrafos seguidos de un mismo documento hasta unas PALABRAS palabras, sin partir nunca un párrafo.
// Las claves son estables entre compilaciones: el id del sermón, «obra/parte» en teología (la que abre /lectura) y el
// título de la entrada en la ISBE y en Torrey.
import { createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';

export const PALABRAS = 220;
// Los párrafos muy cortos (títulos sueltos, «Genesis 1:1-5.») no forman trozo solos: se pegan al siguiente.
const MINIMO = 40;

const leer = (f) => {
  let b = readFileSync(f);
  if (b[0] === 0x1f && b[1] === 0x8b) b = gunzipSync(b);
  return JSON.parse(b.toString('utf8'));
};
const palabras = (t) => t.split(/\s+/).filter(Boolean).length;

/** Los párrafos de una entrada de la ISBE o de Torrey (igual que partes() en api/_diccionario.ts). */
export const partesLD = (texto) =>
  texto
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

/** [primero, último + 1] de cada trozo de una lista de párrafos. */
export function agrupar(parrafos, max = PALABRAS) {
  const out = [];
  let desde = 0;
  let n = 0;
  parrafos.forEach((p, i) => {
    const w = palabras(p);
    if (n >= MINIMO && n + w > max) {
      out.push([desde, i]);
      desde = i;
      n = 0;
    }
    n += w;
  });
  if (n > 0) {
    // Un final muy corto se suma al trozo anterior.
    if (n < MINIMO && out.length) out[out.length - 1][1] = parrafos.length;
    else out.push([desde, parrafos.length]);
  }
  return out;
}

function* sermones(dir) {
  const ix = leer(path.join(dir, 'indice.json'));
  for (const s of ix) {
    const f = path.join(dir, 't', `${s.id}.json.gz`);
    if (!existsSync(f)) continue;
    const parrafos = leer(f)
      .bloques.filter(([tipo]) => tipo === 'p')
      .map(([, x]) => x);
    yield { fuente: 'sermon', clave: s.id, titulo: s.titulo, parrafos };
  }
}

function* teologia(dir) {
  const ix = leer(path.join(dir, 'indice.json.gz'));
  const SHARD = 40; // el de pipeline/build_teologia.py
  let shard = -1;
  let textos = {};
  const partes = new Map();
  for (let i = 0; i < ix.secciones.length; i++) {
    const [o, titulo] = ix.secciones[i];
    const obra = ix.obras[o];
    const parte = partes.get(o) ?? 0;
    partes.set(o, parte + 1);
    if (Math.floor(i / SHARD) !== shard) {
      shard = Math.floor(i / SHARD);
      textos = leer(path.join(dir, 'textos', `${shard}.json.gz`));
    }
    const parrafos = textos[String(i)] ?? [];
    yield { fuente: 'teologia', clave: `${obra.id}/${parte}`, titulo: `${obra.autor}, ${obra.titulo}: ${titulo}`, parrafos };
  }
}

function* ld(dir, fuente) {
  const ix = leer(path.join(dir, 'indice.json'));
  const archivos = new Map();
  for (const [titulo, n] of ix) {
    if (!archivos.has(n)) archivos.set(n, leer(path.join(dir, `${n}.json`)));
    const texto = archivos.get(n)[titulo];
    if (texto) yield { fuente, clave: titulo, titulo: titulo.replace(/\s*\(\d+\)$/, ''), parrafos: partesLD(texto) };
  }
}

const main = () => {
  const [salida] = process.argv.slice(2);
  if (!salida) throw new Error('uso: node pipeline/biblioteca/trozos.mjs <salida>');
  mkdirSync(salida, { recursive: true });
  const docs = [];
  const trozos = [];
  const textos = createWriteStream(path.join(salida, 'textos.jsonl'));
  const cuenta = {};
  const fuentes = [
    ['public/sermones', sermones],
    ['public/teologia', teologia],
    ['public/data/isbe', (d) => ld(d, 'isbe')],
    ['public/data/torrey', (d) => ld(d, 'torrey')],
  ];
  for (const [dir, gen] of fuentes) {
    if (!existsSync(dir) || !readdirSync(dir).length) throw new Error(`falta ${dir}: corre antes la compilación de esa fuente`);
    for (const d of gen(dir)) {
      if (!d.parrafos.length) continue;
      const doc = docs.push([d.fuente, d.clave]) - 1;
      for (const [a, b] of agrupar(d.parrafos)) {
        trozos.push([doc, a, b]);
        textos.write(`${JSON.stringify(`${d.titulo}. ${d.parrafos.slice(a, b).join(' ')}`)}\n`);
        cuenta[d.fuente] = (cuenta[d.fuente] ?? 0) + 1;
      }
    }
  }
  textos.end();
  writeFileSync(path.join(salida, 'trozos.json'), JSON.stringify({ palabras: PALABRAS, docs, trozos }));
  console.log(`Trozos: ${trozos.length} de ${docs.length} documentos`, cuenta);
};

if (import.meta.url === `file://${process.argv[1]}`) main();
