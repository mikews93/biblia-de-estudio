// Escuchar solo un tramo de versículos del capítulo (el pasaje del devocional) con los tiempos de la grabación.

/** Dónde empieza y dónde se para un tramo de versículos, con los tiempos de cada versículo ([versículo, segundo]). */
export function limitesTramo(timestamps: [number, number][], desde: number, hasta: number) {
  const inicio = timestamps.find(([v]) => v >= desde);
  if (!inicio || inicio[0] > hasta) return null;
  const despues = timestamps.find(([v]) => v > hasta);
  return { inicio: inicio[1], fin: despues ? despues[1] : null };
}

/**
 * La lectura de la RV1909 (Samuel Montoya, LibriVox) no trae los tiempos de cada versículo: se calculan repartiendo
 * la duración según lo largo de cada versículo. Es aproximado (unos segundos), así que el tramo empieza un poco
 * antes y termina un poco después para no cortar palabras.
 */
export function estimarTiempos(duracion: number, versiculos: [number, string][]): [number, number][] {
  const total = versiculos.reduce((s, [, t]) => s + t.length, 0);
  if (!total || duracion <= 0) return [];
  let antes = 0;
  return versiculos.map(([v, t]) => {
    const inicio = (antes / total) * duracion;
    antes += t.length;
    return [v, Math.round(inicio * 10) / 10];
  });
}

/** Margen del tramo cuando los tiempos son estimados (segundos antes y después). */
export const MARGEN_ESTIMADO = { antes: 2.5, despues: 2 };
