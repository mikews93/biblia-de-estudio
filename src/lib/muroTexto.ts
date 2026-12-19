// Muros con candado (hilo «Llevar la psicología de los retos a otras funciones», Mike 2026-12-19): lo que funcionó en
// los retos llevado a otras pantallas. Primero un toque (una encuesta o un versículo marcado) que devuelve algo al
// instante; después una línea propia, y al enviarla se abre lo que escribieron los demás. Sin ranking ni «me gusta»:
// números solo desde 3 personas (MIN_COLECTIVO), nombres solo si la persona quiso, y siempre se puede seguir sin escribir.
//
// Este archivo no usa React ni la red: lo usan la app (src/lib/muro.ts, src/components/MuroCandado.tsx) y el servidor
// (api/_muros.ts).

import { colectivo, MIN_COLECTIVO } from './retoTexto';

export { colectivo, MIN_COLECTIVO };

/**
 * Dónde vive cada muro:
 * - `dev:<libro>-<cap>`: el devocional de ese pasaje (la frase que te detuvo).
 * - `cap:<libro>-<cap>`: el final del capítulo (qué te dejó y qué te llevas).
 * - `ora:respondio`: las respuestas a oración que la gente cuenta al marcar «Dios respondió».
 * - `zarza:<id>`: la encuesta de una publicación de Zarza (Zarza del día o un video).
 */
export type TipoMuro = 'dev' | 'cap' | 'ora' | 'zarza';
export const MURO = /^(dev|cap|ora|zarza):[a-z0-9._-]{1,80}$/;
export const MAX_MURO_TEXTO = 400;
export const MAX_ELECCION = 40;

export const muroDevocional = (libro: string, capitulo: number) => `dev:${libro.toLowerCase()}-${capitulo}`;
export const muroCapitulo = (libro: string, capitulo: number) => `cap:${libro.toLowerCase()}-${capitulo}`;
export const MURO_RESPONDIO = 'ora:respondio';
export const muroZarza = (id: string | number) => `zarza:${String(id).toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 80)}`;

export const tipoDe = (muro: string): TipoMuro | null => {
  const m = MURO.exec(muro);
  return m ? (m[1] as TipoMuro) : null;
};

/** Una línea del muro, como la ve quien ya escribió la suya. */
export type LineaMuro = {
  id: number;
  /** Primer nombre, o null si es sin nombre o sin cuenta («Alguien»). */
  nombre: string | null;
  texto: string;
  /** Lo que tocó antes de escribir (la opción de la encuesta o el versículo), para decir «Eligió…». */
  eleccion: string | null;
  mia: boolean;
  amigo: boolean;
  oculta: boolean;
};

export type MuroVista = {
  muro: string;
  /** Cuántos tocaron cada opción, o null si son menos de 3 en total. */
  votos: Record<string, number> | null;
  /** Cuántos tocaron algo, o null si son menos de 3. */
  total: number | null;
  /** Cuántos escribieron, o null si son menos de 3. */
  escribieron: number | null;
  yo: { eleccion: string | null; texto: string | null; anonima: boolean } | null;
  /** Lo que escribieron los demás: null mientras no haya escrito lo mío (el candado). */
  lineas: LineaMuro[] | null;
  /** Quien cuida Zarza puede ocultar líneas desde el muro mismo. */
  cuidador: boolean;
};

/** Porcentajes enteros que suman 100 (el resto va a los mayores), para las barras de la encuesta. */
export function porcentajes(votos: Record<string, number>, opciones: readonly string[]): Record<string, number> {
  const total = opciones.reduce((s, o) => s + (votos[o] ?? 0), 0);
  if (!total) return Object.fromEntries(opciones.map((o) => [o, 0]));
  const crudos = opciones.map((o) => ((votos[o] ?? 0) * 100) / total);
  const base = crudos.map(Math.floor);
  let falta = 100 - base.reduce((a, b) => a + b, 0);
  const orden = crudos.map((c, i) => [c - Math.floor(c), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of orden) {
    if (falta <= 0) break;
    base[i] += 1;
    falta -= 1;
  }
  return Object.fromEntries(opciones.map((o, i) => [o, base[i]]));
}

/** Limpia lo escrito: espacios de más, largo máximo. Vacío → ''. */
export const limpiarTexto = (v: unknown, max = MAX_MURO_TEXTO) =>
  typeof v === 'string' ? v.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max) : '';

export const limpiarEleccion = (v: unknown) =>
  typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, MAX_ELECCION) || null : null;

// --- Lo que se pregunta en cada lugar -------------------------------------------------------------------------------

/** Final del capítulo: un toque sobre qué dejó el capítulo (las mismas palabras que «¿Qué te llamó la atención?»). */
export const DEJO_CAPITULO = ['Me consoló', 'Me confrontó', 'Una promesa', 'Un llamado', 'No lo entendí'] as const;
export const preguntaCapitulo = (pasaje: string) => `¿Qué te dejó ${pasaje}?`;
export const abiertaCapitulo = (eleccion: string | null) =>
  eleccion === 'No lo entendí'
    ? '¿Qué parte te costó? Alguien que lo leyó quizá te ayude.'
    : eleccion === 'Me confrontó'
      ? '¿En qué te confrontó?'
      : eleccion === 'Una promesa'
        ? '¿Qué promesa te llevas?'
        : eleccion === 'Un llamado'
          ? '¿A qué te llama?'
          : '¿Qué te llevas para esta semana?';

/** «Dios respondió»: cómo respondió, en un toque, y una línea para contarlo. */
export const COMO_RESPONDIO = ['Sí, como pedí', 'De otra manera', 'Me dio paz', 'Aún espero, pero confío'] as const;

/** Lo que se dice cuando aún no hay nadie más (nunca «0 personas»). */
export const primeros = (tipo: TipoMuro | null) =>
  tipo === 'ora'
    ? 'Eres de los primeros en contar una respuesta. Vuelve en unos días: otras historias van a llegar.'
    : 'Eres de los primeros. Vuelve en unos días para leer lo que escribieron los demás.';

/** El candado, según el lugar. */
export const textoCandado = (tipo: TipoMuro | null) =>
  tipo === 'dev'
    ? 'Lo que otros vieron en este pasaje se abre cuando compartas lo tuyo.'
    : tipo === 'cap'
      ? 'Lo que escribieron quienes leyeron este capítulo se abre al enviar lo tuyo.'
      : tipo === 'ora'
        ? 'Las respuestas que otros contaron se abren cuando cuentes la tuya.'
        : 'Lo que dijeron los demás se abre al dejar lo tuyo.';

export const tituloMuro = (tipo: TipoMuro | null, pasaje?: string) =>
  tipo === 'dev'
    ? 'Lo que otros vieron en este pasaje'
    : tipo === 'cap'
      ? `Quienes leyeron ${pasaje ?? 'este capítulo'}`
      : tipo === 'ora'
        ? 'Otras respuestas a oración'
        : 'Lo que dijeron los demás';

/** Zarza del día y el final de los videos de Zarza: un toque que muestra cómo le llegó a los demás (desde 3). */
export const PREGUNTA_ZARZA = '¿Cómo te llega hoy?';
export const ENCUESTA_ZARZA = ['Lo necesitaba', 'Me da paz', 'Me confronta', 'Lo voy a compartir'] as const;
