// /lectura/<obra>/<clave> en la app: la sección exacta de una obra que la IA citó como fuente, en español.
// - Teología e historia (api/_teologia.ts): <obra> es su id y <clave> el número de la sección dentro de la obra. Una
//   sección tiene como mucho unas 900 palabras, así que es una sola parte, y se guarda con la misma llave que los
//   clásicos de apologética («apo:<obra>:<n>»): lo que ya se tradujo allí sirve aquí.
// - Diccionarios en inglés (ISBE, Easton, Smith, Torrey; api/_diccionario.ts): <obra> es dic-isbe… y <clave> el título
//   de la entrada. Se parte en partes de unas 900 palabras («dic:<obra>:<clave>:<parte>»).
// Cada parte se traduce con IA la primera vez que alguien la abre y queda para todos (tabla fichas_es). La app nunca
// muestra el inglés: aquí solo se arma el texto que se traduce. El guion bajo hace que Vercel no la publique como función.

import { entrada, leerLD } from './_diccionario';
import { leerSeccion, seccionesDeObra } from './_teologia';
import { OBRAS_LECTURA, type ObraDiccionario } from '../src/lib/destinoFuente';

const PALABRAS_PARTE = 900;
const OBRA_ID = /^[a-z][a-z-]{1,30}$/;

export type Lectura = {
  obra: string;
  /** Cómo se cita: «Hodge, Teología sistemática». */
  corto: string;
  autor: string;
  año: string;
  tradicion?: string;
  /** La obra entera en su sitio (CCEL…), para los créditos. */
  enlace?: string;
  /** El texto original de cada parte, para traducir (no se envía a la app). */
  partes: string[];
  /** La llave de cada parte en fichas_es. */
  claves: string[];
  /** La sección anterior y la siguiente de la misma obra (teología). */
  anterior?: string;
  siguiente?: string;
  /** Contexto para quien traduce: obra y capítulo. */
  cabeza: string;
  apologetica: boolean;
};

/** Párrafos en grupos de hasta «max» palabras, sin partir ninguno. */
export function enPartes(parrafos: string[], max = PALABRAS_PARTE): string[] {
  const out: string[][] = [];
  let n = 0;
  for (const p of parrafos) {
    const w = p.split(/\s+/).length;
    if (!out.length || (n + w > max && out[out.length - 1].length)) {
      out.push([]);
      n = 0;
    }
    out[out.length - 1].push(p);
    n += w;
  }
  return out.map((ps) => ps.join('\n\n'));
}

const parrafosDe = (t: string) =>
  t
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

/** La obra y su texto por partes, o null si no existe. Lanza si la dirección no es válida. */
export async function leerLectura(request: Request, obra: string, clave: string): Promise<Lectura | null> {
  if (!OBRA_ID.test(obra) || !clave || clave.length > 120) throw new Error('Dirección no válida');

  if (obra in OBRAS_LECTURA) {
    const id = obra as ObraDiccionario;
    const info = OBRAS_LECTURA[id];
    let texto: string | null | undefined = null;
    if (id === 'dic-isbe' || id === 'dic-torrey') texto = await leerLD(request, id === 'dic-isbe' ? 'isbe' : 'torrey', clave);
    else {
      const e = await entrada(request, clave);
      texto = id === 'dic-easton' ? e?.easton : e?.smith;
    }
    if (!texto) return null;
    const partes = enPartes(parrafosDe(texto));
    return {
      obra,
      corto: info.corto,
      autor: info.autor,
      año: info.año,
      partes,
      claves: partes.map((_, i) => `dic:${id.slice(4)}:${clave}:${i}`),
      cabeza: `Obra: ${info.corto} (${info.autor}, ${info.año}). Entrada: ${clave}.`,
      apologetica: false,
    };
  }

  const n = Number(clave);
  if (!Number.isInteger(n) || n < 0) throw new Error('Dirección no válida');
  const [s, total] = await Promise.all([leerSeccion(request, obra, n), seccionesDeObra(request, obra)]);
  if (!s) return null;
  return {
    obra,
    corto: s.obra.corto,
    autor: s.obra.autor,
    año: s.obra.año < 1000 ? `hacia el año ${s.obra.año}` : String(s.obra.año),
    tradicion: s.obra.tradicion,
    enlace: s.url,
    partes: [s.parrafos.join('\n\n')],
    claves: [`apo:${obra}:${n}`],
    anterior: n > 0 ? String(n - 1) : undefined,
    siguiente: total && n + 1 < total ? String(n + 1) : undefined,
    cabeza: `Obra: ${s.obra.autor}, ${s.obra.titulo} (${s.obra.año}). Sección: ${s.titulo}.`,
    apologetica: s.obra.area === 'apologetica',
  };
}
