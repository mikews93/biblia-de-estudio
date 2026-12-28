// Mostrar y guiar, del design system de Zarza (src/lib/diseno.ts; guía viva en /diseno):
// - EleccionPortada: elegir una entre pocas opciones grandes con su acuarela (la bienvenida, «Zarza para ti»).
// - PildoraMenu + MenuAnclado: un botón con chevron que despliega un menú pegado a él (la foto de perfil en Hoy).
// - Recorrido + useObjetivo: un recorrido guiado que ilumina partes de la pantalla, una vez, al salir algo nuevo.
// Todo respeta «reducir movimiento»: sin escalas ni pulsos, solo aparece.
import { ComponentRef, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { ChevronDownIcon } from '@/components/icons';
import { t } from '@/lib/i18n';
import { espacio, movimiento, nativo, radio, sombras, tipo, useMenosMovimiento, vibrar } from '@/lib/diseno';
import { isDark, serif, useColors } from '@/lib/theme';

import { Boton, ChuloQueSeDibuja, useHundir } from './Boton';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/* ───────────── Elegir con portada ───────────── */

/**
 * Una elección grande con su acuarela: la imagen llena la tarjeta, un velo oscuro de abajo hacia arriba deja leer el
 * título en serif y una línea. Quien la usa le da el ancho. Al elegirla se levanta un poco, se le enciende un aro ámbar y el chulo se dibuja; las
 * demás se apagan un poco para que se vea cuál quedó. «ancha» (toda la fila) deja el detalle en una línea.
 */
export function EleccionPortada({
  titulo,
  detalle,
  imagen,
  elegido,
  apagado,
  ancha,
  alto: altoTarjeta = 168,
  onPress,
  testID,
  style,
}: {
  titulo: string;
  detalle?: string;
  /** La dirección de la acuarela. */
  imagen: string;
  elegido?: boolean;
  /** Hay otra elegida: esta se apaga un poco. */
  apagado?: boolean;
  ancha?: boolean;
  alto?: number;
  onPress: () => void;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  const quieto = useMenosMovimiento();
  const { escala, onPressIn, onPressOut } = useHundir(0.97, 'elegir');
  const [subir] = useState(() => new Animated.Value(elegido ? 1 : 0));
  useEffect(() => {
    if (quieto) {
      subir.setValue(elegido ? 1 : 0);
      return;
    }
    Animated.timing(subir, { toValue: elegido ? 1 : 0, duration: movimiento.normal, easing: movimiento.curvaResorte, useNativeDriver: nativo }).start();
  }, [elegido, quieto, subir]);
  const oscuro = isDark(colors);
  const s = sombras(colors);
  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="radio"
      aria-checked={!!elegido}
      accessibilityState={{ checked: !!elegido }}
      accessibilityLabel={detalle ? `${titulo}. ${detalle}` : titulo}
      testID={testID}
      style={[
        styles.portada,
        { height: altoTarjeta, backgroundColor: colors.surface, borderColor: elegido ? colors.warm : colors.border, borderWidth: elegido ? 2 : StyleSheet.hairlineWidth },
        elegido ? s.flota : s.tarjeta,
        {
          opacity: apagado ? 0.72 : 1,
          transform: [
            { scale: Animated.multiply(escala, subir.interpolate({ inputRange: [0, 1], outputRange: [1, 1.02] })) },
            { translateY: subir.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) },
          ],
        },
        style,
      ]}
    >
      <Image source={{ uri: imagen }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
      {oscuro && <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.18)' }]} />}
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 10 10">
        <Defs>
          <LinearGradient id="veloPortada" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0.25" stopColor="#1C1B19" stopOpacity="0" />
            <Stop offset="1" stopColor="#1C1B19" stopOpacity="0.86" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="10" height="10" fill="url(#veloPortada)" />
      </Svg>
      <View style={styles.portadaTexto}>
        <Text style={[styles.portadaTitulo, { fontFamily: serif }]} numberOfLines={2}>
          {titulo}
        </Text>
        {!!detalle && (
          <Text style={styles.portadaDetalle} numberOfLines={ancha ? 1 : 2}>
            {detalle}
          </Text>
        )}
      </View>
      <View style={[styles.portadaChulo, { backgroundColor: elegido ? colors.warm : 'rgba(255,255,255,0.22)', borderColor: elegido ? colors.warm : 'rgba(255,255,255,0.8)' }]}>
        {elegido && <ChuloQueSeDibuja color="#1C1B19" size={16} quieto={quieto} />}
      </View>
    </AnimatedPressable>
  );
}

/* ───────────── Menú pegado a un botón ───────────── */

export type Caja = { x: number; y: number; w: number; h: number };
type Vista = ComponentRef<typeof View>;

/** Mide dónde está una vista en la ventana (para pegarle un menú o iluminarla en un recorrido). */
function medir(v: Vista | null | undefined): Promise<Caja | null> {
  return new Promise((ok) => {
    if (!v?.measureInWindow) return ok(null);
    v.measureInWindow((x, y, w, h) => ok(w > 0 && h > 0 ? { x, y, w, h } : null));
  });
}

/**
 * Un botón en píldora con algo dentro (la foto) y un chevron que gira al abrir: dice «aquí hay más». Pasa su caja a
 * onPress para pegarle el menú.
 */
export function PildoraMenu({
  children,
  abierto,
  onPress,
  accessibilityLabel,
  testID,
  viewRef,
}: {
  children: ReactNode;
  abierto?: boolean;
  onPress: (caja: Caja | null) => void;
  accessibilityLabel: string;
  testID?: string;
  /** Para iluminarla en un recorrido (useObjetivo). */
  viewRef?: (v: Vista | null) => void;
}) {
  const colors = useColors();
  const quieto = useMenosMovimiento();
  const yo = useRef<Vista | null>(null);
  const { escala, onPressIn, onPressOut } = useHundir(0.95);
  const [giro] = useState(() => new Animated.Value(abierto ? 1 : 0));
  useEffect(() => {
    if (quieto) return giro.setValue(abierto ? 1 : 0);
    Animated.timing(giro, { toValue: abierto ? 1 : 0, duration: movimiento.rapido, easing: movimiento.curva, useNativeDriver: nativo }).start();
  }, [abierto, giro, quieto]);
  return (
    <AnimatedPressable
      ref={(v: Vista | null) => {
        yo.current = v;
        viewRef?.(v);
      }}
      onPress={async () => onPress(await medir(yo.current))}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      aria-expanded={!!abierto}
      accessibilityState={{ expanded: !!abierto }}
      testID={testID}
      style={[styles.pildora, { backgroundColor: colors.surface, borderColor: abierto ? colors.accent : colors.border, transform: [{ scale: escala }] }]}
    >
      {children}
      <Animated.View style={{ transform: [{ rotate: giro.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }}>
        <ChevronDownIcon color={colors.text} size={16} />
      </Animated.View>
    </AnimatedPressable>
  );
}

/**
 * El menú que se despliega desde un botón: una tarjeta flotante pegada debajo de él, alineada a su borde derecho,
 * que entra cayendo un poco. Se cierra tocando fuera o con «atrás». Sin caja, sale arriba a la derecha.
 */
export function MenuAnclado({ caja, onClose, children, ancho = 340 }: { caja: Caja | null; onClose: () => void; children: ReactNode; ancho?: number }) {
  const colors = useColors();
  const quieto = useMenosMovimiento();
  const { width } = useWindowDimensions();
  const [v] = useState(() => new Animated.Value(quieto ? 1 : 0));
  useEffect(() => {
    if (!quieto) Animated.timing(v, { toValue: 1, duration: movimiento.normal, easing: movimiento.curva, useNativeDriver: nativo }).start();
  }, [quieto, v]);
  const w = Math.min(ancho, width - espacio.m * 2);
  const top = caja ? caja.y + caja.h + espacio.xs : 64;
  const right = caja ? Math.max(espacio.m, width - (caja.x + caja.w)) : espacio.m;
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.18)' }]} onPress={onClose} accessibilityLabel={t('Cerrar')} />
      <Animated.View
        style={[
          styles.menu,
          sombras(colors).flota,
          { top, right, width: w, backgroundColor: colors.surface, borderColor: colors.border },
          {
            opacity: v,
            transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) }],
          },
        ]}
        accessibilityRole="menu"
      >
        {children}
      </Animated.View>
    </Modal>
  );
}

/* ───────────── Recorrido guiado ───────────── */

/** Lo que se puede iluminar en un recorrido, por nombre (una sola app, un solo mapa). */
const OBJETIVOS = new Map<string, Vista>();

/** Marca una vista para iluminarla en un recorrido: `<View ref={useObjetivo('perfil')}>`. */
export function useObjetivo(id: string) {
  return useCallback(
    (v: Vista | null) => {
      if (v) OBJETIVOS.set(id, v);
      else OBJETIVOS.delete(id);
    },
    [id],
  );
}

/** Dónde está ahora una vista marcada con useObjetivo (para abrir su menú al terminar un recorrido). */
export const medirObjetivo = (id: string) => medir(OBJETIVOS.get(id));

/** Lo que mide el borde del velo: más que cualquier pantalla. */
const BORDE = 3000;

export type PasoRecorrido = { objetivo: string; titulo: string; texto: string };

/**
 * Un recorrido guiado: la pantalla se oscurece salvo lo que se explica, que queda rodeado por un aro ámbar que
 * respira; al lado, una tarjeta con el título, el texto, en qué paso va y «Siguiente». El último botón dice lo que
 * pasa al terminar (por ejemplo «Elegir ahora»). Lo que no se pudo medir se explica en una tarjeta al centro.
 */
export function Recorrido({
  pasos,
  sobretitulo,
  final,
  onFinal,
  onSaltar,
}: {
  pasos: PasoRecorrido[];
  sobretitulo?: string;
  /** La etiqueta del último botón. */
  final: string;
  onFinal: () => void;
  onSaltar: () => void;
}) {
  const colors = useColors();
  const quieto = useMenosMovimiento();
  const { width, height } = useWindowDimensions();
  const [i, setI] = useState(0);
  // Lo medido para cada paso: hasta medir el paso que toca, no se pinta nada.
  const [medido, setMedido] = useState<{ i: number; caja: Caja | null } | null>(null);
  const listo = medido?.i === i;
  const caja = listo ? medido.caja : null;
  const [entrar] = useState(() => new Animated.Value(0));
  const [respira] = useState(() => new Animated.Value(0));
  const paso = pasos[i];

  useEffect(() => {
    let vivo = true;
    // Un instante para que la pantalla termine de acomodarse antes de medir.
    const id = setTimeout(async () => {
      const c = await medir(OBJETIVOS.get(paso.objetivo));
      if (!vivo) return;
      setMedido({ i, caja: c });
      entrar.setValue(quieto ? 1 : 0);
      if (!quieto) Animated.timing(entrar, { toValue: 1, duration: movimiento.lento, easing: movimiento.curva, useNativeDriver: nativo }).start();
    }, 120);
    return () => {
      vivo = false;
      clearTimeout(id);
    };
  }, [entrar, i, paso.objetivo, quieto, width, height]);

  useEffect(() => {
    if (quieto) return;
    const bucle = Animated.loop(
      Animated.sequence([
        Animated.timing(respira, { toValue: 1, duration: 1100, easing: movimiento.curvaViaje, useNativeDriver: nativo }),
        Animated.timing(respira, { toValue: 0, duration: 1100, easing: movimiento.curvaViaje, useNativeDriver: nativo }),
      ]),
    );
    bucle.start();
    return () => bucle.stop();
  }, [quieto, respira]);

  const ultimo = i === pasos.length - 1;
  const siguiente = () => {
    vibrar('toque');
    if (ultimo) onFinal();
    else setI(i + 1);
  };

  const m = 8;
  const hueco = caja ? { x: caja.x - m, y: caja.y - m, w: caja.w + m * 2, h: caja.h + m * 2 } : null;
  const anchoTarjeta = Math.min(340, width - espacio.m * 2);
  const abajo = hueco ? hueco.y + hueco.h + 14 + 190 < height : true;
  const izquierda = hueco ? Math.min(Math.max(espacio.m, hueco.x + hueco.w / 2 - anchoTarjeta / 2), width - anchoTarjeta - espacio.m) : (width - anchoTarjeta) / 2;
  const posTarjeta: ViewStyle = hueco ? (abajo ? { top: hueco.y + hueco.h + 14 } : { bottom: height - hueco.y + 14 }) : { top: height / 2 - 110 };
  const velo = 'rgba(12,11,10,0.62)';

  return (
    <Modal transparent visible animationType="fade" onRequestClose={onSaltar}>
      {listo && (
        <View style={StyleSheet.absoluteFill} testID="recorrido">
          {hueco ? (
            <>
              {/* El velo es un borde enorme alrededor del hueco: así el hueco sale con las esquinas redondas. */}
              <View
                style={[
                  styles.velo,
                  {
                    left: hueco.x - BORDE,
                    top: hueco.y - BORDE,
                    width: hueco.w + BORDE * 2,
                    height: hueco.h + BORDE * 2,
                    borderWidth: BORDE,
                    borderColor: velo,
                    borderRadius: Math.min(hueco.h / 2, radio.tarjeta) + BORDE,
                  },
                ]}
              />
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.aro,
                  {
                    left: hueco.x,
                    top: hueco.y,
                    width: hueco.w,
                    height: hueco.h,
                    borderRadius: Math.min(hueco.h / 2, radio.tarjeta),
                    borderColor: colors.warm,
                    opacity: entrar,
                    transform: [{ scale: respira.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }],
                  },
                ]}
              />
            </>
          ) : (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: velo }]} />
          )}
          <Animated.View
            style={[
              styles.tarjetaGuia,
              sombras(colors).flota,
              posTarjeta,
              { left: izquierda, width: anchoTarjeta, backgroundColor: colors.surface, borderColor: colors.border },
              { opacity: entrar, transform: [{ translateY: entrar.interpolate({ inputRange: [0, 1], outputRange: [abajo ? 10 : -10, 0] }) }] },
            ]}
            accessibilityViewIsModal
            accessibilityLiveRegion="polite"
          >
            {!!sobretitulo && <Text style={[tipo.sobretitulo, { color: colors.warm }]}>{sobretitulo}</Text>}
            <Text style={[styles.guiaTitulo, { color: colors.text, fontFamily: serif }]} accessibilityRole="header">
              {paso.titulo}
            </Text>
            <Text style={[tipo.cuerpo, { color: colors.muted, fontSize: 15, lineHeight: 22 }]}>{paso.texto}</Text>
            <View style={styles.guiaPie}>
              <View style={styles.guiaPuntos} accessibilityLabel={t('Paso {n} de {total}', { n: i + 1, total: pasos.length })}>
                {pasos.map((_, k) => (
                  <View key={k} style={[styles.guiaPunto, { backgroundColor: k === i ? colors.warm : colors.border, width: k === i ? 16 : 6 }]} />
                ))}
              </View>
              {!ultimo && <Boton label={t('Saltar')} variante="quieto" tamano="chico" onPress={onSaltar} testID="recorrido-saltar" />}
              <Boton label={ultimo ? final : t('Siguiente')} tamano="chico" onPress={siguiente} testID="recorrido-siguiente" />
            </View>
          </Animated.View>
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  portada: { borderRadius: radio.tarjeta, overflow: 'hidden', justifyContent: 'flex-end' },
  portadaTexto: { padding: espacio.m, gap: 2 },
  portadaTitulo: { color: '#FFFDF8', fontSize: 19, lineHeight: 23, fontWeight: '700' },
  portadaDetalle: { color: 'rgba(255,253,248,0.86)', fontSize: 12.5, lineHeight: 17, fontWeight: '500' },
  portadaChulo: { position: 'absolute', top: espacio.s, right: espacio.s, width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  pildora: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 46,
    paddingLeft: 3,
    paddingRight: 8,
    borderRadius: radio.pildora,
    borderWidth: StyleSheet.hairlineWidth,
  },
  menu: { position: 'absolute', borderRadius: radio.tarjeta, borderWidth: StyleSheet.hairlineWidth, padding: espacio.xs, overflow: 'hidden' },
  velo: { position: 'absolute' },
  aro: { position: 'absolute', borderWidth: 2.5 },
  tarjetaGuia: { position: 'absolute', borderRadius: radio.tarjeta, borderWidth: StyleSheet.hairlineWidth, padding: espacio.l, gap: espacio.xs },
  guiaTitulo: { fontSize: 21, lineHeight: 27, fontWeight: '700' },
  guiaPie: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs, marginTop: espacio.xs },
  guiaPuntos: { flexDirection: 'row', gap: 5, flex: 1, alignItems: 'center' },
  guiaPunto: { height: 6, borderRadius: 3 },
});
