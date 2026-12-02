import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CheckIcon, ChevronRightIcon, ScrollIcon, StarIcon } from '@/components/icons';
import { PREDICADORES, type SermonInfo, minutos, pasajeDe, tituloDe } from '@/lib/sermones';
import { Colors, serif } from '@/lib/theme';

/** Un sermón en una lista: título en español (y el original), predicador, pasaje y minutos de lectura. Todas las filas
 * miden lo mismo: el título va en una línea y la fila guarda el alto de la línea del original aunque aún no esté traducido. */
export default function SermonFila({
  s,
  primero,
  nombre,
  colors,
  marca,
  onPress,
}: {
  s: SermonInfo;
  primero: boolean;
  nombre: string;
  colors: Colors;
  marca?: { leido?: number; guardado?: number };
  onPress: () => void;
}) {
  const es = tituloDe(s);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      style={({ pressed }) => [styles.fila, !primero && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }, pressed && { backgroundColor: colors.accentSoft }]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.filaTitulo, { color: colors.text, fontFamily: serif }]} numberOfLines={1}>
          {es || s.titulo}
        </Text>
        {es !== '' && (
          <Text style={[styles.filaEn, { color: colors.muted }]} numberOfLines={1}>
            {s.titulo}
          </Text>
        )}
        <View style={styles.filaMeta}>
          <Text style={[styles.filaAutor, { color: colors.warm }]}>{PREDICADORES[s.autor]?.corto}</Text>
          <ScrollIcon color={colors.muted} size={12} />
          <Text style={{ color: colors.muted, fontSize: 13 }}>{pasajeDe(s, nombre)}</Text>
          <Text style={{ color: colors.muted, fontSize: 13 }}>· {minutos(s.palabras)} min</Text>
        </View>
      </View>
      {marca?.guardado ? <StarIcon color={colors.warm} size={16} /> : null}
      {marca?.leido ? <CheckIcon color={colors.accent} size={16} /> : <ChevronRightIcon color={colors.muted} size={16} />}
    </Pressable>
  );
}


const styles = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 14, minHeight: 92 },
  filaTitulo: { fontSize: 17, lineHeight: 23 },
  filaEn: { fontSize: 13, fontStyle: 'italic' },
  filaMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' },
  filaAutor: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginRight: 4 },
});
