// En la página del mensaje que sigue la congregación: al final, la invitación al reto que preparó quien predicó.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ChevronRightIcon } from '@/components/icons';
import { retoDeEvento } from '@/lib/retoPreguntas';
import { serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
export default function RetoDelEvento({ evento, visible }: { evento: string; visible: boolean }) {
  const colors = useColors();
  const [reto, setReto] = useState<{ codigo: string; titulo: string; preguntas: number } | null>(null);
  useEffect(() => {
    if (!visible) return;
    let vivo = true;
    retoDeEvento(evento)
      .then((r) => vivo && setReto(r))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [evento, visible]);
  if (!visible || !reto) return null;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => navigate(() => router.push(`/reto/${reto.codigo}` as never), 'forward')}
      style={({ pressed }) => [styles.caja, { backgroundColor: colors.warmSoft, opacity: pressed ? 0.85 : 1 }]}
    >
      <View style={{ flex: 1 }}>
        <Text style={[styles.kicker, { color: colors.warm }]}>{t('RETO DEL MENSAJE')}</Text>
        <Text style={[styles.titulo, { color: colors.text }]}>{t('Haz el reto de esta semana')}</Text>
        <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 4 }}>
          {reto.preguntas} preguntas sobre lo que escuchaste. Al responder ves la respuesta y el versículo; nadie ve tu resultado.
        </Text>
      </View>
      <ChevronRightIcon color={colors.text} size={20} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  caja: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 16, marginTop: 16 },
  kicker: { fontSize: 12, fontWeight: '700', letterSpacing: 1.2 },
  titulo: { fontFamily: serif, fontSize: 19, fontWeight: '700', marginTop: 4 },
});
