// Los momentos de Zarza: animaciones que celebran algo con sentido, no por adorno. Vienen de la guía de diseño
// (artifact de Mike, «Momentos»), con lo que Mike pidió al verla (2026-12-20): el «Amén» enciende el botón en
// llamas (no sale el logo: sale fuego), el logro llena su círculo y dibuja su chulo, y la semilla cae, se abre y
// brota al sembrar. Usan la duración «ceremonia» (900 ms) y la curva
// del fuego. Con «reducir movimiento» se muestran en su estado final, sin moverse. Una ceremonia por momento: no
// se encadenan ni se repiten solas.
import { type ReactNode, useEffect, useId, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { LENGUAS_GRANDE, Lenguas } from './Llamarada';

import { llama, movimiento, nativo, useMenosMovimiento, vibrar } from '@/lib/diseno';
import { serif, useColors } from '@/lib/theme';

// Las hojas y la silueta de cada lengua del logo (assets/icono/llama.svg, igual que LlamaArranque).
const IZQ = ['152 791 -164 619', '167 698 -94 450', '205 612 17 305', '264 539 162 194', '340 484 331 124', '383 464 421 106'];
const DER = ['641 464 603 106', '684 484 693 124', '760 539 862 194', '819 612 1007 305', '857 698 1118 450', '872 791 1188 619'];
const SIL_I = 'M500 800 C 372 786 292 704 292 584 C 292 466 380 398 430 280 C 468 360 500 432 500 510 Z';
const SIL_D = 'M524 800 C 652 786 732 704 732 584 C 732 432 640 340 600 176 C 556 300 524 400 524 510 Z';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** La llama del logo, quieta, del tamaño que se pida. Base de Amén y de cualquier marca de fuego. */
export function Llama({ size = 48 }: { size?: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <Svg width={size * 0.7} height={size} viewBox="240 80 544 780">
      <Defs>
        <LinearGradient id={`${id}f`} gradientUnits="userSpaceOnUse" x1="0" y1="800" x2="0" y2="180">
          <Stop offset="0" stopColor={llama.profunda} />
          <Stop offset="0.45" stopColor={llama.cuerpo} />
          <Stop offset="0.85" stopColor={llama.oro} />
          <Stop offset="1" stopColor={llama.luz} />
        </LinearGradient>
        <ClipPath id={`${id}i`}>
          <Path d={SIL_I} />
        </ClipPath>
        <ClipPath id={`${id}d`}>
          <Path d={SIL_D} />
        </ClipPath>
      </Defs>
      {(
        [
          [IZQ, 'i'],
          [DER, 'd'],
        ] as const
      ).map(([hojas, lado]) => (
        <G key={lado} clipPath={`url(#${id}${lado})`}>
          {hojas.map((q) => (
            <Path key={q} d={`M512 800 Q ${q}`} stroke={`url(#${id}f)`} strokeWidth={30} strokeLinecap="round" fill="none" />
          ))}
        </G>
      ))}
    </Svg>
  );
}

/** La llamita de línea de Amén (rellena cuando ya se dijo). */
export function Llamita({ size = 20, color, lleno }: { size?: number; color: string; lleno?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12 21.5c-3.6 0-6.3-2.5-6.3-5.9 0-2.7 1.6-4.6 3.1-6.3.3 1.7 1.2 2.8 2.3 3.3-.6-3.9 1.3-7.4 3.5-10.1.3 3.1 1.7 5.2 2.7 6.8.9 1.5 2 3.1 2 5.3 0 4.2-3.2 6.9-7.3 6.9z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
        fill={lleno ? color : 'none'}
      />
    </Svg>
  );
}

type Brasa = { x: number; y: number; dx: number; dy: number; d: number; dur: number; r: number };
const VIDA_BRASAS = 1500;

/** Un punto del contorno de una píldora (t de 0 a 1) con su normal hacia afuera. */
function puntoDelBorde(t: number, w: number, h: number) {
  const r = h / 2;
  const L = w - h;
  const P = 2 * L + Math.PI * h;
  let s = t * P;
  const cx = w / 2;
  const cy = h / 2;
  if (s < L) return { x: cx - L / 2 + s, y: cy - r, nx: 0, ny: -1 };
  s -= L;
  if (s < Math.PI * r) {
    const a = -Math.PI / 2 + s / r;
    return { x: cx + L / 2 + Math.cos(a) * r, y: cy + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) };
  }
  s -= Math.PI * r;
  if (s < L) return { x: cx + L / 2 - s, y: cy + r, nx: 0, ny: 1 };
  s -= L;
  const a = Math.PI / 2 + s / r;
  return { x: cx - L / 2 + Math.cos(a) * r, y: cy + Math.sin(a) * r, nx: Math.cos(a), ny: Math.sin(a) };
}

/** Brasas que nacen en cualquier punto del borde durante 0,7 s, suben un poco y se apagan (idea A que eligió Mike). */
function nuevasBrasas(w: number, h: number): Brasa[] {
  return Array.from({ length: 34 }, (_, i) => {
    const p = puntoDelBorde(Math.random(), w + 2, h + 2);
    const dur = 550 + Math.random() * 500;
    const vx = p.nx * 10 + (Math.random() - 0.5) * 8;
    const vy = p.ny * 6 - 22 - Math.random() * 20;
    return { x: p.x - 1, y: p.y - 1, dx: (vx * dur) / 1000, dy: (vy * dur) / 1000, d: (i / 34) * 700, dur, r: 0.8 + Math.random() * 1.2 };
  });
}

function BrasasDelContorno({ v, w, h }: { v: Animated.Value; w: number; h: number }) {
  const [brasas] = useState(() => nuevasBrasas(w, h));
  return (
    <View pointerEvents="none" style={[styles.brasas, { width: w, height: h }]}>
      {brasas.map((b, i) => {
        const s = b.d / VIDA_BRASAS;
        const L = b.dur / VIDA_BRASAS;
        const tramo = (o: number[]) =>
          v.interpolate({ inputRange: [s, s + L * 0.19, s + L * 0.385, s + L * 0.58, s + L * 0.77], outputRange: o, extrapolate: 'clamp' });
        const mover = (fin: number) => v.interpolate({ inputRange: [s, s + L], outputRange: [0, fin], extrapolate: 'clamp' });
        const R = b.r * 3;
        return (
          <Animated.View
            key={i}
            style={[
              styles.brasa,
              {
                left: b.x - R,
                top: b.y - R,
                width: R * 2,
                height: R * 2,
                borderRadius: R,
                opacity: tramo([0, 0.64, 0.9, 0.64, 0]),
                transform: [{ translateX: mover(b.dx) }, { translateY: mover(b.dy) }],
              },
            ]}
          >
            <View style={[styles.brasaCorazon, { width: b.r * 2, height: b.r * 2, borderRadius: b.r }]} />
          </Animated.View>
        );
      })}
    </View>
  );
}

/**
 * «Amén», el «me gusta» de Zarza (no hay corazón). Al decirlo el fuego no llena el botón: del borde entero nacen
 * brasas que suben y se apagan en 1,5 s (Mike, 2026-12-20, eligió la idea A «brasas del contorno»: sutil, sin perder
 * la seriedad). Van detrás del botón, así que solo se ven por fuera; por dentro el botón no cambia, y queda cálido
 * con la llamita rellena.
 * Tocarlo otra vez lo retira, sin animación. `cuenta` va con números que no bailan.
 */
export function Amen({ dicho, onPress, cuenta }: { dicho?: boolean; onPress?: () => void; cuenta?: number }) {
  const colors = useColors();
  const quieto = useMenosMovimiento();
  const [estallido, setEstallido] = useState(0);
  const [fuego] = useState(() => new Animated.Value(0));
  const tocar = () => {
    if (!dicho) {
      vibrar('amen');
      if (!quieto) {
        setEstallido((n) => n + 1);
        fuego.setValue(0);
        Animated.timing(fuego, { toValue: 1, duration: VIDA_BRASAS, easing: Easing.linear, useNativeDriver: nativo }).start();
      }
    }
    onPress?.();
  };
  const color = dicho ? colors.warm : colors.text;
  const [medida, setMedida] = useState({ w: 0, h: 0 });
  return (
    <View style={styles.amenCaja} onLayout={(e) => setMedida({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {estallido > 0 && medida.w > 0 && <BrasasDelContorno key={estallido} v={fuego} w={medida.w} h={medida.h} />}
      <Pressable
        onPress={tocar}
        accessibilityRole="button"
        accessibilityLabel={dicho ? 'Dijiste amén' : 'Decir amén'}
        accessibilityState={{ selected: !!dicho }}
        style={({ pressed }) => [
          styles.amen,
          { backgroundColor: dicho ? colors.warmSoft : colors.surface, borderColor: dicho ? colors.warmSoft : colors.border },
          pressed && !quieto && styles.hundido,
        ]}
      >
        <View style={styles.amenFila}>
          <Llamita size={20} color={color} lleno={dicho} />
          <Text style={[styles.amenTexto, { color }]}>Amén</Text>
          {!!cuenta && <Text style={[styles.amenTexto, styles.cuenta, { color }]}>{cuenta}</Text>}
        </View>
      </Pressable>
    </View>
  );
}

/**
 * El fuego del doble toque (Deslizar, videos): donde se dice Amén se enciende un fuego de cinco lenguas sobre una
 * brasa, que crece, parpadea y sube apagándose con la palabra «Amén» (1,3 s). No sale el logo: sale fuego. Va dentro
 * de una caja de alto 0 puesta en el punto del toque; se vuelve a encender cambiando su `key`.
 */
export function FuegoAmen({ colorTexto }: { colorTexto?: string }) {
  const colors = useColors();
  const id = `zg${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 1300, easing: movimiento.curva, useNativeDriver: nativo }).start();
  }, [v]);
  return (
    <View pointerEvents="none" style={styles.granFuego}>
      <Animated.View
        style={[
          styles.granBrasa,
          {
            opacity: v.interpolate({ inputRange: [0, 0.15, 0.6, 1], outputRange: [0, 1, 0.8, 0] }),
            transform: [{ scale: v.interpolate({ inputRange: [0, 0.15, 0.6, 1], outputRange: [0.3, 1.1, 1, 0.6] }) }],
          },
        ]}
      >
        <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
          <Defs>
            <RadialGradient id={id} cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={llama.oro} />
              <Stop offset="0.45" stopColor={llama.cuerpo} />
              <Stop offset="1" stopColor={llama.cuerpo} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={100} height={100} fill={`url(#${id})`} />
        </Svg>
      </Animated.View>
      <Lenguas items={LENGUAS_GRANDE} duracion={1300} style={styles.granLenguas} />
      <Animated.Text
        style={[
          styles.granTexto,
          {
            color: colorTexto ?? colors.warm,
            opacity: v.interpolate({ inputRange: [0, 0.2, 0.4, 0.72, 1], outputRange: [0, 0, 1, 1, 0] }),
            transform: [{ translateY: v.interpolate({ inputRange: [0, 0.2, 0.4, 0.72, 1], outputRange: [6, 6, 0, 0, -18] }) }],
          },
        ]}
      >
        Amén
      </Animated.Text>
    </View>
  );
}

/**
 * Logro: el círculo se llena de ámbar de abajo arriba y luego se dibuja el chulo. Para terminar un capítulo, un
 * plan o una racha. Se anima una vez al montarse; con `hecho` en false queda el círculo vacío.
 */
export function Logro({ hecho = true, size = 64 }: { hecho?: boolean; size?: number }) {
  const colors = useColors();
  const quieto = useMenosMovimiento();
  const [lleno] = useState(() => new Animated.Value(quieto && hecho ? 1 : 0));
  const [trazo] = useState(() => new Animated.Value(quieto && hecho ? 0 : 20));
  useEffect(() => {
    if (!hecho) {
      lleno.setValue(0);
      trazo.setValue(20);
      return;
    }
    if (quieto) {
      lleno.setValue(1);
      trazo.setValue(0);
      return;
    }
    vibrar('logro');
    Animated.sequence([
      Animated.timing(lleno, { toValue: 1, duration: movimiento.lento, easing: movimiento.curvaFuego, useNativeDriver: false }),
      Animated.timing(trazo, { toValue: 0, duration: movimiento.normal, easing: movimiento.curva, useNativeDriver: false }),
    ]).start();
  }, [hecho, quieto, lleno, trazo]);
  const r = 13;
  return (
    <View accessibilityRole="image" accessibilityLabel={hecho ? 'Logrado' : 'Por lograr'}>
      <Svg width={size} height={size} viewBox="0 0 30 30">
        <Circle cx={15} cy={15} r={r} stroke={colors.warm} strokeWidth={1.6} fill="none" />
        <AnimatedCircle cx={15} cy={15} r={lleno.interpolate({ inputRange: [0, 1], outputRange: [0, r] })} fill={colors.warm} />
        <AnimatedPath
          d="M9 15.5l4 4 8-8.5"
          stroke={colors.onWarm}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          strokeDasharray="20 20"
          strokeDashoffset={trazo}
        />
      </Svg>
    </View>
  );
}

/** Un tramo de la línea de tiempo de la semilla (en ms), sin salirse de los extremos. */
function en(t: Animated.Value, ms: number[], salida: number[]) {
  return t.interpolate({ inputRange: ms, outputRange: salida, extrapolate: 'clamp' });
}
function grados(t: Animated.Value, ms: number[], salida: number[]) {
  return en(t, ms, salida).interpolate({ inputRange: [-360, 360], outputRange: ['-360deg', '360deg'] });
}
const FIN_SEMILLA = 7800;
const POLVO: [number, number, number, number, number][] = [
  [92, 146, 3, -14, -8],
  [108, 146, 3, 14, -8],
  [86, 150, 2, -22, -2],
  [114, 150, 2, 22, -2],
];
const MOTAS: [number, number, number, number][] = [
  [84, 70, 2.4, 2400],
  [118, 62, 2, 2600],
  [104, 48, 1.6, 2800],
];

/**
 * Lo que pasa al sembrar, en unos 3 s (la misma ilustración y los mismos tiempos de la guía): la semilla cae girando,
 * se aplasta al tocar la tierra y levanta polvo; la cáscara se abre en dos; el tallo se dibuja; se despliegan dos
 * hojas con rebote y luego una nueva en el centro; detrás se enciende una luz con tres motas que suben, y la planta
 * se mece dos veces. Solo después de un aporte confirmado o al terminar un reto. Con `sembrada` en false, solo la
 * tierra; con «reducir movimiento», ya brotada.
 */
export function Semilla({ sembrada = true, size = 160 }: { sembrada?: boolean; size?: number }) {
  const colors = useColors();
  const quieto = useMenosMovimiento();
  const id = `zs${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [t] = useState(() => new Animated.Value(sembrada && quieto ? FIN_SEMILLA : 0));
  useEffect(() => {
    if (!sembrada) return t.setValue(0);
    if (quieto) return t.setValue(FIN_SEMILLA);
    vibrar('sembrar');
    t.setValue(0);
    Animated.timing(t, { toValue: FIN_SEMILLA, duration: FIN_SEMILLA, easing: Easing.linear, useNativeDriver: false }).start();
  }, [sembrada, quieto, t]);
  const k = size / 200;
  const origen = (x: number, y: number) => `${x * k}px ${y * k}px`;
  const capa = { position: 'absolute' as const, left: 0, top: 0, width: size, height: size };
  const lienzo = (hijos: ReactNode) => (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      {hijos}
    </Svg>
  );
  const gradHoja = (sufijo: string) => (
    <Defs>
      <LinearGradient id={`${id}${sufijo}`} x1="0" y1="1" x2="1" y2="0">
        <Stop offset="0" stopColor={colors.leaf} />
        <Stop offset="1" stopColor={colors.leafLight} />
      </LinearGradient>
    </Defs>
  );
  const hoja = (sufijo: string, d: string, vena: string, base: [number, number], estilo: object) => (
    <Animated.View style={[capa, { transformOrigin: origen(...base) }, estilo]}>
      {lienzo(
        <>
          {gradHoja(sufijo)}
          <Path d={d} fill={`url(#${id}${sufijo})`} />
          <Path d={vena} stroke={colors.leafSoft} strokeWidth={1.3} strokeLinecap="round" fill="none" opacity={0.75} />
        </>,
      )}
    </Animated.View>
  );
  const cascara = (d: string, lado: 1 | -1, x: number) => (
    <Animated.View
      style={[
        capa,
        {
          transformOrigin: origen(x, 152),
          transform: [
            { translateX: en(t, [900, 1320], [0, 2 * lado]) },
            { rotate: grados(t, [900, 1150, 1320], [0, 31 * lado, 28 * lado]) },
          ],
        },
      ]}
    >
      {lienzo(<Path d={d} fill={colors.warm} />)}
    </Animated.View>
  );
  return (
    <View style={{ width: size, height: size }} accessibilityRole="image" accessibilityLabel={sembrada ? 'Semilla que brota' : 'Tierra para sembrar'}>
      {/* La luz de detrás. */}
      <Animated.View
        style={[capa, { transformOrigin: origen(100, 66), opacity: en(t, [2300, 3200], [0, 1]), transform: [{ scale: en(t, [2300, 2700, 3200], [0.3, 0.85, 1]) }] }]}
      >
        {lienzo(
          <>
            <Defs>
              <RadialGradient id={`${id}r`} cx="100" cy="66" r="62" gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor={llama.oro} stopOpacity={0.55} />
                <Stop offset="1" stopColor={llama.oro} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={100} cy={66} r={62} fill={`url(#${id}r)`} />
          </>,
        )}
      </Animated.View>
      {/* Las motas que suben. */}
      <View style={capa}>
        {lienzo(
          MOTAS.map(([x, y, r, desde]) => (
            <AnimatedCircle
              key={desde}
              cx={x}
              cy={en(t, [desde, desde + 1600], [y + 10, y - 34])}
              r={r}
              fill={llama.oro}
              opacity={en(t, [desde, desde + 480, desde + 1600], [0, 1, 0])}
            />
          )),
        )}
      </View>
      {/* La planta: tallo y hojas, que se mece al final. */}
      <Animated.View
        style={[capa, { transformOrigin: origen(100, 148), transform: [{ rotate: grados(t, [3000, 3720, 4680, 5400, 6120, 7080, 7800], [0, 2.2, -1.8, 0, 2.2, -1.8, 0]) }] }]}
      >
        <View style={capa}>
          {lienzo(
            <AnimatedPath
              d="M100 148 C 99 132 104 118 100 102 C 97 90 100 80 100 72"
              stroke={colors.leaf}
              strokeWidth={4.2}
              strokeLinecap="round"
              fill="none"
              strokeDasharray="90 90"
              strokeDashoffset={en(t, [1000, 1300, 1900], [90, 30, 0])}
            />,
          )}
        </View>
        {hoja('i', 'M100 84 C 90 86 70 82 60 66 C 74 56 94 62 100 84 Z', 'M99 83 C 88 76 76 70 64 66', [100, 84], {
          opacity: en(t, [1600, 1792], [0, 1]),
          transform: [{ rotate: grados(t, [1600, 2000, 2240], [55, -4, 0]) }, { scale: en(t, [1600, 2000, 2240], [0.2, 1.05, 1]) }],
        })}
        {hoja('d', 'M100 78 C 110 80 134 74 142 56 C 126 48 104 54 100 78 Z', 'M101 77 C 112 70 126 62 138 57', [100, 78], {
          opacity: en(t, [1750, 1942], [0, 1]),
          transform: [{ rotate: grados(t, [1750, 2150, 2390], [-55, 4, 0]) }, { scale: en(t, [1750, 2150, 2390], [0.2, 1.05, 1]) }],
        })}
        {hoja('c', 'M100 74 C 91 64 91 48 100 36 C 109 48 109 64 100 74 Z', 'M100 72 L 100 42', [100, 74], {
          opacity: en(t, [2200, 2370], [0, 1]),
          transform: [{ scaleX: en(t, [2200, 2560, 2760], [0.1, 1.04, 1]) }, { scaleY: en(t, [2200, 2560, 2760], [0.001, 1.06, 1]) }],
        })}
      </Animated.View>
      {/* La tierra, sus grumos y el polvo que levanta la semilla. */}
      <View style={capa}>
        {lienzo(
          <>
            <Defs>
              <LinearGradient id={`${id}t`} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={colors.soil} />
                <Stop offset="1" stopColor={colors.soilDeep} />
              </LinearGradient>
            </Defs>
            <Path d="M22 166 C 48 138 152 138 178 166 Z" fill={`url(#${id}t)`} />
            {(
              [
                [62, 158, 2.2],
                [80, 152, 1.6],
                [128, 154, 2],
                [146, 160, 1.6],
                [112, 160, 1.4],
              ] as const
            ).map(([cx, cy, r]) => (
              <Circle key={cx} cx={cx} cy={cy} r={r} fill={colors.soilDeep} />
            ))}
            <Path d="M10 166 L 190 166" stroke={colors.border} strokeWidth={2} strokeLinecap="round" />
            {POLVO.map(([cx, cy, r, dx, dy]) => (
              <AnimatedCircle
                key={cx}
                cx={en(t, [560, 1180], [cx, cx + dx])}
                cy={en(t, [560, 1180], [cy, cy + dy])}
                r={en(t, [560, 1180], [r, r * 0.4])}
                fill={colors.soilDeep}
                opacity={en(t, [559, 560, 1180], [0, 0.9, 0])}
              />
            ))}
          </>,
        )}
      </View>
      {/* La semilla: cae girando, se aplasta al llegar y se abre en dos. */}
      <Animated.View
        style={[
          capa,
          {
            transformOrigin: origen(100, 152),
            opacity: en(t, [0, 124], [0, 1]),
            transform: [
              { translateY: en(t, [0, 310, 500, 620, 920], [-110 * k, -90 * k, -45 * k, 0, 3 * k]) },
              { rotate: grados(t, [0, 620], [-30, 0]) },
              { scaleX: en(t, [600, 620, 920], [1, 1.08, 1]) },
              { scaleY: en(t, [600, 620, 920], [1, 0.86, 1]) },
            ],
          },
        ]}
      >
        {cascara('M100 136 C 94 136 90 141 91 146 C 92 150 96 152 100 152 Z', -1, 100)}
        {cascara('M100 136 C 106 136 110 141 109 146 C 108 150 104 152 100 152 Z', 1, 100)}
        <View style={capa}>{lienzo(<Path d="M94 142 C 95 139 97 138 99 138" stroke={llama.oro} strokeWidth={1.4} strokeLinecap="round" fill="none" opacity={0.7} />)}</View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  amen: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    height: 40,
    paddingLeft: 12,
    paddingRight: 16,
    borderRadius: 999,
    borderWidth: 1,
  },
  hundido: { transform: [{ scale: 0.94 }] },
  amenCaja: { alignSelf: 'flex-start', position: 'relative' },
  brasas: { position: 'absolute', top: 0, left: 0 },
  brasa: { position: 'absolute', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(240,138,44,0.35)', boxShadow: '0 0 4px rgba(240,138,44,0.6)' },
  brasaCorazon: { backgroundColor: '#FFE296' },
  amenFila: { flexDirection: 'row', alignItems: 'center', gap: 6, position: 'relative', zIndex: 2 },
  amenTexto: { fontSize: 14, fontWeight: '700' },
  cuenta: { fontVariant: ['tabular-nums'] },
  granFuego: { width: 150, height: 0, marginTop: 40 },
  granBrasa: { position: 'absolute', left: 15, right: 15, top: -18, height: 36 },
  granLenguas: { left: 0, right: 0, bottom: 0 },
  granTexto: { position: 'absolute', left: 0, right: 0, top: 20, textAlign: 'center', fontFamily: serif, fontSize: 20, fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.25)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6 },
});
