import { Stack, router } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Welcome from '@/components/comunidad/Welcome';
import { CloseIcon, ImageIcon, LockIcon, ClockIcon, PlusIcon } from '@/components/icons';
import { useAccount } from '@/lib/comunidad';
import { type ArchivoHistoria, MAX_TEXTO_HISTORIA, SEGUNDOS_HISTORIA, compartirHistoria, elegirHistoria } from '@/lib/historias';
import { pasoEmbudo } from '@/lib/medirComunidad';
import { serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';

/**
 * Compartir una historia de 24 horas (Mike, 2026-12-18): una foto o un video corto para los amigos, que sale primero en
 * su Deslizar y se va sola al día. Se elige, se ve tal como saldrá, se le puede poner una línea y se comparte.
 */
export default function NuevaHistoria() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width: ancho } = useWindowDimensions();
  const { ready, usuario } = useAccount();
  const [archivo, setArchivo] = useState<ArchivoHistoria | null>(null);
  const [texto, setTexto] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState<number | null>(null);
  useEffect(() => {
    if (usuario) pasoEmbudo('publicar-abrir');
  }, [usuario?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const salir = () => (router.canGoBack() ? router.back() : router.replace('/comunidades' as never));
  const elegir = async (origen: 'galeria' | 'camara') => {
    setError(null);
    try {
      const a = await elegirHistoria(origen);
      if (a) setArchivo(a);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const compartir = async () => {
    if (!archivo || subiendo !== null) return;
    setError(null);
    setSubiendo(0);
    try {
      await compartirHistoria(archivo, texto, setSubiendo);
      // Directo a Deslizar: la historia nueva sale primero.
      navigate(() => router.replace('/comunidades/deslizar' as never), 'forward');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSubiendo(null);
    }
  };

  const columna = Math.min(ancho, 520);

  if (ready && !usuario)
    return (
      <View style={[styles.pagina, { backgroundColor: colors.background, paddingTop: insets.top + 24 }]}>
        <Stack.Screen options={{ headerShown: false, title: t('Tu historia') }} />
        <Welcome intro={t('Crea tu cuenta para compartir historias con tus amigos.')} />
      </View>
    );

  return (
    <KeyboardAvoidingView
      style={[styles.pagina, { backgroundColor: archivo ? '#000' : colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      testID="nueva-historia"
    >
      <Stack.Screen options={{ headerShown: false, title: t('Tu historia') }} />

      {archivo ? (
        <View style={StyleSheet.absoluteFill}>
          {archivo.formato === 'video' ? (
            <Vista url={archivo.uri} />
          ) : (
            <Image source={{ uri: archivo.uri }} style={StyleSheet.absoluteFill} resizeMode="contain" accessibilityIgnoresInvertColors testID="historia-vista" />
          )}
        </View>
      ) : (
        <View style={[styles.centro, { paddingTop: insets.top + 64, paddingHorizontal: 24 }]}>
          <View style={{ width: '100%', maxWidth: columna, gap: 18 }}>
            <View style={[styles.sello, { backgroundColor: colors.warmSoft }]}>
              <PlusIcon color={colors.warm} size={30} />
            </View>
            <Text style={[styles.titulo, { color: colors.text }]}>{t('Tu historia')}</Text>
            <Text style={[styles.nota, { color: colors.muted }]}>
              {t('Una foto o un video de hasta {SEGUNDOS_HISTORIA} segundos: lo que Dios hizo hoy, dónde leíste, con quién oraste.', { SEGUNDOS_HISTORIA })}
            </Text>
            <View style={{ gap: 10, marginTop: 6 }}>
              <Opcion icono={<ImageIcon color={colors.surface} size={20} />} texto={t('Elegir foto o video')} onPress={() => elegir('galeria')} principal testID="historia-elegir" />
              {Platform.OS !== 'web' ? (
                <Opcion icono={<PlusIcon color={colors.text} size={20} />} texto={t('Tomar con la cámara')} onPress={() => elegir('camara')} />
              ) : null}
            </View>
            <View style={[styles.reglas, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              <Regla icono={<LockIcon color={colors.muted} size={16} />} texto={t('Solo la ven tus amigos')} />
              <Regla icono={<ClockIcon color={colors.muted} size={16} />} texto={t('Se borra sola en 24 horas')} />
            </View>
            {error ? <Text style={[styles.error, { color: '#C0392B' }]}>{error}</Text> : null}
          </View>
        </View>
      )}

      {/* Arriba, cerrar (o cambiar lo elegido). */}
      <View style={[styles.arriba, { top: insets.top + 10 }]} pointerEvents="box-none">
        <Pressable
          onPress={archivo && subiendo === null ? () => setArchivo(null) : salir}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={archivo ? t('Elegir otra') : t('Cerrar')}
          style={[styles.cerrar, archivo ? styles.cerrarOscuro : { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <CloseIcon color={archivo ? '#FFFFFF' : colors.text} size={18} />
        </Pressable>
      </View>

      {archivo ? (
        <View style={[styles.abajo, { paddingBottom: insets.bottom + 18 }]}>
          <View style={{ width: '100%', maxWidth: columna, gap: 12, alignSelf: 'center' }}>
            <TextInput
              value={texto}
              onChangeText={(v) => setTexto(v.slice(0, MAX_TEXTO_HISTORIA))}
              placeholder={t('Escribe algo (opcional)')}
              placeholderTextColor="rgba(255,255,255,0.6)"
              multiline
              maxLength={MAX_TEXTO_HISTORIA}
              style={styles.texto}
              testID="historia-texto"
            />
            {error ? <Text style={styles.errorOscuro}>{error}</Text> : null}
            <Pressable
              onPress={compartir}
              disabled={subiendo !== null}
              accessibilityRole="button"
              testID="historia-compartir"
              style={({ pressed }) => [styles.compartir, { backgroundColor: colors.warm }, (pressed || subiendo !== null) && { opacity: 0.85 }]}
            >
              {subiendo !== null ? <ActivityIndicator color="#FFFFFF" /> : null}
              <Text style={styles.compartirTexto}>
                {subiendo === null
                  ? t('Compartir con mis amigos')
                  : subiendo > 0 && subiendo < 1
                    ? t('Subiendo… {pct} %', { pct: Math.round(subiendo * 100) })
                    : t('Compartiendo…')}
              </Text>
            </Pressable>
            <Text style={styles.pie}>{t('Solo tus amigos · se borra sola en 24 horas')}</Text>
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

/** El video elegido, en bucle y sin sonido, tal como saldrá. */
function Vista({ url }: { url: string }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} testID="historia-vista" />;
}

function Opcion({ icono, texto, onPress, principal, testID }: { icono: React.ReactNode; texto: string; onPress: () => void; principal?: boolean; testID?: string }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      testID={testID}
      style={({ pressed }) => [
        styles.opcion,
        principal ? { backgroundColor: colors.accent, borderColor: colors.accent } : { backgroundColor: colors.surface, borderColor: colors.border },
        pressed && { opacity: 0.85 },
      ]}
    >
      {icono}
      <Text style={{ color: principal ? colors.surface : colors.text, fontWeight: '800', fontSize: 16 }}>{texto}</Text>
    </Pressable>
  );
}

function Regla({ icono, texto }: { icono: React.ReactNode; texto: string }) {
  const colors = useColors();
  return (
    <View style={styles.regla}>
      {icono}
      <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>{texto}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pagina: { flex: 1 },
  centro: { flex: 1, alignItems: 'center' },
  sello: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  titulo: { fontFamily: serif, fontSize: 32, lineHeight: 40, textAlign: 'center' },
  nota: { fontSize: 15.5, lineHeight: 22, textAlign: 'center' },
  opcion: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderRadius: 16, borderWidth: 1, paddingVertical: 15 },
  reglas: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, gap: 10, marginTop: 4 },
  regla: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  error: { fontSize: 14, textAlign: 'center' },
  arriba: { position: 'absolute', left: 16, right: 16, flexDirection: 'row' },
  cerrar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  cerrarOscuro: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.4)', borderColor: 'transparent' },
  abajo: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: 40, backgroundColor: 'rgba(0,0,0,0.35)' },
  texto: {
    color: '#FFFFFF',
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    minHeight: 46,
    maxHeight: 120,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  errorOscuro: { color: '#FFD7D0', fontSize: 14, textAlign: 'center' },
  compartir: { flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', borderRadius: 16, paddingVertical: 15 },
  compartirTexto: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
  pie: { color: 'rgba(255,255,255,0.75)', fontSize: 12.5, textAlign: 'center' },
});
