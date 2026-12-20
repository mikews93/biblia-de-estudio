// Los botones de Zarza (design system, src/lib/diseno.ts). Toda pantalla nueva usa estos: no se dibujan botones
// propios con Pressable + backgroundColor. La guía con todas las variantes está en /diseno.
//
// La personalidad (Mike, 2026-12-20: «personalidad y animaciones como Ruaj y Rvela»): al tocar, el botón se hunde un
// poco y al soltarlo vuelve con un pequeño latido; el principal suelta una chispa ámbar, como la zarza que arde. Al
// esperar, tres brasas se encienden por turnos en lugar de la ruedita. Al terminar («hecho»), un chulo se dibuja solo.
// Con «reducir movimiento» del teléfono todo eso se queda quieto.
import { ReactNode, useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { IconProps } from '@/components/iconLine';
import { alto, espacio, movimiento, nativo, radio, sombra, tipo, useMenosMovimiento } from '@/lib/diseno';
import { type Colors, isDark, useColors } from '@/lib/theme';

/**
 * - primario: la píldora grafito llena. La acción principal; una por pantalla o tarjeta.
 * - secundario: píldora con borde grafito. La segunda acción junto a la principal.
 * - suave: píldora con fondo suave, sin borde. Acciones de una lista o de una barra.
 * - texto: solo la etiqueta. «Ahora no», «Cancelar», enlaces dentro de una tarjeta.
 * - peligro: borde y texto rojizo para borrar o salir de un grupo.
 */
export type VarianteBoton = 'primario' | 'secundario' | 'suave' | 'texto' | 'peligro';
export type TamanoBoton = 'chico' | 'normal' | 'grande';
/** «cálido» pinta con el ámbar: solo para el Espacio Niños y para marcar algo elegido o encendido. */
export type TonoBoton = 'grafito' | 'calido';

const ROJO = { claro: '#A3352B', oscuro: '#E58A7E' };

/** Fondo, borde y color de la etiqueta de cada variante, con los colores del tema. */
export function pinturaBoton(colors: Colors, variante: VarianteBoton, tono: TonoBoton = 'grafito') {
  const fuerte = tono === 'calido' ? colors.warm : colors.accent;
  const suave = tono === 'calido' ? colors.warmSoft : colors.accentSoft;
  switch (variante) {
    case 'primario':
      return { fondo: fuerte, borde: fuerte, texto: colors.surface };
    case 'secundario':
      return { fondo: 'transparent', borde: fuerte, texto: fuerte };
    case 'suave':
      return { fondo: suave, borde: suave, texto: tono === 'calido' ? colors.warm : colors.text };
    case 'texto':
      return { fondo: 'transparent', borde: 'transparent', texto: fuerte };
    case 'peligro': {
      const rojo = isDark(colors) ? ROJO.oscuro : ROJO.claro;
      return { fondo: 'transparent', borde: rojo, texto: rojo };
    }
  }
}

/**
 * El hundirse y volver de todo lo tocable de Zarza. Devuelve la escala para el transform y los manejadores del
 * Pressable. `cuanto` es cuánto se achica (0.96 = un 4 %).
 */
export function useHundir(cuanto = 0.965) {
  const quieto = useMenosMovimiento();
  const [v] = useState(() => new Animated.Value(1));
  const onPressIn = () => {
    if (quieto) return;
    Animated.timing(v, { toValue: cuanto, duration: movimiento.rapido, easing: movimiento.curva, useNativeDriver: nativo }).start();
  };
  const onPressOut = () => {
    if (quieto) return;
    Animated.spring(v, { toValue: 1, ...movimiento.resorte, useNativeDriver: nativo }).start();
  };
  return { escala: v, onPressIn, onPressOut, quieto };
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type BotonProps = {
  label: string;
  onPress: () => void;
  variante?: VarianteBoton;
  tamano?: TamanoBoton;
  tono?: TonoBoton;
  /** Ícono de línea (src/components/icons.tsx); con «iconoDespues», a la derecha de la etiqueta. */
  icono?: (p: IconProps) => ReactNode;
  iconoDespues?: boolean;
  /** Un ícono ya dibujado, cuando hace falta uno que no es de línea. */
  iconoNodo?: ReactNode;
  /** Tres brasas que se encienden por turnos, y no deja tocar. */
  ocupado?: boolean;
  /** Ya se hizo: un chulo se dibuja delante de la etiqueta. */
  hecho?: boolean;
  disabled?: boolean;
  /** Ocupa todo el ancho de su caja. */
  ancho?: boolean;
  /** Un número sobre el botón (preguntas nuevas, avisos). */
  insignia?: number;
  /** Para pintar fuera del tema (Modo Jóvenes y otras paletas propias): normalmente no hace falta. */
  colors?: Colors;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
};

export function Boton({
  label,
  onPress,
  variante = 'primario',
  tamano = 'normal',
  tono = 'grafito',
  icono: Icono,
  iconoDespues,
  iconoNodo,
  ocupado,
  hecho,
  disabled,
  ancho,
  insignia,
  colors: propios,
  style,
  accessibilityLabel,
  testID,
}: BotonProps) {
  const delTema = useColors();
  const colors = propios ?? delTema;
  const p = pinturaBoton(colors, variante, tono);
  const apagado = disabled || ocupado;
  const medida = MEDIDAS[tamano];
  const { escala, onPressIn, onPressOut, quieto } = useHundir(tamano === 'grande' ? 0.955 : 0.965);
  const [chispa] = useState(() => new Animated.Value(0));
  const encender = () => {
    onPressIn();
    if (quieto || variante !== 'primario') return;
    chispa.setValue(0);
    Animated.timing(chispa, { toValue: 1, duration: movimiento.lento, easing: movimiento.curva, useNativeDriver: nativo }).start();
  };
  const icono = hecho ? (
    <ChuloQueSeDibuja color={p.texto} size={medida.icono + 1} quieto={quieto} />
  ) : Icono ? (
    <Icono color={p.texto} size={medida.icono} strokeWidth={2} />
  ) : (
    iconoNodo
  );
  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={encender}
      onPressOut={onPressOut}
      disabled={apagado}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!apagado, busy: !!ocupado }}
      testID={testID}
      style={[
        styles.base,
        variante === 'texto'
          ? styles.texto
          : { minHeight: medida.alto, paddingHorizontal: medida.lado, backgroundColor: p.fondo, borderColor: p.borde },
        ancho && styles.ancho,
        apagado && styles.apagado,
        style,
        { transform: [{ scale: escala }] },
      ]}
    >
      {variante === 'primario' && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.chispa,
            {
              borderColor: colors.warm,
              opacity: chispa.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.9, 0] }),
              transform: [
                { scaleX: chispa.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) },
                { scaleY: chispa.interpolate({ inputRange: [0, 1], outputRange: [1, 1.25] }) },
              ],
            },
          ]}
        />
      )}
      {ocupado ? (
        <Brasas color={p.texto} quieto={quieto} />
      ) : (
        <View style={styles.fila}>
          {icono && !iconoDespues && icono}
          <Text style={[tipo.boton, { color: p.texto, fontSize: medida.letra }]} numberOfLines={2}>
            {label}
          </Text>
          {icono && iconoDespues && icono}
        </View>
      )}
      {!!insignia && <Insignia n={insignia} colors={colors} />}
    </AnimatedPressable>
  );
}

/** Botón redondo con solo un ícono (cerrar, preguntas, más). Siempre con accessibilityLabel. */
export function BotonIcono({
  icono: Icono,
  onPress,
  accessibilityLabel,
  variante = 'superficie',
  tamano = alto.icono,
  flota,
  insignia,
  colors: propios,
  hitSlop = 8,
  style,
  testID,
}: {
  icono: (p: IconProps) => ReactNode;
  onPress: () => void;
  accessibilityLabel: string;
  /** superficie: círculo claro con borde fino. suave: fondo suave. primario: grafito lleno. nada: solo el ícono. */
  variante?: 'superficie' | 'suave' | 'primario' | 'nada';
  tamano?: number;
  /** Con sombra, cuando flota sobre el contenido. */
  flota?: boolean;
  insignia?: number;
  colors?: Colors;
  hitSlop?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const delTema = useColors();
  const colors = propios ?? delTema;
  const { escala, onPressIn, onPressOut } = useHundir(0.9);
  const fondo =
    variante === 'primario' ? colors.accent : variante === 'suave' ? colors.accentSoft : variante === 'superficie' ? colors.surface : 'transparent';
  const color = variante === 'primario' ? colors.surface : colors.text;
  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      hitSlop={hitSlop}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[
        styles.redondo,
        { width: tamano, height: tamano, borderRadius: tamano / 2, backgroundColor: fondo },
        variante === 'superficie' && { borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth },
        flota && sombra.flota,
        style,
        { transform: [{ scale: escala }] },
      ]}
    >
      <Icono color={color} size={Math.round(tamano * 0.42)} />
      {!!insignia && <Insignia n={insignia} colors={colors} />}
    </AnimatedPressable>
  );
}

/** El numerito ámbar de algo nuevo (acento activo). Entra con un pequeño latido. */
export function Insignia({ n, colors }: { n: number; colors: Colors }) {
  const quieto = useMenosMovimiento();
  const [v] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (quieto) return;
    v.setValue(0.4);
    Animated.spring(v, { toValue: 1, ...movimiento.resorte, useNativeDriver: nativo }).start();
  }, [n, quieto, v]);
  return (
    <Animated.View style={[styles.insignia, { backgroundColor: colors.warm, borderColor: colors.surface, transform: [{ scale: v }] }]}>
      <Text style={styles.insigniaTexto}>{n > 99 ? '99+' : n}</Text>
    </Animated.View>
  );
}

/** Tres brasas que se encienden por turnos: la espera de Zarza (en lugar de la ruedita). */
export function Brasas({ color, quieto, size = 7 }: { color: string; quieto?: boolean; size?: number }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (quieto) return;
    const bucle = Animated.loop(Animated.timing(v, { toValue: 3, duration: 1200, easing: (x) => x, useNativeDriver: nativo }));
    bucle.start();
    return () => bucle.stop();
  }, [quieto, v]);
  return (
    <View style={styles.brasas} accessibilityLabel="Cargando" testID="brasas">
      {[0, 1, 2].map((i) => {
        // Cada brasa brilla en su tercio del ciclo y se apaga en los otros dos.
        const opacity = quieto
          ? 0.7
          : v.interpolate({
              inputRange: [0, 0.5, 1, 1.5, 2, 2.5, 3],
              outputRange: [0, 0.5, 1, 1.5, 2, 2.5, 3].map((x) => {
                const d = Math.min(Math.abs(x - (i + 0.5)), 3 - Math.abs(x - (i + 0.5)));
                return d < 0.6 ? 1 : 0.3;
              }),
            });
        return <Animated.View key={i} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, opacity }} />;
      })}
    </View>
  );
}

const AnimatedPath = Animated.createAnimatedComponent(Path);
const LARGO_CHULO = 22;

/** Un chulo que se dibuja solo, de izquierda a derecha (al terminar algo). */
export function ChuloQueSeDibuja({ color, size = 18, quieto }: { color: string; size?: number; quieto?: boolean }) {
  const [v] = useState(() => new Animated.Value(quieto ? 0 : LARGO_CHULO));
  useEffect(() => {
    if (quieto) return;
    Animated.timing(v, { toValue: 0, duration: movimiento.lento, easing: movimiento.curva, useNativeDriver: false }).start();
  }, [quieto, v]);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <AnimatedPath
        d="M5 12.5l4.5 4.5L19 7.5"
        stroke={color}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={`${LARGO_CHULO} ${LARGO_CHULO}`}
        strokeDashoffset={v}
      />
    </Svg>
  );
}

/** Una fila de botones que pasa a la línea siguiente si no caben. */
export function FilaBotones({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.filaBotones, style]}>{children}</View>;
}

const MEDIDAS = {
  chico: { alto: alto.botonChico, lado: 14, letra: 13.5, icono: 15 },
  normal: { alto: alto.boton, lado: 20, letra: 15, icono: 17 },
  grande: { alto: alto.botonGrande, lado: 24, letra: 17, icono: 19 },
} as const;

const styles = StyleSheet.create({
  base: {
    borderRadius: radio.pildora,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  texto: { borderWidth: 0, paddingVertical: espacio.xs, paddingHorizontal: espacio.xs, minHeight: 0 },
  ancho: { alignSelf: 'stretch' },
  apagado: { opacity: 0.45 },
  fila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  chispa: { position: 'absolute', top: -3, bottom: -3, left: -3, right: -3, borderRadius: radio.pildora + 3, borderWidth: 2 },
  brasas: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 20 },
  redondo: { alignItems: 'center', justifyContent: 'center' },
  insignia: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  insigniaTexto: { color: '#fff', fontSize: 11, fontWeight: '800' },
  filaBotones: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, alignItems: 'center' },
});
