// /guardados/<clave>: un estudio guardado, para leerlo otra vez, compartirlo o quitarlo de la lista.
import * as Clipboard from 'expo-clipboard';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, Share, StyleSheet, Text } from 'react-native';

import { ShareIcon, TrashIcon } from '@/components/icons';
import CompartirEstudio from '@/components/CompartirEstudio';
import NoEncontrada from '@/components/NoEncontrada';
import VistaCompartida, { Accion } from '@/components/VistaCompartida';
import { type Guardado, borrarGuardado, guardadoPorClave, paraLeer } from '@/lib/compartirEstudio';
import { useColors } from '@/lib/theme';

import { t } from '@/lib/i18n';
export default function GuardadoPantalla() {
  const colors = useColors();
  const { clave } = useLocalSearchParams<{ clave: string }>();
  const [g, setG] = useState<Guardado | null | undefined>(undefined);
  const [borrar, setBorrar] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [hoja, setHoja] = useState(false);

  useEffect(() => {
    if (clave) guardadoPorClave(clave).then(setG);
  }, [clave]);

  if (g === null) return <NoEncontrada />;

  // Con enlace, se comparte ese enlace; sin él, el guardado no tiene firmas y no se puede publicar: se avisa.
  const compartir = async () => {
    if (!g?.enlace) return setHoja(true);
    try {
      if (Platform.OS === 'web' && !navigator.share) throw new Error('web');
      await Share.share({ message: `${g.titulo} · en Zarza\n${g.enlace}`, url: g.enlace, title: g.titulo });
    } catch {
      await Clipboard.setStringAsync(g.enlace);
      setAviso(t('Enlace copiado'));
    }
  };

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.pagina}>
      <Stack.Screen options={{ title: g?.titulo ?? t('Estudio guardado') , headerTitle: '' }} />
      {g ? (
        <VistaCompartida
          lectura={{ ...g, turnos: paraLeer(g), fecha: g.guardado }}
          colors={colors}
          acciones={
            <>
              <Accion icono={<ShareIcon color={colors.text} size={17} />} texto={t('Compartir')} onPress={compartir} colors={colors} />
              {borrar ? (
                <Accion
                  icono={<TrashIcon color={colors.warm} size={17} />}
                  texto={t('Sí, quitar de guardados')}
                  activa
                  colors={colors}
                  onPress={async () => {
                    await borrarGuardado(clave!);
                    if (router.canGoBack()) router.back();
                    else router.replace('/guardados');
                  }}
                />
              ) : (
                <Accion icono={<TrashIcon color={colors.muted} size={17} />} texto={t('Quitar')} onPress={() => setBorrar(true)} colors={colors} />
              )}
              {aviso && <Text style={{ color: colors.warm, fontWeight: '700', fontSize: 13, alignSelf: 'center' }}>{aviso}</Text>}
            </>
          }
        />
      ) : (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 120 }} />
      )}
      {g && !g.enlace && (
        <CompartirEstudio
          visible={hoja}
          onClose={() => setHoja(false)}
          datos={{ tipo: g.tipo, titulo: g.titulo, pasaje: g.pasaje ?? undefined, version: g.version ?? undefined, turnos: g.turnos }}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pagina: { padding: 20, paddingTop: 12, paddingBottom: 56, maxWidth: 720, width: '100%', alignSelf: 'center' },
});
