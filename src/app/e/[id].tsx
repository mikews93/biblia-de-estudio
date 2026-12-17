// zarzabiblia.com/e/<id>: un estudio o una conversación con la IA que alguien compartió (api/_compartidos.ts). Se lee
// sin cuenta. La vista previa de WhatsApp e Instagram la arma el servidor (api/pagina.ts, ?t=estudio).
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import Appear from '@/components/Appear';
import { BookmarkIcon, FlameIcon, SearchIcon, ShareIcon, TrashIcon } from '@/components/icons';
import VistaCompartida, { Accion } from '@/components/VistaCompartida';
import { useAccount } from '@/lib/comunidad';
import {
  type EstudioCompartido,
  dejarDeCompartir,
  enlaceEstudio,
  esMio,
  guardadoPorClave,
  guardarEstudio,
  leerEstudioCompartido,
} from '@/lib/compartirEstudio';
import { ETIQUETA } from '@/lib/estudioCompartidoTexto';
import { serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t as tr } from '@/lib/i18n';
export default function EstudioCompartidoPantalla() {
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { usuario } = useAccount();
  const [estudio, setEstudio] = useState<EstudioCompartido | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);
  const [mio, setMio] = useState(false);
  const [quitar, setQuitar] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    leerEstudioCompartido(id)
      .then(setEstudio)
      .catch((e) => setError(e instanceof Error ? e.message : tr('No se pudo abrir el estudio.')));
    guardadoPorClave(id).then((g) => setGuardado(!!g));
    esMio(id).then(setMio);
  }, [id]);

  const go = (href: string) => navigate(() => router.push(href as never), 'forward');

  const guardar = async () => {
    if (!estudio || guardado) return go('/guardados');
    const { tipo, titulo, forma, pasaje, version, turnos, autor } = estudio;
    await guardarEstudio({ tipo, titulo, forma, pasaje, version, turnos, autor, enlace: enlaceEstudio(estudio.id) }, estudio.id);
    setGuardado(true);
  };
  const compartir = async () => {
    if (!estudio) return;
    const enlace = enlaceEstudio(estudio.id);
    try {
      if (Platform.OS === 'web' && !navigator.share) throw new Error('web');
      await Share.share({ message: `${estudio.titulo} · en Zarza\n${enlace}`, url: enlace, title: estudio.titulo });
    } catch {
      await Clipboard.setStringAsync(enlace);
      setAviso(tr('Enlace copiado'));
    }
  };
  const confirmarQuitar = async () => {
    try {
      await dejarDeCompartir(estudio!.id);
      setEstudio(null);
      setError('Dejaste de compartir este estudio. El enlace ya no abre.');
    } catch (e) {
      setAviso(e instanceof Error ? e.message : tr('No se pudo quitar.'));
    }
  };

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.pagina} testID="estudio-compartido">
      <Stack.Screen options={{ title: estudio ? `${estudio.titulo} · Zarza` : tr('Estudio compartido') , headerTitle: '' }} />
      {estudio ? (
        <VistaCompartida
          lectura={{ ...estudio, fecha: estudio.creado }}
          colors={colors}
          acciones={
            <>
              <Accion
                icono={<BookmarkIcon color={guardado ? colors.warm : colors.text} lleno={guardado} size={17} />}
                texto={guardado ? tr('Guardado') : tr('Guardar')}
                activa={guardado}
                onPress={guardar}
                colors={colors}
                testID="guardar-compartido"
              />
              <Accion icono={<ShareIcon color={colors.text} size={17} />} texto={tr('Compartir')} onPress={compartir} colors={colors} />
              {mio &&
                (quitar ? (
                  <Accion icono={<TrashIcon color={colors.warm} size={17} />} texto={tr('Sí, dejar de compartir')} onPress={confirmarQuitar} colors={colors} activa />
                ) : (
                  <Accion icono={<TrashIcon color={colors.muted} size={17} />} texto={tr('Dejar de compartir')} onPress={() => setQuitar(true)} colors={colors} />
                ))}
              {aviso && <Text style={{ color: colors.warm, fontWeight: '700', fontSize: 13, alignSelf: 'center' }}>{aviso}</Text>}
            </>
          }
          pie={
            <Appear style={[styles.invita, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={[styles.sello, { backgroundColor: colors.warmSoft }]}>
                <FlameIcon color={colors.warm} size={22} filled />
              </View>
              <Text style={[styles.invitaTitulo, { color: colors.text, fontFamily: serif }]}>
                {estudio.tipo === 'pregunta' ? '¿Tienes otra pregunta?' : 'Estudia la Biblia a fondo'}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20, textAlign: 'center' }}>
                {tr('Zarza responde con la Biblia, el griego y el hebreo, y comentarios clásicos, con citas que puedes revisar. Es gratis.')}
              </Text>
              <View style={styles.botones}>
                <Pressable onPress={() => go('/preguntar')} accessibilityRole="button" style={[styles.boton, { backgroundColor: colors.warm }]}>
                  <SearchIcon color={colors.background} size={17} />
                  <Text style={{ color: colors.background, fontWeight: '800', fontSize: 14 }}>{tr('Haz tu pregunta')}</Text>
                </Pressable>
                {!usuario && Platform.OS === 'web' && (
                  <Pressable onPress={() => go('/instalar')} accessibilityRole="button" style={[styles.boton, { borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth }]}>
                    <Text style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>{tr('Descargar Zarza')}</Text>
                  </Pressable>
                )}
              </View>
            </Appear>
          }
        />
      ) : error ? (
        <View style={styles.centro}>
          <View style={[styles.sello, { backgroundColor: colors.warmSoft, width: 64, height: 64, borderRadius: 32 }]}>
            <FlameIcon color={colors.warm} size={30} filled />
          </View>
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 18, textAlign: 'center' }}>{error}</Text>
          <Pressable onPress={() => go('/preguntar')} style={[styles.boton, { backgroundColor: colors.warm }]} accessibilityRole="button">
            <Text style={{ color: colors.background, fontWeight: '800' }}>{ETIQUETA.pregunta}</Text>
          </Pressable>
        </View>
      ) : (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 120 }} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pagina: { padding: 20, paddingTop: 12, paddingBottom: 56, maxWidth: 720, width: '100%', alignSelf: 'center' },
  centro: { alignItems: 'center', justifyContent: 'center', gap: 14, paddingTop: 100, paddingHorizontal: 12 },
  sello: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  invita: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 22, padding: 22, alignItems: 'center', gap: 10, marginTop: 8 },
  invitaTitulo: { fontSize: 22, lineHeight: 28, textAlign: 'center' },
  botones: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 6 },
  boton: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 11 },
});
