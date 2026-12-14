// Evaluaciones desde Quilate (ADR 0010 de Quilate): Quilate le pide a Zarza que corra cada caso de un conjunto con sus
// propias llaves y herramientas, y califica lo que vuelve. Vive dentro de api/estudiar.ts (Vercel Hobby tiene un máximo
// de 12 funciones): GET /api/estudiar?evaluar dice qué variantes sabe correr y POST con {quilate: 1, case, params} corre
// un caso como la pregunta del buscador. Las dos piden «Authorization: Bearer <QUILATE_EVAL_SECRET>».
//
// Las variantes apagan herramientas por pedido (por ejemplo «biblioteca», para comparar las respuestas sin y con ella).
// Viven en un AsyncLocalStorage: solo afectan a esa respuesta, nunca a las de la gente.
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash, timingSafeEqual } from 'node:crypto';

/** Lo que hizo la IA en una respuesta de evaluación, y lo que tiene apagado. */
type Herramienta = { name: string; args: Record<string, unknown>; result?: string };
type Evaluacion = { apagadas: ReadonlySet<string>; herramientas: Herramienta[]; citas: Map<number, string[]>; traceId?: string };
const actual = new AsyncLocalStorage<Evaluacion>();

/** El secreto que comparte con Quilate. Sin él, las evaluaciones están apagadas. */
export const secretoEvaluar = () => process.env.QUILATE_EVAL_SECRET?.trim() || null;

/** Compara en tiempo constante: el secreto no se adivina por cuánto tarda la respuesta. */
export function autorizadoEvaluar(request: Request): 'si' | 'no' | 'apagado' {
  const secreto = secretoEvaluar();
  if (!secreto) return 'apagado';
  const dado = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const a = createHash('sha256').update(dado).digest();
  const b = createHash('sha256').update(secreto).digest();
  return dado && timingSafeEqual(a, b) ? 'si' : 'no';
}

/** Corre `trabajo` como una respuesta de evaluación: con esas herramientas apagadas y anotando las que use. */
export function enEvaluacion<T>(apagadas: Iterable<string>, trabajo: (e: Evaluacion) => Promise<T>): Promise<T> {
  const e: Evaluacion = { apagadas: new Set(apagadas), herramientas: [], citas: new Map() };
  return actual.run(e, () => trabajo(e));
}

/** ¿Esta respuesta tiene apagada esa herramienta? Fuera de una evaluación, nunca. */
export const herramientaApagada = (nombre: string) => actual.getStore()?.apagadas.has(nombre) ?? false;

/** Quita de la lista las herramientas apagadas en esta respuesta. */
export const sinApagadas = <T extends { name: string }>(tools: T[]): T[] => {
  const e = actual.getStore();
  return e && e.apagadas.size ? tools.filter((t) => !e.apagadas.has(t.name)) : tools;
};

/** Anota una herramienta que pidió la IA, en orden; devuelve la nota para añadirle lo que devolvió. Fuera de una evaluación, nada. */
export function anotarHerramienta(name: string, args: Record<string, unknown>): Herramienta | null {
  const e = actual.getStore();
  if (!e) return null;
  const nota: Herramienta = { name, args };
  e.herramientas.push(nota);
  return nota;
}

/**
 * Lo más que se manda a Quilate del principio de lo que devolvió una herramienta. Corto a propósito: lo que la respuesta
 * citó de ese resultado se añade aparte (herramientasParaElJuez), y cada carácter de más lo paga el juez.
 */
export const MAX_RESULTADO_QUILATE = 1500;

/** Lo más que se manda de lo citado de una misma fuente. */
export const MAX_CITA_QUILATE = 1200;

/** Anota el fragmento exacto que citó la respuesta de la fuente ⟦n⟧, sin repetirlo. Fuera de una evaluación, nada. */
export function anotarCita(n: number, texto: string | null | undefined) {
  const e = actual.getStore();
  const limpio = texto?.replace(/\s+/g, ' ').trim();
  if (!e || !limpio) return;
  const citas = e.citas.get(n) ?? [];
  if (!citas.includes(limpio)) citas.push(limpio);
  e.citas.set(n, citas);
}

/**
 * Lo que leyó la IA de una herramienta, en texto para el juez de Quilate: cada resultado de búsqueda con su fuente entre
 * «», como la cita que ve la persona.
 */
export function resultadoParaQuilate(content: unknown): string {
  const partes: string[] = [];
  const texto = (b: unknown) => (b && typeof b === 'object' && (b as { type?: unknown }).type === 'text' ? String((b as { text?: unknown }).text ?? '') : '');
  if (typeof content === 'string') partes.push(content);
  else if (Array.isArray(content)) {
    for (const b of content as { type?: string; title?: string; content?: unknown[] }[]) {
      if (b?.type === 'search_result') partes.push(`«${b.title ?? ''}»\n${(b.content ?? []).map(texto).join('\n')}`);
      else if (texto(b).trim()) partes.push(texto(b));
    }
  }
  return partes.join('\n\n');
}

const plano = (t: string) => t.replace(/\s+/g, ' ').trim();

/**
 * Lo que va a Quilate de cada herramienta: el principio de su resultado y, al final, lo que la respuesta citó de él y quedó
 * fuera de ese corte. Va en el resultado, no en la respuesta, porque el juez usa los resultados como evidencia de las
 * citas (corrida 7: puesto bajo cada fuente, lo tomó como parte de la respuesta). Lo citado que no está en ningún resultado
 * no se añade: no hay de dónde comprobarlo.
 */
export function herramientasParaElJuez(
  herramientas: readonly Herramienta[],
  fuentes: readonly { n: number; label: string }[],
  citas: ReadonlyMap<number, readonly string[]>,
): Herramienta[] {
  const nombre = new Map(fuentes.map((f) => [f.n, f.label]));
  return herramientas.map((h) => {
    if (h.result === undefined) return h;
    const completo = plano(h.result);
    const corte = h.result.slice(0, MAX_RESULTADO_QUILATE);
    const dentro = plano(corte);
    const extra: string[] = [];
    for (const [n, textos] of citas) {
      let resto = MAX_CITA_QUILATE;
      for (const t of textos) {
        if (resto <= 0 || !completo.includes(t) || dentro.includes(t)) continue;
        const corto = t.length > resto ? `${t.slice(0, resto)}…` : t;
        resto -= corto.length;
        extra.push(`⟦${n}⟧ ${nombre.get(n) ?? ''}: «${corto}»`);
      }
    }
    return { ...h, result: extra.length ? `${corte}\n…\nLo que citó la respuesta de aquí:\n${extra.join('\n')}` : corte };
  });
}

/** La respuesta como la ve la persona: el texto y debajo sus fuentes numeradas, para que el juez sepa qué es cada ⟦n⟧. */
export function conFuentes(texto: string, fuentes: readonly { n: number; label: string; ref?: string }[]): string {
  if (!fuentes.length) return texto;
  return `${texto}\n\nFuentes:\n${fuentes.map((f) => `⟦${f.n}⟧ ${f.label}${f.ref ? ` · ${f.ref}` : ''}`).join('\n')}`;
}

/** Anota la traza de Quilate de esta respuesta, para que Quilate enlace el caso con ella. */
export function anotarTraza(traceId: string) {
  const e = actual.getStore();
  if (e && !e.traceId) e.traceId = traceId;
}

/** Nombres legibles de las herramientas, para la pantalla de Quilate. Las que no estén aquí salen con su nombre. */
const NOMBRES: Record<string, string> = {
  leer_pasaje: 'Leer pasajes',
  buscar_en_la_biblia: 'Buscar en la Biblia',
  referencias_cruzadas: 'Referencias cruzadas',
  comentarios: 'Comentarios',
  texto_original: 'Texto original',
  concordancia: 'Concordancia',
  teologia: 'Teologías sistemáticas',
  diccionario: 'Diccionario',
  personajes_y_lugares: 'Personajes y lugares',
  temas_biblicos: 'Temas bíblicos',
  biblioteca: 'Buscar en la biblioteca',
};

/** Lo que Quilate muestra al correr: una variante por herramienta (encendida por defecto) y el nivel de la respuesta. */
export function descriptorEvaluar(herramientas: readonly string[]) {
  return {
    app: 'Zarza',
    params: [
      ...herramientas.map((name) => ({
        key: name,
        label: NOMBRES[name] ?? name,
        type: 'boolean' as const,
        default: true,
        help: `Apágala para comparar las respuestas sin «${NOMBRES[name] ?? name}».`,
      })),
      { key: 'nivel', label: 'Nivel de la respuesta', type: 'text' as const, default: 'sencillo', help: '«sencillo» o «fondo», como en el buscador.' },
    ],
  };
}

/** Las herramientas que el pedido apaga (las que vienen en false) y el nivel, o el error. */
export function variantesEvaluar(params: Record<string, unknown>, herramientas: readonly string[]): { apagadas: string[]; nivel: 'sencillo' | 'fondo' } | string {
  const apagadas: string[] = [];
  for (const [k, v] of Object.entries(params)) {
    if (k === 'nivel') continue;
    if (!herramientas.includes(k)) return `Zarza no tiene la variante «${k}»`;
    if (typeof v !== 'boolean') return `«${k}» es sí o no`;
    if (!v) apagadas.push(k);
  }
  const nivel = params.nivel ?? 'sencillo';
  if (nivel !== 'sencillo' && nivel !== 'fondo') return '«nivel» es «sencillo» o «fondo»';
  return { apagadas, nivel };
}

/** El caso tal como lo manda Quilate. Solo corre lo que es una pregunta (uno o varios mensajes de la persona). */
export type CasoEvaluar = { id: string; turns: { role: 'user' | 'assistant'; content: string }[] };
export type PedidoEvaluar = { caso: CasoEvaluar; params: Record<string, unknown>; corrida: string | null };

export function leerPedidoEvaluar(body: unknown): PedidoEvaluar | string {
  const b = body as { quilate?: unknown; run?: { id?: unknown }; case?: { id?: unknown; form?: unknown; turns?: unknown }; params?: unknown } | null;
  if (!b || b.quilate !== 1 || !b.case || typeof b.case.id !== 'string') return 'Pedido de Quilate no válido';
  if (b.case.form === 'simulated' || b.case.form === 'replayed') return 'Zarza solo corre casos de un turno o conversaciones con guion';
  const turns = b.case.turns;
  if (!Array.isArray(turns) || !turns.length || turns.length > 20) return 'El caso necesita sus mensajes';
  for (const t of turns as { role?: unknown; content?: unknown }[]) {
    if ((t.role !== 'user' && t.role !== 'assistant') || typeof t.content !== 'string' || !t.content.trim()) return 'Cada mensaje es de la persona o de la IA y lleva su texto';
    if (t.content.length > 4000) return 'Cada mensaje tiene como mucho 4000 caracteres';
  }
  if (turns[0].role !== 'user' || turns.at(-1).role !== 'user') return 'El caso empieza y termina con un mensaje de la persona';
  const params = b.params && typeof b.params === 'object' && !Array.isArray(b.params) ? (b.params as Record<string, unknown>) : {};
  const corrida = typeof b.run?.id === 'string' && b.run.id.length <= 100 ? b.run.id : null;
  return { caso: { id: b.case.id, turns: turns as CasoEvaluar['turns'] }, params, corrida };
}

/** Lee la respuesta NDJSON de streamAnswer: el texto final (con la corrección si la hubo) o el error. */
export async function leerRespuesta(res: Response): Promise<{ texto: string; error: string | null; fuentes: { n: number; label: string; ref?: string }[] }> {
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    return { texto: '', error: body?.error ?? `La respuesta falló (${res.status})`, fuentes: [] };
  }
  let texto = '';
  let error: string | null = null;
  const fuentes: { n: number; label: string; ref?: string }[] = [];
  for (const linea of (await res.text()).split('\n')) {
    if (!linea.trim()) continue;
    const e = JSON.parse(linea) as { type: string; text?: string; message?: string; n?: number; label?: string; ref?: string };
    if (e.type === 'source' && typeof e.n === 'number') fuentes.push({ n: e.n, label: e.label ?? '', ...(e.ref && { ref: e.ref }) });
    else if (e.type === 'text') texto += e.text ?? '';
    else if (e.type === 'correccion') texto = e.text ?? texto;
    else if (e.type === 'error') error = e.message ?? 'Error de la IA';
  }
  return { texto: texto.trim(), error, fuentes };
}
