import { chapterHref } from './routes';

/**
 * «Zarza para ti» (Mike, 2026-12-28: «no todos son predicadores sino gente que busca leer la Biblia»): cómo usa cada
 * persona la app. Se pregunta en la bienvenida y se cambia con un toque desde Hoy, Tu cuenta o Todo en Zarza
 * (/para-ti). Acomoda la app sin quitar nada: lo que no está a la vista sigue en «Todo en Zarza».
 *
 * - Las pestañas de abajo: quien lee o estudia no ve el Taller (preparar mensajes) entre las cinco.
 * - Los accesos de Hoy por defecto (src/lib/usoFunciones.ts): lo que usa cada quien sigue subiendo solo.
 * - El orden de «Hoy en Zarza» y una fila propia en «Sigue donde ibas» (el mensaje en preparación, el grupo).
 *
 * «todo» es la app de siempre: quien ya la usaba y no eligió nada sigue igual.
 */
export type TipoPersona = 'todo' | 'leer' | 'estudiar' | 'predicar' | 'guiar';

export type InfoTipo = {
  value: TipoPersona;
  titulo: string;
  /** La frase corta para «Zarza para …» en Hoy. */
  corto: string;
  detalle: string;
  /** Lo que cambia al elegirlo, en palabras sencillas (se ve en /para-ti). */
  cambia: string;
  /** Adónde lleva la bienvenida al terminar. */
  href: string;
};

export const TIPOS_PERSONA: InfoTipo[] = [
  {
    value: 'leer',
    titulo: 'Leer la Biblia cada día',
    corto: 'leer cada día',
    detalle: 'Un plan corto, el devocional, escuchar y orar.',
    cambia: 'Hoy pone primero tu plan, el devocional y el audio. El Taller sale de la barra de abajo.',
    href: '/planes',
  },
  {
    value: 'estudiar',
    titulo: 'Estudiar a fondo',
    corto: 'estudiar a fondo',
    detalle: 'El griego y el hebreo, conexiones, personajes y preguntas.',
    cambia: 'Hoy pone primero las palabras del original, las conexiones y el estudio con IA. El Taller sale de la barra de abajo.',
    href: chapterHref('jhn', 1),
  },
  {
    value: 'predicar',
    titulo: 'Predico o enseño',
    corto: 'predicar y enseñar',
    detalle: 'Pastores, maestros y quien comparte la Palabra.',
    cambia: 'Hoy te recuerda el mensaje que preparas y pone primero los sermones, el Taller y lo de presentar en vivo.',
    href: '/taller',
  },
  {
    value: 'guiar',
    titulo: 'Guío un grupo o célula',
    corto: 'guiar un grupo',
    detalle: 'Leer juntos, dinámicas, retos y estudios en vivo.',
    cambia: 'Hoy pone primero los planes en grupo, los retos de preguntas y la lectura en vivo.',
    href: '/grupos',
  },
  {
    value: 'todo',
    titulo: 'De todo un poco',
    corto: 'de todo un poco',
    detalle: 'Todo a la vista, como viene Zarza.',
    cambia: 'Las cinco pestañas y Hoy como siempre.',
    href: '/',
  },
];

export const infoTipo = (p: TipoPersona | undefined) => TIPOS_PERSONA.find((x) => x.value === p) ?? TIPOS_PERSONA[TIPOS_PERSONA.length - 1];

/** Si el Taller va entre las pestañas de abajo. Para quien lee o estudia, sigue en «Todo en Zarza». */
export const tallerEnPestanas = (p: TipoPersona | undefined) => p !== 'leer' && p !== 'estudiar';

/**
 * Los accesos de Hoy por defecto, de más a menos importante. Salen del catálogo (src/lib/todo.ts). «todo» usa el
 * orden medido con el uso real (POR_DEFECTO en src/lib/usoFunciones.ts).
 */
export const ACCESOS_TIPO: Partial<Record<TipoPersona, string[]>> = {
  leer: ['podcast', 'libros', 'diario', 'despertador', 'comparar', 'notas', 'ocasiones', 'palabras'],
  estudiar: ['estudiar', 'palabras', 'conexiones', 'comparar', 'personajes', 'historia', 'promesas', 'repaso'],
  predicar: ['sermones', 'estudiar', 'semana', 'vivo', 'dinamicas', 'palabras', 'comparar', 'eventos'],
  guiar: ['grupos', 'vivo', 'dinamicas', 'estudiar', 'invitar', 'semana', 'ocasiones', 'pareja'],
};

/**
 * El orden de las tarjetas de «Hoy en Zarza» (claves de src/app/index.tsx). Las que no están van detrás, en su orden.
 * A quien solo lee, el sermón del día no le sale.
 */
export const HOY_TIPO: Partial<Record<TipoPersona, { primero: string[]; sin?: string[] }>> = {
  leer: { primero: ['para-ti', 'mi-ano', 'comunidad', 'palabra'], sin: ['sermon'] },
  estudiar: { primero: ['palabra', 'para-ti', 'sermon'] },
  predicar: { primero: ['sermon', 'palabra', 'para-ti'] },
  guiar: { primero: ['comunidad', 'reto', 'para-ti'] },
};

/** Ordena unas claves según el perfil (puro, para probarlo). */
export function ordenHoy<T extends { key: string }>(p: TipoPersona | undefined, tarjetas: T[]): T[] {
  const regla = p ? HOY_TIPO[p] : undefined;
  if (!regla) return tarjetas;
  const pos = (k: string) => {
    const i = regla.primero.indexOf(k);
    return i < 0 ? regla.primero.length : i;
  };
  return tarjetas
    .filter((t) => !regla.sin?.includes(t.key))
    .map((t, i) => ({ t, i }))
    .sort((a, b) => pos(a.t.key) - pos(b.t.key) || a.i - b.i)
    .map((x) => x.t);
}
