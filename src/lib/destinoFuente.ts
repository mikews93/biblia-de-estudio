// Adónde lleva una fuente de la IA (estudio, pódcast, Preparar un mensaje, Pregúntale a la Biblia…): siempre a su
// lugar exacto dentro de Zarza, nunca a GitHub ni a la página de un módulo.
//
// - Un pasaje: el versículo en el lector.
// - Un comentario («Matthew Henry, Juan 3:16-18»): el versículo con la pestaña Comentario abierta en esa obra y en
//   esa sección (?comentario=mhc).
// - El diccionario Tyndale, el léxico UBS, una ficha, un sermón, la línea de tiempo: su pantalla en la app.
// - Teología, historia, la ISBE, Easton, Smith y Torrey: /lectura/<obra>/<parte>, la sección exacta traducida.
// - Un video de YouTube: el video (lo único que sale de la app).
//
// Las respuestas guardadas antes de este cambio traen las direcciones viejas (GitHub, CrossWire, zarzabiblia.com):
// también se llevan dentro de la app, al lugar exacto cuando se puede y, si no, a la página de créditos /fuentes.
// Sin dependencias de React Native: también lo usa el servidor.

import { FUENTES } from './comentarioFuentes';
import { parseRef } from './refs';
import { verseHref } from './routes';

export type FuenteMin = { label: string; ref?: string; url?: string; nota?: string };

export type Destino =
  /** Un pasaje de la Biblia: quien muestra la fuente decide cómo abrirlo (cerrar una hoja, pausar…). */
  | { tipo: 'pasaje'; ref: string; href: string; accion: string }
  /** Otra pantalla de Zarza. */
  | { tipo: 'app'; href: string; accion: string }
  /** Fuera de la app (un video). */
  | { tipo: 'web'; url: string; accion: string };

/** Las obras que no son de teología en /lectura: se distinguen por el prefijo. */
export const OBRAS_LECTURA = {
  'dic-isbe': { corto: 'Enciclopedia bíblica ISBE', autor: 'James Orr (ed.)', año: '1915' },
  'dic-easton': { corto: 'Diccionario bíblico de Easton', autor: 'M. G. Easton', año: '1897' },
  'dic-smith': { corto: 'Diccionario bíblico de Smith', autor: 'William Smith', año: '1863' },
  'dic-torrey': { corto: 'Temas de la Biblia de Torrey', autor: 'R. A. Torrey', año: '1897' },
} as const;
export type ObraDiccionario = keyof typeof OBRAS_LECTURA;

/** /lectura/hodge/120 (sección 120 de Hodge) o /lectura/dic-isbe/ATONEMENT (una entrada de la ISBE). */
export const lecturaHref = (obra: string, clave: string | number) => `/lectura/${obra}/${encodeURIComponent(String(clave))}`;

/** /juan/3/16?comentario=mhc: el versículo con el comentario de esa obra abierto. */
export const comentarioHref = (ref: string, fuente: string) => {
  const { start } = parseRef(ref);
  return `${verseHref(start.book, start.chapter, start.verse || 1)}?comentario=${fuente}`;
};

const DOMINIOS = /^https?:\/\/(?:www\.)?(?:zarzabiblia\.com|biblia\.migueblanco\.com)(\/[^#]*)?/i;

/** La obra de comentario por el comienzo de la etiqueta («Matthew Henry, Juan 3:16»). */
export function comentarioDe(label: string) {
  return FUENTES.find((f) => f.tipo !== 'enlace' && label.startsWith(`${f.nombre}, `));
}

/** Lo que va entre «…» en la etiqueta: el título del artículo o el tema. */
const entreComillas = (label: string) => /«([^»]+)»/.exec(label)?.[1];

export function destinoDeFuente(s: FuenteMin): Destino | null {
  const url = s.url?.trim();

  // Un comentario: su obra y su sección, no solo el versículo.
  if (s.ref) {
    const f = comentarioDe(s.label);
    if (f) return { tipo: 'app', href: comentarioHref(s.ref, f.id), accion: 'Leer el comentario' };
  }

  // Direcciones de la app (las nuevas) o de su propia web (las de antes): se abren dentro.
  const propia = url?.startsWith('/') ? url : url ? DOMINIOS.exec(url)?.[1] ?? (DOMINIOS.test(url) ? '/' : null) : null;
  if (propia) {
    // La pantalla de lectura muestra el nombre con que la fuente salía en la respuesta.
    const href = propia.startsWith('/lectura/') && !propia.includes('?') ? `${propia}?t=${encodeURIComponent(s.label)}` : propia;
    return { tipo: 'app', href, accion: accionDe(propia) };
  }

  if (s.ref) return { tipo: 'pasaje', ref: s.ref, href: verseHrefDe(s.ref), accion: 'Leer en su capítulo' };
  if (!url) return null;

  // Respuestas guardadas antes: lo que llevaba a GitHub o a CrossWire.
  if (/AquiferOpenBibleDictionary/i.test(url)) {
    const t = entreComillas(s.label);
    return { tipo: 'app', href: t ? `/diccionario?q=${encodeURIComponent(t)}&abrir=1` : '/diccionario', accion: 'Abrir el artículo' };
  }
  if (/youtube\.com|youtu\.be/i.test(url)) return { tipo: 'web', url, accion: 'Ver el video' };
  if (/github\.com|crosswire\.org/i.test(url)) return { tipo: 'app', href: '/fuentes', accion: 'Ver la obra en Fuentes' };
  return { tipo: 'web', url, accion: 'Leer la obra original' };
}

// ?llegada=1: el lector solo marca el versículo y lo lleva a la vista, sin abrir encima la hoja de opciones.
const verseHrefDe = (ref: string) => {
  const { start } = parseRef(ref);
  return `${verseHref(start.book, start.chapter, start.verse || 1)}?llegada=1`;
};

function accionDe(href: string) {
  if (href.startsWith('/diccionario')) return 'Abrir el artículo';
  if (href.startsWith('/lectura')) return 'Leer esta parte';
  if (href.startsWith('/sermones')) return 'Leer el sermón';
  if (href.startsWith('/ficha')) return 'Abrir la ficha';
  if (href.startsWith('/concordancia')) return 'Ver la palabra';
  if (href.startsWith('/historia')) return 'Abrir la línea de tiempo';
  if (href.startsWith('/objeto')) return 'Abrir la entrada';
  return 'Abrir';
}

/**
 * Lo que reciben los `onOpen` de las pantallas: una cita («jhn.3.16») o, desde que las fuentes llevan a su lugar
 * exacto, una dirección de la app («/juan/3/16?comentario=mhc»). Devuelve siempre la dirección.
 */
export function hrefDeCita(refOHref: string): string {
  return refOHref.startsWith('/') ? refOHref : verseHrefDe(refOHref);
}

/**
 * El nombre con que la fuente salía en la respuesta, sin repetir la obra: «Diccionario bíblico de Easton, «Getsemaní»»
 * → «Getsemaní»; «Hodge, Teología sistemática, I, Chapter VI. The Trinity» → «I, Chapter VI. The Trinity».
 */
export function limpiarTitulo(t: string, corto?: string) {
  const entre = /«([^»]+)»/.exec(t)?.[1];
  if (entre) return entre;
  if (corto && t.startsWith(`${corto}, `)) return t.slice(corto.length + 2);
  return t === corto ? '' : t;
}

/** Qué clase de obra es, para la etiqueta junto a la fuente (los pasajes no llevan). */
export function claseDeFuente(s: FuenteMin): string | null {
  if (s.ref && comentarioDe(s.label)) return 'comentario';
  const d = destinoDeFuente(s);
  if (!d || d.tipo === 'pasaje') return null;
  if (d.tipo === 'web') return /youtube|youtu\.be/i.test(d.url) ? 'video' : 'obra';
  const h = d.href;
  if (h.startsWith('/diccionario') || h.startsWith('/lectura/dic-') || h.startsWith('/objeto')) return 'diccionario';
  if (h.startsWith('/concordancia') || h.startsWith('/palabras')) return 'léxico';
  if (h.startsWith('/sermones')) return 'sermón';
  if (h.startsWith('/ficha')) return 'ficha';
  if (h.startsWith('/historia')) return 'línea de tiempo';
  return 'obra';
}
