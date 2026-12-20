/**
 * El design system de Zarza: las medidas que comparten todas las pantallas. Los colores de los cuatro temas viven en
 * src/lib/theme.ts; aquí van el espaciado, las esquinas, la letra y los altos. Los botones están en
 * src/components/ds/Boton.tsx y la página que lo enseña todo es /diseno (src/app/diseno.tsx).
 *
 * Reglas (Mike, 2026-12-20, «esos botones no van con el estilo de la app»):
 * - El botón principal es una píldora grafito (colors.accent) con la etiqueta en 700/15. Uno por pantalla o tarjeta.
 * - El ámbar (colors.warm) es solo para acentos activos: lo elegido, lo de hoy, un aviso. Nunca para el botón de
 *   siempre. La excepción es el Espacio Niños, que usa el tono «cálido».
 * - Sin degradados ni colores inventados en los botones: si hace falta otro aspecto, se añade una variante aquí.
 */
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Easing, Platform, StyleSheet } from 'react-native';

import { sans, serif } from './theme';

/** Escala de espaciado (múltiplos de 4). Para margin, padding y gap. */
export const espacio = {
  /** 4: entre un ícono y su número. */
  xxs: 4,
  /** 8: entre chips, entre líneas de una fila. */
  xs: 8,
  /** 12: dentro de una fila de botones. */
  s: 12,
  /** 16: el relleno de una tarjeta. */
  m: 16,
  /** 20: el margen de la pantalla en el teléfono. */
  l: 20,
  /** 24: entre bloques. */
  xl: 24,
  /** 32: entre secciones. */
  xxl: 32,
  /** 48: antes de un pie o un cierre. */
  xxxl: 48,
} as const;

/** Esquinas. */
export const radio = {
  /** 8: etiquetas pequeñas, barras. */
  chico: 8,
  /** 12: campos de texto y filas tocables. */
  campo: 12,
  /** 16: tarjetas. */
  tarjeta: 16,
  /** 20: hojas que suben y tarjetas grandes. */
  hoja: 20,
  /** 24: los botones (píldora). */
  pildora: 24,
  /** Círculos y pastillas de cualquier alto. */
  redondo: 999,
} as const;

/** Altos mínimos: nada tocable baja de 44 (guía de accesibilidad de Apple y Google). */
export const alto = {
  botonChico: 36,
  boton: 46,
  botonGrande: 56,
  icono: 44,
} as const;

/** Ancho máximo del contenido en tablets y computador. */
export const anchoLectura = 640;

/** La escala de letra. Los títulos van en serif, como la Biblia; lo demás en la letra del sistema. */
export const tipo = StyleSheet.create({
  /** Título de pantalla. */
  titulo: { fontFamily: serif, fontSize: 28, lineHeight: 34, fontWeight: '700' },
  /** Título de una sección o de una tarjeta grande. */
  subtitulo: { fontFamily: serif, fontSize: 21, lineHeight: 27, fontWeight: '700' },
  /** Texto corrido. */
  cuerpo: { fontFamily: sans, fontSize: 15, lineHeight: 22 },
  /** Notas al pie y textos de apoyo. */
  pequeno: { fontFamily: sans, fontSize: 13, lineHeight: 18 },
  /** Etiqueta en mayúsculas sobre un bloque («HOY», «TU RACHA»). */
  etiqueta: { fontFamily: sans, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  /** La etiqueta de un botón. */
  boton: { fontFamily: sans, fontSize: 15, fontWeight: '700' },
});

/** Sombras: una sola para lo que flota sobre el contenido. */
export const sombra = {
  flota: { boxShadow: '0 6px 20px rgba(0,0,0,0.10)' },
  tarjeta: { boxShadow: '0 6px 24px rgba(0,0,0,0.08)' },
} as const;

/** Lo que se ve al tocar algo: se apaga un poco. */
export const presionado = { opacity: 0.82 } as const;

/**
 * Movimiento. Una sola curva y tres duraciones para toda la app (como Rvela), y quieto cuando el teléfono pide
 * «reducir movimiento» (como Ruaj). La imagen de Zarza es la zarza que arde y no se consume: las cosas se encienden
 * suave, como una brasa, y nunca rebotan de forma caricaturesca (salvo el Espacio Niños).
 */
export const movimiento = {
  /** Lo que responde al dedo: hundirse al tocar. */
  rapido: 120,
  /** Lo que aparece o cambia de estado. */
  normal: 220,
  /** Lo que celebra: el chulo que se dibuja, la chispa. */
  lento: 420,
  /** La curva de la casa: arranca decidida y se posa despacio. */
  curva: Easing.bezier(0.22, 1, 0.36, 1),
  /** El resorte al soltar un botón: vuelve con un pequeño latido. */
  resorte: { damping: 14, stiffness: 260, mass: 0.6 },
} as const;

/** El controlador nativo de animaciones no existe en la web. */
export const nativo = Platform.OS !== 'web';

let menos = false;
const oyentes = new Set<(v: boolean) => void>();
AccessibilityInfo.isReduceMotionEnabled?.()
  .then((v) => {
    menos = v;
    oyentes.forEach((l) => l(v));
  })
  .catch(() => {});
AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v: boolean) => {
  menos = v;
  oyentes.forEach((l) => l(v));
});

/** true si el teléfono pide menos movimiento: entonces nada se anima, solo cambia. */
export function useMenosMovimiento() {
  const [v, setV] = useState(menos);
  useEffect(() => {
    oyentes.add(setV);
    return () => {
      oyentes.delete(setV);
    };
  }, []);
  return v;
}
