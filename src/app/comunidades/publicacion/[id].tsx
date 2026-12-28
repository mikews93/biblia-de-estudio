import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import Post from '@/components/comunidad/Post';
import { confirm } from '@/components/comunidad/confirm';
import { usePausa } from '@/components/comunidad/Pausa';
import { Avatar, AvatarZarza, Button, ErrorText, Field, SectionTitle, SelloOficial, text, useAction } from '@/components/comunidad/ui';
import { FilaInterruptor } from '@/components/ds';
import { ago, refreshGroups, useAccount } from '@/lib/comunidad';
import { Comentario, Publicacion, ReaccionRecibida, comment, deleteComment, getPost, reactionsOf } from '@/lib/social';
import { useColors, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
/** Una publicación con sus comentarios. */
export default function PostScreen() {
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [post, setPost] = useState<Publicacion | null>(null);
  const [comments, setComments] = useState<Comentario[]>([]);
  const [draft, setDraft] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reacciones, setReacciones] = useState<ReaccionRecibida[]>([]);
  const { busy, error, run } = useAction();
  const { intentar, pausa } = usePausa();
  const jovenes = useSettings().settings.modo === 'jovenes';
  // Quien cuida Zarza puede responder a nombre de la cuenta oficial en sus publicaciones.
  const { cuidador } = useAccount();
  const [comoZarza, setComoZarza] = useState(false);
  const deZarza = !!post?.autorOficial;
  useEffect(() => {
    // La cuenta guardada no recuerda si es cuidadora: se pregunta solo al abrir una publicación de Zarza.
    if (deZarza && !cuidador) refreshGroups().catch(() => {});
  }, [deZarza, cuidador]);

  const load = useCallback(() => {
    getPost(id)
      .then((r) => {
        setPost(r.publicacion);
        setComments(r.comentarios);
        // Quién reaccionó y sus líneas: solo en lo mío.
        if (r.publicacion.mia) reactionsOf(id).then(setReacciones).catch(() => {});
      })
      .catch((e) => setLoadError(e.message));
  }, [id]);

  useEffect(load, [load]);

  const send = () =>
    intentar(draft, () =>
      run(async () => {
        await comment(id, draft, comoZarza && !!post?.autorOficial);
        setDraft('');
        load();
      }),
    );

  const remove = async (c: Comentario) => {
    if (!(await confirm(t('¿Borrar este comentario?'), '', t('Borrar')))) return;
    await deleteComment(c.id).catch(() => {});
    load();
  };

  if (!post) {
    return (
      <View style={styles.page}>
        <Stack.Screen options={{ title: '' }} />
        {loadError ? <ErrorText>{loadError}</ErrorText> : <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />}
      </View>
    );
  }

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: post.tipo === 'pregunta' ? 'Pregunta' : 'Publicación' }} />
      {/* La clave cambia con el conteo para que la tarjeta muestre el número nuevo de comentarios. */}
      <Post key={`${post.id}-${post.comentarios}`} post={post} detail onRemoved={() => router.back()} />

      {reacciones.length > 0 && (
        <>
          <SectionTitle>{t('Lo que te dijeron')}</SectionTitle>
          <Text style={{ color: colors.muted, fontSize: 13, marginTop: -4, marginBottom: 10 }}>{t('Solo tú lo ves.')}</Text>
          <View style={{ gap: 10 }} testID="reacciones-recibidas">
            {reacciones.map((r) => (
              <View key={r.id} style={[styles.reaccion, { backgroundColor: r.nota ? colors.warmSoft : 'transparent' }]}>
                <Avatar name={r.nombre} foto={r.foto} size={30} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text }}>
                    <Text style={{ fontWeight: '700' }}>{r.nombre}</Text>{' '}
                    <Text style={{ color: colors.muted }}>
                      {r.reaccion === 'ore' ? 'oró por esto' : r.reaccion === 'amen' ? 'dijo Amén' : r.reaccion === 'mehablo' ? 'dice que le habló' : 'le gustó'}
                    </Text>
                  </Text>
                  {r.nota ? <Text style={[text.body, { color: colors.text, fontStyle: 'italic', marginTop: 2 }]}>«{r.nota}»</Text> : null}
                </View>
                <Text style={{ color: colors.muted, fontSize: 12 }}>{ago(r.creado)}</Text>
              </View>
            ))}
          </View>
        </>
      )}

      <SectionTitle>{comments.length ? t('Comentarios') : t('Sé el primero en comentar')}</SectionTitle>
      {jovenes && post.autorOficial ? (
        <Text style={[text.small, { color: colors.muted, marginTop: -4, marginBottom: 12 }]} testID="jovenes-solo-amigos">
          {t('En el Modo Jóvenes solo ves los comentarios de tus amigos, y solo ellos ven los tuyos.')}
        </Text>
      ) : null}
      <View style={{ gap: 14 }}>
        {comments.map((c) => (
          <View key={c.id} style={styles.comment}>
            {c.autorOficial ? (
              <AvatarZarza size={32} />
            ) : (
              <Pressable onPress={() => navigate(() => router.push(`/comunidades/persona/${c.autorId}`), 'forward')}>
                <Avatar name={c.autor} foto={c.autorFoto} racha={c.autorRacha} servicio={c.autorServicio} camino={c.autorCamino} size={32} />
              </Pressable>
            )}
            <View
              style={[styles.bubble, { backgroundColor: colors.surface, borderColor: c.autorOficial ? colors.warm : colors.border }]}
              testID={c.autorOficial ? 'comentario-zarza' : undefined}
            >
              {c.autorOficial ? (
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{t('Zarza')}</Text>
                  <SelloOficial />
                </View>
              ) : (
                <Text style={{ color: colors.text, fontWeight: '700' }}>{c.autor}</Text>
              )}
              <Text style={[text.body, { color: colors.text }]}>{c.texto}</Text>
              <View style={styles.meta}>
                <Text style={{ color: colors.muted, fontSize: 12 }}>{ago(c.creado)}</Text>
                {(c.mio || post.mia || (cuidador && c.autorOficial)) && (
                  <Pressable onPress={() => remove(c)} hitSlop={8}>
                    <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '600' }}>{t('Borrar')}</Text>
                  </Pressable>
                )}
              </View>
            </View>
          </View>
        ))}
      </View>

      <View style={{ gap: 10, marginTop: 20 }}>
        <Field
          value={draft}
          onChangeText={setDraft}
          placeholder={post.tipo === 'pregunta' ? 'Escribe tu respuesta…' : 'Escribe un comentario…'}
          multiline
          maxLength={500}
        />
        {cuidador && post.autorOficial ? (
          <FilaInterruptor
            titulo={t('Responder como Zarza')}
            detalle={t('Sale a nombre de la cuenta oficial y les avisa a quienes ya comentaron aquí.')}
            value={comoZarza}
            onValueChange={setComoZarza}
          />
        ) : null}
        {pausa ?? <Button label={comoZarza && post.autorOficial ? t('Responder como Zarza') : t('Comentar')} onPress={send} busy={busy} disabled={!draft.trim()} />}
        <ErrorText>{error}</ErrorText>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 60, maxWidth: 640, width: '100%', alignSelf: 'center' },
  comment: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  bubble: { flex: 1, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingVertical: 10, gap: 2 },
  meta: { flexDirection: 'row', gap: 14, marginTop: 4 },
  reaccion: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 8 },
});
