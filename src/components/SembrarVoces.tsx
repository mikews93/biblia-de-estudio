import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LampIcon } from '@/components/icons';
import { HAY_APORTES, HAY_SOSTENER, mesCubierto } from '@/lib/sostener';
import { Colors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
const CLAVE = 'zarza:sembrar-voces';
const TOTAL_CAPITULOS = 1189;

/** Una vez al día: la primera vez que se acaban las voces del día se dice; las siguientes, no (web, localStorage). */
function tocaHoy() {
  try {
    const hoy = new Date().toISOString().slice(0, 10);
    if (globalThis.localStorage?.getItem(CLAVE) === hoy) return false;
    globalThis.localStorage?.setItem(CLAVE, hoy);
    return true;
  } catch {
    return true;
  }
}

/**
 * Cuando se acaban las voces naturales de toda la app (pódcast o dramatizado, no el tope de cada persona): una línea
 * que dice quién las sostiene, con un enlace a /sostener. Sin ventana ni insistencia, una vez al día, solo en la web
 * (las tiendas no dejan enlazar pagos fuera de ellas) y nunca con el mes cubierto (Éxodo 36). Lo eligió Mike el
 * 2026-12-09 («Aviso suave con enlace»); nada se desbloquea por sembrar. También pidió decir con transparencia que es una
 * etapa: se graba poco a poco, lo grabado queda para todos, y cuánto va («hechos», de la base de datos).
 */
export default function SembrarVoces({ que, hechos, colors }: { que: 'pódcasts' | 'capítulos'; hechos?: number | null; colors: Colors }) {
  const [mostrar] = useState(() => HAY_SOSTENER && HAY_APORTES && !mesCubierto() && tocaHoy());
  if (!mostrar) return null;
  return (
    <View style={[styles.box, { backgroundColor: colors.accentSoft }]} testID="sembrar-voces">
      <View style={styles.row}>
        <LampIcon color={colors.accent} size={18} />
        <View style={styles.textos}>
          <Text style={[styles.titulo, { color: colors.text }]}>
            {que === 'capítulos' ? 'Grabamos la Biblia dramatizada poco a poco' : 'Grabamos los pódcasts poco a poco'}
          </Text>
          <Text style={[styles.text, { color: colors.text }]}>
            {que === 'capítulos' ? 'Cada capítulo que alguien dramatiza' : 'Cada pódcast que se graba con voces naturales'} queda para
            todos.{typeof hechos === 'number' && hechos > 0 ? ` Van ${hechos.toLocaleString('es')} de ${TOTAL_CAPITULOS.toLocaleString('es')} capítulos.` : ''}{' '}
            Cuántos se graban cada día depende de los aportes de quienes usan Zarza: si quieres que avance más rápido, puedes sembrar.
          </Text>
        </View>
      </View>
      <Pressable
        onPress={() => navigate(() => router.push('/sostener'), 'forward')}
        hitSlop={8}
        style={({ pressed }) => [styles.button, { backgroundColor: colors.accent }, pressed && { opacity: 0.85 }]}
        accessibilityRole="link"
        accessibilityLabel={t('Sembrar en Zarza')}
      >
        <Text style={[styles.link, { color: colors.surface }]}>{t('Sembrar en Zarza')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 10, width: '100%', maxWidth: 520, marginTop: 6, padding: 12, borderRadius: 14 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  textos: { flex: 1, gap: 3 },
  titulo: { fontSize: 14, lineHeight: 19, fontWeight: '700' },
  text: { fontSize: 13.5, lineHeight: 19 },
  button: { alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999 },
  link: { fontSize: 13, fontWeight: '700' },
});
