import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { t } from '@/lib/i18n';
/**
 * Mientras la persona no ha deslizado nunca, como en TikTok: la pantalla asoma la siguiente y abajo aparece un aviso
 * suave con una flecha que sube. No tapa nada (no recibe toques) y deja de salir en cuanto desliza una vez.
 */
export default function GuiaDeslizar({ visible, abajo }: { visible: boolean; abajo: number }) {
  const [aparece] = useState(() => new Animated.Value(0));
  const [sube] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(aparece, { toValue: visible ? 1 : 0, duration: visible ? 280 : 200, useNativeDriver: true }).start();
    if (!visible) return;
    const vuelta = Animated.loop(
      Animated.sequence([
        Animated.timing(sube, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(sube, { toValue: 0, duration: 500, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      ]),
    );
    vuelta.start();
    return () => vuelta.stop();
  }, [visible, aparece, sube]);

  const y = sube.interpolate({ inputRange: [0, 1], outputRange: [6, -6] });
  const entra = aparece.interpolate({ inputRange: [0, 1], outputRange: [14, 0] });

  return (
    <Animated.View
      style={[styles.caja, { bottom: abajo, opacity: aparece, transform: [{ translateY: entra }] }]}
      pointerEvents="none"
      testID="deslizar-guia"
    >
      <View style={styles.pastilla}>
        <Animated.View style={{ transform: [{ translateY: y }] }}>
          <View style={styles.flecha} />
          <View style={[styles.flecha, { opacity: 0.5, marginTop: -4 }]} />
        </Animated.View>
        <Text style={styles.texto}>{t('Desliza hacia arriba para ver más')}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  caja: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  pastilla: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(20,18,16,0.78)',
    borderRadius: 999,
    paddingVertical: 10,
    paddingLeft: 16,
    paddingRight: 18,
  },
  // Una flecha hacia arriba hecha con dos bordes, para no depender de un ícono.
  flecha: {
    width: 11,
    height: 11,
    borderLeftWidth: 2.5,
    borderTopWidth: 2.5,
    borderColor: '#FFFFFF',
    transform: [{ rotate: '45deg' }],
  },
  texto: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
