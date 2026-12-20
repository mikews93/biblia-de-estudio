// El fuego de Zarza, en piezas que comparten el botón fuego, Amén y el doble toque de Deslizar. Viene de la guía de
// diseño (artifact de Mike, 2026-12-20): «una brasa, no un botón amarillo», y al decir Amén «no sale el logo: sale
// fuego». Las lenguas crecen desde abajo, parpadean y se apagan subiendo; la brasa respira despacio.
import { useEffect, useId, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { llama, movimiento, nativo } from '@/lib/diseno';

/** Una lengua de llama (viewBox 0 0 20 40), la misma de la guía. */
export const LENGUA = 'M10 40 C3.5 34 1.5 26 5 18.5 C6.5 22.5 8.5 24 9 24.5 C8 16 11 8.5 15.5 2 C15 10 19 15.5 19 25.5 C19 33.5 15 39 10 40 Z';

/** x: de 0 a 1 a lo ancho · alto en px · d: retraso en ms. */
export type ItemLengua = { x: number; alto: number; d: number };
/** Pequeñas, para que asomen por el borde de arriba de Amén: sutil, sin perder la seriedad (Mike, 2026-12-20). */
export const LENGUAS_AMEN: ItemLengua[] = [
  { x: 0.1, alto: 11, d: 60 },
  { x: 0.32, alto: 16, d: 0 },
  { x: 0.52, alto: 19, d: 90 },
  { x: 0.72, alto: 15, d: 30 },
  { x: 0.92, alto: 11, d: 120 },
];
export const LENGUAS_GRANDE: ItemLengua[] = [
  { x: 0.14, alto: 70, d: 60 },
  { x: 0.32, alto: 118, d: 0 },
  { x: 0.5, alto: 150, d: 40 },
  { x: 0.68, alto: 112, d: 20 },
  { x: 0.86, alto: 74, d: 90 },
];

function Lengua({ item, duracion, id }: { item: ItemLengua; duracion: number; id: string }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: duracion, delay: item.d, easing: movimiento.curvaFuego, useNativeDriver: nativo }).start();
  }, [v, duracion, item.d]);
  const ancho = item.alto / 2;
  const k = [0, 0.14, 0.28, 0.44, 0.6, 1];
  return (
    <Animated.View
      style={{
        position: 'absolute',
        bottom: 0,
        left: `${item.x * 100}%`,
        marginLeft: -ancho / 2,
        width: ancho,
        height: item.alto,
        transformOrigin: 'bottom',
        opacity: v.interpolate({ inputRange: [0, 0.14, 0.6, 1], outputRange: [0, 1, 1, 0] }),
        transform: [
          { translateY: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 0, -12] }) },
          { scaleX: v.interpolate({ inputRange: k, outputRange: [0.5, 1, 0.92, 1, 0.9, 0.4] }) },
          { scaleY: v.interpolate({ inputRange: k, outputRange: [0.001, 1.12, 0.86, 1.04, 0.92, 0.3] }) },
        ],
      }}
    >
      <Svg width={ancho} height={item.alto} viewBox="0 0 20 40" preserveAspectRatio="none">
        <Path d={LENGUA} fill={`url(#${id})`} />
        <G x={5.5} y={17} scale={0.45}>
          <Path d={LENGUA} fill={llama.luz} opacity={0.85} />
        </G>
      </Svg>
    </Animated.View>
  );
}

/**
 * Lenguas que nacen en el borde de abajo de esta caja (de alto 0: se pone en la base de lo que arde) y suben. Para
 * volver a encenderlas, cambiar su `key`.
 */
export function Lenguas({ items, duracion = 1000, style }: { items: ItemLengua[]; duracion?: number; style?: object }) {
  const id = `zf${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <View pointerEvents="none" style={[styles.lenguas, style]}>
      <Svg width={0} height={0} style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="1" x2="0" y2="0">
            <Stop offset="0" stopColor={llama.profunda} />
            <Stop offset="0.45" stopColor={llama.cuerpo} />
            <Stop offset="0.85" stopColor={llama.oro} />
            <Stop offset="1" stopColor={llama.luz} />
          </LinearGradient>
        </Defs>
      </Svg>
      {items.map((item, i) => (
        <Lengua key={i} item={item} duracion={duracion} id={id} />
      ))}
    </View>
  );
}

/** Relleno de fuego (de abajo arriba: hondo, llama, oro), para que un botón entero arda. */
export function Relleno() {
  const id = `zr${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 10 10" style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="1" x2="0" y2="0">
          <Stop offset="0" stopColor={llama.profunda} />
          <Stop offset="0.5" stopColor={llama.cuerpo} />
          <Stop offset="1" stopColor={llama.oro} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={10} height={10} fill={`url(#${id})`} />
    </Svg>
  );
}

/**
 * El fondo del botón fuego: una brasa (rojo hondo a casi café) con un fuego que respira desde el borde de abajo.
 * `b`: de 0 a 1 es el respiro; 2 es tocado (el fuego sube y llena el botón). Va dentro de una píldora con overflow oculto.
 */
export function FondoBrasa({ b, alto }: { b: Animated.Value; alto: number }) {
  const id = `zb${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <>
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 10 10" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={llama.profunda} />
            <Stop offset="1" stopColor={llama.ascua} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={10} height={10} fill={`url(#${id}f)`} />
      </Svg>
      <Animated.View
        style={[
          styles.respiro,
          {
            opacity: b.interpolate({ inputRange: [0, 1, 2], outputRange: [0.35, 0.8, 0.95] }),
            transform: [
              { translateY: b.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 0, -0.3 * alto] }) },
              { scaleX: b.interpolate({ inputRange: [0, 1, 2], outputRange: [0.98, 1.03, 1] }) },
              { scaleY: b.interpolate({ inputRange: [0, 1, 2], outputRange: [0.98, 1.03, 1.5] }) },
            ],
          },
        ]}
      >
        <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
          <Defs>
            <RadialGradient id={`${id}r`} cx="50" cy="100" rx="50" ry="50" gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={llama.oro} />
              <Stop offset="0.38" stopColor={llama.cuerpo} />
              <Stop offset="1" stopColor={llama.cuerpo} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={100} height={100} fill={`url(#${id}r)`} />
        </Svg>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  lenguas: { position: 'absolute', height: 0, overflow: 'visible' },
  respiro: { position: 'absolute', left: '-15%', right: '-15%', bottom: '-25%', height: '140%', transformOrigin: 'bottom' },
});
