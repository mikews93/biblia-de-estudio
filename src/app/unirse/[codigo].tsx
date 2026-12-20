import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { GroupAvatar } from '@/components/comunidad/MisGrupos';
import Welcome from '@/components/comunidad/Welcome';
import { Button, Card, ErrorText, text, useAction } from '@/components/comunidad/ui';
import { TipoGrupo, api, refreshGroups, tipoLabel, useAccount } from '@/lib/comunidad';
import { serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';
import { contarInvitacion, marcarPendiente, tomarPendiente } from '@/lib/unirsePendiente';

import { t } from '@/lib/i18n';
type Invitation = { nombre: string; tipo: TipoGrupo; foto?: string | null; miembros: number };

/** Página del enlace de invitación: muestra el grupo y deja unirse (creando la cuenta si hace falta). */
export default function Join() {
  const { codigo } = useLocalSearchParams<{ codigo: string }>();
  const colors = useColors();
  const { ready, usuario } = useAccount();
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [notFound, setNotFound] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  useEffect(() => {
    contarInvitacion('paso:grupo:3-abrio');
    api<{ grupo: Invitation }>('verInvitacion', { codigo })
      .then((r) => setInvitation(r.grupo))
      .catch((e) => setNotFound(e.message));
  }, [codigo]);

  const join = () =>
    run(async () => {
      const { id } = await api<{ id: string }>('unirse', { codigo });
      contarInvitacion('paso:grupo:4-se-unio');
      await refreshGroups();
      navigate(() => router.replace(`/grupos/${id}`), 'forward');
    });

  // Sin cuenta: se recuerda la invitación. Al volver con la cuenta recién hecha (aunque Google haya recargado la
  // página), se une solo, sin otro toque.
  const intentado = useRef(false);
  useEffect(() => {
    if (!ready || !invitation || !codigo) return;
    if (!usuario) {
      void marcarPendiente('grupo', codigo);
      return;
    }
    if (intentado.current) return;
    intentado.current = true;
    tomarPendiente('grupo', codigo).then((pendiente) => pendiente && join());
    // join cambia en cada pintada; basta con la cuenta y la invitación
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, usuario, invitation, codigo]);

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: t('Invitación') }} />
      {notFound ? (
        <>
          <Text style={[text.body, { color: colors.text }]}>{notFound}</Text>
          <Text style={[text.body, { color: colors.muted, marginTop: 8 }]}>{t('Pide a quien te invitó el enlace nuevo.')}</Text>
          <Button label={t('Ir a mis grupos')} kind="outline" onPress={() => router.replace('/grupos')} style={{ marginTop: 20 }} />
        </>
      ) : !invitation || !ready ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
      ) : (
        <>
          <Card>
            <View style={{ marginBottom: 14 }}>
              <GroupAvatar foto={invitation.foto} tipo={invitation.tipo} size={64} colors={colors} />
            </View>
            <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 }}>
              TE INVITARON A UN GRUPO · {tipoLabel(invitation.tipo).toUpperCase()}
            </Text>
            <Text style={[styles.name, { color: colors.text }]}>{invitation.nombre}</Text>
            <Text style={{ color: colors.muted, marginTop: 4 }}>
              {invitation.miembros} {invitation.miembros === 1 ? 'persona' : 'personas'} leyendo juntas
            </Text>
          </Card>
          <View style={{ marginTop: 24 }}>
            {usuario ? (
              <>
                <Button label={t('Unirme como {nombre}', { nombre: usuario.nombre })} onPress={join} busy={busy} />
                <ErrorText>{error}</ErrorText>
              </>
            ) : (
              <Welcome intro={t('Para unirte, entra con tu cuenta o crea una gratis. Solo te verán las personas del grupo.')} />
            )}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 60, maxWidth: 640, width: '100%', alignSelf: 'center' },
  name: { fontFamily: serif, fontSize: 26, fontWeight: '700', marginTop: 6 },
});
