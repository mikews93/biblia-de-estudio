// Función de Vercel: búsqueda por idea («versículos sobre la ansiedad») o por un fragmento recordado («todo lo puedo en Cristo»).
// 1. Claude propone pasajes que tratan la idea.
// 2. El servidor comprueba que cada referencia existe y carga su texto real en la versión que lee la persona («version»).
// 3. Claude lee esos textos y se queda solo con los que de verdad hablan de la idea, explicando por qué con el texto delante.
// Con una versión con derechos (src/lib/licenciadas.ts) la IA trabaja con la RV1909, como en el estudio (ver
// api/_investigar.ts), y la app muestra cada resultado en la versión de la persona.
// Respuesta: { results: [{ ref, label, text, reason, version }], note? } | { error }. «version» es la versión del texto.
// Con «modo: "rapido"» no hay IA ni hace falta cuenta: semántica + palabras (api/_semantica.ts), en un momento y sin
// coste; «reason» va vacío, «semantica» dice si se usó el modelo o solo las palabras y «floja» si conviene que la IA
// la afine (ver esFloja en api/_semantica.ts). «tipo» dice si lo escrito es una pregunta, un versículo recordado o una
// búsqueda (api/_tipo.ts), para que la app responda la pregunta arriba.

import { idiomaDe, idiomaSystem } from './_idioma';
import Anthropic from '@anthropic-ai/sdk';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { needsAccount } from './_cuenta';
import { conClaude, enviarTrazas, quilate } from './_quilate';
import { Biblia, type Lectura, lectura, searchVerses } from './_investigar';
import { buscarBiblioteca, cargarBiblioteca } from './_biblioteca';
import { pedidoValido } from './_bibliotecaCliente';
import { quickSearch, warm } from './_semantica';
import { tipoDe } from './_tipo';
import { formatRef, parseRef } from '../src/lib/refs';

// Buscar es una tarea corta y frecuente: Sonnet cuesta la mitad que Opus y aquí rinde igual.
const MODEL = process.env.BUSCAR_MODEL ?? 'claude-sonnet-5-5';
const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), 'dist', 'data');
const MAX_QUERY = 2000; // igual que MAX_PREGUNTA en src/lib/preguntarTexto.ts
const MAX_CANDIDATES = 24;
const MAX_RESULTS = 12;
const MAX_QUICK = 20;
const MAX_VERSES = 6; // un pasaje propuesto no puede pasar de seis versículos

type Book = { id: string; name: string; abbr: string; chapters: number; testament: 'AT' | 'NT'; interlinear: boolean };
type Verse = [number, string];
type Found = { ref: string; label: string; text: string; version: string };
type Result = Found & { reason: string };

const rules = (version: Lectura) => `Trabajas para el buscador de una app bíblica gratuita en español (${version.name}).
- Busca pasajes por lo que dicen, no solo por palabras sueltas: una idea puede aparecer sin la palabra exacta.
- A veces la persona escribe o dicta un fragmento que recuerda de un versículo, quizá con palabras de otra traducción (NBLA, RVR1960, NVI…) o no del todo exactas. Entonces el versículo del que viene va primero, y después otros parecidos.
- No inventes referencias. Prefiere pasajes conocidos y claros sobre el tema.
- Cuando el tema toca doctrinas en las que las tradiciones cristianas históricas (católica, ortodoxa, protestante y evangélica) difieren, incluye pasajes que usan unas y otras, sin tomar partido.
- No uses interpretaciones de grupos que niegan doctrinas centrales del cristianismo histórico (por ejemplo, Testigos de Jehová o mormones).
- Si la búsqueda no tiene que ver con la Biblia, devuelve una lista vacía.`;

const client = new Anthropic();

async function load<T>(rel: string, fallback?: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path.join(DATA_DIR, rel), 'utf8')) as T;
  } catch (err) {
    if (fallback !== undefined) return fallback;
    throw err;
  }
}

async function ask<T>(nombre: string, system: string, prompt: string, schema: Record<string, unknown>): Promise<T> {
  const response = await conClaude(nombre, { fn: 'buscar', model: MODEL, input: prompt }, () =>
    client.beta.messages.create({
      model: MODEL,
      max_tokens: 8000,
      system,
      messages: [{ role: 'user', content: prompt }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema } },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    }),
  );
  if (response.stop_reason === 'refusal') throw new Error('refusal');
  const text = response.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
  return JSON.parse(text) as T;
}

/**
 * Texto real de una referencia en la versión de la búsqueda, o null si no existe o es demasiado larga. Si esa
 * versión no se puede leer ahora (es un archivo de la web), el de la RV1909, que va dentro de la función.
 */
async function verify(ref: string, books: Book[], biblia: Biblia, rv: Biblia): Promise<Found | null> {
  if (!/^[0-9a-z]{3}\.\d+\.\d+(-[0-9a-z]{3}\.\d+\.\d+)?$/.test(ref)) return null;
  const { start, end } = parseRef(ref);
  const book = books.find((b) => b.id === start.book);
  if (!book || start.chapter < 1 || start.chapter > book.chapters) return null;
  // Solo tramos dentro de un mismo capítulo
  if (end.book !== start.book || end.chapter !== start.chapter || end.verse < start.verse) return null;
  if (end.verse - start.verse >= MAX_VERSES) return null;
  let from = biblia;
  let verses = await biblia.chapter(start.book, start.chapter).catch(() => null);
  if (!verses) [from, verses] = [rv, await rv.chapter(start.book, start.chapter).catch((): Verse[] => [])];
  const picked = verses.filter(([n]) => n >= start.verse && n <= end.verse);
  if (!picked.length || picked[0][0] !== start.verse || picked[picked.length - 1][0] !== end.verse) return null;
  const clean = end.verse === start.verse ? `${start.book}.${start.chapter}.${start.verse}` : ref;
  return { ref: clean, label: formatRef(clean, books), text: picked.map(([, t]) => t).join(' '), version: from.version.id };
}

function badRequest(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

// GET ?contar=palabras: en qué libros de la RV1909 aparecen unas palabras, para la gráfica de «Descubrir»
// (components/Patron.tsx). Es lo mismo que cuenta la herramienta buscar_en_la_biblia de la IA, así que la gráfica dice
// las mismas cifras que la respuesta. Respuesta: { total, libros: [[libro, veces, primer versículo]] }, en orden bíblico.
async function contar(palabras: string) {
  const books = await load<Book[]>('books.json');
  const { total, byBook, primera } = await searchVerses(palabras.slice(0, 120), books as Parameters<typeof searchVerses>[1]);
  const veces = new Map(byBook);
  const libros = books.filter((b) => veces.has(b.id)).map((b) => [b.id, veces.get(b.id)!, primera.get(b.id) ?? ''] as const);
  return Response.json({ total, libros }, { headers: { 'Cache-Control': 'public, s-maxage=604800, max-age=86400' } });
}

// GET: deja lista la búsqueda rápida en esta instancia (ver warm), sin buscar nada.
export async function GET(request: Request) {
  const palabras = new URL(request.url).searchParams.get('contar')?.trim();
  if (palabras) return contar(palabras).catch((err) => (console.error('buscar: contar', err), badRequest('No se pudo contar', 500)));
  await Promise.all([warm(await load<Book[]>('books.json')), cargarBiblioteca()]).catch((err) => console.error('buscar: calentar', err));
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}

/**
 * «modo: "biblioteca"»: búsqueda por significado en los sermones clásicos, la teología, la ISBE y Torrey
 * (api/_biblioteca.ts). Sin cuenta ni IA: la usan las otras funciones (api/_bibliotecaCliente.ts) y son textos de
 * dominio público. 503 si esta instalación no tiene el índice o el modelo.
 */
async function biblioteca(request: Request, body: unknown) {
  const pedido = pedidoValido(body);
  if (!pedido) return badRequest('Pedido no válido');
  try {
    const resultados = await buscarBiblioteca(request, pedido);
    if (!resultados) return badRequest('La biblioteca no está disponible ahora', 503);
    return Response.json({ resultados }, { headers: { 'Cache-Control': 'public, max-age=86400' } });
  } catch (err) {
    console.error('buscar: biblioteca', err);
    return badRequest('No se pudo buscar en la biblioteca', 500);
  }
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { query?: unknown; version?: unknown; modo?: unknown } | null;
  if (body?.modo === 'biblioteca') return biblioteca(request, body);
  const rapido = body?.modo === 'rapido';
  if (!rapido) {
    const denied = await needsAccount(request);
    if (denied) return denied;
  }
  if (!body || typeof body !== 'object') return badRequest('JSON no válido');
  const query = String(body.query ?? '').trim();
  const pedida = body.version;
  if (query.length < 3) return badRequest('Escribe un poco más lo que buscas');
  if (query.length > MAX_QUERY) return badRequest('La búsqueda es demasiado larga');
  // La versión que lee la persona; con una con derechos, la IA lee la RV1909 (lectura() la cambia).
  const version = await lectura(pedida);
  if (!version) return badRequest('Versión no válida');

  const books = await load<Book[]>('books.json');
  const ids = books.map((b) => `${b.id}=${b.name}`).join(', ');
  const system = rules(version) + idiomaSystem(idiomaDe(request));
  const biblia = new Biblia(request, version, books);
  const rv = version.id === 'rv1909' ? biblia : new Biblia(request, (await lectura(undefined))!, books);

  if (rapido) {
    try {
      const { refs, semantica, floja, senales } = await quickSearch(query, books, MAX_QUICK, undefined, version.licensed ? undefined : version.id);
      // Lo que no es un versículo recordado ni una pregunta clara lo clasifica un modelo pequeño, a la vez que se leen los textos.
      const [found, tipo] = await Promise.all([
        Promise.all(refs.map((r) => verify(r, books, biblia, rv))).then((fs) => fs.filter((x) => x !== null)),
        tipoDe(query, senales.recordado),
      ]);
      return Response.json(
        { results: found.filter((f) => f.text.trim()).map((f) => ({ ...f, reason: '' })), semantica, floja, tipo },
        { headers: { 'Cache-Control': 'public, max-age=3600' } },
      );
    } catch (err) {
      console.error('buscar rápido', err);
      return badRequest('No se pudo hacer la búsqueda. Inténtalo de nuevo.', 502);
    }
  }

  try {
    // Una búsqueda es una traza en Quilate: lo buscado, la propuesta y la revisión, y los pasajes que quedaron.
    return await quilate.span('Buscar con IA', { kind: 'chain', fn: 'buscar', input: query }, async (raiz) => {
      // 1. Propuesta
      const proposal = await ask<{ candidates: string[] }>(
        'Proponer pasajes',
        system,
        `Búsqueda de la persona: «${query}»

Propón hasta ${MAX_CANDIDATES} pasajes de la Biblia que traten esa idea, del más al menos claro. Si parece un fragmento recordado de un versículo, pon primero ese versículo. Escribe cada uno como libro.capítulo.versículo con estos códigos de libro: ${ids}. Para un tramo corto del mismo capítulo usa libro.c.v-libro.c.v (máximo ${MAX_VERSES} versículos). Ejemplos: php.4.6 o mat.6.33-mat.6.34.`,
        {
          type: 'object',
          properties: { candidates: { type: 'array', items: { type: 'string' } } },
          required: ['candidates'],
          additionalProperties: false,
        },
      );

      // 2. Comprobación contra el texto real
      const unique = [...new Set(proposal.candidates)].slice(0, MAX_CANDIDATES);
      const found = (await Promise.all(unique.map((r) => verify(r, books, biblia, rv)))).filter(
        (x): x is NonNullable<typeof x> => x !== null,
      );
      if (!found.length) {
        raiz.output = [];
        return Response.json({ results: [] });
      }

      // 3. Lectura del texto: solo quedan los pasajes que de verdad hablan de la idea
      const review = await ask<{ keep: { n: number; reason: string }[]; note: string }>(
        'Revisar pasajes',
        system,
        `Búsqueda de la persona: «${query}»

Estos son los textos reales de la versión «${version.name}»${found.some((f) => f.version !== version.id) ? ' (los marcados con [RV1909] son de la Reina-Valera 1909)' : ''}:
${found.map((f, i) => `[${i + 1}]${f.version !== version.id ? ' [RV1909]' : ''} ${f.label}: ${f.text}`).join('\n')}

Quédate solo con los que, leídos tal como están, hablan de verdad de esa idea, o son el versículo del que viene el fragmento que la persona recuerda aunque la ${version.abbr} lo diga con otras palabras (máximo ${MAX_RESULTS}), ordenados del más al menos claro, con ese versículo primero. Para cada uno escribe en "reason" una frase breve en español que explique qué dice el texto sobre la idea, basada solo en sus palabras; si es el versículo del fragmento recordado, dilo («Es el versículo que recuerdas…»). En "note" escribe una frase si las tradiciones cristianas entienden el tema de maneras distintas, sin tomar partido; si no, deja "note" vacío.`,
        {
          type: 'object',
          properties: {
            keep: {
              type: 'array',
              items: {
                type: 'object',
                properties: { n: { type: 'integer' }, reason: { type: 'string' } },
                required: ['n', 'reason'],
                additionalProperties: false,
              },
            },
            note: { type: 'string' },
          },
          required: ['keep', 'note'],
          additionalProperties: false,
        },
      );

      const seen = new Set<number>();
      const results: Result[] = review.keep
        .filter(({ n }) => n >= 1 && n <= found.length && !seen.has(n) && seen.add(n))
        .slice(0, MAX_RESULTS)
        .map(({ n, reason }) => ({ ...found[n - 1], reason }));
      raiz.output = results.map((r) => r.ref);
      return Response.json({ results, note: review.note || undefined }, { headers: { 'Cache-Control': 'no-store' } });
    });
  } catch (err) {
    console.error('buscar', err);
    if (err instanceof Error && err.message === 'refusal') {
      return badRequest('No puedo ayudar con esta búsqueda. Prueba a formularla de otra manera.', 422);
    }
    const message =
      err instanceof Anthropic.RateLimitError
        ? 'Hay muchas consultas ahora mismo. Inténtalo en un momento.'
        : err instanceof Anthropic.AuthenticationError
          ? 'Falta configurar la clave de la IA en el servidor.'
          : 'No se pudo hacer la búsqueda. Inténtalo de nuevo.';
    return badRequest(message, 502);
  } finally {
    enviarTrazas();
  }
}
