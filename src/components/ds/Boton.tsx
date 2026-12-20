// Los botones de Zarza (design system, src/lib/diseno.ts). Toda pantalla nueva usa estos: no se dibujan botones
// propios con Pressable + backgroundColor. La guía con todas las variantes está en /diseno.
//
// La personalidad (Mike, 2026-12-20: «personalidad y animaciones como Ruaj y Rvela»): al tocar, el botón se hunde a
// 0,96 en 90 ms y vuelve con un pequeño rebote, con un toque de vibración. El botón «fuego» es una brasa con un
// fuego que respira desde abajo y sube a llenarlo al tocarlo. Al esperar, tres ascuas suben y bajan por turnos en lugar de la ruedita;
// al terminar («hecho»), un chulo se dibuja solo. Con «reducir movimiento» del teléfono todo se queda quieto.
import { ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { IconProps } from '@/components/iconLine';
import { FondoBrasa } from './Llamarada';
import { alto, espacio, llama, movimiento, nativo, radio, sombras, tipo, useMenosMovimiento, vibrar } from '@/lib/diseno';
import { type Colors, useColors } from '@/lib/theme';

/**
 * - primario: la píldora grafito llena (accent, texto onAccent). La acción principal; una por pantalla o tarjeta.
 * - fuego: una brasa, no un botón amarillo: rojo hondo a casi café, texto crema y un fuego que respira desde abajo;
 *   al tocarlo el fuego sube y lo llena. UNA por pantalla, y solo para sembrar o celebrar. Si todo arde, nada arde.
 * - secundario: fondo suave (accentSoft) con texto. La segunda acción.
 * - contorno: transparente con borde. Acciones que no deben pesar («Ya lo leí»).
 * - quieto: solo la etiqueta. «Ahora no», «Cancelar».
 * - peligro: borde y texto danger, para borrar o salir de un grupo.
 */
export type VarianteBoton = 'primario' | 'fuego' | 'secundario' | 'contorno' | 'quieto' | 'peligro';
export type TamanoBoton = 'chico' | 'normal' | 'grande';
/** «cálido» pinta con el ámbar: solo para el Espacio Niños y para marcar algo elegido o encendido. */
export type TonoBoton = 'grafito' | 'calido';

/** Fondo, borde y color de la etiqueta de cada variante, con los colores del tema. */
export function pinturaBoton(colors: Colors, variante: VarianteBoton, tono: TonoBoton = 'grafito') {
  const fuerte = tono === 'calido' ? colors.warm : colors.accent;
  const sobre = tono === 'calido' ? colors.onWarm : colors.onAccent;
  const suave = tono === 'calido' ? colors.warmSoft : colors.accentSoft;
  switch (variante) {
    case 'primario':
      return { fondo: fuerte, borde: fuerte, texto: sobre };
    case 'fuego':
      // Una brasa (Mike, 2026-12-20: nada de botón amarillo). El fondo lo pinta FondoBrasa.
      return { fondo: llama.profunda, borde: 'transparent', texto: llama.luz };
    case 'secundario':
      return { fondo: suave, borde: suave, texto: tono === 'calido' ? colors.warm : colors.text };
    case 'contorno':
      return { fondo: 'transparent', borde: tono === 'calido' ? colors.warm : colors.border, texto: tono === 'calido' ? colors.warm : colors.text };
    case 'quieto':
      return { fondo: 'transparent', borde: 'transparent', texto: fuerte };
    case 'peligro':
      return { fondo: 'transparent', borde: colors.danger, texto: colors.danger };
  }
}

/**
 * El hundirse y volver de todo lo tocable de Zarza. Devuelve la escala para el transform y los manejadores del
 * Pressable. `cuanto` es cuánto se achica (0.96 = un 4 %).
 */
export function useHundir(cuanto = 0.96, gesto: Parameters<typeof vibrar>[0] | null = 'toque') {
  const quieto = useMenosMovimiento();
  const [v] = useState(() => new Animated.Value(1));
  const onPressIn = () => {
    if (gesto) vibrar(gesto);
    if (quieto) return;
    Animated.timing(v, { toValue: cuanto, duration: movimiento.presion, easing: movimiento.curva, useNativeDriver: nativo }).start();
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
  /** «link» cuando el botón lleva a otra pantalla o a otro sitio, para lectores de pantalla. */
  rol?: 'button' | 'link';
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
  rol = 'button',
  testID,
}: BotonProps) {
  const delTema = useColors();
  const colors = propios ?? delTema;
  const p = pinturaBoton(colors, variante, tono);
  const apagado = disabled || ocupado;
  const medida = MEDIDAS[tamano];
  const fuego = variante === 'fuego';
  const { escala, onPressIn, onPressOut, quieto } = useHundir(0.96, fuego ? 'fuego' : 'toque');
  // El fuego del botón fuego respira desde abajo (2,8 s); al tocarlo sube y lo llena (b = 2).
  const [brasa] = useState(() => new Animated.Value(0));
  const [tocado, setTocado] = useState(false);
  const respiro = useRef<Animated.CompositeAnimation | null>(null);
  useEffect(() => {
    if (!fuego || quieto || tocado) return;
    const bucle = Animated.loop(
      Animated.sequence([
        Animated.timing(brasa, { toValue: 1, duration: 1400, easing: movimiento.curvaViaje, useNativeDriver: nativo }),
        Animated.timing(brasa, { toValue: 0, duration: 1400, easing: movimiento.curvaViaje, useNativeDriver: nativo }),
      ]),
    );
    respiro.current = bucle;
    bucle.start();
    return () => bucle.stop();
  }, [fuego, quieto, tocado, brasa]);
  const encender = () => {
    onPressIn();
    if (!fuego || quieto) return;
    // Primero se para el respiro: si se parara después, cortaría también el fuego que sube.
    respiro.current?.stop();
    respiro.current = null;
    setTocado(true);
    Animated.timing(brasa, { toValue: 2, duration: movimiento.rapido, easing: movimiento.curvaFuego, useNativeDriver: nativo }).start();
  };
  const icono = hecho ? (
    <ChuloQueSeDibuja color={p.texto} size={medida.icono + 1} quieto={quieto} />
  ) : Icono ? (
    <Icono color={fuego ? llama.oro : p.texto} size={medida.icono} strokeWidth={2} />
  ) : (
    iconoNodo
  );
  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={encender}
      onPressOut={() => {
        onPressOut();
        if (fuego && !quieto)
          Animated.timing(brasa, { toValue: 0, duration: movimiento.lento, delay: movimiento.rapido, easing: movimiento.curva, useNativeDriver: nativo }).start(() =>
            setTocado(false),
          );
      }}
      disabled={apagado}
      accessibilityRole={rol}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!apagado, busy: !!ocupado }}
      testID={testID}
      style={[
        styles.base,
        variante === 'quieto'
          ? styles.texto
          : { minHeight: medida.alto, paddingHorizontal: medida.lado, backgroundColor: p.fondo, borderColor: p.borde },
        ancho && styles.ancho,
        apagado && styles.apagado,
        style,
        { transform: [{ scale: escala }] },
      ]}
    >
      {fuego && (
        <>
          <Animated.View
            pointerEvents="none"
            style={[styles.halo, { opacity: brasa.interpolate({ inputRange: [0, 1, 2], outputRange: [0.6, 0.9, 1] }) }, sombras(colors).brasa]}
          />
          <View pointerEvents="none" style={[styles.capa, { borderRadius: radio.pildora, overflow: 'hidden' }]}>
            <FondoBrasa b={brasa} alto={medida.alto} />
          </View>
        </>
      )}
      {/* Al esperar, la etiqueta se queda (invisible) para que el botón no cambie de ancho, y las brasas van encima. */}
      <View style={[styles.fila, styles.encimaDelFuego, ocupado && styles.oculto]}>
        {icono && !iconoDespues && icono}
        <Text style={[tipo.etiqueta, { color: p.texto, fontSize: medida.letra }]} numberOfLines={2}>
          {label}
        </Text>
        {icono && iconoDespues && icono}
      </View>
      {ocupado && (
        <View style={styles.encima} pointerEvents="none">
          <Brasas color={p.texto} quieto={quieto} />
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
  const color = variante === 'primario' ? colors.onAccent : colors.text;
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
        flota && sombras(colors).flota,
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

/** Tres ascuas que suben y se encienden por turnos: la espera de Zarza (en lugar de la ruedita). */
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
        const translateY = quieto
          ? 0
          : v.interpolate({
              inputRange: [0, 0.5, 1, 1.5, 2, 2.5, 3],
              outputRange: [0, 0.5, 1, 1.5, 2, 2.5, 3].map((x) => {
                const d = Math.min(Math.abs(x - (i + 0.5)), 3 - Math.abs(x - (i + 0.5)));
                return d < 0.6 ? -3 : 0;
              }),
            });
        return <Animated.View key={i} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, opacity, transform: [{ translateY }] }} />;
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
  halo: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderRadius: radio.pildora },
  capa: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  encimaDelFuego: { position: 'relative', zIndex: 1 },
  oculto: { opacity: 0 },
  encima: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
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
