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

  // Sin recuadro (Mike, 2026-12-18: la tarjeta con borde se veía genérica): una línea ámbar, la cita en grande y
  // centrada como el resto del Amén, y toda el área se toca para voltear. Las respuestas son dos palabras, no botones.
  return (
    <View style={s.zona} testID="repaso-amen">
      <View style={s.cabeza}>
        <View style={[s.raya, { backgroundColor: colors.warm }]} />
        <Text style={[s.kicker, { color: colors.warm }]}>{t('¿Lo recuerdas?')}</Text>
        <View style={[s.raya, { backgroundColor: colors.warm }]} />
      </View>
      {hecho ? (
        <View style={s.hecho}>
          <View style={s.filaHecho}>
            <CheckIcon color={colors.warm} size={18} />
            <Text style={[s.hechoTexto, { color: colors.text, fontFamily: serif }]}>
              {hecho === 'bien' ? t('¡Bien! Vuelve en unos días.') : t('Vuelve pronto, con calma.')}
            </Text>
          </View>
          {quedan > 0 && (
            <Pressable
              onPress={() => navigate(() => router.push('/repaso' as never), 'forward')}
              hitSlop={10}
              accessibilityRole="link"
              style={({ pressed }) => pressed && { opacity: 0.7 }}
            >
              <Text style={[s.mas, { color: colors.warm }]}>{t('Repasar {n} más ›', { n: quedan })}</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <>
          <Pressable
            disabled={volteada}
            onPress={() => {
              tocar('estudio', 'repaso-ver');
              setVolteada(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={volteada ? card.front : t('{frente}. Toca para ver la respuesta', { frente: card.front })}
            style={({ pressed }) => [s.tocable, pressed && { opacity: 0.75 }]}
            testID="repaso-amen-ver"
          >
            <Text style={[s.frente, { color: colors.text, fontFamily: serif }]} numberOfLines={3}>
              {card.front}
            </Text>
            {volteada ? (
              <Text
                style={[s.reverso, { color: colors.muted, fontFamily: card.kind === 'versiculo' ? serif : undefined }]}
                numberOfLines={4}
              >
                {card.back}
              </Text>
            ) : (
              <Text style={[s.pista, { color: colors.muted }]}>{t('Dilo en tu mente y toca para ver')}</Text>
            )}
          </Pressable>
          {volteada ? (
            <View style={s.respuestas}>
              <Pressable onPress={() => calificar('otra')} accessibilityRole="button" hitSlop={10} style={({ pressed }) => [s.respuesta, pressed && { opacity: 0.6 }]}>
                <Text style={[s.respuestaTexto, { color: colors.muted }]}>{t('Me costó')}</Text>
              </Pressable>
              <View style={[s.separador, { backgroundColor: colors.border }]} />
              <Pressable
                onPress={() => calificar('bien')}
                accessibilityRole="button"
                hitSlop={10}
                style={({ pressed }) => [s.respuesta, pressed && { opacity: 0.6 }]}
                testID="repaso-amen-bien"
              >
                <Text style={[s.respuestaTexto, { color: colors.warm }]}>{t('Lo recordé')}</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable onPress={() => setCard(null)} accessibilityRole="button" hitSlop={10} style={({ pressed }) => [s.saltar, pressed && { opacity: 0.6 }]}>
              <Text style={{ color: colors.muted, fontSize: 13 }}>{t('Ahora no')}</Text>
            </Pressable>
          )}
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  zona: { alignSelf: 'stretch', alignItems: 'center', marginTop: 28, marginBottom: 20, paddingHorizontal: 8 },
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 18 },
  raya: { width: 28, height: 1.5, borderRadius: 1, opacity: 0.7 },
  kicker: { fontSize: 12, fontWeight: '800', letterSpacing: 2, textTransform: 'uppercase' },
  tocable: { alignSelf: 'stretch', alignItems: 'center', paddingVertical: 4, gap: 14 },
  frente: { fontSize: 24, lineHeight: 32, textAlign: 'center' },
  reverso: { fontSize: 17, lineHeight: 26, textAlign: 'center', fontStyle: 'italic', maxWidth: 520 },
  pista: { fontSize: 14 },
  respuestas: { flexDirection: 'row', alignItems: 'center', gap: 24, marginTop: 22 },
  respuesta: { paddingVertical: 8, paddingHorizontal: 6 },
  respuestaTexto: { fontSize: 16, fontWeight: '700' },
  separador: { width: StyleSheet.hairlineWidth, height: 20 },
  saltar: { marginTop: 18, paddingVertical: 6 },
  hecho: { alignItems: 'center', gap: 12 },
  filaHecho: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hechoTexto: { fontSize: 19 },
  mas: { fontSize: 14, fontWeight: '700' },
});
