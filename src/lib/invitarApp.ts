// Invitar a instalar Zarza a quien la lee en el navegador (Mike, 2026-12-12: «los que llegan desde la web»). Casi
// todos llegan por Google a una página suelta (un versículo, un capítulo, la concordancia) y nunca pasan por Hoy, que
// era el único sitio con el botón. Aquí va solo la decisión, sin React, para poder probarla: src/components/InvitarApp.tsx
// la dibuja.

import type { Dispositivo } from './apk';

export const PAQUETE = 'com.migueblanco.zarza';
/** El esquema propio de la app (app.json → scheme): bibliadeestudio://juan/3/16 abre ese capítulo en la app. */
export const ESQUEMA = 'bibliadeestudio';
/** A dónde lleva el QR del computador: /play abre Google Play en Android y /instalar en iPhone (public/play.html). */
export const ENLACE_QR = 'https://zarzabiblia.com/play?de=web';

/** Lo que el navegador recuerda del aviso (solo en él, nunca se manda). */
export type RecuerdoInvitar = { cerrada?: string; veces?: number; abierta?: string };

/** Días sin volver a mostrarlo después de cerrarlo la primera vez, y desde la segunda. */
export const PAUSA_PRIMERA = 14;
export const PAUSA_SIGUIENTES = 60;
/** Días sin mostrarlo después de tocar «Abrir»: ya la tiene o fue a buscarla. */
export const PAUSA_ABIERTA = 30;
/** En una ventana angosta del computador la franja quitaría demasiado sitio a la lectura. */
export const ANCHO_COMPUTADOR = 900;

// Donde estorbaría o no tiene sentido: la propia página de instalar, presentar o proyectar, la lectura en vivo, el
// despertador, Deslizar, entrar y crear cuenta, una invitación (ya trae su propio paso) y lo de los cuidadores.
const SIN_AVISO = /^\/(instalar|play|cuidar|despertar|entrar|registro|recuperar|i|unirse|ninos)(\/|$)|^\/vivo\/|^\/video\/|^\/comunidades\/deslizar|\/(presentar|proyectar)$/;

const dias = (desde: string, hasta: string) => Math.round((Date.parse(`${hasta}T12:00:00Z`) - Date.parse(`${desde}T12:00:00Z`)) / 86_400_000);

export type Entorno = {
  hoy: string;
  ruta: string;
  recuerdo: RecuerdoInvitar;
  /** Abierta desde la pantalla de inicio (PWA): ya está «instalada». */
  instalada: boolean;
  dispositivo: Dispositivo;
  /** La app desde cuyo navegador integrado se abrió (Instagram, Facebook…), o null. */
  dentro: string | null;
  ancho: number;
};

/** Qué aviso toca: el de Android, el de iPhone, el del computador o ninguno. */
export function tocaInvitar(e: Entorno): Dispositivo | null {
  if (e.instalada || SIN_AVISO.test(e.ruta)) return null;
  // En el navegador de Instagram o Facebook el iPhone no deja «Agregar a inicio», pero sí se invita: el botón la abre en
  // Safari (enlaceSafari). Antes no salía nada ahí, y es justo por donde llega la mitad de quienes vienen de los reels.
  if (e.dispositivo === 'computador' && e.ancho < ANCHO_COMPUTADOR) return null;
  const { cerrada, veces = 0, abierta } = e.recuerdo;
  if (abierta && dias(abierta, e.hoy) < PAUSA_ABIERTA) return null;
  if (cerrada && dias(cerrada, e.hoy) < (veces > 1 ? PAUSA_SIGUIENTES : PAUSA_PRIMERA)) return null;
  return e.dispositivo;
}

/** Recuerdo nuevo al cerrarlo o al tocar «Abrir». */
export function recordar(antes: RecuerdoInvitar, accion: 'cerrar' | 'abrir', hoy: string): RecuerdoInvitar {
  return accion === 'cerrar' ? { ...antes, cerrada: hoy, veces: (antes.veces ?? 0) + 1 } : { ...antes, abierta: hoy };
}

/**
 * Desde el navegador integrado de Instagram, Facebook o TikTok en el iPhone, abre la misma página en Safari, donde sí se
 * puede «Agregar a inicio». El esquema x-safari-https:// lo entiende iOS 17 o más nuevo; en uno más viejo no pasa nada
 * y quedan los pasos escritos (Toca ••• → «Abrir en el navegador externo»).
 */
export function enlaceSafari(url: string) {
  return url.replace(/^https?:\/\//, 'x-safari-https://');
}

/**
 * Enlace de Android que abre la misma página dentro de la app si ya está instalada (venga de Google Play o del APK, es
 * el mismo paquete) y, si no, la ficha de Google Play con el origen «web» para Play Console. Chrome lo entiende solo
 * al tocarlo; la ruta pasa tal cual porque la app y la web comparten las rutas (src/lib/routes.ts).
 */
export function enlaceAbrirApp(ruta: string, de = 'web') {
  const camino = ruta.split(/[?#]/)[0].replace(/^\/+/, '');
  const referrer = encodeURIComponent(`utm_source=${de}&utm_medium=aviso`);
  const play = `https://play.google.com/store/apps/details?id=${PAQUETE}&referrer=${referrer}`;
  return `intent://${camino}#Intent;scheme=${ESQUEMA};package=${PAQUETE};S.browser_fallback_url=${encodeURIComponent(play)};end`;
}
