// La barra flotante de herramientas (la hoja del Taller, 2026-12-28): una píldora grafito que flota sobre lo escrito,
// con herramientas de ícono y etiqueta corta, y aparte la acción principal en ámbar (la IA: «Pregunta»). Cada botón se
// hunde al tocarlo como todos los del sistema. Una barra por pantalla.
import { ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import type { IconProps } from '@/components/iconLine';
import { useHundir } from './Boton';
import { espacio, papel, radio, sombras } from '@/lib/diseno';
import { useColors } from '@/lib/theme';

export type Herramienta = { icono: (p: IconProps) => ReactNode; label: string; onPress: () => void; testID?: string };

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function BotonDeBarra({ h, color }: { h: Herramienta; color: string }) {
  const { escala, onPressIn, onPressOut } = useHundir(0.9);
  const Icono = h.icono;
  return (
    <AnimatedPressable
      onPress={h.onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityLabel={h.label}
      testID={h.testID}
      hitSlop={4}
      style={[styles.herramienta, { transform: [{ scale: escala }] }]}
    >
      <Icono color={color} size={19} />
      <Text style={[styles.etiqueta, { color }]} numberOfLines={1}>
        {h.label}
      </Text>
    </AnimatedPressable>
  );
}

function Principal({ h }: { h: Herramienta }) {
  const colors = useColors();
  const { escala, onPressIn, onPressOut } = useHundir(0.92);
  const Icono = h.icono;
  return (
    <AnimatedPressable
      onPress={h.onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityLabel={h.label}
      testID={h.testID}
      style={[styles.principal, { backgroundColor: colors.warm }, sombras(colors).flota, { transform: [{ scale: escala }] }]}
    >
      <Icono color={colors.onWarm} size={19} />
      <Text style={[styles.etiqueta, { color: colors.onWarm, fontSize: 11.5 }]}>{h.label}</Text>
    </AnimatedPressable>
  );
}

export function BarraFlotante({ herramientas, principal, style }: { herramientas: Herramienta[]; principal?: Herramienta; style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  const p = papel(colors);
  return (
    <View style={[styles.fila, style]} pointerEvents="box-none">
      <View style={[styles.barra, { backgroundColor: p.barra }, sombras(colors).flota]}>
        {herramientas.map((h) => (
          <BotonDeBarra key={h.label} h={h} color={p.sobreBarra} />
        ))}
      </View>
      {principal && <Principal h={principal} />}
    </View>
  );
}

const styles = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espacio.xs },
  barra: { flexDirection: 'row', alignItems: 'center', borderRadius: radio.pildora, paddingHorizontal: espacio.xs, paddingVertical: 6 },
  herramienta: { alignItems: 'center', justifyContent: 'center', gap: 2, minWidth: 52, paddingHorizontal: 6, paddingVertical: 4 },
  etiqueta: { fontSize: 11, fontWeight: '600', letterSpacing: 0.2 },
  principal: { alignItems: 'center', justifyContent: 'center', gap: 2, width: 64, height: 56, borderRadius: radio.pildora },
});
