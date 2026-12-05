// Corrige las citas bíblicas de una respuesta de la IA antes de guardarla y de que la persona la vea terminada
// (src/lib/corregirCitas.ts). Aquí está lo que solo tiene el servidor: la RV1909 entera para buscar una frase en toda
// la Biblia y la IA para reescribir lo que no se arregla con el texto.
import Anthropic from '@anthropic-ai/sdk';

import { Biblia, RV1909 } from './_investigar';
import { conClaude } from './_quilate';
import { buscarEnBiblia, corregirCitas, type Problema, type Reemplazo } from '../src/lib/corregirCitas';
import { buscarCitas, comparar } from '../src/lib/verificarCitas';
import type { Source } from '../src/lib/estudio';
import { aplicarCambios, fragmentosEnIngles } from '../src/lib/textoIngles';

const MODEL = process.env.CORREGIR_MODEL ?? 'claude-sonnet-5-5';
/** Lo que puede tardar todo: si se pasa, la respuesta queda como la escribió la IA (y la app avisa de lo que falle). */
const ESPERA_MS = Number(process.env.CORREGIR_ESPERA_MS ?? 25_000);

let client: Anthropic | null = null;

const SYSTEM = `Revisas las citas bíblicas de una respuesta de una app de estudio bíblico en español. Te paso la respuesta y las citas que no cuadran con el texto de la Biblia (Reina-Valera 1909), con lo que dice de verdad cada pasaje.
Para cada una, decide el cambio mínimo:
- Si sabes con certeza en qué versículo están esas palabras, cambia la referencia y copia las palabras como están en la Reina-Valera 1909.
- Si las palabras sí son de ese pasaje pero estaban mal copiadas, cópialas bien de lo que te paso.
- Si no son palabras de la Biblia, quita las comillas y la referencia y di la idea con otras palabras, sin presentarla como un versículo.
Nunca inventes un versículo ni una referencia. No cambies nada más de la respuesta.
Responde solo con JSON: una lista de objetos {"de": "fragmento exacto de la respuesta, copiado tal cual, de una frase como mucho", "a": "cómo queda"}.`;

async function reparar(texto: string, problemas: Problema[]): Promise<Reemplazo[]> {
  if (!process.env.ANTHROPIC_API_KEY) return [];
  const ia = (client ??= new Anthropic());
  const lista = problemas
    .map((p, i) =>
      [
        `${i + 1}. Cita: ${p.cita}`,
        p.frase && `   Palabras citadas: «${p.frase}»`,
        `   Problema: ${p.motivo}`,
        p.texto && `   Lo que dice ${p.cita} en la RV1909: «${p.texto}»`,
      ]
        .filter(Boolean)
        .join('\n'),
    )
    .join('\n');
  const pedido = `Respuesta:\n<<<\n${texto}\n>>>\n\nCitas que no cuadran:\n${lista}`;
  const res = await conClaude('Corregir citas', { fn: 'corregir', model: MODEL, input: pedido }, () =>
    ia.messages.create({
      model: MODEL,
      max_tokens: 2000,
      system: SYSTEM,
      messages: [{ role: 'user', content: pedido }],
    }),
  );
  const salida = res.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  const json = salida.slice(salida.indexOf('['), salida.lastIndexOf(']') + 1);
  const pedidos = JSON.parse(json) as unknown;
  if (!Array.isArray(pedidos)) return [];
  return pedidos.filter((p): p is Reemplazo => typeof p?.de === 'string' && typeof p?.a === 'string');
}

const SYSTEM_INGLES = `Revisas una respuesta en español de una app de estudio bíblico. La IA que la escribió leyó comentarios y obras en inglés y dejó algunas frases en inglés tal cual. Te paso la respuesta y esas frases.
Para cada una, di la idea en un español natural, con tus palabras, de modo que la oración entera se lea (o se escuche) bien en español: ajusta lo justo de alrededor si hace falta (por ejemplo «explican que Each time…» → «explican que cada vez…»). Si es un guion con «ANA:» o «TOMÁS:», que suene hablado.
No cambies nada más, no añadas ideas y deja tal cual las marcas ⟦n⟧ y los nombres propios.
Responde solo con JSON: una lista de objetos {"de": "fragmento exacto de la respuesta, copiado tal cual, de una frase como mucho", "a": "cómo queda"}.`;

async function traducir(texto: string, frases: string[]): Promise<Reemplazo[]> {
  if (!process.env.ANTHROPIC_API_KEY) return [];
  const ia = (client ??= new Anthropic());
  const pedido = `Respuesta:\n<<<\n${texto}\n>>>\n\nFrases en inglés:\n${frases.map((f, i) => `${i + 1}. ${f}`).join('\n')}`;
  const res = await conClaude('Traducir frases en inglés', { fn: 'corregir', model: MODEL, input: pedido }, () =>
    ia.messages.create({
      model: MODEL,
      max_tokens: 3000,
      system: SYSTEM_INGLES,
      messages: [{ role: 'user', content: pedido }],
    }),
  );
  const salida = res.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  const pedidos = JSON.parse(salida.slice(salida.indexOf('['), salida.lastIndexOf(']') + 1)) as unknown;
  if (!Array.isArray(pedidos)) return [];
  return pedidos.filter((p): p is Reemplazo => typeof p?.de === 'string' && typeof p?.a === 'string');
}

const SYSTEM_RV = (abbr: string) => `Revisas una respuesta de una app de estudio bíblico. La persona lee la Biblia en la ${abbr}, que tiene derechos de autor, pero en la respuesta quedaron palabras de la Reina-Valera 1909 entre comillas, que la persona no lee y que suenan antiguas («Jehová», «vosotros», «elegisteis»). Te paso la respuesta y esas citas.
Para cada una, quita las palabras de la RV1909: di la idea con tus palabras, sin comillas, dejando la referencia. Si el versículo es clave, puedes además poner al final del párrafo, en una línea aparte, su marca ⟪Libro c:v⟫ (la app la cambia por el versículo en la ${abbr}), como mucho cuatro marcas en toda la respuesta contando las que ya hay.
No cambies nada más, no añadas ideas y deja tal cual las marcas ⟦n⟧ y ⟪…⟫ que ya están.
Responde solo con JSON: una lista de objetos {"de": "fragmento exacto de la respuesta, copiado tal cual, de un párrafo como mucho", "a": "cómo queda"}.`;

/**
 * En una respuesta con marcas ⟪⟫ para una versión con derechos, las palabras de la RV1909 entre comillas se cambian
 * por la idea con otras palabras: la persona lee otra versión y la RV1909 le suena a otra Biblia.
 */
async function sinPalabrasRV(texto: string, abbr: string, rv: Biblia): Promise<string> {
  const citas = buscarCitas(texto, rv.books).filter((c) => c.frase && (c.en ?? []).some((d) => d.comillas));
  const enRV: { cita: string; frase: string }[] = [];
  for (const c of citas) {
    const p = c.pasaje;
    const vs = await rv.chapter(p.book, p.chapter).catch(() => []);
    const dice = vs.filter(([n]) => n >= p.verse && n <= p.verseEnd).map(([, t]) => t).join(' ');
    if (dice && comparar(c.frase!, dice) !== 'distinta') enRV.push({ cita: c.texto, frase: c.frase! });
  }
  if (!enRV.length || !process.env.ANTHROPIC_API_KEY) return texto;
  const ia = (client ??= new Anthropic());
  const pedido = `Respuesta:\n<<<\n${texto}\n>>>\n\nCitas con palabras de la RV1909:\n${enRV.map((c, i) => `${i + 1}. ${c.cita}: «${c.frase}»`).join('\n')}`;
  const res = await conClaude('Quitar palabras de la RV1909', { fn: 'corregir', model: MODEL, input: pedido }, () =>
    ia.messages.create({ model: MODEL, max_tokens: 3000, system: SYSTEM_RV(abbr), messages: [{ role: 'user', content: pedido }] }),
  );
  const salida = res.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  const pedidos = JSON.parse(salida.slice(salida.indexOf('['), salida.lastIndexOf(']') + 1)) as unknown;
  if (!Array.isArray(pedidos)) return texto;
  const nuevo = aplicarCambios(texto, pedidos.filter((x): x is Reemplazo => typeof x?.de === 'string' && typeof x?.a === 'string'));
  if (nuevo !== texto) console.log('estudiar: palabras de la RV1909 quitadas', enRV.map((c) => c.cita));
  return nuevo;
}

/**
 * La respuesta sin frases en inglés: las que la IA copió de un comentario se dicen en español (src/lib/textoIngles.ts).
 * Sin frases en inglés, o si la IA falla o tarda, queda igual.
 */
export async function sinIngles(texto: string): Promise<string> {
  const frases = fragmentosEnIngles(texto);
  if (!frases.length) return texto;
  const trabajo = traducir(texto, frases).then((cambios) => {
    const nuevo = aplicarCambios(texto, cambios);
    if (nuevo !== texto) console.log('estudiar: frases en inglés traducidas', frases.map((f) => f.slice(0, 60)));
    return nuevo;
  });
  const tarde = new Promise<string>((r) => setTimeout(() => r(texto), ESPERA_MS));
  return Promise.race([trabajo, tarde]).catch((err) => {
    console.error('estudiar: traducir frases en inglés', err);
    return texto;
  });
}

/**
 * La respuesta con sus citas corregidas, o la misma si estaban bien o si la revisión no termina a tiempo.
 * «lector» es la Biblia de la petición (la versión con la que trabajó la IA).
 */
export async function corregirRespuesta(
  request: Request,
  texto: string,
  fuentes: Source[],
  lector: Biblia,
  /** La respuesta usa marcas ⟪⟫ (con una versión con derechos no debe llevar palabras de la RV1909). */
  marcas = false,
): Promise<string> {
  const rv = lector.version.id === 'rv1909' ? lector : new Biblia(request, RV1909, lector.books);
  const trabajo = corregirCitas(texto, {
    books: lector.books,
    sources: fuentes,
    versiones: [...new Set([lector.version.id, 'rv1909'])],
    leer: (book, chapter, version) => (version === lector.version.id ? lector : rv).chapter(book, chapter),
    buscar: (frase) => buscarEnBiblia(frase, lector.books, (b, c) => rv.chapter(b, c)),
    reparar,
  }).then(({ texto: nuevo, cambios }) => {
    if (cambios.length) console.log('estudiar: citas corregidas', cambios);
    return nuevo;
  });
  const tarde = new Promise<string>((r) => setTimeout(() => r(texto), ESPERA_MS));
  const citas = await Promise.race([trabajo, tarde]).catch((err) => {
    console.error('estudiar: corregir citas', err);
    return texto;
  });
  // Con una versión con derechos, la corrección deja las citas como en la RV1909: esas palabras se quitan.
  const licensed = lector.version.licensed;
  const sinRV =
    marcas && licensed
      ? await Promise.race([
          sinPalabrasRV(citas, licensed.abbr, rv),
          new Promise<string>((r) => setTimeout(() => r(citas), ESPERA_MS)),
        ]).catch((err) => {
          console.error('estudiar: quitar palabras de la RV1909', err);
          return citas;
        })
      : citas;
  // Después, lo que quedó en inglés (en el pódcast, la voz lo leía tal cual).
  return sinIngles(sinRV);
}
