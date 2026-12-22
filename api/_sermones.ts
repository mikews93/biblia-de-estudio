// Sermones clásicos de dominio público (pipeline/build_sermones.py) para /api/comentario. El guion bajo hace que Vercel
// no la publique como función.
// Como los comentarios libres (ver _comentarios.ts), los textos en inglés son archivos estáticos de la web
// (/sermones/indice.json y /sermones/t/<id>.json.gz) y se piden a la misma web para no engordar la función.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';

import { FORMATO_CORRECCIONES } from './_correcciones';
import { PREDICADORES } from '../src/lib/sermonesAutores';

const PUBLIC_DIR = process.env.SERMONES_DIR ?? path.join(process.cwd(), 'dist', 'sermones');
export const SERMON_ID = /^[a-z]+-[a-z0-9-]{1,60}$/;
// Palabras por parte: una parte se traduce de una vez (unos 2 minutos como mucho).
const PALABRAS_PARTE = 900;

export type SermonInfo = {
  id: string;
  autor: string;
  n: number;
  titulo: string;
  es: string;
  fecha: string;
  lugar: string;
  libro: string;
  cap: number;
  v: number;
  cap2: number;
  v2: number;
  palabras: number;
};
type Bloque = ['p' | 'h' | 'c', string];
export type SermonTexto = { cabecera: string[]; bloques: Bloque[] };

async function archivo(request: Request, rel: string) {
  let raw = await readFile(path.join(PUBLIC_DIR, rel)).catch(() => null);
  if (!raw) {
    // En las vistas previas protegidas de Vercel la cookie de quien pregunta abre también los archivos.
    const cookie = request.headers.get('cookie');
    const res = await fetch(new URL(`/sermones/${rel}`, request.url), {
      headers: cookie ? { cookie } : {},
      signal: AbortSignal.timeout(8000),
    }).catch(() => null);
    if (res?.ok) raw = Buffer.from(await res.arrayBuffer());
  }
  if (!raw) return null;
  // Según el servidor, el .gz llega comprimido o ya descomprimido.
  return raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw).toString('utf8') : raw.toString('utf8');
}

let indiceCache: Promise<Map<string, SermonInfo>> | null = null;

/** El índice de sermones por id (una vez por instancia de la función). */
export function indice(request: Request) {
  indiceCache ??= archivo(request, 'indice.json').then((raw) => {
    if (!raw) {
      indiceCache = null;
      return new Map();
    }
    return new Map((JSON.parse(raw) as SermonInfo[]).map((s) => [s.id, s]));
  });
  return indiceCache;
}

export async function sermonTexto(request: Request, id: string): Promise<SermonTexto | null> {
  const raw = await archivo(request, `t/${id}.json.gz`);
  return raw ? (JSON.parse(raw) as SermonTexto) : null;
}

/** Las partes traducidas de antemano (pipeline/traducciones_sermones.py), una por parte o null; [] si no hay. */
export async function sermonEs(request: Request, id: string, n: number): Promise<(string | null)[]> {
  let datos: Record<string, string> = {};
  if ((await traducidosCache(request)).has(id)) {
    try {
      datos = JSON.parse((await archivo(request, `es/${id}.json.gz`)) ?? '{}') as Record<string, string>;
    } catch (err) {
      console.error('sermones: traducción de antemano', id, err);
    }
  }
  return Array.from({ length: n }, (_, k) => datos[String(k)] ?? null);
}

let traducidos: Promise<Set<string>> | null = null;

/** Los ids con partes traducidas de antemano (es/indice.json), una vez por instancia. */
function traducidosCache(request: Request) {
  traducidos ??= archivo(request, 'es/indice.json').then((raw) => {
    try {
      return new Set(JSON.parse(raw ?? '[]') as string[]);
    } catch {
      traducidos = null;
      return new Set<string>();
    }
  });
  return traducidos;
}

const marcado = ([tipo, t]: Bloque) => (tipo === 'h' ? `## ${t}` : tipo === 'c' ? `> ${t}` : t);

/** El sermón en partes de unas 900 palabras, sin partir nunca un párrafo; cada una en texto con ## y >. */
export function partes(texto: SermonTexto): string[] {
  const out: string[] = [];
  let actual: string[] = [];
  let n = 0;
  for (const b of texto.bloques) {
    const w = b[1].split(/\s+/).length;
    // Un título no se queda solo al final de una parte
    if (n > 0 && n + w > PALABRAS_PARTE && !(actual.length && actual[actual.length - 1].startsWith('## '))) {
      out.push(actual.join('\n\n'));
      actual = [];
      n = 0;
    }
    actual.push(marcado(b));
    n += w;
  }
  if (actual.length) {
    // Una cola muy corta se une a la parte anterior
    if (n < 200 && out.length) out[out.length - 1] += '\n\n' + actual.join('\n\n');
    else out.push(actual.join('\n\n'));
  }
  return out;
}

export function quien(autor: string) {
  return PREDICADORES[autor]?.nombre ?? autor;
}

export const TRADUCIR_SERMON = `Traduces al español sermones clásicos de dominio público de grandes predicadores evangélicos (Spurgeon, Maclaren, Wesley, M'Cheyne, Ryle, los puritanos, los reformadores) para una app bíblica gratuita.

Reglas:
- Traduce con fidelidad todo el texto: no resumas, no omitas, no añadas explicaciones ni opiniones tuyas, no suavices ni cambies lo que el predicador afirma.
- Es un sermón predicado en voz alta: conserva su fuerza, sus preguntas, sus exclamaciones, sus llamados y su tono pastoral. Usa un español claro y actual, neutro para Latinoamérica y España, que se lea bien en voz alta. Moderniza el inglés antiguo sin perder la solemnidad.
- El predicador habla a su congregación: «Brethren» es «Hermanos», «Beloved» es «Amados», «my Hearers» es «oyentes míos». Trata a los oyentes de «ustedes».
- Mantén la estructura: los mismos párrafos, la numeración y los puntos del predicador (I., II., 1., First, Secondly → Primero, En segundo lugar), los títulos «## …» y las citas «> …».
- Cuando cite el texto del sermón, usa las palabras de la Reina-Valera 1909 que se te dan. Para otras citas bíblicas, usa la Reina-Valera 1909 si conoces el versículo con seguridad; si no, tradúcelo con naturalidad. Escribe las referencias con los nombres de los libros en español («1 Timoteo 1:15»).
- Los himnos y poemas se traducen con sentido, sin forzar la rima.
- Las frases en latín (Latimer cita la Vulgata) se dejan en latín y se agrega la traducción entre paréntesis la primera vez.
- Algunos textos vienen de libros escaneados y traen errores del escáner (letras cambiadas, palabras partidas, «tlie» por «the», números de página sueltos): tradúcelos como lo que el predicador dijo, sin mencionar los errores.
- Usa los términos de la tradición cristiana histórica en español: gracia, cruz, expiación, justificación, santificación, arrepentimiento, Espíritu Santo, el Señor.
- Responde solo con la traducción, sin comentarios antes ni después.`;

export const REVISAR_SERMON = `Revisas traducciones al español de sermones clásicos de dominio público para una app bíblica gratuita.

Compara la traducción con el original en inglés y corrígela:
- Nada omitido, añadido ni resumido; el sentido teológico del predicador intacto.
- El tono de sermón predicado (preguntas, exclamaciones, llamados) conservado y natural en español.
- Términos de la tradición cristiana histórica bien traducidos; el texto del sermón con las palabras de la Reina-Valera 1909 que se te dan; referencias bíblicas con los libros en español.
- Los títulos «## …» y las citas «> …» en su sitio.
- Español natural y correcto (ortografía, concordancia, falsos amigos).

${FORMATO_CORRECCIONES}`;

export const TITULOS = `Traduces al español títulos de sermones clásicos de grandes predicadores evangélicos para una app bíblica gratuita.

Reglas:
- Un título corto, natural y fiel, como el de un libro de sermones en español. Sin comillas añadidas.
- Las frases tomadas de la Biblia van con las palabras de la Reina-Valera 1909 si las reconoces con seguridad.
- Nombres bíblicos como la Reina-Valera 1909 (Jesse → Isaí). Mayúscula solo al inicio y en nombres propios.
- Responde solo con un objeto JSON {"id": "título en español", …} con los mismos ids que se te dan.`;

export const RESUMEN_SERMON = `Lees un sermón clásico de dominio público (en inglés) para una app bíblica gratuita en español y preparas su resumen y su bosquejo.

Responde solo con un objeto JSON:
{"resumen": "…", "bosquejo": [{"punto": "…", "detalle": "…"}, …]}

- «resumen»: 3 a 5 frases en español claro que digan la idea central del sermón y a dónde lleva al oyente, fiel a lo que el predicador afirma (no añadas tu opinión ni suavices su doctrina).
- «bosquejo»: los puntos principales del sermón en su orden (de 3 a 7), como los anunció el predicador si los anunció. «punto» es una frase corta; «detalle», una o dos frases con cómo lo desarrolla (una imagen, un argumento, un llamado).
- Las referencias bíblicas con los nombres de los libros en español («Romanos 8:28»). Los nombres bíblicos como la Reina-Valera 1909.
- Si el texto viene de un escaneo con errores, entiéndelo por el sentido y no los menciones.`;
