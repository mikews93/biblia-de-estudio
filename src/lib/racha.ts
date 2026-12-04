import { useMemo } from 'react';

import { diasCon, diasEnPausa, pausaActual, useActividad } from './actividad';
import { useDiario } from './diario';
import { useProgress } from './progress';
import { calcularRacha, fechaLocal, horaHabitual, Racha, TipoRacha } from './rachaTexto';
import { huellasDe } from './sellos';

// La racha devocional de la persona (la cuenta está en src/lib/rachaTexto.ts). Un día cuenta si se terminó un
// devocional: lo dice el registro de actividad y, para lo de antes de él, las entradas del diario. Borrar una
// entrada del diario no quita el día de la racha.

/** Los días con devocional: los del registro de actividad y los de las entradas del diario. */
export function useDiasDevocionales() {
  const registro = useActividad();
  const diario = useDiario();
  return useMemo(() => {
    const dias = diasCon(registro, 'devocional');
    for (const e of diario) dias.add(fechaLocal(e.created));
    return [...dias].sort();
  }, [registro, diario]);
}

/** La racha de hoy. */
export function useRacha() {
  const dias = useDiasDevocionales();
  const registro = useActividad();
  const hoy = fechaLocal();
  const pausas = useMemo(() => diasEnPausa(registro), [registro]);
  return useMemo(() => ({ ...calcularRacha(dias, hoy, pausas), dias }), [dias, hoy, pausas]);
}

export type Rachas = Record<TipoRacha, Racha & { dias: string[] }> & {
  /** A qué hora (minutos) suele abrir la Biblia, o null si aún no se sabe. */
  habitual: number | null;
  /** La pausa en curso, o null. */
  pausa: { desde: string; hasta: string } | null;
};

/**
 * Las tres rachas, una dentro de otra: la devocional; la de lectura (un capítulo leído o el devocional); y la de días
 * en Zarza (abrir la app, o cualquiera de las otras). Con la hora habitual y la pausa, para los avisos.
 */
export function useRachas(): Rachas {
  const devocionales = useDiasDevocionales();
  const registro = useActividad();
  const progress = useProgress();
  const hoy = fechaLocal();
  return useMemo(() => {
    const pausas = diasEnPausa(registro);
    const lectura = [...new Set([...devocionales, ...progress.days, ...diasCon(registro, 'capitulo')])].sort();
    const visita = [...new Set([...lectura, ...diasCon(registro, 'visita')])].sort();
    const momentos = Object.values(registro)
      .filter((e) => e.tipo !== 'pausa')
      .map((e) => e.t);
    const con = (dias: string[]) => ({ ...calcularRacha(dias, hoy, pausas), dias });
    return {
      devocional: con(devocionales),
      lectura: con(lectura),
      visita: con(visita),
      habitual: horaHabitual(momentos),
      pausa: pausaActual(registro, hoy),
    };
  }, [devocionales, registro, progress.days, hoy]);
}

/**
 * Deja en «Mis sellos» las huellas de la racha: un devocional por día («devocional:2026-10-24») y cada día de la
 * mejor racha alcanzada («racha:1» … «racha:21»), así el sello de 21 días se gana al llegar a 21.
 */
export async function huellasDeRacha(dias: string[], mejor: number) {
  await huellasDe('devocional', dias);
  await huellasDe('racha', Array.from({ length: mejor }, (_, i) => String(i + 1)));
}
