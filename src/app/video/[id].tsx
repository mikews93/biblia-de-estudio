import { Stack, router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import VideoPantalla, { marcoVideo } from '@/components/comunidad/VideoPantalla';
import { CloseIcon, FlameIcon } from '@/components/icons';
import { useAccount } from '@/lib/comunidad';
import { type Publicacion, type VideoZarza, videoZarza } from '@/lib/social';
import { usePrimerPlano } from '@/lib/sonidoVideos';
import { useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';
import { ZARZA_ID } from '@/lib/zarzaOficial';

import { t } from '@/lib/i18n';
/** Lo mínimo para mostrar el video sin cuenta (sin reacciones: para eso hay que entrar). */
function comoPublicacion(m: VideoZarza['medio']): Publicacion {
  return {
    id: `medio:${m.id}`,
    tipo: 'video',
    audiencia: 'todos',
    texto: m.texto,
    datos: { etiqueta: t('Video de Zarza'), medios: m.urls, forma: m.forma, medio: m.id, descubrir: true },
    creado: '',
    actualizado: '',
    autorId: ZARZA_ID,
    autor: t('Zarza'),
    autorFoto: null,
    autorOficial: true,
    mia: false,
    meGusta: 0,
    yoMeGusta: false,
    miReaccion: null,
    reacciones: null,
    comentarios: 0,
  } as unknown as Publicacion;
}

/**
 * zarzabiblia.com/video/<id>: el enlace que se comparte de un video de Zarza (WhatsApp, Facebook, X…). Se ve sin
 * cuenta, a pantalla completa, con una invitación a conocer Zarza; con cuenta, también se reacciona y se comenta.
 */
export default function VideoCompartido() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width: ancho, height: alto } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { ready, usuario } = useAccount();
  const [post, setPost] = useState<Publicacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const enfocada = useIsFocused();
  const primerPlano = usePrimerPlano();

  useEffect(() => {
    if (!ready || !id) return;
    videoZarza(id)
      .then((r) => setPost(r.publicacion ?? comoPublicacion(r.medio)))
      .catch((e) => setError(e instanceof Error ? e.message : t('No se pudo abrir el video')));
  }, [ready, id, usuario?.id]);

  const go = (href: string) => navigate(() => router.replace(href as never), 'forward');
  const salir = () => (router.canGoBack() ? router.back() : go('/'));
  const marco = marcoVideo(ancho, alto);

  const invitacion = usuario ? null : (
    <View style={[styles.invita, { backgroundColor: 'rgba(255,255,255,0.12)', borderColor: 'rgba(255,255,255,0.22)' }]} testID="video-invita">
      <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 14 }}>{t('La Biblia para estudiar a fondo, gratis.')}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable onPress={() => go('/instalar')} style={[styles.cta, { backgroundColor: colors.warm }]} accessibilityRole="button">
          <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13.5 }}>{t('Descargar Zarza')}</Text>
        </Pressable>
        <Pressable onPress={() => go('/')} style={[styles.cta, { backgroundColor: 'rgba(255,255,255,0.92)' }]} accessibilityRole="button">
          <Text style={{ color: '#111111', fontWeight: '800', fontSize: 13.5 }}>{t('Abrir en la web')}</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: marco.marco ? colors.background : '#000' }} testID="video-compartido">
      <Stack.Screen options={{ headerShown: false, title: t('Video de Zarza') }} />
      {post ? (
        <VideoPantalla post={post} ancho={ancho} alto={alto} activo={enfocada && primerPlano} cargar abajo={invitacion} />
      ) : error ? (
        <View style={styles.centro}>
          <View style={[styles.sello, { backgroundColor: colors.warmSoft }]}>
            <FlameIcon color={colors.warm} size={30} filled />
          </View>
          <Text style={{ color: marco.marco ? colors.text : '#FFFFFF', fontWeight: '700', fontSize: 18, textAlign: 'center' }}>{error}</Text>
          <Pressable onPress={() => go('/')} style={[styles.cta, { backgroundColor: colors.warm, marginTop: 8 }]} accessibilityRole="button">
            <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>{t('Ir a Zarza')}</Text>
          </Pressable>
        </View>
      ) : (
        <ActivityIndicator color={marco.marco ? colors.accent : '#FFFFFF'} style={{ marginTop: alto * 0.45 }} />
      )}
      <Pressable
        onPress={salir}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={t('Cerrar')}
        style={[styles.cerrar, { top: marco.marco ? 30 : insets.top + 10, left: marco.marco ? (ancho - marco.w) / 2 - 36 + 14 : 14 }]}
      >
        <CloseIcon color="#FFFFFF" size={18} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 28 },
  sello: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  cerrar: { position: 'absolute', width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  invita: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 12, gap: 10, marginTop: 4 },
  cta: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10, alignItems: 'center' },
});
