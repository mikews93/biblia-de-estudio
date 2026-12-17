// Lo que la escucha completa (src/lib/escuchaCompleta.ts) pone en el reproductor de abajo: los tres pasos arriba
// (capítulo, conversación, preguntas), la cuenta atrás que lleva del capítulo a la conversación y, al final, la tarjeta
// para preguntar, estudiar el capítulo o seguir con el siguiente.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import Appear from '@/components/Appear';
import { DramaIcon, ListenIcon, NextChapterIcon, PlayIcon, TalkIcon } from '@/components/audioIcons';
import { OpenBookIcon, SparkIcon } from '@/components/icons';
import {
  type EscuchaCompleta,
  capituloSiguiente,
  irAConversacion,
  irAlEstudio,
  siguienteCapitulo,
  terminarEscucha,
} from '@/lib/escuchaCompleta';
import { Colors, serif } from '@/lib/theme';

import { t } from '@/lib/i18n';
/** Segundos de la cuenta atrás entre el capítulo y la conversación. */
const PUENTE_S = 7;

const PASOS = [
  { paso: 'capitulo', label: 'Capítulo' },
  { paso: 'conversacion', label: 'Conversación' },
  { paso: 'final', label: 'Preguntas' },
] as const;

const orden = (e: EscuchaCompleta) => (e.paso === 'capitulo' ? 0 : e.paso === 'puente' || e.paso === 'conversacion' ? 1 : 2);

/** Los tres pasos de la escucha completa, en una línea bajo el título. El que suena va en ámbar. */
export function PasosEscucha({ escucha, colors }: { escucha: EscuchaCompleta; colors: Colors }) {
  const ahora = orden(escucha);
  const Icono = escucha.fuente === 'lectura' ? ListenIcon : DramaIcon;
  return (
    <View
      style={styles.pasos}
      accessibilityRole="progressbar"
      accessibilityLabel={t('Escucha completa: paso {ahora} de 3, {PASOS}', { ahora: ahora + 1, PASOS: PASOS[ahora].label.toLowerCase() })}
    >
      {PASOS.map((p, i) => {
        const hecho = i < ahora;
        const on = i === ahora;
        const tono = on ? colors.warm : hecho ? colors.accent : colors.muted;
        return (
          <View key={p.paso} style={styles.pasoFila}>
            {i > 0 && <View style={[styles.raya, { backgroundColor: i <= ahora ? colors.accent : colors.border }]} />}
            <View style={[styles.paso, on && { backgroundColor: colors.warmSoft }]}>
              {i === 0 ? (
                <Icono color={tono} size={13} />
              ) : i === 1 ? (
                <TalkIcon color={tono} size={13} />
              ) : (
                <SparkIcon color={tono} size={12} />
              )}
              <Text style={[styles.pasoTexto, { color: tono }, on && styles.pasoOn]} numberOfLines={1}>
                {i === 0 && escucha.fuente ? (escucha.fuente === 'lectura' ? 'Lectura' : 'Dramatizado') : p.label}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/**
 * Del capítulo a la conversación: una tarjeta con la cuenta atrás. Pasa sola al acabar (y en seguida si la app está en
 * segundo plano, donde nadie la ve). «Ahora no» deja la escucha completa.
 */
export function PuenteConversacion({ escucha, colors, desdePodcast }: { escucha: EscuchaCompleta; colors: Colors; desdePodcast: boolean }) {
  const [avance] = useState(() => new Animated.Value(0));
  const [ancho] = useState(() => avance.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }));
  const [quieto, setQuieto] = useState(false);
  const ir = useRef(() => irAConversacion(desdePodcast));
  useEffect(() => {
    ir.current = () => irAConversacion(desdePodcast);
  });

  useEffect(() => {
    if (AppState.currentState !== 'active') {
      ir.current();
      return;
    }
    let vivo = true;
    let anim: Animated.CompositeAnimation | null = null;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (!vivo) return;
        setQuieto(reduce);
        anim = Animated.timing(avance, { toValue: 1, duration: PUENTE_S * 1000, easing: Easing.linear, useNativeDriver: false });
        anim.start(({ finished }) => finished && vivo && ir.current());
      });
    // Si la app se va a segundo plano durante la cuenta atrás, sigue sin esperar.
    const sub = AppState.addEventListener('change', (s) => s !== 'active' && ir.current());
    return () => {
      vivo = false;
      anim?.stop();
      sub.remove();
    };
  }, [avance]);

  return (
    <Appear from={10} style={[styles.tarjeta, { backgroundColor: colors.warmSoft }]}>
      <View style={styles.tarjetaFila}>
        <View style={[styles.insignia, { backgroundColor: colors.surface }]}>
          <TalkIcon color={colors.warm} size={22} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.kicker, { color: colors.warm }]}>{t('Sigue la conversación')}</Text>
          <Text style={[styles.tarjetaTitulo, { color: colors.text, fontFamily: serif }]}>Ana y Tomás conversan sobre {escucha.title}</Text>
          <Text style={[styles.tarjetaTexto, { color: colors.muted }]}>{t('Lo que acabas de oír, de dónde viene y qué te dice hoy.')}</Text>
        </View>
      </View>
      {!quieto && (
        <View style={[styles.cuenta, { backgroundColor: colors.surface }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Animated.View style={[styles.cuentaFill, { backgroundColor: colors.warm, width: ancho }]} />
        </View>
      )}
      <View style={styles.botones}>
        <Pressable
          onPress={terminarEscucha}
          accessibilityRole="button"
          style={({ pressed }) => [styles.secundario, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && styles.pressed]}
        >
          <Text style={[styles.secundarioTexto, { color: colors.text }]}>{t('Ahora no')}</Text>
        </Pressable>
        <Pressable
          onPress={() => ir.current()}
          accessibilityRole="button"
          accessibilityLabel={t('Escuchar ya la conversación sobre {title}', { title: escucha.title })}
          style={({ pressed }) => [styles.primario, { backgroundColor: colors.warm }, pressed && styles.pressed]}
        >
          <PlayIcon color={colors.surface} size={16} />
          <Text style={[styles.primarioTexto, { color: colors.surface }]}>{t('Escuchar ya')}</Text>
        </Pressable>
      </View>
    </Appear>
  );
}

/** Al terminar la conversación: preguntar sobre lo que se oyó, estudiar el capítulo o seguir con el siguiente. */
export function FinalEscucha({
  escucha,
  colors,
  onPreguntar,
  version,
}: {
  escucha: EscuchaCompleta;
  colors: Colors;
  /** Abre la hoja de preguntas del pódcast (con la IA del Estudio). Sin guion no hay. */
  onPreguntar?: () => void;
  version?: string;
}) {
  const [siguiente, setSiguiente] = useState<string | null>(null);
  useEffect(() => {
    capituloSiguiente(escucha.book, escucha.chapter).then((s) => setSiguiente(s?.title ?? null));
  }, [escucha.book, escucha.chapter]);

  const opciones = [
    ...(onPreguntar
      ? [{ key: 'preguntar', titulo: 'Preguntar', texto: 'Sobre lo que oíste', icono: <SparkIcon color={colors.warm} size={19} />, onPress: onPreguntar, fuerte: true }]
      : []),
    {
      key: 'estudiar',
      titulo: t('Estudiar'),
      texto: t('Todo el capítulo'),
      icono: <OpenBookIcon color={colors.accent} size={19} />,
      onPress: () => {
        irAlEstudio();
        terminarEscucha();
      },
      fuerte: false,
    },
    ...(siguiente
      ? [
          {
            key: 'siguiente',
            titulo: siguiente,
            texto: t('Escuchar completo'),
            icono: <NextChapterIcon color={colors.accent} size={19} />,
            onPress: () => siguienteCapitulo(version),
            fuerte: false,
          },
        ]
      : []),
  ];

  return (
    <Appear from={10} style={[styles.final, { borderColor: colors.border }]}>
      <Text style={[styles.kicker, { color: colors.warm, textAlign: 'center' }]}>Escuchaste {escucha.title}</Text>
      <Text style={[styles.finalTitulo, { color: colors.text, fontFamily: serif }]}>{t('¿Te quedó alguna pregunta?')}</Text>
      <View style={styles.opciones}>
        {opciones.map((o) => (
          <Pressable
            key={o.key}
            onPress={o.onPress}
            accessibilityRole="button"
            accessibilityLabel={`${o.titulo}: ${o.texto}`}
            style={(state) => [
              styles.opcion,
              { borderColor: o.fuerte ? colors.warm : colors.border, backgroundColor: o.fuerte ? colors.warmSoft : colors.background },
              (state as { hovered?: boolean }).hovered && { borderColor: o.fuerte ? colors.warm : colors.accent },
              state.pressed && styles.pressed,
            ]}
          >
            <View style={[styles.opcionIcono, { backgroundColor: o.fuerte ? colors.surface : colors.accentSoft }]}>{o.icono}</View>
            <Text style={[styles.opcionTitulo, { color: o.fuerte ? colors.warm : colors.text }]} numberOfLines={1}>
              {o.titulo}
            </Text>
            <Text style={[styles.opcionTexto, { color: colors.muted }]} numberOfLines={1}>
              {o.texto}
            </Text>
          </Pressable>
        ))}
      </View>
    </Appear>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.75, transform: [{ scale: 0.97 }] },
  pasos: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  pasoFila: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  raya: { width: 14, height: 1.5, borderRadius: 1, marginHorizontal: 3 },
  paso: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  pasoTexto: { fontSize: 11.5, fontWeight: '600', flexShrink: 1 },
  pasoOn: { fontWeight: '800' },
  tarjeta: { borderRadius: 16, padding: 14, marginTop: 10, gap: 12 },
  tarjetaFila: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  insignia: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
  tarjetaTitulo: { fontSize: 17, fontWeight: '700', lineHeight: 22 },
  tarjetaTexto: { fontSize: 13, lineHeight: 18 },
  cuenta: { height: 4, borderRadius: 2, overflow: 'hidden' },
  cuentaFill: { height: 4, borderRadius: 2 },
  botones: { flexDirection: 'row', gap: 10 },
  primario: { flex: 1.4, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 44, borderRadius: 12 },
  primarioTexto: { fontSize: 15, fontWeight: '700' },
  secundario: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 44, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  secundarioTexto: { fontSize: 14.5, fontWeight: '600' },
  final: { marginTop: 10, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, gap: 4 },
  finalTitulo: { fontSize: 19, fontWeight: '700', textAlign: 'center', marginBottom: 8 },
  opciones: { flexDirection: 'row', gap: 8 },
  opcion: { flex: 1, alignItems: 'center', gap: 4, borderRadius: 14, borderWidth: 1, paddingVertical: 12, paddingHorizontal: 6, minWidth: 0 },
  opcionIcono: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  opcionTitulo: { fontSize: 14, fontWeight: '700' },
  opcionTexto: { fontSize: 11.5 },
});
