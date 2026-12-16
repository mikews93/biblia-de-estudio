/** Cuántas filas de «Sigue donde ibas» se ven sin abrir «Ver más». */
export const FILAS_VISIBLES = 4;

/**
 * Qué filas se ven: todas si caben (o sobra una sola, porque esconder una no ahorra nada), si no las primeras y el
 * resto detrás de «Ver N más».
 */
export function filasVisibles(total: number, abierta: boolean, max = FILAS_VISIBLES) {
  if (abierta || total <= max + 1) return { visibles: total, escondidas: 0 };
  return { visibles: max, escondidas: total - max };
}
