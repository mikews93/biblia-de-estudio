// La zarza que arde y no se consume (Éxodo 3:2), para lo que invita a sembrar: una llama dibujada sobre un resplandor
// cálido que respira despacio. Con «reducir movimiento», queda quieta.
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, View } from 'react-native';
import Svg, { Defs, Ellipse, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

const native = Platform.OS !== 'web';

export default function Brasa({ size = 120 }: { size?: number }) {
  const [pulso] = useState(() => new Animated.Value(0));
  const [quieto, setQuieto] = useState(false);
  useEffect(() => {
    let vivo = true;
    let anim: Animated.CompositeAnimation | null = null;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reducir) => {
        if (!vivo) return;
        setQuieto(reducir);
        if (reducir) return;
        anim = Animated.loop(
          Animated.sequence([
            Animated.timing(pulso, {
              toValue: 1,
              duration: 2200,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: native,
            }),
            Animated.timing(pulso, {
              toValue: 0,
              duration: 2200,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: native,
            }),
          ]),
        );
        anim.start();
      });
    return () => {
      vivo = false;
      anim?.stop();
    };
  }, [pulso]);

  const brillo = quieto ? 0.85 : pulso.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] });
  const escala = quieto ? 1 : pulso.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.04] });

  return (
    <View
      style={{
        width: size * 1.8,
        height: size * 1.4,
        alignItems: 'center',
        justifyContent: 'center',
      }}
      accessible={false}
    >
      <Animated.View
        style={{
          position: 'absolute',
          opacity: brillo,
          transform: [{ scale: escala }],
        }}
      >
        <Svg width={size * 1.8} height={size * 1.4} viewBox="0 0 180 140">
          <Defs>
            <RadialGradient id="halo" cx="50%" cy="58%" r="50%">
              <Stop offset="0" stopColor="#F2B45A" stopOpacity="0.55" />
              <Stop offset="0.45" stopColor="#E07B2E" stopOpacity="0.18" />
              <Stop offset="1" stopColor="#E07B2E" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Ellipse cx="90" cy="80" rx="90" ry="64" fill="url(#halo)" />
        </Svg>
      </Animated.View>
      <Animated.View style={{ transform: [{ scale: escala }] }}>
        <Svg width={size * 0.62} height={size * 0.8} viewBox="0 0 62 80">
          <Defs>
            <LinearGradient id="fuera" x1="0" y1="1" x2="0" y2="0">
              <Stop offset="0" stopColor="#E07B2E" />
              <Stop offset="0.6" stopColor="#F2B45A" />
              <Stop offset="1" stopColor="#FFE3A8" />
            </LinearGradient>
            <LinearGradient id="dentro" x1="0" y1="1" x2="0" y2="0">
              <Stop offset="0" stopColor="#FFF6DE" />
              <Stop offset="1" stopColor="#FFD58A" />
            </LinearGradient>
          </Defs>
          <Path
            d="M31 78C14 78 3 67 3 52c0-10 6-17 12-24 1 6 4 10 8 12-1-14 5-26 16-36 1 12 7 20 13 27 4 5 7 11 7 18 0 17-12 29-28 29z"
            fill="url(#fuera)"
          />
          <Path d="M31 78c-7 0-12-5-12-12 0-6 4-10 9-15 1 4 4 7 7 8 2-3 3-7 2-11 6 4 10 10 10 17 0 8-6 13-16 13z" fill="url(#dentro)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** Una llamita quieta del mismo dibujo, para botones y títulos. */
export function Llamita({ size = 18, color = '#E07B2E', centro = '#FFF6DE' }: { size?: number; color?: string; centro?: string }) {
  return (
    <Svg width={size * 0.78} height={size} viewBox="0 0 62 80" accessible={false}>
      <Path
        d="M31 78C14 78 3 67 3 52c0-10 6-17 12-24 1 6 4 10 8 12-1-14 5-26 16-36 1 12 7 20 13 27 4 5 7 11 7 18 0 17-12 29-28 29z"
        fill={color}
      />
      <Path d="M31 78c-7 0-12-5-12-12 0-6 4-10 9-15 1 4 4 7 7 8 2-3 3-7 2-11 6 4 10 10 10 17 0 8-6 13-16 13z" fill={centro} />
    </Svg>
  );
}
