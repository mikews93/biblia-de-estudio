// El «hoy» de Zarza es el de Colombia (America/Bogota, UTC−5, sin horario de verano), no el de UTC.
//
// La base corre en UTC: `current_date` cambia de día a las 7 p. m. de Bogotá, así que desde esa hora hasta medianoche
// «hoy» en /cuidar salía en cero (Mike, 2026-12-14), y lo que el teléfono guarda con su fecha local (lecturas, aperturas
// de la app) quedaba en «ayer».

export const ZONA = 'America/Bogota';

/** Expresión SQL del día de hoy en Colombia, para usar donde antes iba `current_date`. */
export const HOY_SQL = `(now() at time zone '${ZONA}')::date`;

/** Expresión SQL que pasa un `timestamptz` al día de Colombia. */
export const diaSql = (columna: string) => `(${columna} at time zone '${ZONA}')::date`;

/** El día AAAA-MM-DD de Colombia para un instante (por defecto, ahora). */
export function diaColombia(ahora = new Date()) {
  return new Date(ahora.getTime() - 5 * 3600_000).toISOString().slice(0, 10);
}
