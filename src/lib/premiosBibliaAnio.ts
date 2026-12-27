// Los regalos de las etapas de «La Biblia en un año» (Mike, 2026-12-27: dramatizados, aro y certificado sumados a los
// topes, «dándolos por etapas»). Lo usan la app (el camino de la historia) y el servidor (api/_premiosAnio.ts), así que
// aquí no hay nada de React Native.
//
// Por qué estos: en los datos de diciembre casi nadie llega al tope de preguntas a la IA (4 días de 62), pero el
// dramatizado sí se agota (1 al día; 11 personas pidieron 59 en 30 días). Por eso hay dramatizados extra en el camino,
// y los topes más altos llegan por tramos (la Ley, la mitad y el final) y valen un año desde que se ganan. El aro en la
// foto crece con cada sello y se cierra al terminar; al final hay certificado y respuestas con el modelo alto.

/** Cuánto da cada tramo al día (igual que los niveles de sembrador de api/_sembrar.ts: 1, 3 y 5 USD). */
export type NivelPremio = { preguntas: number; estudios: number; podcast: number; dramatizado: number; modeloAlto: boolean };

export const NIVELES_PREMIO: { sello: string; nivel: NivelPremio }[] = [
  { sello: 'anio-completa', nivel: { preguntas: 40, estudios: 20, podcast: 8, dramatizado: 3, modeloAlto: true } },
  { sello: 'anio-mitad', nivel: { preguntas: 30, estudios: 15, podcast: 5, dramatizado: 2, modeloAlto: false } },
  { sello: 'anio-ley', nivel: { preguntas: 20, estudios: 12, podcast: 3, dramatizado: 1, modeloAlto: false } },
];

/** Los sellos que dan un dramatizado extra (para usar cuando se quiera, además del de cada día). */
export const SELLOS_CON_DRAMATIZADO = ['anio-estrellas', 'anio-tierra', 'anio-david', 'anio-antiguo', 'anio-evangelios', 'anio-iglesia'];

/** Días que vale un tramo de topes desde que se gana su sello. */
export const DIAS_PREMIO = 365;

/** Lo que se cuenta en el camino bajo cada sello: el regalo de esa etapa. */
export const REGALO: Record<string, string> = {
  'anio-luz': 'Tu aro del camino empieza a encenderse en tu foto',
  'anio-semana': 'Otra luz en tu aro',
  'anio-estrellas': 'Un dramatizado extra, para el capítulo que quieras',
  'anio-mar': 'Otra luz en tu aro',
  'anio-ley': 'Más preguntas y estudios con la IA cada día (20 y 12)',
  'anio-tierra': 'Un dramatizado extra',
  'anio-david': 'Un dramatizado extra',
  'anio-mitad': 'Más todavía: 30 preguntas, 15 estudios, 5 pódcasts y 2 dramatizados al día',
  'anio-antiguo': 'Un dramatizado extra',
  'anio-evangelios': 'Un dramatizado extra',
  'anio-iglesia': 'Un dramatizado extra',
  'anio-completa': 'Tu certificado, el aro completo y un año con lo mejor de Zarza: respuestas más profundas, 40 preguntas y 3 dramatizados al día',
};

const DIA = 86_400_000;

/** El tramo de topes vigente según los sellos ganados («id» → «AAAA-MM-DD»), o null. */
export function nivelPremio(ganados: Record<string, string>, hoy = new Date()): NivelPremio | null {
  for (const { sello, nivel } of NIVELES_PREMIO) {
    const f = ganados[sello];
    if (f && hoy.getTime() - Date.parse(f) < DIAS_PREMIO * DIA) return nivel;
  }
  return null;
}

/** Cuántos dramatizados extra se han ganado. */
export const dramatizadosGanados = (ganados: Record<string, string>) => SELLOS_CON_DRAMATIZADO.filter((s) => ganados[s]).length;

/** Cuántos sellos del camino lleva (para el aro de la foto, de 0 a 12). */
export const sellosDelCamino = (ganados: Record<string, string>) => Object.keys(ganados).filter((id) => id.startsWith('anio-')).length;
