// Sin dependencias de React Native: también lo usa la función api/estudiar.ts.

/**
 * Qué entiende la app que hace el pedido. La app instalada puede llevar días o semanas sin actualizarse (quien acaba de
 * instalarla desde Google Play abre primero el código que trae la tienda, y la actualización llega en la siguiente
 * apertura), mientras el servidor se publica varias veces al día. Antes el servidor mandaba lo último que sabía hacer y
 * una app vieja se rompía con lo que no conocía (2026-12-20: «Cannot read property 'hecho' of undefined» en el Taller,
 * por un paso de investigación «biblioteca» que la app de Play del 9 de diciembre no tenía).
 *
 * Regla: el servidor nunca manda a una app algo de una versión del protocolo que ella no dice entender. Cuando cambie lo
 * que la app sabe recibir, se sube PROTOCOLO y el servidor adapta lo que manda a las apps de antes (mira PASOS_DESDE).
 * Las apps que no mandan la cabecera son de antes del 2026-12-20: protocolo 1.
 */
export const PROTOCOLO = 3;
export const CABECERA_PROTOCOLO = 'X-Zarza-Protocolo';

/** El protocolo que dice entender quien pide; 1 si no lo dice. */
export function protocoloDe(headers: { get(nombre: string): string | null }) {
  const n = Number(headers.get(CABECERA_PROTOCOLO));
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

export type TipoPaso =
  | 'leer'
  | 'buscar'
  | 'referencias'
  | 'comentarios'
  | 'original'
  | 'concordancia'
  | 'teologia'
  | 'diccionario'
  | 'temas'
  | 'web'
  | 'personajes'
  | 'biblioteca'
  | 'edades'
  | 'numeros'
  | 'recorrido'
  | 'imagenes';

/**
 * Desde qué protocolo entiende la app cada paso de investigación, y cómo se le cuenta a una app anterior: el paso más
 * cercano que sí conoce. Un paso nuevo se agrega aquí con el PROTOCOLO nuevo y su equivalente para las apps viejas.
 */
export const PASOS_DESDE: Record<TipoPaso, { desde: number; antes?: TipoPaso }> = {
  leer: { desde: 1 },
  buscar: { desde: 1 },
  referencias: { desde: 1 },
  comentarios: { desde: 1 },
  original: { desde: 1 },
  concordancia: { desde: 1 },
  teologia: { desde: 1 },
  diccionario: { desde: 1 },
  temas: { desde: 1 },
  web: { desde: 1 },
  personajes: { desde: 1 },
  biblioteca: { desde: 2, antes: 'teologia' },
  edades: { desde: 2, antes: 'buscar' },
  numeros: { desde: 2, antes: 'buscar' },
  recorrido: { desde: 2, antes: 'temas' },
  // 3 (2026-12-27): las acuarelas que la IA enseña como cita (⦅imagen:…⦆; las apps de antes no las dibujan)
  imagenes: { desde: 3, antes: 'diccionario' },
};

/** El paso tal como lo entiende una app con ese protocolo. */
export function pasoPara<P extends { tipo: TipoPaso }>(paso: P, protocolo: number): P {
  let tipo = paso.tipo;
  for (let i = 0; i < 10 && (PASOS_DESDE[tipo]?.desde ?? 1) > protocolo; i++) tipo = PASOS_DESDE[tipo].antes ?? 'buscar';
  return tipo === paso.tipo ? paso : { ...paso, tipo };
}
