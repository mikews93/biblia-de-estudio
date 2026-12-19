// Moderación en el servidor (src/lib/moderar.ts): corre antes de guardar lo que otros van a leer. Lo que no pasa se
// cuenta en `moderacion` (sin quién lo escribió, 30 días) para ir ajustando las listas desde /cuidar.
//
// El guion bajo hace que Vercel no la publique como función.

import type postgres from 'postgres';

import { type Moderacion, moderar } from '../src/lib/moderar';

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
  const m = moderar(texto, opciones);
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
