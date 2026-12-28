import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { chapterHref } from './routes';

/**
 * La bienvenida de la primera vez (src/components/Bienvenida.tsx): tres pasos para elegir la versión, qué se quiere
 * hacer y cómo se lee mejor. Solo la ve quien abre Zarza por primera vez: si ya leyó algo, tiene cuenta o la cerró,
 * no vuelve a salir.
 */

const VISTA = 'bienvenida';

export type Meta = 'leer' | 'estudiar' | 'ensenar' | 'grupo' | 'orar';

export const METAS: { value: Meta; titulo: string; detalle: string; href: string }[] = [
  { value: 'leer', titulo: 'Leer cada día', detalle: 'Un plan corto para no perder el hilo.', href: '/planes' },
  { value: 'estudiar', titulo: 'Estudiar a fondo', detalle: 'El griego y el hebreo, conexiones y preguntas.', href: chapterHref('jhn', 1) },
  { value: 'ensenar', titulo: 'Preparar un estudio o sermón', detalle: 'El Taller te pregunta y te sugiere; el mensaje es tuyo.', href: '/taller' },
  { value: 'grupo', titulo: 'Leer con mi grupo', detalle: 'Un plan juntos, o tu iglesia con su código.', href: '/grupos' },
  { value: 'orar', titulo: 'Orar y escribir', detalle: 'Un diario para lo que Dios te habla.', href: '/diario' },
];

/** Lo que se dice de cada versión libre al elegirla. Las de API.Bible y YouVersion dicen que piden internet. */
export const SOBRE_VERSION: Record<string, string> = {
  rv1909: 'La Reina-Valera clásica, de 1909.',
  bes: 'Lenguaje sencillo, fácil de entender.',
  pdt: 'Moderna y clara, para leer de corrido.',
  rvg: 'Reina-Valera revisada por Gómez.',
  rv1865: 'La Reina-Valera de 1865.',
  blm: 'Traducción libre, en español actual.',
  nbla: 'Fiel al original, en español actual. Necesita internet.',
  ntv: 'Clara y natural, fácil de leer. Necesita internet.',
  nvi: 'Equilibrada y muy usada. Necesita internet.',
  lbla: 'Literal y precisa. Necesita internet.',
  niv: 'En inglés. Necesita internet.',
  nasb: 'En inglés, literal y precisa. Necesita internet.',
  amp: 'En inglés, amplía el sentido de cada palabra. Necesita internet.',
  nvipt: 'En portugués, la NVI. Necesita internet.',
  nbvp: 'En portugués, clara y actual. Necesita internet.',
  bds: 'En francés, moderna y clara. Necesita internet.',
  hfa: 'En alemán, moderna y clara. Necesita internet.',
  bsb: 'En inglés, moderna y fiel al original.',
  kjv: 'En inglés, la clásica de 1611 (revisión de 1769).',
  web: 'En inglés actual, traducción libre.',
  blivre: 'En portugués, revisión de la Almeida.',
  lsg: 'En francés, la Louis Segond de 1910.',
  lut: 'En alemán, la Biblia de Lutero de 1912.',
  riv: 'En italiano, la Riveduta de Luzzi (1927).',
};

/**
 * En la bienvenida van primero las versiones actuales más leídas (NBLA, NTV…, con internet) y luego las libres de la
 * más actual a la más antigua (Mike, 2026-10-30). Las de otros idiomas van al final.
 */
export const ORDEN_VERSIONES = ['nbla', 'ntv', 'nvi', 'lbla', 'pdt', 'bes', 'blm', 'rvg', 'rv1909', 'rv1865', 'bsb', 'niv', 'nasb', 'kjv', 'amp', 'web', 'nvipt', 'nbvp', 'blivre', 'bds', 'lsg', 'hfa', 'lut', 'riv'];
export const ordenBienvenida = <T extends { id: string }>(versiones: T[]) => {
  const pos = (id: string) => (ORDEN_VERSIONES.includes(id) ? ORDEN_VERSIONES.indexOf(id) : ORDEN_VERSIONES.length);
  return [...versiones].sort((a, b) => pos(a.id) - pos(b.id));
};

/** En las pruebas automáticas (Playwright) no sale, salvo que la URL lo pida (?bienvenida=1, ?guia=1). */
function enPruebas(pedir = 'bienvenida') {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return false;
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get(pedir) === '1') return false;
  return navigator.webdriver === true;
}

export async function debeVerBienvenida(conCuenta: boolean) {
  if (conCuenta || enPruebas()) return false;
  try {
    const [vista, leido] = await Promise.all([AsyncStorage.getItem(VISTA), AsyncStorage.getItem('ultima-lectura')]);
    return !vista && !leido;
  } catch {
    return false;
  }
}

export function bienvenidaVista() {
  AsyncStorage.setItem(VISTA, new Date().toISOString()).catch(() => {});
}

/**
 * El recorrido guiado de «Zarza para ti» (Mike, 2026-12-28: «un guided tour para mostrarlo cuando se libere»): sale una
 * vez a quien ya usaba Zarza, en Hoy, para enseñarle el chevron de la foto donde se elige cómo la usa. Quien llega
 * nuevo ya lo eligió en la bienvenida y no lo ve. Quien ya eligió algo (en otro teléfono) tampoco.
 */
const GUIA_PERSONA = 'guia:persona';

export async function debeVerGuiaPersona(yaEligio: boolean) {
  if (yaEligio || enPruebas('guia')) return false;
  try {
    return !(await AsyncStorage.getItem(GUIA_PERSONA));
  } catch {
    return false;
  }
}

export function guiaPersonaVista() {
  AsyncStorage.setItem(GUIA_PERSONA, new Date().toISOString()).catch(() => {});
}
