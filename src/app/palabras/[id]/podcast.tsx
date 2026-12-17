// /palabras/jesed/podcast: Ana y Tomás cuentan la historia de una palabra por la Biblia. Se escucha con la voz del
// dispositivo o, si alguien ya la grabó, con voces naturales (/api/podcast-grabado con «palabra»).
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import PodcastView from '@/components/PodcastView';
import { usePalabraIA, useVersionPodcast } from '@/lib/herramientas';
import { palabraAudioId, palabraHref, palabraPorId, palabrasHref } from '@/lib/palabras';
import { serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
export default function PalabraPodcast() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const palabra = palabraPorId(id);
  const colors = useColors();
  if (!palabra) {
    return (
      <View style={[styles.empty, { backgroundColor: colors.background }]}>
        <Pressable onPress={() => router.replace(palabrasHref())} accessibilityRole="link">
          <Text style={{ color: colors.accent, fontWeight: '700' }}>{t('Ver todas las palabras ›')}</Text>
        </Pressable>
      </View>
    );
  }
  return <Podcast key={palabra.id} id={palabra.id} />;
}

function Podcast({ id }: { id: string }) {
  const palabra = palabraPorId(id)!;
  const colors = useColors();
  const version = useVersionPodcast();
  const tool = usePalabraIA(palabra.id, 'podcast', version.id);
  const title = t('La historia de {nombre}', { nombre: palabra.nombre });
  return (
    <>
      <Stack.Screen options={{ title: t('Pódcast de la palabra') }} />
      <PodcastView
        book={palabraAudioId(palabra.id)}
        chapter={0}
        title={title}
        kicker={t('PÓDCAST · LA HISTORIA DE UNA PALABRA')}
        subtitle={t('Ana y Tomás siguen {nombre} por la Biblia', { nombre: palabra.nombre })}
        tool={tool}
        version={version}
        recorded={false}
        palabra={palabra.id}
        waiting={t('Escribiendo la conversación con el léxico, la concordancia y la {sigla}…', { sigla: version.sigla })}
        header={
          <Pressable
            onPress={() => navigate(() => router.push(palabraHref(palabra.id) as never), 'back')}
            accessibilityRole="link"
            accessibilityLabel={t('Volver a la historia de {nombre}', { nombre: palabra.nombre })}
            style={({ pressed }) => [styles.word, { backgroundColor: colors.accentSoft }, pressed && { opacity: 0.75 }]}
          >
            <Text style={[styles.original, { color: colors.greek, fontFamily: serif }]}>{palabra.original}</Text>
            <Text style={{ color: colors.muted, fontSize: 13 }} numberOfLines={1}>
              {palabra.resumen}
            </Text>
          </Pressable>
        }
        disclaimer={t('Guion preparado con IA solo a partir del léxico breve y la concordancia de STEPBible (Tyndale House, CC BY 4.0) y de la {sigla}. Los números llevan a la fuente de cada idea.', { sigla: version.sigla })}
      />
    </>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  word: { flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'flex-start', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 6, marginBottom: 16, maxWidth: '100%' },
  original: { fontSize: 28, lineHeight: 38 },
});
