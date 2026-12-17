import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ArrowRightIcon, LecternIcon } from '@/components/icons';
import type { Book } from '@/lib/data';
import { PREDICADORES, type SermonInfo, minutos, pasajeDe, sermonDelDia, tituloDe, useMarcas, useTitulosEs } from '@/lib/sermones';
import { type Colors, serif } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
/** «Una palabra de…» en Hoy: el sermón clásico del día, de un predicador distinto cada día (sermones/dia.json). */
export default function SermonDelDia({ books, colors, estilo }: { books: Book[]; colors: Colors; estilo?: object }) {
  const [s, setS] = useState<SermonInfo | null>(null);
  const marcas = useMarcas();
  useEffect(() => {
    let alive = true;
    sermonDelDia()
      .then((x) => alive && setS(x))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  useTitulosEs(s ? [s] : []);
  if (!s) return null;
  const p = PREDICADORES[s.autor];
  const libro = books.find((b) => b.id === s.libro)?.name ?? '';
  const titulo = tituloDe(s) || s.titulo;
  const leido = !!marcas[s.id]?.leido;
  return (
    <Pressable
      onPress={() => navigate(() => router.push(`/sermones/${s.id}` as never), 'forward')}
      style={({ pressed }) => [styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, estilo, pressed && { opacity: 0.85 }]}
      accessibilityRole="link"
      accessibilityLabel={t('Una palabra de {nombre}: {titulo}, sobre {pasajeDe}', { nombre: p?.nombre, titulo, pasajeDe: pasajeDe(s, libro) })}
    >
      <View style={styles.head}>
        <View style={[styles.mono, { backgroundColor: colors.warmSoft }]}>
          <Text style={[styles.monoText, { color: colors.warm, fontFamily: serif }]}>{p?.corto[0]}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.kicker, { color: colors.muted }]}>Una palabra de {p?.corto}</Text>
          <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }} numberOfLines={1}>
            {p?.vida} · {p?.breve}
          </Text>
        </View>
        <LecternIcon color={colors.warm} size={20} />
      </View>
      <Text style={[styles.titulo, { color: colors.text, fontFamily: serif }]} numberOfLines={3}>
        {titulo}
      </Text>
      <View style={styles.pie}>
        <Text style={{ color: colors.muted, fontSize: 14, flex: 1 }} numberOfLines={1}>
          {libro ? pasajeDe(s, libro) : ''} · {minutos(s.palabras)} min{leido ? ' · leído' : ''}
        </Text>
        <Text style={{ color: colors.text, fontWeight: '700' }}>{t('Leer')}</Text>
        <ArrowRightIcon color={colors.warm} size={16} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, padding: 20 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mono: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  monoText: { fontSize: 20, fontStyle: 'italic' },
  kicker: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  titulo: { fontSize: 24, lineHeight: 31, marginTop: 14, fontStyle: 'italic' },
  pie: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
});
