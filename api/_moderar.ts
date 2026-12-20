// Moderación en el servidor, en dos capas, antes de guardar lo que otros van a leer:
// 1. La lista propia (src/lib/moderar.ts): gratis e instantánea. Lo que ella para no llega a la IA.
// 2. Claude Haiku con las instrucciones de src/lib/moderarIa.ts: entiende el contexto (una cita bíblica no es un insulto,
//    una persona en peligro no siempre usa las palabras de la lista). Ganó la prueba de pipeline/moderacion (54/60,
//    contra 41/60 de la moderación de OpenAI, que bloqueaba «David mató a Goliat»). Cuesta unos 0,06 USD por 1.000 textos.
//    Si la IA tarda o falla, vale lo que dijo la lista: moderar nunca impide escribir.
// Lo que no pasa se cuenta en `moderacion` (sin quién lo escribió, 30 días) para ir ajustando desde /cuidar.
//
// El guion bajo hace que Vercel no la publique como función.

import Anthropic from '@anthropic-ai/sdk';
import type postgres from 'postgres';

import { type Moderacion, moderar } from '../src/lib/moderar';
import { INSTRUCCIONES_MODERAR, leerVeredicto } from '../src/lib/moderarIa';

type Sql = ReturnType<typeof postgres>;

export const MODERACION_SCHEMA = `
create table if not exists moderacion (
  id bigserial primary key,
  donde text not null,
  tipo text not null,
  muestra text,
  creado timestamptz not null default now()
);
create index if not exists moderacion_creado on moderacion (creado desc);
`;

export type Donde = 'muro' | 'reto' | 'comentario' | 'reaccion' | 'publicacion' | 'historia' | 'charla' | 'peticion' | 'animo';

const MODELO = process.env.MODERAR_MODELO ?? 'claude-haiku-5-5';
const MENSAJE_IA = 'Esto no va con el cuidado de la comunidad. ¿Lo dices de otra manera?';
/** Lo que espera quien escribe: si la IA no contesta en este tiempo, vale la lista. */
const ESPERA_MS = 4000;

let cliente: Anthropic | null | undefined;
const ia = () => (cliente === undefined ? (cliente = process.env.ANTHROPIC_API_KEY ? new Anthropic({ maxRetries: 0, timeout: ESPERA_MS }) : null) : cliente);

/** La segunda capa. Devuelve null si no hay IA o si falló (entonces vale la lista). */
async function juicioIa(texto: string, contacto: boolean): Promise<Moderacion | null> {
  const c = ia();
  if (!c) return null;
  try {
    const r = await c.messages.create({
      model: MODELO,
      max_tokens: 60,
      // Haiku 5.5 piensa por defecto y el pensamiento se come los 60 tokens: con él, la mitad de las respuestas salían vacías.
      thinking: { type: 'disabled' },
      system: contacto ? INSTRUCCIONES_MODERAR : `${INSTRUCCIONES_MODERAR}\n\nAquí escriben amigos que ya se conocen: los datos de contacto sí se permiten.`,
      messages: [{ role: 'user', content: texto }],
    });
    const v = leerVeredicto(r.content.map((b) => (b.type === 'text' ? b.text : '')).join(''));
    if (v.tipo === 'no') return { tipo: 'no', motivo: 'ia', mensaje: MENSAJE_IA };
    return { tipo: v.tipo };
  } catch {
    return null;
  }
}

/** Une las dos capas: lo que la lista ya ve como riesgo o áspero no se pierde aunque la IA lo deje pasar. */
export function unir(lista: Moderacion, juicio: Moderacion | null): Moderacion {
  if (lista.tipo === 'no' || !juicio) return lista;
  if (juicio.tipo === 'ok' && (lista.tipo === 'riesgo' || lista.tipo === 'pausa')) return lista;
  return juicio;
}

/**
 * Revisa un texto antes de guardarlo. Si no puede ir, lanza el error con el mensaje para quien escribe; si no, devuelve
 * qué dijo la revisión (un muro guarda lo de 'riesgo' solo para quien lo escribió).
 */
export async function revisarTexto(
  sql: Sql,
  texto: string,
  donde: Donde,
  fail: (message: string) => Error,
  opciones: { contacto?: boolean } = {},
): Promise<Moderacion> {
  const lista = moderar(texto, opciones);
  const m = lista.tipo === 'no' ? lista : unir(lista, await juicioIa(texto, opciones.contacto ?? true));
  if (m.tipo === 'no' || m.tipo === 'riesgo') {
    const tipo = m.tipo === 'no' ? m.motivo : 'riesgo';
    // Lo de riesgo no se guarda: solo se cuenta.
    const muestra = m.tipo === 'no' ? texto.slice(0, 200) : null;
    try {
      await sql`delete from moderacion where creado < now() - interval '30 days'`;
      await sql`insert into moderacion (donde, tipo, muestra) values (${donde}, ${tipo}, ${muestra})`;
    } catch {
      // Contarlo nunca impide responder.
    }
  }
  if (m.tipo === 'no') throw fail(m.mensaje);
  return m;
}
