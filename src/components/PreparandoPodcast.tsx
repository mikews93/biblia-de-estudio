// Mientras se prepara un pódcast: una sola tarjeta y una sola barra de principio a fin. Primero se escribe el guion (se
// lee el capítulo, el original y las fuentes, y Ana y Tomás conversan) y después se graban sus voces naturales. Antes
// eran dos tarjetas distintas con un botón «Escuchar» en medio: parecía que ya había terminado y aún faltaba grabar.
// Ahora los pasos van seguidos, el tiempo que falta cuenta los dos y, al terminar, empieza a sonar solo.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { PlayIcon } from '@/components/audioIcons';
import { BooksIcon, CheckIcon, RefreshIcon, SparkIcon, TalkIcon } from '@/components/icons';
import { Colors } from '@/lib/theme';

import { t as tr } from '@/lib/i18n';
/** Lo que suele tardar el guion (medido en el servidor: entre 40 y 55 s). */
const GUION_S = 50;
/** Lo que suele tardar la grabación con voces naturales. */
const VOCES_S = 90;

export type FasePodcast = 'leyendo' | 'escribiendo' | 'grabando' | 'listo';

/** Segundos desde `desde`, cada segundo. */
export function useSegundos(desde: number, activo = true) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    if (!activo) return;
    const t = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [activo, desde]);
  return Math.max(0, Math.floor((ahora - desde) / 1000));
}

const reloj = (s: number) => (s >= 90 ? `${Math.round(s / 60)} min` : s >= 60 ? '1 min' : `${s} s`);

type Props = {
  colors: Colors;
  fase: FasePodcast;
  /** Cuándo empezó el guion (0 si ya estaba escrito). */
  desdeGuion: number;
  /** Cuándo empezó la grabación (0 si aún no). */
  desdeVoces: number;
  /** Se grabará con voces naturales (no, si hoy ya no quedan: entonces son solo los pasos del guion). */
  conVoces: boolean;
  retomando?: boolean;
  palabra?: boolean;
  /** Mientras se graban las voces: escuchar ya con la voz del teléfono. */
  onTelefono?: () => void;
};

export default function PreparandoPodcast({ colors, fase, desdeGuion, desdeVoces, conVoces, retomando, palabra = false, onTelefono }: Props) {
  const enGuion = fase === 'leyendo' || fase === 'escribiendo';
  const sGuion = useSegundos(desdeGuion, enGuion);
  const sVoces = useSegundos(desdeVoces, fase === 'grabando');

  const pasos = [
    { texto: palabra ? tr('Siguiendo la palabra en el original y sus pasajes') : tr('Leyendo el capítulo, el original y las fuentes'), icon: BooksIcon },
    { texto: tr('Ana y Tomás escriben la conversación'), icon: TalkIcon },
    ...(conVoces ? [{ texto: tr('Grabando sus voces naturales'), icon: SparkIcon }] : []),
  ];
  const paso = fase === 'leyendo' ? 0 : fase === 'escribiendo' ? 1 : fase === 'grabando' ? 2 : pasos.length;

  // Una sola barra: el guion ocupa su parte y las voces el resto, según lo que suele tardar cada cosa. Avanza rápido al
  // principio y se frena cerca del final de cada parte (el guion no pasa del 94 % de su parte, así que al empezar las
  // voces nunca retrocede) y no llega sola al 100 %.
  const parteGuion = conVoces ? GUION_S / (GUION_S + VOCES_S) : 1;
  const objetivo =
    fase === 'listo'
      ? 1
      : enGuion
        ? parteGuion * Math.min(0.94, 1 - Math.exp(-sGuion / (GUION_S * 0.6)))
        : parteGuion + (1 - parteGuion) * Math.min(0.94, sVoces / VOCES_S);
  const avance = objetivo;
  const [ancho] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(ancho, { toValue: avance, duration: fase === 'listo' ? 450 : 900, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
  }, [avance, ancho, fase]);

  const falta = enGuion ? Math.max(5, GUION_S - sGuion) + (conVoces ? VOCES_S : 0) : Math.max(0, VOCES_S - sVoces);
  const listo = fase === 'listo';
  const cuenta = listo
    ? conVoces
      ? tr('Con voces naturales')
      : tr('Con la voz del teléfono')
    : !enGuion && falta === 0
      ? tr('Ya casi: dando los últimos toques')
      : tr('Faltan unos {reloj}', { reloj: reloj(falta) });

  return (
    <View
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
      accessibilityLiveRegion="polite"
      testID="preparando-podcast"
    >
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          {retomando && enGuion ? (
            <View style={styles.row}>
              <RefreshIcon color={colors.warm} size={16} />
              <Text style={[styles.title, { color: colors.text }]}>{tr('Se cortó la conexión. Retomando…')}</Text>
            </View>
          ) : (
            <Text style={[styles.title, { color: colors.text }]}>{listo ? 'Listo: ya empieza a sonar' : 'Preparando el pódcast'}</Text>
          )}
          <Text style={[styles.small, styles.tabular, { color: colors.muted, marginTop: 2 }]}>
            {listo ? cuenta : tr('Paso {Math} de {length} · {cuenta}', { Math: Math.min(paso + 1, pasos.length), length: pasos.length, cuenta })}
          </Text>
        </View>
        {listo && (
          <View style={[styles.dot, { backgroundColor: colors.accent, borderColor: colors.accent }]}>
            <CheckIcon color={colors.surface} size={16} />
          </View>
        )}
      </View>

      <View style={[styles.track, { backgroundColor: colors.accentSoft }]}>
        <Animated.View
          style={[styles.fill, { backgroundColor: colors.accent, width: ancho.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]}
        />
        {/* Dónde termina el guion y empiezan las voces: se ve que la barra sigue. */}
        {conVoces && <View style={[styles.marca, { left: `${parteGuion * 100}%`, backgroundColor: colors.surface }]} />}
      </View>

      <View style={{ marginTop: 14 }}>
        {pasos.map((p, i) => {
          const hecho = i < paso;
          const ahora = i === paso;
          const Icon = p.icon;
          return (
            <View key={p.texto} style={styles.paso}>
              <View style={styles.guia}>
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor: hecho ? colors.accent : ahora ? colors.accentSoft : 'transparent',
                      borderColor: hecho ? colors.accent : colors.border,
                    },
                  ]}
                >
                  {hecho ? (
                    <CheckIcon color={colors.surface} size={15} />
                  ) : ahora ? (
                    <ActivityIndicator size="small" color={colors.accent} />
                  ) : (
                    <Icon color={colors.muted} size={15} />
                  )}
                </View>
                {/* El hilo que une un paso con el siguiente. */}
                {i < pasos.length - 1 && <View style={[styles.hilo, { backgroundColor: hecho ? colors.accent : colors.border }]} />}
              </View>
              <Text
                style={[
                  styles.pasoTexto,
                  { color: ahora ? colors.text : colors.muted, fontWeight: ahora ? '700' : '400', opacity: hecho || ahora ? 1 : 0.6 },
                ]}
              >
                {p.texto}
              </Text>
            </View>
          );
        })}
      </View>

      {fase === 'grabando' && onTelefono && (
        <Pressable
          onPress={onTelefono}
          accessibilityRole="button"
          accessibilityLabel={tr('Escuchar ya con la voz del teléfono')}
          style={({ pressed }) => [styles.telefono, { borderColor: colors.border }, pressed && styles.pressed]}
        >
          <PlayIcon color={colors.text} size={15} />
          <Text style={[styles.telefonoTexto, { color: colors.text }]}>{tr('Escuchar ya con la voz del teléfono')}</Text>
        </Pressable>
      )}

      {!listo && (
        <Text style={[styles.small, { color: colors.muted, marginTop: 12 }]}>
          {fase === 'grabando' && onTelefono
            ? tr('Si empiezas ya, pasa a las voces naturales en cuanto estén, desde la misma frase.')
            : tr('Suena solo al terminar. Puedes salir de la app: se sigue preparando.')}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 20, padding: 18, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 16, fontWeight: '700' },
  tabular: { fontVariant: Platform.OS === 'web' ? undefined : ['tabular-nums'] },
  track: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: 14 },
  fill: { height: 6, borderRadius: 3 },
  marca: { position: 'absolute', top: 0, bottom: 0, width: 2, marginLeft: -1 },
  paso: { flexDirection: 'row', gap: 12 },
  guia: { alignItems: 'center', width: 28 },
  dot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  hilo: { width: 2, height: 12, borderRadius: 1, marginVertical: 2 },
  pasoTexto: { flex: 1, fontSize: 15, lineHeight: 20, paddingTop: 4 },
  small: { fontSize: 13, lineHeight: 18 },
  telefono: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 20,
    height: 40,
    paddingHorizontal: 14,
    marginTop: 14,
  },
  telefonoTexto: { fontSize: 13.5, fontWeight: '700' },
  pressed: { opacity: 0.7, transform: [{ scale: 0.96 }] },
});
