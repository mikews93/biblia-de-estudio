import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LampIcon } from '@/components/icons';
import { esTope } from '@/lib/estudio';
import { HAY_APORTES, HAY_SOSTENER, mesCubierto } from '@/lib/sostener';
import { Colors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
/**
 * Bajo el aviso de tope diario de la IA (api/_cuenta.ts): una invitación tranquila a sembrar en Zarza, solo en la
 * web (las tiendas no dejan enlazar a pagos fuera de ellas) y nunca si el mes ya está cubierto (Éxodo 36).
 */
export default function SembrarTope({ error, colors }: { error: string | null | undefined; colors: Colors }) {
  if (!esTope(error) || !HAY_SOSTENER || !HAY_APORTES || mesCubierto()) return null;
  return (
    <View style={[styles.box, { borderColor: colors.border }]} testID="sembrar-tope">
      <View style={styles.row}>
        <LampIcon color={colors.accent} size={18} />
        <Text style={[styles.text, { color: colors.muted }]}>
          {t('Zarza no tiene anuncios. La sostienen personas que la usan, y quien siembra tiene el doble de estudios y preguntas cada día.')}
        </Text>
      </View>
      <Pressable
        onPress={() => navigate(() => router.push('/sostener'), 'forward')}
        style={[styles.button, { backgroundColor: colors.accentSoft }]}
        accessibilityRole="link"
        accessibilityLabel={t('Sembrar en Zarza')}
      >
        <Text style={{ color: colors.accent, fontWeight: '700' }}>{t('Sembrar en Zarza')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginTop: 14, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, gap: 12, alignSelf: 'center', width: '100%', maxWidth: 420 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  text: { flex: 1, fontSize: 14, lineHeight: 20 },
  button: { alignSelf: 'center', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999 },
});
