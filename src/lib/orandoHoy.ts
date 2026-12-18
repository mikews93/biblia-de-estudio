import type { Oracion } from './oraciones';

const DIA = 86_400_000;

/**
 * La petición que «Sigue donde ibas» recuerda hoy (Mike, 2026-12-18: el diario de oración tenía una sola persona
 * real; lo que se ora se olvida en una pestaña). Solo las que siguen sin respuesta; cada día una distinta, en orden
 * de la más antigua, así ninguna se queda sin volver. Puro, para probarlo sin React.
 */
export function oracionDeHoy(lista: Oracion[], hoy = Date.now()): { oracion: Oracion; otras: number; dias: number } | null {
  const abiertas = lista.filter((o) => !o.respondida).sort((a, b) => a.created - b.created);
  if (!abiertas.length) return null;
  const n = Math.floor(hoy / DIA);
  const oracion = abiertas[n % abiertas.length];
  return { oracion, otras: abiertas.length - 1, dias: Math.max(0, Math.floor((hoy - oracion.created) / DIA)) };
}

/** «desde hoy», «desde ayer», «hace 5 días». */
export function desdeCuando(dias: number): string {
  if (dias < 1) return 'desde hoy';
  if (dias === 1) return 'desde ayer';
  return `hace ${dias} días`;
}
