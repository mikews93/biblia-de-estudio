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
  { sello: 'anio-completa', nivel: { preguntas: 40, estudios: 20, podcast: 8, dramatizado: 1, modeloAlto: true } },
  { sello: 'anio-mitad', nivel: { preguntas: 30, estudios: 15, podcast: 5, dramatizado: 1, modeloAlto: false } },
  { sello: 'anio-ley', nivel: { preguntas: 20, estudios: 12, podcast: 3, dramatizado: 1, modeloAlto: false } },
];

/** Los sellos que dan un dramatizado extra (para usar cuando se quiera, además del de cada día). */
export const SELLOS_CON_DRAMATIZADO = ['anio-estrellas', 'anio-tierra', 'anio-david', 'anio-antiguo', 'anio-evangelios', 'anio-iglesia'];

/** Leer en grupo también regala (src/lib/juntosAnio.ts): un dramatizado al llegar a 30 días en que leyó todo el grupo. */
export const SELLOS_JUNTOS_CON_DRAMATIZADO = ['juntos-anio-30'];

/** Días que vale un tramo de topes desde que se gana su sello. */
export const DIAS_PREMIO = 365;

const nivel = (sello: string) => NIVELES_PREMIO.find((n) => n.sello === sello)!.nivel;
/** El dramatizado diario solo se nombra si sube (Mike, 2026-12-27: se queda en 1 al día más los extras de los sellos). */
const yDramas = (n: number) => (n > 1 ? ` y ${n} dramatizados` : '');
const ley = nivel('anio-ley');
const mitad = nivel('anio-mitad');
const fin = nivel('anio-completa');

/** Lo que se cuenta en el camino bajo cada sello: el regalo de esa etapa. Sale de los números de arriba. */
export const REGALO: Record<string, string> = {
  'anio-luz': 'Tu aro del camino empieza a encenderse en tu foto',
  'anio-semana': 'Otra luz en tu aro',
  'anio-estrellas': 'Un dramatizado extra, para el capítulo que quieras',
  'anio-mar': 'Otra luz en tu aro',
  'anio-ley': `Más preguntas y estudios con la IA cada día (${ley.preguntas} y ${ley.estudios})`,
  'anio-tierra': 'Un dramatizado extra',
  'anio-david': 'Un dramatizado extra',
  'anio-mitad': `Más todavía: ${mitad.preguntas} preguntas, ${mitad.estudios} estudios${yDramas(mitad.dramatizado) ? ', ' : ' y '}${mitad.podcast} pódcasts${yDramas(mitad.dramatizado)} al día`,
  'anio-antiguo': 'Un dramatizado extra',
  'anio-evangelios': 'Un dramatizado extra',
  'anio-iglesia': 'Un dramatizado extra',
  'anio-completa': `Tu certificado, el aro completo y un año con lo mejor de Zarza: respuestas más profundas, ${fin.preguntas} preguntas${yDramas(fin.dramatizado) || ` y ${fin.podcast} pódcasts`} al día`,
};

/** Lo que se promete al invitar al plan (tarjetas de Hoy, de Planes y el inicio del plan). */
export const PROMESA: { dibujo: string; titulo: string; texto: string }[] = [
  { dibujo: 'luz', titulo: '12 sellos de la historia', texto: 'De «Sea la luz» al Alfa y la Omega, uno por cada etapa.' },
  { dibujo: 'arpa', titulo: `${SELLOS_CON_DRAMATIZADO.length} dramatizados de regalo`, texto: 'Con Abraham, la tierra prometida, David, los evangelios y más.' },
  { dibujo: 'tablas', titulo: 'Más preguntas y estudios con la IA', texto: `Desde la Ley, ${ley.preguntas} preguntas al día; en la mitad, ${mitad.preguntas}.` },
  { dibujo: 'amigos', titulo: 'Léela acompañado', texto: 'Invita a otros a empezar donde vas: por cada uno que lea, un dramatizado más (hasta 3).' },
  { dibujo: 'camino', titulo: 'Un aro en tu foto', texto: 'Se enciende con cada sello y se cierra al terminar.' },
  { dibujo: 'alfaomega', titulo: 'Tu certificado', texto: 'Y un año con lo mejor de Zarza al llegar a Apocalipsis.' },
];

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
export const dramatizadosGanados = (ganados: Record<string, string>) =>
  [...SELLOS_CON_DRAMATIZADO, ...SELLOS_JUNTOS_CON_DRAMATIZADO].filter((s) => ganados[s]).length;

/** Cuántos sellos del camino lleva (para el aro de la foto, de 0 a 12). */
export const sellosDelCamino = (ganados: Record<string, string>) => Object.keys(ganados).filter((id) => id.startsWith('anio-')).length;

/** El siguiente sello con regalo según los días leídos: { sello, faltan } o null si ya terminó. */
export function proximoRegalo<D extends string>(hechos: number, hitos: { dia: number; sello: { id: string; titulo: string; dibujo: D } }[]) {
  const h = hitos.find((x) => x.dia > hechos);
  return h ? { id: h.sello.id, titulo: h.sello.titulo, dibujo: h.sello.dibujo, faltan: h.dia - hechos, regalo: REGALO[h.sello.id] } : null;
}
