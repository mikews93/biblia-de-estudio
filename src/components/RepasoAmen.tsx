import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CheckIcon } from '@/components/icons';
import { t } from '@/lib/i18n';
import { type Card, dueCards, grade, useCards } from '@/lib/tarjetas';
import { type Colors, serif } from '@/lib/theme';
import { tocar } from '@/lib/toques';
import { navigate } from '@/lib/transition';

/**
 * Un repaso de 20 segundos al terminar el devocional (Mike, 2026-12-18: 16 personas guardaron 92 tarjetas y casi
 * nadie volvía a la pantalla de repaso). Se cuelga de algo que la persona ya hace: una tarjeta, voltearla y decir si la
 * recordó. Sin tarjetas pendientes no aparece.
 */
export default function RepasoAmen({ colors }: { colors: Colors }) {
  const pendientes = dueCards(useCards());
  // La tarjeta se fija al abrir: al calificarla sale de pendientes y no debe cambiar por otra mientras se ve.
  const [card, setCard] = useState<Card | null>(() => pendientes[0] ?? null);
  const [volteada, setVolteada] = useState(false);
  const [hecho, setHecho] = useState<null | 'bien' | 'otra'>(null);
  if (!card) return null;
  const quedan = pendientes.filter((c) => c.id !== card.id).length;

  const calificar = (g: 'bien' | 'otra') => {
    tocar('estudio', g === 'bien' ? 'repaso-bien' : 'repaso-costo');
    void grade(card.id, g);
    setHecho(g);
  };

  return (
    <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]} testID="repaso-amen">
      <View style={s.head}>
        <Text style={[s.kicker, { color: colors.warm }]}>{t('¿Lo recuerdas? · 20 s')}</Text>
        <Text style={{ color: colors.muted, fontSize: 12 }}>{card.label}</Text>
      </View>
      {hecho ? (
        <View style={s.fila}>
          <CheckIcon color={colors.warm} size={18} />
          <Text style={{ color: colors.text, fontSize: 15, flex: 1 }}>
            {hecho === 'bien' ? t('¡Bien! Vuelve en unos días.') : t('Vuelve pronto, con calma.')}
          </Text>
          {quedan > 0 && (
            <Pressable
              onPress={() => navigate(() => router.push('/repaso' as never), 'forward')}
              hitSlop={8}
              accessibilityRole="link"
              style={({ pressed }) => pressed && { opacity: 0.7 }}
            >
              <Text style={{ color: colors.warm, fontWeight: '700', fontSize: 14 }}>{t('{n} más ›', { n: quedan })}</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <>
          <Text style={[s.frente, { color: colors.text, fontFamily: serif }]} numberOfLines={volteada ? 2 : 3}>
            {card.front}
          </Text>
          {volteada ? (
            <>
              <Text style={[s.reverso, { color: colors.muted, fontFamily: card.kind === 'versiculo' ? serif : undefined }]} numberOfLines={3}>
                {card.back}
              </Text>
              <View style={s.botones}>
                <Pressable
                  onPress={() => calificar('otra')}
                  accessibilityRole="button"
                  style={({ pressed }) => [s.boton, { borderColor: colors.border }, pressed && { opacity: 0.7 }]}
                >
                  <Text style={{ color: colors.text, fontWeight: '600' }}>{t('Me costó')}</Text>
                </Pressable>
                <Pressable
                  onPress={() => calificar('bien')}
                  accessibilityRole="button"
                  style={({ pressed }) => [s.boton, { backgroundColor: colors.warm, borderColor: colors.warm }, pressed && { opacity: 0.8 }]}
                  testID="repaso-amen-bien"
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{t('Lo recordé')}</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <View style={s.botones}>
              <Pressable onPress={() => setCard(null)} accessibilityRole="button" hitSlop={8} style={s.saltar}>
                <Text style={{ color: colors.muted, fontSize: 14 }}>{t('Saltar')}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  tocar('estudio', 'repaso-ver');
                  setVolteada(true);
                }}
                accessibilityRole="button"
                style={({ pressed }) => [s.boton, { borderColor: colors.warm }, pressed && { opacity: 0.7 }]}
                testID="repaso-amen-ver"
              >
                <Text style={{ color: colors.warm, fontWeight: '700' }}>{t('Voltear')}</Text>
              </Pressable>
            </View>
          )}
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 10, alignSelf: 'stretch' },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  kicker: { fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  frente: { fontSize: 18, lineHeight: 25 },
  reverso: { fontSize: 15, lineHeight: 22 },
  botones: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 10 },
  boton: { minHeight: 40, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  saltar: { marginRight: 'auto', paddingVertical: 8 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
