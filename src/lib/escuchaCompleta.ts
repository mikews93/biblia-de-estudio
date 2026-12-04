// La escucha completa de un capítulo: primero el capítulo (dramatizado si lo hay, si no la lectura), después la
// conversación de Ana y Tomás y al final una tarjeta para preguntar, estudiar el capítulo o seguir con el siguiente.
// Todo pasa en el reproductor de abajo (AudioBar): aquí solo se lleva en qué paso va. Un dramatizado que se escucha
// suelto también ofrece seguir con la conversación al acabar.
import { router } from 'expo-router';
import { useSyncExternalStore } from 'react';

import {
  alAcabar,
  alEmpezar,
  cargarCatalogo,
  playChapter,
  playDramatized,
  playDramatizedRemote,
  playOriginal,
  recordingId,
} from './audio';
import { getBooks } from './data';
import { consultarDrama } from './dramaGrabado';
import { podcastHref } from './podcastVecinos';
import { chapterHref } from './routes';

/** capitulo → puente (cuenta atrás hacia la conversación) → conversacion → final (preguntar, estudiar, seguir). */
export type PasoEscucha = 'capitulo' | 'puente' | 'conversacion' | 'final';

export type EscuchaCompleta = {
  book: string;
  chapter: number;
  title: string;
  paso: PasoEscucha;
  /** Cómo suena el capítulo: dramatizado si alguien ya lo dramatizó, si no la lectura. */
  fuente: 'dramatizado' | 'lectura' | null;
  /** Se pidió la escucha completa desde el principio (no es un dramatizado suelto que ofrece seguir). */
  pedida: boolean;
};

let actual: EscuchaCompleta | null = null;
let turno = 0;
const listeners = new Set<() => void>();

function poner(next: EscuchaCompleta | null) {
  actual = next;
  listeners.forEach((l) => l());
}
const cambiar = (patch: Partial<EscuchaCompleta>) => actual && poner({ ...actual, ...patch });

export const escuchaAhora = () => actual;

export function useEscuchaCompleta(): EscuchaCompleta | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => actual,
    () => actual,
  );
}

const esDe = (e: { book: string; chapter: number }) => !!actual && actual.book === e.book && actual.chapter === e.chapter;

/**
 * Lo mejor que hay para escuchar el capítulo: el dramatizado si ya existe (con la app o hecho a pedido en la versión del
 * pódcast) y si no la lectura. Con «prefiere» = 'lectura' u 'original' se respeta lo que ya se estaba escuchando.
 * `vigente` corta si mientras se pregunta se pidió otra cosa. Devuelve lo que sonó.
 */
export async function escucharCapitulo(
  book: string,
  chapter: number,
  title: string,
  { version, prefiere = 'dramatizado', vigente = () => true }: { version?: string; prefiere?: 'dramatizado' | 'lectura' | 'original'; vigente?: () => boolean } = {},
): Promise<'dramatizado' | 'lectura' | 'original' | null> {
  const id = recordingId(book, chapter);
  const catalogo = await cargarCatalogo().catch(() => null);
  if (!vigente()) return null;
  if (prefiere === 'lectura') {
    playChapter(book, chapter, title);
    return 'lectura';
  }
  if (prefiere === 'original' && catalogo?.original.includes(id)) {
    playOriginal(book, chapter, title);
    return 'original';
  }
  if (catalogo?.dramatizado.includes(id)) {
    playDramatized(book, chapter, title);
    return 'dramatizado';
  }
  const drama = await consultarDrama(book, chapter, version).catch(() => null);
  if (!vigente()) return null;
  if (drama?.estado === 'listo') {
    playDramatizedRemote(book, chapter, title, drama);
    return 'dramatizado';
  }
  playChapter(book, chapter, title);
  return 'lectura';
}

/**
 * Empieza la escucha completa: el dramatizado (el que viene con la app, o uno ya hecho a pedido en la versión del
 * pódcast) y, si el capítulo todavía no está dramatizado, la lectura. No se dramatiza solo: eso cuesta y se pide aparte.
 */
export async function empezarEscucha(book: string, chapter: number, title: string, version?: string) {
  const mio = ++turno;
  poner({ book, chapter, title, paso: 'capitulo', fuente: null, pedida: true });
  const sono = await escucharCapitulo(book, chapter, title, { version, vigente: () => mio === turno });
  if (sono && mio === turno) cambiar({ fuente: sono === 'dramatizado' ? 'dramatizado' : 'lectura' });
}

/** Pasa a la conversación: su pantalla la prepara si hace falta (guion y voces) y suena sola (?seguir=1). */
export function irAConversacion(desdePodcast = false) {
  if (!actual) return;
  const href = `${podcastHref(actual.book, actual.chapter)}?seguir=1`;
  cambiar({ paso: 'conversacion' });
  if (desdePodcast) router.replace(href as never);
  else router.push(href as never);
}

/** El estudio del capítulo entero, el mismo del botón «Estudiar» del lector. */
export function irAlEstudio() {
  if (!actual) return;
  router.push(`${chapterHref(actual.book, actual.chapter)}?estudiar=1` as never);
}

/** La escucha completa del capítulo siguiente (cruzando de libro si hace falta). El lector lo acompaña. */
export async function siguienteCapitulo(version?: string) {
  if (!actual) return;
  const sig = await capituloSiguiente(actual.book, actual.chapter);
  if (!sig) return;
  router.push(chapterHref(sig.book, sig.chapter) as never);
  empezarEscucha(sig.book, sig.chapter, sig.title, version);
}

export const capituloSiguiente = (book: string, chapter: number) => capituloVecino(book, chapter, 1);

/** El capítulo de al lado, cruzando de libro si hace falta (null al principio o al final de la Biblia). */
export async function capituloVecino(book: string, chapter: number, step: 1 | -1) {
  const books = await getBooks().catch(() => []);
  const i = books.findIndex((b) => b.id === book);
  if (i < 0 || chapter < 1) return null;
  const este = books[i];
  const ch = chapter + step;
  if (ch >= 1 && ch <= este.chapters) return { book, chapter: ch, title: `${este.name} ${ch}` };
  const otro = books[i + step];
  if (!otro) return null;
  const c = step > 0 ? 1 : otro.chapters;
  return { book: otro.id, chapter: c, title: `${otro.name} ${c}` };
}

/** Deja la escucha completa (se cerró el reproductor, o «Ahora no»). Lo que suena sigue sonando. */
export function terminarEscucha() {
  turno++;
  poner(null);
}

// ---------------------------------------------------------------- lo que pasa en el reproductor

alEmpezar((e) => {
  if (!actual) return;
  if (!esDe(e)) {
    // Suena otro capítulo: la escucha completa se acaba (salvo mientras ella misma lo está arrancando).
    terminarEscucha();
    return;
  }
  if (e.kind === 'podcast') cambiar({ paso: 'conversacion' });
  else if (actual.paso !== 'capitulo') cambiar({ paso: 'capitulo', fuente: e.kind === 'dramatizado' ? 'dramatizado' : 'lectura' });
});

alAcabar((e) => {
  if (e.kind === 'dramatizado' || e.kind === 'lectura') {
    const enCurso = actual && esDe(e) && actual.paso === 'capitulo';
    // Un dramatizado escuchado suelto también ofrece seguir con la conversación (la lectura suelta pasa de capítulo).
    const suelto = !actual && e.kind === 'dramatizado';
    if (!enCurso && !suelto) return false;
    if (suelto) {
      turno++;
      poner({ book: e.book, chapter: e.chapter, title: e.title, paso: 'puente', fuente: 'dramatizado', pedida: false });
    } else cambiar({ paso: 'puente' });
    return true;
  }
  if (e.kind === 'podcast' && actual && esDe(e) && actual.paso === 'conversacion') cambiar({ paso: 'final' });
  return false;
});
