// El reto del día de «La Biblia en un año, juntos» (Mike, 2026-12-27): al terminar la lectura de cada día, preguntas
// con el mismo formato de los retos de la semana (src/lib/retoTexto.ts), porque ahí la gente sí responde. Todos los que
// leen ese día hacen el mismo reto: ven qué eligieron los demás y el muro de la pregunta abierta.
//
// Para que no sea siempre igual, cada día trae una pregunta especial que se turna entre tres juegos del estudio en grupo
// (la ruleta, «¿Quién lo dijo?» y «Dos verdades y una mentira»), y la pregunta abierta cambia de un día a otro. La
// ruleta es un modo para una persona (Mike, 2026-12-27): se gira y cae en una casilla (la misma para todos ese día, para
// que se pueda ver qué eligieron los demás), sin puntos.
//
// Las preguntas salen de lo que la IA prepara una vez por capítulo para todos (herramientas_ia, api/estudiar.ts): el
// repaso del primer y del último capítulo del día y el juego del capítulo del medio. Sin React ni red: lo usan la app y
// el servidor (api/_retos.ts), y se prueba con vitest.

import { CRONOLOGICO, CRONOLOGICO_POR_DIA } from './planCronologico';
import type { PreguntaRepaso } from './repaso';
import { codigoDeNumero } from './retoTexto';

export type JuegoDia = 'ruleta' | 'quien' | 'mentira';
export type HerramientaDia = 'repaso' | JuegoDia;
export type FuenteDia = { libro: string; capitulo: number; herramienta: HerramientaDia };

/** El plan que lleva reto cada día. */
export const PLAN_RETO_DIA = 'biblia-anio';
export const DIAS_RETO_DIA = CRONOLOGICO_POR_DIA.length;
/** Cuántas preguntas de opción múltiple salen del repaso; la especial va aparte. */
export const PREGUNTAS_REPASO_DIA = 5;

export const NOMBRE_JUEGO: Record<JuegoDia, { kicker: string; ayuda: string }> = {
  ruleta: { kicker: 'Ruleta de preguntas', ayuda: 'Gira la ruleta: ella elige qué clase de pregunta te toca.' },
  quien: { kicker: '¿Quién lo dijo?', ayuda: 'Una frase de la lectura de hoy. ¿Quién la dijo?' },
  mentira: { kicker: 'Dos verdades y una mentira', ayuda: 'Dos son verdad y una no. Toca la falsa.' },
};

// Una pregunta abierta distinta cada día, para que el muro no sea siempre la misma conversación.
const ABIERTAS = [
  '¿Qué te dice de Dios lo que leíste hoy?',
  '¿Qué frase de la lectura de hoy te quedó dando vueltas, y por qué?',
  '¿Con qué persona de la lectura de hoy te identificas más?',
  '¿Qué vas a hacer distinto mañana por lo que leíste hoy?',
  '¿Qué te sorprendió o te costó entender de la lectura de hoy?',
  '¿Por qué le das gracias a Dios después de leer esto?',
  '¿Qué promesa o advertencia de hoy quieres recordar?',
];

/** Los índices de lectura de cada día (como diasDeReto en src/lib/temporadas.ts). */
const DESDE: number[] = CRONOLOGICO_POR_DIA.reduce<number[]>((acc, _n, i) => (acc.push(i === 0 ? 0 : acc[i - 1] + CRONOLOGICO_POR_DIA[i - 1]), acc), []);

export const diaValido = (dia: unknown): dia is number => typeof dia === 'number' && Number.isInteger(dia) && dia >= 0 && dia < DIAS_RETO_DIA;
export const anioValido = (anio: unknown): anio is number => typeof anio === 'number' && Number.isInteger(anio) && anio >= 2026 && anio <= 2099;

/** Los capítulos de un día (desde 0). Cada día está dentro de un solo libro. */
export const capitulosDelDia = (dia: number): [string, number][] => CRONOLOGICO.slice(DESDE[dia], DESDE[dia] + CRONOLOGICO_POR_DIA[dia]);

const JUEGOS: JuegoDia[] = ['ruleta', 'quien', 'mentira'];
/** El juego de la pregunta especial: se turnan día a día. */
export const juegoDelDia = (dia: number): JuegoDia => JUEGOS[dia % JUEGOS.length];

/**
 * De dónde salen las preguntas: el repaso del primer y del último capítulo (uno si el día tiene uno) y el juego del
 * capítulo del medio. Tres pedidos a la IA como mucho, una sola vez para todos.
 */
export function fuentesDelDia(dia: number): FuenteDia[] {
  const caps = capitulosDelDia(dia);
  const repaso = caps.length > 1 ? [caps[0], caps[caps.length - 1]] : caps;
  const medio = caps[Math.floor(caps.length / 2)];
  return [
    ...repaso.map(([libro, capitulo]) => ({ libro, capitulo, herramienta: 'repaso' as const })),
    { libro: medio[0], capitulo: medio[1], herramienta: juegoDelDia(dia) },
  ];
}

/**
 * El código fijo del reto de un día: «Z» y cinco letras que salen del año y del día. Los de la semana usan el número
 * de semanas desde 1970 (unos 2 900 hoy), así que desde 60 000 no chocan en siglos; los al azar nunca empiezan por «Z».
 */
export const codigoRetoDia = (anio: number, dia: number) => `Z${codigoDeNumero(60_000 + (anio - 2026) * 400 + dia)}`;

/** «Génesis 12–15». */
export function pasajeDelDia(dia: number, nombre: (libro: string) => string) {
  const caps = capitulosDelDia(dia);
  const [libro, desde] = caps[0];
  const hasta = caps[caps.length - 1][1];
  return `${nombre(libro)} ${desde}${hasta > desde ? `–${hasta}` : ''}`;
}

export const tituloRetoDia = (dia: number) => `La Biblia en un año · Día ${dia + 1}`;
export const abiertaDelDia = (dia: number) => ABIERTAS[dia % ABIERTAS.length];
/** Abierto todo el año del plan y un mes más, para quien va atrasado (hora de Bogotá, como el de la semana). */
export const hastaRetoDia = (anio: number) => `${anio + 1}-01-31T23:59:00-05:00`;

/**
 * Las preguntas del día: las del repaso repartidas entre los capítulos (en el orden de la lectura) y la especial en
 * medio, marcada con su juego. `repasos` va en el orden de fuentesDelDia; `juego`, las del juego (o null si no hay).
 * El texto de «Dos verdades y una mentira» dice de qué capítulo es, porque un día tiene varios.
 */
export function armarPreguntasDia(dia: number, repasos: PreguntaRepaso[][], juego: PreguntaRepaso[] | null, nombre: (libro: string) => string) {
  const listas = repasos.filter((l) => l.length > 0);
  const cuantas = listas.map((_, i) => Math.floor(PREGUNTAS_REPASO_DIA / listas.length) + (i < PREGUNTAS_REPASO_DIA % listas.length ? 1 : 0));
  const tomadas = listas.map((l, i) => l.slice(0, cuantas[i]));
  // Si una lista se quedó corta, la otra pone las que faltan.
  let falta = PREGUNTAS_REPASO_DIA - tomadas.reduce((a, l) => a + l.length, 0);
  listas.forEach((l, i) => {
    if (falta <= 0) return;
    const mas = l.slice(tomadas[i].length, tomadas[i].length + falta);
    tomadas[i].push(...mas);
    falta -= mas.length;
  });
  const j = juegoDelDia(dia);
  const fuente = fuentesDelDia(dia).find((f) => f.herramienta === j)!;
  // De la ruleta, solo las que dicen su casilla; se va pasando por las doce de un día a otro.
  const opciones = (j === 'ruleta' ? juego?.filter((x) => x.categoria && x.nivel) : juego) ?? [];
  const especial = opciones.length ? opciones[Math.floor(dia / JUEGOS.length) % opciones.length] : null;
  const marcada: PreguntaRepaso | null = especial && {
    ...especial,
    texto: j === 'mentira' ? `${nombre(fuente.libro)} ${fuente.capitulo} · ${especial.texto.replace(/[.:]\s*$/, '')}` : especial.texto,
    juego: j,
  };
  const [primera, ...resto] = tomadas;
  return [...(primera ?? []), ...(marcada ? [marcada] : []), ...resto.flat()];
}
