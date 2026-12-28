// Qué trozo de la grabación hebrea o griega del capítulo suena al escuchar una palabra (ver src/lib/pronunciar.ts).

/** Lo que guarda la acción de audio original junto a cada capítulo (solo lo que hace falta aquí). */
export type TiemposOriginal = {
  idioma: 'hebreo' | 'griego';
  src: string;
  lector: string;
  credito: string;
  timestamps: [number, number][];
  palabras: Record<string, ([number, number] | null)[]>;
};

/** Un trozo de la grabación: de dónde a dónde sonar. */
export type Tramo = { src: string; desde: number; hasta: number; lector: string; credito: string; idioma: 'hebreo' | 'griego' };

/**
 * Margen alrededor de la palabra. La alineación es automática y a veces corta la primera o la última sílaba, sobre
 * todo en palabras muy cortas; un poco antes y un poco después la deja entera sin meter mucho de las vecinas.
 */
export const MARGEN = { antes: 0.12, despues: 0.18 };
/** Lo mínimo que dura un tramo: una palabra de 0,1 s no se alcanza a oír. */
export const MINIMO = 0.55;

/** El trozo de la grabación donde se lee una palabra del interlineal, o null si esa palabra no se lee. */
export function tramoPalabra(t: TiemposOriginal, verse: number, index: number): Tramo | null {
  const w = t.palabras[String(verse)]?.[index];
  if (!w) return null;
  let desde = Math.max(0, w[0] - MARGEN.antes);
  let hasta = w[1] + MARGEN.despues;
  if (hasta - desde < MINIMO) {
    const falta = MINIMO - (hasta - desde);
    desde = Math.max(0, desde - falta / 2);
    hasta += falta / 2;
  }
  return { src: t.src, desde: redondo(desde), hasta: redondo(hasta), lector: t.lector, credito: t.credito, idioma: t.idioma };
}

/** El versículo entero en la misma grabación: de su comienzo al del siguiente (o a lo que dure su última palabra). */
export function tramoVersiculo(t: TiemposOriginal, verse: number): Tramo | null {
  const i = t.timestamps.findIndex(([v]) => v === verse);
  if (i < 0) return null;
  const desde = t.timestamps[i][1];
  const siguiente = t.timestamps[i + 1]?.[1];
  const ultima = (t.palabras[String(verse)] ?? []).reduce((fin, w) => (w ? Math.max(fin, w[1]) : fin), desde);
  const hasta = siguiente ?? ultima + MARGEN.despues;
  if (hasta <= desde) return null;
  return { src: t.src, desde: redondo(Math.max(0, desde - 0.05)), hasta: redondo(hasta), lector: t.lector, credito: t.credito, idioma: t.idioma };
}

const redondo = (s: number) => Math.round(s * 100) / 100;
