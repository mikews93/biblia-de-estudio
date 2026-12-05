import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

/**
 * La primera vez en «Deslizar lo de hoy», como en TikTok: un dedo que sube y una línea que dice cómo pasar. No tapa
 * nada (no recibe toques) y se va sola en cuanto la persona pasa una pantalla.
 */
export default function GuiaDeslizar({ visible }: { visible: boolean }) {
  const [aparece] = useState(() => new Animated.Value(0));
  const [sube] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(aparece, { toValue: visible ? 1 : 0, duration: visible ? 320 : 200, useNativeDriver: true }).start();
    if (!visible) return;
    const vuelta = Animated.loop(
      Animated.sequence([
        Animated.timing(sube, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.delay(250),
        Animated.timing(sube, { toValue: 0, duration: 0, useNativeDriver: true }),
        Animated.delay(200),
      ]),
    );
    vuelta.start();
    return () => vuelta.stop();
  }, [visible, aparece, sube]);

  const y = sube.interpolate({ inputRange: [0, 1], outputRange: [70, -70] });
  const dedo = sube.interpolate({ inputRange: [0, 0.15, 0.8, 1], outputRange: [0.35, 1, 1, 0.35] });
  const estela = sube.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.5, 0] });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.velo, { opacity: aparece }]} pointerEvents="none" testID="deslizar-guia">
      <View style={styles.tarjeta}>
      <View style={styles.carril}>
        <Animated.View style={[styles.estela, { opacity: estela, transform: [{ translateY: Animated.multiply(y, 0.5) }, { scaleY: 2.4 }] }]} />
        <Animated.View style={[styles.dedo, { opacity: dedo, transform: [{ translateY: y }] }]}>
          <View style={styles.yema} />
        </Animated.View>
      </View>
      <View style={styles.cartel}>
        <Text style={styles.titulo}>Desliza hacia arriba</Text>
        <Text style={styles.sub}>o toca a la derecha para seguir</Text>
        <Text style={styles.sub2}>A la izquierda vuelves · mantén el dedo para pausar</Text>
      </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  velo: { backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  tarjeta: {
    alignItems: 'center',
    gap: 14,
    paddingVertical: 26,
    paddingHorizontal: 28,
    borderRadius: 28,
    backgroundColor: 'rgba(20,18,16,0.82)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
    maxWidth: 340,
  },
  carril: { height: 170, width: 90, alignItems: 'center', justifyContent: 'center' },
  dedo: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.28)',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  yema: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF' },
  estela: { position: 'absolute', width: 10, height: 50, borderRadius: 5, backgroundColor: '#FFFFFF' },
  cartel: { alignItems: 'center', gap: 6 },
  titulo: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: 8 },
  sub: { color: 'rgba(255,255,255,0.92)', fontSize: 15, lineHeight: 21, textAlign: 'center' },
  sub2: { color: 'rgba(255,255,255,0.62)', fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 4 },
});
