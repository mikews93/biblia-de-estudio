// Escuchar solo un tramo de versículos del capítulo (el pasaje del devocional) con los tiempos de la grabación.

/** Dónde empieza y dónde se para un tramo de versículos, con los tiempos de cada versículo ([versículo, segundo]). */
export function limitesTramo(timestamps: [number, number][], desde: number, hasta: number) {
  const inicio = timestamps.find(([v]) => v >= desde);
  if (!inicio || inicio[0] > hasta) return null;
  const despues = timestamps.find(([v]) => v > hasta);
  return { inicio: inicio[1], fin: despues ? despues[1] : null };
}
