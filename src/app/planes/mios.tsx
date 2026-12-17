import { Stack, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import Welcome from '@/components/comunidad/Welcome';
import PortadaPlan, { conPortada } from '@/components/PortadaPlan';
import { Button, ErrorText, text } from '@/components/comunidad/ui';
import { ChevronRightIcon, PlusIcon } from '@/components/icons';
import { useAccount } from '@/lib/comunidad';
import { ESTADO_TEXTO, diasTexto, planUsuarioId } from '@/lib/planUsuario';
import { type PlanMio, misPlanes } from '@/lib/planesComunidad';
import { type Colors, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
/** Los planes que escribí: en qué están (solo con enlace, en revisión, en Descubrir) y cuántos los leen, sin nombres. */
export default function MisPlanesCreados() {
  const colors = useColors();
  const { ready, usuario } = useAccount();
  const [planes, setPlanes] = useState<PlanMio[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!usuario) return;
      misPlanes()
        .then((p) => (setPlanes(p), setError(null)))
        .catch((e: Error) => setError(e.message));
    }, [usuario]),
  );

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: t('Planes que creaste') }} />
      {!ready ? (
        <ActivityIndicator color={colors.accent} />
      ) : !usuario ? (
        <Welcome intro={t('Escribe tus propios planes de lectura y compártelos con tu grupo o con toda la comunidad.')} />
      ) : (
        <>
          <Button label={t('Crear un plan')} icon={PlusIcon} onPress={() => navigate(() => router.push('/planes/crear' as never), 'forward')} />
          {error && <ErrorText>{error}</ErrorText>}
          {planes === null && !error ? (
            <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} />
          ) : planes?.length === 0 ? (
            <Text style={[text.body, { color: colors.muted, marginTop: 20 }]}>
              {t('Todavía no has escrito ningún plan. Piensa en un camino por la Biblia que te haya ayudado: alguien más lo necesita.')}
            </Text>
          ) : (
            <View style={{ gap: 12, marginTop: 20 }}>
              {planes?.map((p) => <Fila key={p.codigo} plan={p} colors={colors} />)}
            </View>
          )}
          <Text style={[text.small, { color: colors.muted, marginTop: 24 }]}>
            {t('Solo ves cuántas personas empezaron y terminaron cada plan, desde 3. Nunca quiénes: lo que cada uno lee es suyo.')}
          </Text>
        </>
      )}
    </ScrollView>
  );
}

function Fila({ plan, colors }: { plan: PlanMio; colors: Colors }) {
  const tono = plan.estado === 'publicado' ? colors.accent : plan.estado === 'rechazado' ? colors.warm : colors.muted;
  return (
    <Pressable
      onPress={() => navigate(() => router.push(`/planes/${planUsuarioId(plan.codigo)}` as never), 'forward')}
      accessibilityRole="button"
      style={({ pressed }) => [styles.fila, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && { opacity: 0.8 }]}
    >
      {conPortada('', plan.portada ?? null) && (
        <PortadaPlan id="" portada={plan.portada ?? null} colors={colors} style={[styles.thumb, { backgroundColor: colors.accentSoft }]} />
      )}
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={[styles.punto, { backgroundColor: tono }]} />
          <Text style={{ color: tono, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }}>{ESTADO_TEXTO[plan.estado].toUpperCase()}</Text>
        </View>
        <Text style={{ color: colors.text, fontFamily: serif, fontSize: 19, marginTop: 6 }}>{plan.titulo}</Text>
        <Text style={{ color: colors.muted, fontSize: 13, marginTop: 3 }}>
          {[diasTexto(plan.dias.length), plan.empezaron ? `${plan.empezaron} lo empezaron` : '', plan.terminaron ? `${plan.terminaron} lo terminaron` : '']
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>
      <ChevronRightIcon color={colors.muted} size={18} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 64, maxWidth: 680, width: '100%', alignSelf: 'center' },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 16 },
  punto: { width: 7, height: 7, borderRadius: 4 },
  thumb: { width: 84, height: 56, borderRadius: 12 },
});
