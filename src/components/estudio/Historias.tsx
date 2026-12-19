// Una lectura a pantalla completa por partes, como historias (Mike, 2026-12-18, opción B del lienzo): segmentos arriba,
// la parte grande con la luz de la hora detrás y dos franjas a los lados que pasan a la parte anterior o a la siguiente
// (con una flecha tenue que lo dice). En el computador, también las flechas del teclado. La usan el devocional
// (src/components/Devotional.tsx) y el estudio profundo por capítulos (src/app/profundo).
import { ComponentRef, ReactNode, RefObject, useEffect, useRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import Appear from '@/components/Appear';
import CieloHoy, { horaDelDia } from '@/components/hoy/CieloHoy';
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon } from '@/components/icons';
import { Colors, serif } from '@/lib/theme';

import { t } from '@/lib/i18n';

type Props = {
  /** El nombre corto de cada parte, para los segmentos y las flechas. */
  partes: string[];
  actual: number;
  /** Al terminar (el devocional guardado): los segmentos llenos y sin flechas. */
  terminada?: boolean;
  /** Si se puede pasar a la siguiente (la IA aún no respondió). */
  puedeSeguir?: boolean;
  onIr: (i: number) => void;
  /** Quedan cosas dentro de la última parte (las pistas de «Ora»): la flecha derecha sigue y llama a onIr(actual + 1). */
  haySiguienteDentro?: boolean;
  /**
   * En la última parte, tocar a la derecha termina y cierra (Mike, 2026-12-19: «no hay forma de cerrar las historias
   * del profundo, ¿no debería quitarse al dar siguiente en la última?»).
   */
  alTerminar?: () => void;
  colors: Colors;
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
  /** A la izquierda y a la derecha del kicker, arriba: cerrar y la música. */
  izquierda?: ReactNode;
  derecha?: ReactNode;
  /** Fijo abajo: la caja de preguntas. */
  abajo?: ReactNode;
  kicker: string;
  titulo?: string;
  pista?: string;
  /** Cambia con la parte: el título entra con una animación. */
  clave: string;
  /** Un consejo pequeño al final de la parte («Toca a la derecha…»). */
  tip?: string;
  /**
   * Como el diseño B: el kicker baja al centro, en ámbar, sobre el contenido; sin título grande; lo corto queda centrado
   * en el alto de la pantalla (el devocional).
   */
  centrar?: boolean;
  children: ReactNode;
};

export default function Historias({
  partes,
  actual,
  terminada = false,
  puedeSeguir = true,
  onIr,
  haySiguienteDentro = false,
  alTerminar,
  colors,
  scrollRef,
  izquierda,
  derecha,
  abajo,
  kicker,
  titulo,
  pista,
  clave,
  tip,
  centrar = false,
  children,
}: Props) {
  const { width } = useWindowDimensions();
  const hayAntes = !terminada && actual > 0;
  const ultima = actual >= partes.length - 1 && !haySiguienteDentro;
  const terminar = !terminada && ultima && !!alTerminar;
  const haySiguiente = !terminada && (!ultima || terminar);
  const ir = (d: 1 | -1) => {
    if (d < 0 ? !hayAntes : !haySiguiente || (!puedeSeguir && !terminar)) return;
    if (d > 0 && terminar) alTerminar!();
    else onIr(actual + d);
  };
  // Las franjas que se tocan: anchas en el teléfono para el pulgar, sin tapar el texto en el computador.
  const franja = Math.round(Math.min(110, Math.max(40, width * 0.13)));
  const ancho = width >= 820;

  // En el computador, las flechas del teclado (si no se está escribiendo).
  const irRef = useRef(ir);
  useEffect(() => {
    irRef.current = ir;
  });
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (e.key === 'ArrowRight') irRef.current(1);
      else if (e.key === 'ArrowLeft') irRef.current(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <CieloHoy colors={colors} hora={horaDelDia()} />
      <View style={[styles.top, ancho && styles.ancho]}>
        <View style={styles.segments} accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: partes.length, now: actual + 1 }}>
          {partes.map((p, i) => (
            <Pressable
              key={`${i}-${p}`}
              onPress={() => i !== actual && onIr(i)}
              disabled={terminada || i === actual || (i > actual && !puedeSeguir)}
              hitSlop={{ top: 10, bottom: 10 }}
              style={styles.segmentHit}
              accessibilityLabel={p}
            >
              <View style={[styles.segment, { backgroundColor: colors.border }]}>
                <View
                  style={{
                    flex: terminada || i <= actual ? 1 : 0,
                    backgroundColor: i === actual && !terminada ? colors.warm : colors.accent,
                    opacity: i < actual || terminada ? 0.6 : 1,
                  }}
                />
              </View>
            </Pressable>
          ))}
        </View>
        <View style={styles.bar}>
          {izquierda}
          {centrar ? (
            <View style={{ flex: 1 }} />
          ) : (
            <Text style={[styles.kicker, { color: colors.muted }]} numberOfLines={1}>
              {kicker}
            </Text>
          )}
          {derecha}
        </View>
      </View>

      <View style={{ flex: 1, minHeight: 0 }}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[
            styles.content,
            centrar && styles.centrado,
            ancho && styles.ancho,
            { paddingHorizontal: ancho ? 24 : Math.max(24, franja - 14) },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {centrar && !!kicker && (
            <Appear key={`k-${clave}`}>
              <Text style={[styles.kickerCentro, { color: colors.warm }]}>{kicker}</Text>
            </Appear>
          )}
          {!centrar && !!titulo && (
            <Appear key={clave}>
              <Text style={[styles.title, { color: colors.text }]}>{titulo}</Text>
              {!!pista && <Text style={{ color: colors.muted, fontSize: 15, marginTop: 4 }}>{pista}</Text>}
            </Appear>
          )}
          {children}
          {!!tip && <Text style={[styles.tip, { color: colors.muted }]}>{tip}</Text>}
        </ScrollView>
        {hayAntes && (
          <Pressable
            onPress={() => ir(-1)}
            style={[styles.lado, { left: 0, width: ancho ? 72 : franja }]}
            accessibilityRole="button"
            accessibilityLabel={t('Volver a {paso}', { paso: partes[actual - 1] })}
          >
            <ChevronLeftIcon color={colors.muted} size={ancho ? 28 : 22} strokeWidth={1.6} />
          </Pressable>
        )}
        {haySiguiente && (
          <Pressable
            onPress={() => ir(1)}
            disabled={!puedeSeguir && !terminar}
            style={[styles.lado, styles.ladoDer, { right: 0, width: ancho ? 72 : franja, opacity: puedeSeguir || terminar ? 1 : 0.25 }]}
            accessibilityRole="button"
            accessibilityLabel={terminar ? t('Terminar') : partes[actual + 1] ? t('Seguir a {paso}', { paso: partes[actual + 1] }) : t('Seguir')}
          >
            {terminar ? (
              <CloseIcon color={colors.warm} size={ancho ? 24 : 20} />
            ) : (
              <ChevronRightIcon color={puedeSeguir ? colors.warm : colors.muted} size={ancho ? 28 : 22} strokeWidth={1.8} />
            )}
          </Pressable>
        )}
      </View>
      {abajo}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  top: { paddingHorizontal: 16, paddingTop: 10, gap: 10, width: '100%' },
  ancho: { maxWidth: 760, alignSelf: 'center', width: '100%' },
  segments: { flexDirection: 'row', gap: 5 },
  segmentHit: { flex: 1, paddingVertical: 4 },
  segment: { height: 3, borderRadius: 2, overflow: 'hidden', flexDirection: 'row' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 34 },
  kicker: { flex: 1, fontSize: 11.5, fontWeight: '700', letterSpacing: 0.8, textAlign: 'center' },
  content: { paddingTop: 18, paddingBottom: 36 },
  centrado: { flexGrow: 1, justifyContent: 'center', paddingTop: 28, paddingBottom: 48 },
  kickerCentro: { fontSize: 12, fontWeight: '800', letterSpacing: 1.6, textAlign: 'center', marginBottom: 18 },
  title: { fontFamily: serif, fontSize: 38, lineHeight: 44, fontWeight: '700', letterSpacing: -0.5 },
  tip: { textAlign: 'center', fontSize: 13, marginTop: 22 },
  lado: { position: 'absolute', top: 0, bottom: 0, justifyContent: 'center', alignItems: 'flex-start', paddingLeft: 6 },
  ladoDer: { alignItems: 'flex-end', paddingLeft: 0, paddingRight: 6 },
});
