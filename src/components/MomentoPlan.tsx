// «¿Cuándo vas a leer?» en un plan o un reto de temporada (hilo de la psicología de los retos, boceto F): decir cuándo
// ayuda a hacerlo (intenciones de implementación). Un toque, opcional, y se puede cambiar.

import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MOMENTOS_LECTURA, type MyPlan, fijarMomentoPlan } from '@/lib/planes';
import { type Colors } from '@/lib/theme';

import { t } from '@/lib/i18n';

export default function MomentoPlan({ plan, colors, acento }: { plan: MyPlan; colors: Colors; acento?: string }) {
  const color = acento ?? colors.accent;
  const elegido = MOMENTOS_LECTURA.find((m) => m.id === plan.momento);
  return (
    <View style={[styles.caja, { backgroundColor: colors.surface, borderColor: colors.border }]} testID="plan-momento">
      <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>
        {elegido ? t('Lees {cuando}', { cuando: t(elegido.frase) }) : t('¿Cuándo vas a leer?')}
      </Text>
      <View style={styles.fila} accessibilityRole="radiogroup">
        {MOMENTOS_LECTURA.map((m) => {
          const sel = plan.momento === m.id;
          return (
            <Pressable
              key={m.id}
              onPress={() => fijarMomentoPlan(plan.id, sel ? null : m.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: sel }}
              style={({ pressed }) => [styles.chip, { backgroundColor: sel ? color : colors.accentSoft }, pressed && { opacity: 0.8 }]}
            >
              <Text style={{ color: sel ? colors.background : colors.text, fontWeight: '600', fontSize: 14 }}>{t(m.label)}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 17 }}>
        {elegido
          ? t('Si un día no puedes a esa hora, la lectura te espera. Aquí nada se pierde.')
          : t('Quien decide a qué hora lee lo cumple más. Un toque, y lo puedes cambiar.')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  caja: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 14, gap: 10, marginTop: 16 },
  fila: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 20, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' },
});
