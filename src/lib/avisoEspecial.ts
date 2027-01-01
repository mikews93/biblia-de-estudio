// Avisos de un solo envío para fechas especiales (Mike, 2027-01-01: «podemos … mandar notificaciones de fin de año?»).
// Salen en la misma ronda del recordatorio diario (api/notificaciones.ts), una vez por dispositivo, a todos los que
// aceptan el recordatorio de lectura: en su fecha local, desde su hora de siempre (nunca antes de las 8:00 ni después de las 21:00), fuera de su
// horario de silencio y antes de la noche. Si ese día el recordatorio y el saludo coinciden, el saludo ocupa su lugar
// (un aviso en vez de dos). Quién ya lo recibió queda en la tabla avisos_especiales. Puro, para probarlo sin base.

import { ANIO_NUEVO } from './anioNuevo';
import type { Aviso } from './avisosTexto';
import { enSilencio } from './avisosTexto';

export type AvisoEspecial = {
  /** Lo que se guarda en avisos_especiales: cambia cada año para que el del siguiente vuelva a salir. */
  clave: string;
  /** El aviso de cada fecha local (AAAA-MM-DD) en que sale. */
  dias: Record<string, Aviso>;
};

/** Nunca antes de esta hora local, aunque su recordatorio sea más temprano. */
export const DESDE = 8 * 60;
/** Ni después de esta: un saludo de noche despierta a la gente. */
export const HASTA = 21 * 60;

const CITA = `«${ANIO_NUEVO.versiculo.split(':')[0]}» (${ANIO_NUEVO.cita}).`;
const URL_PLAN = `/planes/${ANIO_NUEVO.plan}`;

export const ESPECIALES: AvisoEspecial[] = [
  {
    clave: 'anio-nuevo-2027',
    dias: {
      '2027-01-01': {
        title: '¡Feliz año nuevo!',
        body: `${CITA} Hoy empieza «La Biblia en un año, juntos». Empecemos 2027 con la Palabra.`,
        url: URL_PLAN,
        tag: 'anio-nuevo',
      },
      '2027-01-02': {
        title: '¡Feliz 2027!',
        body: `${CITA} «La Biblia en un año, juntos» empezó ayer y aún estás a tiempo de sumarte.`,
        url: URL_PLAN,
        tag: 'anio-nuevo',
      },
    },
  },
];

type Fila = { lectura: boolean; hora: number; silencio_desde: number | null; silencio_hasta: number | null };

/**
 * El aviso especial que le toca ahora a esta suscripción, o null. `recibidos`: las claves que ya le llegaron.
 * `lista` se puede cambiar en las pruebas.
 */
export function especialToca(
  s: Fila,
  local: { fecha: string; minutos: number },
  recibidos: ReadonlySet<string>,
  lista: AvisoEspecial[] = ESPECIALES,
): { clave: string; aviso: Aviso } | null {
  if (!s.lectura) return null;
  // Quien tiene su recordatorio de noche lo recibe en la última hora permitida.
  const desde = Math.min(Math.max(s.hora, DESDE), HASTA - 60);
  if (local.minutos < desde || local.minutos >= HASTA) return null;
  if (enSilencio(local.minutos, s.silencio_desde, s.silencio_hasta)) return null;
  for (const e of lista) {
    const aviso = e.dias[local.fecha];
    if (aviso && !recibidos.has(e.clave)) return { clave: e.clave, aviso };
  }
  return null;
}
