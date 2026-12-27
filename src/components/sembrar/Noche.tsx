// La tarjeta «de noche» para todo lo que invita a sembrar: siempre oscura y cálida (paleta historia), con un resplandor
// arriba, en claro y en oscuro. Que se sienta como sentarse junto al fuego, no como un cobro.
import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Defs, Rect, RadialGradient, Stop } from 'react-native-svg';

import { historia } from '@/lib/theme';

export const NOCHE = {
  ...historia,
  background: '#16100C',
  surface: '#221912',
  border: '#3E2F22',
  fuego: '#F2B45A',
  brasa: '#E07B2E',
};

export default function Noche({
  children,
  style,
  testID,
  resplandor = 'arriba',
}: {
  children: ReactNode;
  style?: ViewStyle;
  testID?: string;
  resplandor?: 'arriba' | 'izquierda';
}) {
  const cx = resplandor === 'arriba' ? '50%' : '12%';
  const cy = resplandor === 'arriba' ? '0%' : '30%';
  return (
    <View style={[styles.caja, style]} testID={testID}>
      {/* En una capa sin relleno: un Svg con width «100%» en una caja con padding mide solo el contenido en nativo. */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden>
        <Svg width="100%" height="100%" preserveAspectRatio="none">
          <Defs>
            <RadialGradient id="noche-luz" cx={cx} cy={cy} r="75%">
              <Stop offset="0" stopColor="#E07B2E" stopOpacity="0.32" />
              <Stop offset="0.55" stopColor="#E07B2E" stopOpacity="0.06" />
              <Stop offset="1" stopColor="#E07B2E" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#noche-luz)" />
        </Svg>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  caja: {
    backgroundColor: NOCHE.background,
    borderColor: NOCHE.border,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 24,
    overflow: 'hidden',
    boxShadow: '0 2px 6px rgba(40, 20, 5, 0.18), 0 14px 36px rgba(60, 30, 5, 0.22)',
  },
});
