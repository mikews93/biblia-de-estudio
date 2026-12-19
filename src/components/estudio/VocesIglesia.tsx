// «Voces de la iglesia» al final del devocional (Mike, 2026-12-18): un minuto de un pastor o líder de una iglesia
// anfitriona sobre el pasaje. Ya está programado (api/comunidades.ts vocesDelPasaje, tabla voces_iglesia) pero no se
// enseña hasta que haya voluntarios: con VOCES_IGLESIA en false, o sin voces aprobadas para el pasaje, en su lugar van
// los sermones clásicos que predican sobre él, para seguir leyendo o escuchando.
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ChevronRightIcon, ChurchIcon, PauseIcon, PlayIcon } from '@/components/icons';
import SermonesCapitulo from '@/components/SermonesCapitulo';
import { router } from 'expo-router';
import { sermonesDe } from '@/lib/sermones';
import { navigate } from '@/lib/transition';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { apiSinCuenta } from '@/lib/comunidad';
import type { Book } from '@/lib/data';
import { Colors, serif } from '@/lib/theme';

import { t } from '@/lib/i18n';

/** Encender cuando haya pastores o líderes que graben (y el flujo de grabar y aprobar en /cuidar). */
export const VOCES_IGLESIA = false;

type Voz = { id: string; nombre: string; iglesia: string; audio: string; segundos: number };

export default function VocesIglesia({
  book,
  chapter,
  verse,
  colors,
  compacta,
}: {
  book: Book;
  chapter: number;
  verse?: number;
  colors: Colors;
  /** Al lado de «Ir más hondo» en el Amén: una puerta a los sermones del pasaje, sin la lista. */
  compacta?: boolean;
}) {
  const [voces, setVoces] = useState<Voz[]>([]);
  useEffect(() => {
    if (!VOCES_IGLESIA) return;
    let vivo = true;
    apiSinCuenta<{ voces: Voz[] }>('vocesDelPasaje', { libro: book.id, capitulo: chapter, versiculo: verse })
      .then((r) => vivo && setVoces(r.voces ?? []))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [book.id, chapter, verse]);

  if (!voces.length && compacta) return <PuertaSermones book={book} chapter={chapter} verse={verse} colors={colors} />;
  if (!voces.length) return <SermonesCapitulo book={book} chapter={chapter} versiculo={verse} colors={colors} mostrar={2} />;

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.head}>
        <View style={[styles.icono, { backgroundColor: colors.warmSoft }]}>
          <ChurchIcon color={colors.warm} size={18} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.over, { color: colors.warm }]}>{t('Voces de la iglesia')}</Text>
          <Text style={[styles.titulo, { color: colors.text }]}>{t('Un minuto sobre este pasaje')}</Text>
        </View>
      </View>
      {voces.map((v) => (
        <Fila key={v.id} voz={v} titulo={`${book.name} ${chapter}`} colors={colors} />
      ))}
    </View>
  );
}

function Fila({ voz, colors }: { voz: Voz; titulo: string; colors: Colors }) {
  // Un reproductor propio y corto: la voz no pasa por la barra de audio de la app.
  const player = useRef<AudioPlayer | null>(null);
  const [suena, setSuena] = useState(false);
  useEffect(() => () => player.current?.remove(), []);
  const tocar = () => {
    player.current ??= createAudioPlayer({ uri: voz.audio });
    if (suena) player.current.pause();
    else player.current.play();
    setSuena(!suena);
  };
  return (
    <Pressable
      onPress={tocar}
      accessibilityRole="button"
      style={({ pressed }) => [styles.fila, { borderColor: colors.border }, pressed && { opacity: 0.75 }]}
    >
      <View style={[styles.play, { backgroundColor: colors.warm }]}>
        {suena ? <PauseIcon color={colors.background} size={16} /> : <PlayIcon color={colors.background} size={16} />}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontWeight: '700' }}>{voz.nombre}</Text>
        <Text style={{ color: colors.muted, fontSize: 13 }}>
          {voz.iglesia}
          {voz.segundos ? ` · ${Math.round(voz.segundos / 60) || 1} min` : ''}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, paddingBottom: 8 },
  icono: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  over: { fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.8 },
  titulo: { fontSize: 18, lineHeight: 24, fontFamily: serif },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth },
  play: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});

/** La puerta a los sermones clásicos sobre el pasaje (/sermones?libro=&cap=), si hay. */
function PuertaSermones({ book, chapter, verse, colors }: { book: Book; chapter: number; verse?: number; colors: Colors }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let vivo = true;
    sermonesDe(book.id, chapter, verse)
      .then((l) => vivo && setN(l.length))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [book.id, chapter, verse]);
  if (!n) return null;
  return (
    <Pressable
      onPress={() => navigate(() => router.push(`/sermones?libro=${book.id}&cap=${chapter}` as never), 'forward')}
      accessibilityRole="button"
      style={({ pressed }) => [puerta.caja, { borderColor: colors.border }, pressed && { opacity: 0.7 }]}
    >
      <View style={[puerta.icono, { backgroundColor: colors.accentSoft }]}>
        <ChurchIcon color={colors.accent} size={18} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[puerta.titulo, { color: colors.text }]}>{t('Sermones')}</Text>
        <Text style={[puerta.detalle, { color: colors.muted }]}>
          {n === 1 ? t('1 sobre este pasaje') : t('{n} sobre este pasaje', { n })}
        </Text>
      </View>
      <ChevronRightIcon color={colors.muted} size={18} />
    </Pressable>
  );
}

const puerta = StyleSheet.create({
  // Una fila más bajo «Ir más hondo» en el Amén, separada por una línea.
  caja: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth },
  icono: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontFamily: serif, fontSize: 19, lineHeight: 24 },
  detalle: { fontSize: 13, marginTop: 2 },
});
