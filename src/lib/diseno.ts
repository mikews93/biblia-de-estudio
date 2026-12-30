/**
 * El design system de Zarza en código: las medidas que comparten todas las pantallas. Los colores de los cuatro temas
 * viven en src/lib/theme.ts; aquí van el espaciado, las esquinas, la letra, las sombras y el movimiento. Los
 * componentes están en src/components/ds y la guía viva es /diseno (src/app/diseno.tsx).
 *
 * Los valores son los de la guía «Zarza · design system» (artifact 53Hxn9jNHCZQFxkcawfnHp, tokens.json), que salió de
 * investigar Material 3 Expressive, Apple, Carbon, la tecnología calmada, Norman, Rams y el *ma*, y de Ruaj y Rvela.
 *
 * Reglas (Mike, 2026-12-20: «esos botones no van con el estilo de la app», «personalidad y animaciones»):
 * - El botón principal es una píldora grafito (colors.accent) con la etiqueta en 700/15. Uno por pantalla o tarjeta.
 * - El ámbar (colors.warm) es solo para lo vivo: lo elegido, lo de hoy, un Amén dado. El fuego (`llama`) solo en el
 *   logo, el botón «fuego» (uno por pantalla, para sembrar o celebrar) y las ceremonias. Si todo arde, nada arde.
 * - Sin colores ni medidas escritos a mano en las pantallas: si hace falta algo nuevo, se añade aquí.
 */
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Easing, Platform, StyleSheet } from 'react-native';

import { type Colors, isDark, sans, serif } from './theme';

/** Escala de espaciado (pasos de 4). Para margin, padding y gap. Nombres de la guía: space-1 … space-10. */
export const espacio = {
  /** 4 (space-1): entre un ícono y su número. */
  xxs: 4,
  /** 8 (space-2): entre ícono y texto en un botón; líneas de una lista apretada. */
  xs: 8,
  /** 12 (space-3): entre chips y botones vecinos. */
  s: 12,
  /** 16 (space-4): margen de pantalla en el teléfono; tarjetas pequeñas. */
  m: 16,
  /** 20 (space-5): el relleno de una tarjeta. */
  l: 20,
  /** 24 (space-6): botón grande, portada. */
  xl: 24,
  /** 32 (space-8): entre secciones. */
  xxl: 32,
  /** 40 (space-10): antes del cierre de una pantalla larga. */
  xxxl: 40,
} as const;

/** Esquinas. Hoy el código mezcla 10, 12, 14, 16, 18, 20 y 24: todo pasa a esta escala. */
export const radio = {
  /** 10 (radius-sm): sellos pequeños, miniaturas. */
  chico: 10,
  /** 16 (radius-md): campos, avisos, tarjetas dentro de tarjetas. */
  campo: 16,
  /** 20 (radius-lg): tarjetas. */
  tarjeta: 20,
  /** 28 (radius-xl): hojas que suben y la portada de una pantalla. */
  hoja: 28,
  /** Píldora (radius-full): todo lo que se toca. */
  pildora: 999,
  redondo: 999,
} as const;

/** Altos: nada tocable baja de 44 de zona (Apple y Google); la píldora chica lleva margen alrededor. */
export const alto = {
  botonChico: 36,
  boton: 48,
  botonGrande: 56,
  icono: 44,
} as const;

/** Ancho máximo del texto en tablets y computador (unos 70 caracteres por línea). */
export const anchoLectura = 640;

/**
 * La escala de letra. Serif para la Palabra y los títulos, como la Biblia impresa; la letra del sistema para la
 * interfaz, porque pesa poco y se lee bien en cualquier teléfono. Nunca menos de 13 salvo el sobretítulo.
 */
export const tipo = StyleSheet.create({
  /** Un título por pantalla grande (la portada de un plan). */
  display: { fontFamily: serif, fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -0.3 },
  /** Título de pantalla y del capítulo. */
  titulo: { fontFamily: serif, fontSize: 26, lineHeight: 32, fontWeight: '700' },
  /** El versículo del día y las citas destacadas. */
  versiculo: { fontFamily: serif, fontSize: 22, lineHeight: 32 },
  /** El texto bíblico (19 es el tamaño por defecto; cada quien lo cambia en Ajustes). */
  lectura: { fontFamily: serif, fontSize: 19, lineHeight: 30 },
  /** Títulos de sección dentro de una pantalla. */
  encabezado: { fontFamily: sans, fontSize: 20, lineHeight: 26, fontWeight: '700' },
  /** Texto de interfaz y explicaciones. */
  cuerpo: { fontFamily: sans, fontSize: 16, lineHeight: 24 },
  /** Botones, chips, pestañas. */
  etiqueta: { fontFamily: sans, fontSize: 15, lineHeight: 20, fontWeight: '700' },
  /** Ayudas bajo un botón, referencias, datos. */
  nota: { fontFamily: sans, fontSize: 13, lineHeight: 18, fontWeight: '500' },
  /** Rótulo en mayúsculas encima de una tarjeta («VERSÍCULO DEL DÍA»), en warm o muted. */
  sobretitulo: { fontFamily: sans, fontSize: 11, lineHeight: 14, fontWeight: '700', letterSpacing: 0.9, textTransform: 'uppercase' },
});

/** El fuego del logo (assets/icono/llama.svg): igual en los cuatro temas. Nunca como color de texto. */
export const llama = {
  profunda: '#B83A12',
  cuerpo: '#F08A2C',
  oro: '#FFD27A',
  luz: '#FFF1C9',
  /** La brasa apagada, casi café: el fondo de abajo del botón fuego. */
  ascua: '#4E1707',
  /** Texto sobre el fuego (7:1). */
  sobre: '#2A1406',
} as const;

/** Sombras: en los temas oscuros casi no se ven y separa la superficie. */
export function sombras(colors: Colors) {
  const oscuro = isDark(colors);
  return {
    /** Tarjetas. */
    tarjeta: { boxShadow: oscuro ? '0 1px 2px rgba(0,0,0,0.5)' : '0 1px 2px rgba(28,27,25,0.05), 0 6px 16px rgba(28,27,25,0.05)' },
    /** Hojas, avisos flotantes, la barra de pestañas. */
    flota: { boxShadow: oscuro ? '0 2px 6px rgba(0,0,0,0.6), 0 16px 40px rgba(0,0,0,0.5)' : '0 2px 6px rgba(28,27,25,0.08), 0 16px 40px rgba(28,27,25,0.10)' },
    /** El resplandor del botón fuego. Solo ahí. */
    brasa: { boxShadow: oscuro ? '0 6px 24px rgba(232,164,92,0.30)' : '0 6px 20px rgba(240,138,44,0.35)' },
  };
}

/**
 * La hoja del Taller (2026-12-28, «manuscrito»): una página de papel sobre piedra, con la letra serif de lo escrito.
 * En los temas oscuros el papel es la superficie de siempre.
 */
export function papel(colors: Colors) {
  const oscuro = isDark(colors);
  return {
    /** Detrás de la página. */
    fondo: oscuro ? colors.background : '#F3F0EA',
    /** La página. */
    pagina: oscuro ? colors.surface : '#FFFEFB',
    /** Lo que se escribe, en serif. */
    letra: { fontFamily: serif, fontSize: 18, lineHeight: 29 },
    /** La línea al lado de un versículo. */
    linea: colors.warm,
    /** Una caja apenas marcada dentro de la página (las notas para uno mismo). */
    suave: oscuro ? 'rgba(255,255,255,0.05)' : '#F7F4EE',
    sombra: { boxShadow: oscuro ? '0 1px 2px rgba(0,0,0,0.5)' : '0 1px 2px rgba(28,27,25,0.06), 0 12px 32px rgba(28,27,25,0.07)' },
    /** La barra flotante: grafito en claro, superficie alta en oscuro. */
    barra: oscuro ? '#2C2B29' : '#23211E',
    sobreBarra: '#F3F0EA',
  };
}

/** Las sombras del tema claro, para lo que no tiene los colores a mano. */
export const sombra = {
  flota: { boxShadow: '0 2px 6px rgba(28,27,25,0.08), 0 16px 40px rgba(28,27,25,0.10)' },
  tarjeta: { boxShadow: '0 1px 2px rgba(28,27,25,0.05), 0 6px 16px rgba(28,27,25,0.05)' },
} as const;

/**
 * Movimiento: «lo que tocas responde, y solo tres cosas celebran» (Amén, el logro y la semilla). Como en Carbon, hay
 * movimiento «de tarea» (rápido, casi no se nota) y «de momento» (más lento, solo cuando algo importa). Una curva
 * principal para todo (como Rvela) y todo quieto cuando el teléfono pide «reducir movimiento» (como Ruaj).
 */
export const movimiento = {
  /** 90 ms: hundirse al tocar. Tiene que sentirse inmediato. */
  presion: 90,
  /** 160 ms: color, opacidad, chips. */
  rapido: 160,
  /** 280 ms: volver del toque; entradas pequeñas. */
  normal: 280,
  /** 480 ms: hojas, pestañas, un trazo que se dibuja. */
  lento: 480,
  /** 900 ms: solo Amén, el logro y la semilla. */
  ceremonia: 900,
  /** ease-out: todo lo que entra o responde. Arranca rápido y se posa. La curva por defecto. */
  curva: Easing.bezier(0.16, 1, 0.3, 1),
  /** ease-spring: un chip elegido, una hoja que brota. Pasa un poco y vuelve. */
  curvaResorte: Easing.bezier(0.34, 1.56, 0.64, 1),
  /** ease-in-out: lo que viaja de un lugar a otro y la brasa que respira. */
  curvaViaje: Easing.bezier(0.65, 0, 0.35, 1),
  /** ease-fire: la llama y las chispas al subir. */
  curvaFuego: Easing.bezier(0.2, 0.7, 0.2, 1),
  /** El resorte al soltar un botón: vuelve con un pequeño rebote. */
  resorte: { damping: 13, stiffness: 300, mass: 0.6 },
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

/** true si el teléfono pide menos movimiento: entonces nada se hunde, ni rebota, ni respira; solo cambia. */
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

/**
 * Un toque de vibración con cada gesto (la guía, sección Movimiento). Por ahora solo en la web (Chrome de Android):
 * en la app la vibración nativa pide el permiso VIBRATE y, en iPhone, dura siempre 400 ms, así que allí espera a
 * expo-haptics, que obliga a compilar la app de nuevo.
 */
export function vibrar(gesto: 'toque' | 'fuego' | 'elegir' | 'logro' | 'amen' | 'sembrar') {
  if (Platform.OS !== 'web') return;
  const patron = { toque: 6, fuego: 12, elegir: 4, logro: 10, amen: [8, 40, 12], sembrar: [10, 60, 18] }[gesto];
  try {
    (globalThis.navigator as Navigator | undefined)?.vibrate?.(patron);
  } catch {
    // El navegador no deja vibrar: no pasa nada.
  }
}
