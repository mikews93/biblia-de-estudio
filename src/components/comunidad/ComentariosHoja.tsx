import { router } from 'expo-router';
import { Boton } from '@/components/ds/Boton';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ArrowUpIcon } from '@/components/icons';
import { ago, useAccount } from '@/lib/comunidad';
import { type Comentario, comment, deleteComment, getPost } from '@/lib/social';
import { useColors, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { confirm } from './confirm';
import HojaAbajo from './HojaAbajo';
import { usePausa } from './Pausa';
import { Avatar, AvatarZarza, SelloOficial } from './ui';

import { t } from '@/lib/i18n';
/**
 * Los comentarios de un video sin salir de él, como en las apps de videos: la hoja sube, el video sigue arriba.
 * Usa lo mismo que la página de la publicación (comentar, borrar lo mío, la pausa antes de algo áspero).
 */
export default function ComentariosHoja({
  visible,
  onClose,
  postId,
  onCuantos,
}: {
  visible: boolean;
  onClose: () => void;
  postId: string;
  /** Cuántos comentarios hay ahora, para el número junto al botón. */
  onCuantos?: (n: number) => void;
}) {
  const colors = useColors();
  const { usuario } = useAccount();
  const jovenes = useSettings().settings.modo === 'jovenes';
  const [lista, setLista] = useState<Comentario[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [borrador, setBorrador] = useState('');
  const [enviando, setEnviando] = useState(false);
  const { intentar, pausa } = usePausa();

  const cargar = () =>
    getPost(postId)
      .then((r) => {
        setLista(r.comentarios);
        onCuantos?.(r.comentarios.length);
      })
      .catch((e) => setError(e instanceof Error ? e.message : t('No se pudieron cargar')));

  useEffect(() => {
    if (visible && usuario) cargar();
  }, [visible, postId, usuario?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const enviar = () =>
    intentar(borrador, async () => {
      setEnviando(true);
      setError(null);
      try {
        await comment(postId, borrador.trim());
        setBorrador('');
        await cargar();
      } catch (e) {
        setError(e instanceof Error ? e.message : t('No se pudo comentar'));
      } finally {
        setEnviando(false);
      }
    });

  const borrar = async (c: Comentario) => {
    if (!(await confirm(t('¿Borrar este comentario?'), '', t('Borrar')))) return;
    await deleteComment(c.id).catch(() => {});
    cargar();
  };

  const titulo = lista?.length ? `${lista.length} ${lista.length === 1 ? 'comentario' : 'comentarios'}` : 'Comentarios';

  return (
    <HojaAbajo visible={visible} onClose={onClose} titulo={titulo} alto={0.68} testID="comentarios-video">
      {!usuario ? (
        <View style={styles.vacio}>
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16, textAlign: 'center' }}>{t('Entra para comentar')}</Text>
          <Text style={{ color: colors.muted, textAlign: 'center' }}>{t('Con una cuenta puedes ver lo que otros dijeron y dejar tu comentario.')}</Text>
          <Boton label={t('Entrar')} onPress={() => (onClose(), navigate(() => router.push('/entrar' as never), 'forward'))} style={{ marginTop: 8 }} />
        </View>
      ) : (
        <>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, paddingTop: 6, gap: 16 }} keyboardShouldPersistTaps="handled">
            {lista === null && !error ? <ActivityIndicator color={colors.accent} style={{ marginTop: 30 }} /> : null}
            {lista && !lista.length ? (
              <View style={styles.vacio}>
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16 }}>{t('Sé el primero en comentar')}</Text>
                <Text style={{ color: colors.muted, textAlign: 'center' }}>{t('¿Qué te dejó este video? Cuéntalo con cariño.')}</Text>
              </View>
            ) : null}
            {jovenes && lista ? (
              <Text style={{ color: colors.muted, fontSize: 12.5 }} testID="jovenes-solo-amigos">
                {t('En el Modo Jóvenes solo ves los comentarios de tus amigos, y solo ellos ven los tuyos.')}
              </Text>
            ) : null}
            {lista?.map((c) => (
              <View key={c.id} style={styles.comentario} testID="comentario-video">
                {c.autorOficial ? (
                  <AvatarZarza size={34} />
                ) : (
                  <Pressable onPress={() => (onClose(), navigate(() => router.push(`/comunidades/persona/${c.autorId}` as never), 'forward'))}>
                    <Avatar name={c.autor} foto={c.autorFoto} racha={c.autorRacha} servicio={c.autorServicio} camino={c.autorCamino} size={34} />
                  </Pressable>
                )}
                <View style={{ flex: 1, gap: 2 }}>
                  {c.autorOficial ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Text style={{ color: colors.muted, fontWeight: '700', fontSize: 13 }}>{t('Zarza')}</Text>
                      <SelloOficial />
                    </View>
                  ) : (
                    <Text style={{ color: colors.muted, fontWeight: '700', fontSize: 13 }}>{c.autor}</Text>
                  )}
                  <Text style={{ color: colors.text, fontSize: 15, lineHeight: 21 }}>{c.texto}</Text>
                  <View style={{ flexDirection: 'row', gap: 14, marginTop: 2 }}>
                    <Text style={{ color: colors.muted, fontSize: 12 }}>{ago(c.creado)}</Text>
                    {c.mio ? (
                      <Pressable onPress={() => borrar(c)} hitSlop={8} accessibilityRole="button">
                        <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700' }}>{t('Borrar')}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              </View>
            ))}
            {error ? <Text style={{ color: colors.warm, textAlign: 'center' }}>{error}</Text> : null}
          </ScrollView>
          <View style={{ paddingHorizontal: 14, paddingTop: 8, gap: 8 }}>
            {pausa}
            {pausa ? null : (
              <View style={[styles.caja, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Avatar name={usuario.nombre} foto={usuario.foto} size={30} />
                <TextInput
                  value={borrador}
                  onChangeText={setBorrador}
                  placeholder={t('Añade un comentario…')}
                  placeholderTextColor={colors.muted}
                  maxLength={500}
                  multiline
                  accessibilityLabel={t('Tu comentario')}
                  testID="comentario-video-campo"
                  style={[styles.campo, { color: colors.text }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
                />
                <Pressable
                  onPress={enviar}
                  disabled={!borrador.trim() || enviando}
                  accessibilityRole="button"
                  accessibilityLabel={t('Comentar')}
                  testID="comentario-video-enviar"
                  style={[styles.enviar, { backgroundColor: borrador.trim() ? colors.warm : colors.border }]}
                >
                  {enviando ? <ActivityIndicator color="#FFFFFF" size="small" /> : <ArrowUpIcon color="#FFFFFF" size={18} />}
                </Pressable>
              </View>
            )}
          </View>
        </>
      )}
    </HojaAbajo>
  );
}

const styles = StyleSheet.create({
  vacio: { alignItems: 'center', gap: 8, paddingVertical: 28, paddingHorizontal: 24 },
  comentario: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  caja: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 22, borderWidth: 1, padding: 6, paddingLeft: 8 },
  campo: { flex: 1, fontSize: 15, maxHeight: 110, paddingVertical: 6 },
  enviar: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
