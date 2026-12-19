import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';

import { FlameIcon } from '@/components/icons';

import { t } from '@/lib/i18n';

/** Dos toques en menos de este tiempo son un doble toque (lo mismo que en Instagram o TikTok). */
export const DOBLE_TOQUE_MS = 280;

const AMBAR = '#E8A45C';
const nativo = Platform.OS !== 'web';

/**
 * Detecta dos toques seguidos. Devuelve la función para el onPress: al segundo toque llama a `alDoble`; un toque solo
 * no hace nada (o llama a `alUno` cuando ya no puede venir el segundo, si se le pasa).
 */
export function useDobleToque(alDoble: () => void, alUno?: () => void) {
  const ultimo = useRef(0);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (espera.current && clearTimeout(espera.current)), []);
  return () => {
    const ahora = Date.now();
    if (ahora - ultimo.current < DOBLE_TOQUE_MS) {
      if (espera.current) clearTimeout(espera.current);
      espera.current = null;
      ultimo.current = 0;
      alDoble();
      return;
    }
    ultimo.current = ahora;
    if (alUno) {
      espera.current = setTimeout(() => {
        espera.current = null;
        alUno();
      }, DOBLE_TOQUE_MS - 20);
    }
  };
}

/**
 * La llama de «Amén» que salta en el centro con dos toques: entra con un rebote, suelta un aro de luz ámbar y dice
 * «Amén» debajo, para que se entienda qué pasó (es nuestro «me gusta»). Se dispara cada vez que cambia `senal`.
 */
export default function AmenQueSalta({ senal, tam = 104 }: { senal: number; tam?: number }) {
  const [v] = useState(() => new Animated.Value(0));
  const [aro] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!senal) return;
    v.setValue(0);
    aro.setValue(0);
    Animated.parallel([
      Animated.sequence([
        Animated.spring(v, { toValue: 1, useNativeDriver: nativo, friction: 4, tension: 120 }),
        Animated.timing(v, { toValue: 2, duration: 360, delay: 380, useNativeDriver: nativo }),
      ]),
      Animated.timing(aro, { toValue: 1, duration: 620, useNativeDriver: nativo }),
    ]).start();
  }, [senal, v, aro]);

  if (!senal) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.centro]} testID="amen-que-salta">
      <Animated.View
        style={[
          styles.aro,
          {
            width: tam * 1.5,
            height: tam * 1.5,
            borderRadius: tam,
            opacity: aro.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.55, 0] }),
            transform: [{ scale: aro.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1.6] }) }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.centro,
          {
            opacity: v.interpolate({ inputRange: [0, 0.2, 1, 2], outputRange: [0, 1, 1, 0] }),
            transform: [
              { translateY: v.interpolate({ inputRange: [0, 1, 2], outputRange: [12, 0, -26] }) },
              { scale: v.interpolate({ inputRange: [0, 1, 2], outputRange: [0.4, 1, 1.12] }) },
            ],
          },
        ]}
      >
        <View style={styles.sombra}>
          <FlameIcon color={AMBAR} size={tam} filled />
        </View>
        <Text style={styles.amen}>{t('Amén')}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  centro: { alignItems: 'center', justifyContent: 'center' },
  aro: { position: 'absolute', borderWidth: 3, borderColor: AMBAR },
  sombra: Platform.select({
    web: { filter: 'drop-shadow(0 4px 18px rgba(232,164,92,0.55)) drop-shadow(0 2px 4px rgba(0,0,0,0.35))' } as object,
    default: { shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 0 },
  }),
  amen: {
    marginTop: 4,
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 0.5,
    textShadowColor: 'rgba(0,0,0,0.55)',
    textShadowRadius: 10,
    textShadowOffset: { width: 0, height: 1 },
  },
});
