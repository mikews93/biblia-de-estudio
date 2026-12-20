// Moderación en el servidor (src/lib/moderar.ts): corre antes de guardar lo que otros van a leer. Lo que no pasa se
// cuenta en `moderacion` (sin quién lo escribió, 30 días) para ir ajustando las listas desde /cuidar.
//
// El guion bajo hace que Vercel no la publique como función.

import Anthropic from '@anthropic-ai/sdk';
import type postgres from 'postgres';

import { type Moderacion, moderar } from '../src/lib/moderar';
import {
  CONTACTO_PERMITIDO,
  combinarVeredicto,
  INSTRUCCIONES_MODERAR,
  leerVeredicto,
  MENSAJE_NO_IA,
  type VeredictoIa,
} from '../src/lib/moderarIa';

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

// Segunda capa: Claude Haiku 5.5 juzga lo que la lista deja pasar (prueba de 60 casos, 2026-12-20: 54/60 sin bloqueos
// falsos; ~0,06 USD por mil textos). Sin «pensar»: si piensa, se gasta los pocos tokens de salida y responde vacío.
const MODELO_MODERAR = 'claude-haiku-5-5';
let cliente: Anthropic | null = null;

/** Lo que dice la IA, o null si no hay clave, tarda o falla (entonces manda la lista: nunca impide escribir). */
async function juzgarConIa(texto: string, contacto: boolean): Promise<VeredictoIa | null> {
  if (!process.env.ANTHROPIC_API_KEY || process.env.MODERAR_IA === '0') return null;
  try {
    cliente ??= new Anthropic({ timeout: 5000, maxRetries: 0 });
    const r = await cliente.messages.create({
      model: MODELO_MODERAR,
      max_tokens: 80,
      thinking: { type: 'disabled' },
      system: contacto ? INSTRUCCIONES_MODERAR : INSTRUCCIONES_MODERAR + CONTACTO_PERMITIDO,
      messages: [{ role: 'user', content: texto.slice(0, 2000) }],
    });
    const salida = r.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
    if (!salida.trim()) return null;
    return leerVeredicto(salida);
  } catch {
    return null;
  }
}

export type Donde = 'muro' | 'reto' | 'comentario' | 'reaccion' | 'publicacion' | 'historia' | 'charla' | 'peticion' | 'animo';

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
  let m = moderar(texto, opciones);
  if (m.tipo === 'ok' || m.tipo === 'pausa') {
    const tipo = combinarVeredicto(m.tipo, await juzgarConIa(texto, opciones.contacto !== false));
    m = tipo === 'no' ? { tipo: 'no', motivo: 'ia', mensaje: MENSAJE_NO_IA } : { tipo };
  }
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
