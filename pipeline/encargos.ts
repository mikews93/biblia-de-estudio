// Lo común de lo que se escribe de antemano en una sesión, sin la API: los guiones del pódcast
// (pipeline/guiones_podcast.ts) y los estudios (pipeline/estudios.ts).
import { readFile, writeFile } from 'node:fs/promises';

export type Meta = { label: string; ref?: string; url?: string; nota?: string };
/** Las etiquetas de cada bloque de un encargo, para convertir sus citas, y la versión con la que se investiga. */
export type Bloques = { version: string; docs: Meta[][]; investigado: Meta[][] };

const BASE = process.env.SITIO ?? 'http://localhost:8765';
export const req = () => new Request(`${BASE}/api/estudiar`);

export function bloques(prefijo: string, title: string, blocks: { text: string }[]) {
  return [`### ${prefijo} · ${title}`, ...blocks.map((b, i) => `[${prefijo}.${i + 1}] ${b.text}`)].join('\n');
}

export async function investigarCmd(nombre: string, herramienta: string, input: string) {
  const { Biblia, investigar, lectura, load } = await import('../api/_investigar');
  const datos = JSON.parse(await readFile(`${nombre}.json`, 'utf8')) as Bloques;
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
export function convertir(texto: string, datos: Bloques) {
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
