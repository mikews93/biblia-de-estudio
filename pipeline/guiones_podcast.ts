/**
 * Guiones del pódcast escritos de antemano, en una sesión y sin la API (pedido de Mike, 2026-12-10).
 *
 *   npx tsx pipeline/guiones_podcast.ts encargo pdt jhn 1 --salida dir
 *       Escribe dir/pdt-jhn-1.md (sistema, tarea y documentos con cada bloque numerado [D3.12]) y dir/pdt-jhn-1.json
 *       (las etiquetas de cada bloque, para convertir las citas).
 *   npx tsx pipeline/guiones_podcast.ts investigar dir/pdt-jhn-1 teologia '{"area":"historia","busqueda":"..."}'
 *       Corre una herramienta de la IA (teologia, temas_biblicos, leer_pasaje…) y añade sus bloques [R1.3] al encargo.
 *   npx tsx pipeline/guiones_podcast.ts guardar dir/pdt-jhn-1.guion.txt
 *       El guion (líneas ANA:/TOMÁS: con citas ⟦D3.12⟧ o ⟦D3.12-14⟧ al final de lo citado) pasa a
 *       pipeline/guiones/podcast/<version>/<libro>/<cap>.json = {texto, fuentes}, como lo guarda la app.
 *
 * Correr con DATA_DIR=public/data COMENTARIOS_DIR=... y un ANTHROPIC_API_KEY de mentira: no se llama a la IA.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

type Meta = { label: string; ref?: string; url?: string; nota?: string };
type Encargo = { version: string; libro: string; capitulo: number; clave: string; docs: Meta[][]; investigado: Meta[][] };

const BASE = process.env.SITIO ?? 'http://localhost:8765';
const SALIDA = path.join(process.cwd(), 'pipeline', 'guiones', 'podcast');
const req = () => new Request(`${BASE}/api/estudiar`);

function bloques(prefijo: string, title: string, blocks: { text: string }[]) {
  return [`### ${prefijo} · ${title}`, ...blocks.map((b, i) => `[${prefijo}.${i + 1}] ${b.text}`)].join('\n');
}

async function encargo(version: string, libro: string, cap: number, dir: string) {
  const { encargoPodcast } = await import('../api/estudiar');
  const e = await encargoPodcast(req(), libro, cap, version);
  const nombre = path.join(dir, `${version}-${libro}-${cap}`);
  await mkdir(dir, { recursive: true });
  const md = [
    `# Encargo: pódcast ${libro} ${cap} (${version})`,
    '## Sistema',
    e.system,
    '## Tarea',
    e.task,
    '## Documentos',
    ...e.docs.map((d, i) => bloques(`D${i + 1}`, d.title, d.blocks)),
    '## Investigación',
  ].join('\n\n');
  await writeFile(`${nombre}.md`, md + '\n');
  const datos: Encargo = { version, libro, capitulo: cap, clave: e.clave, docs: e.docs.map((d) => d.blocks.map((b) => b.meta)), investigado: [] };
  await writeFile(`${nombre}.json`, JSON.stringify(datos));
  console.log(`${nombre}.md: ${e.docs.length} documentos, ${e.docs.reduce((n, d) => n + d.blocks.length, 0)} bloques, ${md.length} caracteres`);
  for (const [i, d] of e.docs.entries()) console.log(`  D${i + 1} ${d.title} (${d.blocks.length})`);
}

async function investigarCmd(nombre: string, herramienta: string, input: string) {
  const { Biblia, investigar, lectura, load } = await import('../api/_investigar');
  const datos = JSON.parse(await readFile(`${nombre}.json`, 'utf8')) as Encargo;
  const books = await load<{ id: string; name: string; abbr: string; chapters: number; testament: 'AT' | 'NT'; interlinear: boolean }[]>('books.json');
  const version = await lectura(datos.version);
  if (!version) throw new Error('versión');
  const r = await investigar(herramienta, JSON.parse(input), new Biblia(req(), version, books));
  const partes: string[] = [`### Consulta ${herramienta} ${input}`];
  const content = typeof r.content === 'string' ? [{ type: 'text', text: r.content }] : (r.content ?? []);
  let k = 0;
  for (const c of content as { type: string; text?: string; title?: string; content?: { text: string }[] }[]) {
    if (c.type === 'search_result') {
      datos.investigado.push(r.results[k++]);
      const id = `R${datos.investigado.length}`;
      partes.push(bloques(id, c.title ?? '', c.content ?? []));
    } else if (c.text) partes.push(c.text);
  }
  await writeFile(`${nombre}.json`, JSON.stringify(datos));
  const md = await readFile(`${nombre}.md`, 'utf8');
  await writeFile(`${nombre}.md`, md + '\n' + partes.join('\n\n') + '\n');
  console.log(partes.join('\n\n'));
}

/** ⟦D3.12⟧, ⟦D3.12-14⟧, ⟦R1.2⟧, y varias seguidas ⟦D1.3⟧⟦D2.5⟧ → ⟦1⟧⟦2⟧ con las fuentes en orden de aparición. */
export function convertir(texto: string, datos: Encargo) {
  const numeros = new Map<string, number>();
  const fuentes: (Meta & { n: number })[] = [];
  const malas: string[] = [];
  const salida = texto.replace(/(?:⟦[^⟧]*⟧)+/g, (grupo) => {
    const ns: number[] = [];
    for (const m of grupo.matchAll(/⟦([^⟧]*)⟧/g)) {
      const x = /^\s*([DR])(\d+)\.(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(m[1]);
      const lista = x ? (x[1] === 'D' ? datos.docs : datos.investigado)[Number(x[2]) - 1] : undefined;
      if (!x || !lista) {
        malas.push(m[0]);
        continue;
      }
      for (let b = Number(x[3]); b <= Number(x[4] ?? x[3]); b++) {
        const meta = lista[b - 1];
        if (!meta) {
          malas.push(m[0]);
          continue;
        }
        let n = numeros.get(meta.label);
        if (n === undefined) {
          n = numeros.size + 1;
          numeros.set(meta.label, n);
          fuentes.push({ n, ...meta });
        }
        if (!ns.includes(n)) ns.push(n);
      }
    }
    return ns.map((n) => `⟦${n}⟧`).join('');
  });
  return { texto: salida, fuentes, malas };
}

function problemas(texto: string): string[] {
  const p: string[] = [];
  const lineas = texto.split('\n').filter((l) => l.trim());
  const malas = lineas.filter((l) => !/^(ANA|TOMÁS):\s/.test(l));
  if (malas.length) p.push(`líneas sin ANA:/TOMÁS: ${malas.slice(0, 3).map((l) => JSON.stringify(l.slice(0, 50))).join(', ')}`);
  const palabras = texto.replace(/⟦\d+⟧/g, '').split(/\s+/).filter(Boolean).length;
  if (palabras < 700 || palabras > 1200) p.push(`${palabras} palabras (se piden 800 a 1000)`);
  if (!/⟦\d+⟧/.test(texto)) p.push('sin citas');
  const ingles = texto.match(/\b(the|and|which|of the|that is|was|were|shall)\b/gi);
  if (ingles && ingles.length > 3) p.push(`posible inglés: ${ingles.slice(0, 5).join(', ')}`);
  if (/[*#]|\(\w/.test(texto.replace(/⟦\d+⟧/g, ''))) p.push('markdown o acotaciones entre paréntesis');
  return p;
}

async function guardar(archivo: string) {
  const nombre = archivo.replace(/\.guion\.txt$/, '');
  const datos = JSON.parse(await readFile(`${nombre}.json`, 'utf8')) as Encargo;
  const crudo = (await readFile(archivo, 'utf8')).trim();
  const { texto, fuentes, malas } = convertir(crudo, datos);
  const p = problemas(texto);
  if (malas.length) p.push(`citas que no existen: ${[...new Set(malas)].join(' ')}`);
  if (p.length && !process.argv.includes('--forzar')) {
    console.error(`${archivo}: no se guardó\n- ${p.join('\n- ')}`);
    process.exit(1);
  }
  const destino = path.join(SALIDA, datos.version, datos.libro, `${datos.capitulo}.json`);
  await mkdir(path.dirname(destino), { recursive: true });
  await writeFile(destino, JSON.stringify({ texto, fuentes }, null, 1) + '\n');
  console.log(`${destino}: ${texto.split(/\s+/).length} palabras, ${fuentes.length} fuentes${p.length ? ` (avisos: ${p.join('; ')})` : ''}`);
}

const [cmd, ...args] = process.argv.slice(2);
const opt = (k: string) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : undefined;
};
async function main() {
  if (cmd === 'encargo') await encargo(args[0], args[1], Number(args[2]), opt('--salida') ?? '/tmp/guiones');
  else if (cmd === 'investigar') await investigarCmd(args[0], args[1], args[2]);
  else if (cmd === 'guardar') await guardar(args[0]);
  else {
    console.error('uso: encargo <version> <libro> <cap> [--salida dir] | investigar <nombre> <herramienta> <json> | guardar <archivo.guion.txt>');
    process.exit(2);
  }
}
main().then(() => process.exit(0), (err) => {
  console.error(err);
  process.exit(1);
});
