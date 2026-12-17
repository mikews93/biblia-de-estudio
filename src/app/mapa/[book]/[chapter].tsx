// /mapa/juan/3: los lugares que nombra un capítulo, sobre el mapa
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import PlaceMap from '@/components/PlaceMap';
import { RouteIcon } from '@/components/icons';
import { recorridoHref } from '@/lib/recorridos';
import { Book, Place, getBooks, getPlaces } from '@/lib/data';
import { bookIdFromParam, verseHref } from '@/lib/routes';
import { serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
export default function ChapterMap() {
  const params = useLocalSearchParams<{ book: string; chapter: string }>();
  const bookId = bookIdFromParam(params.book);
  const chapter = Number(params.chapter);
  const colors = useColors();
  const [book, setBook] = useState<Book | null>(null);
  const [places, setPlaces] = useState<Place[] | null>(null);

  useEffect(() => {
    getBooks().then((bs) => setBook(bs.find((b) => b.id === bookId) ?? null));
    getPlaces(bookId, chapter).then(setPlaces);
  }, [bookId, chapter]);

  const open = (v: number) => navigate(() => router.push(verseHref(bookId, chapter, v)), 'forward');

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: book ? t('Lugares de {name} {chapter}', { name: book.name, chapter }) : t('Lugares') }} />
      {!places ? (
        <ActivityIndicator color={colors.accent} />
      ) : !places.length ? (
        <Text style={{ color: colors.muted }}>{t('Este capítulo no nombra lugares que se puedan ubicar.')}</Text>
      ) : (
        <>
          <PlaceMap places={places} colors={colors} height={380} onVerse={open} />
          <Pressable
            onPress={() => navigate(() => router.push(recorridoHref(bookId, chapter) as never), 'forward')}
            style={({ pressed }) => [styles.follow, { backgroundColor: colors.warmSoft }, pressed && { opacity: 0.8 }]}
            accessibilityRole="button"
          >
            <RouteIcon color={colors.warm} size={22} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{t('Seguir la lectura en el mapa')}</Text>
              <Text style={{ color: colors.muted, fontSize: 13 }}>{t('El mapa va a cada lugar mientras lees o escuchas')}</Text>
            </View>
          </Pressable>
          <View style={{ marginTop: 20 }}>
            {places.map((p) => (
              <Pressable
                key={p.id}
                onPress={() => open(p.verses[0])}
                style={[styles.row, { borderColor: colors.border }]}
              >
                <Text style={{ color: colors.text, fontFamily: serif, fontSize: 17 }}>{p.name}</Text>
                <Text style={{ color: colors.muted, fontSize: 13 }}>
                  {p.verses.length === 1 ? `v. ${p.verses[0]}` : `vv. ${p.verses.join(', ')}`}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48, maxWidth: 760, width: '100%', alignSelf: 'center' },
  follow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, padding: 14, marginTop: 14 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
