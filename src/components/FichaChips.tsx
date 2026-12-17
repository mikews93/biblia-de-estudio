// Personas y lugares con ficha (fichas.ts): su icono y una fila de botones para abrirlas desde el lector.
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { Cara } from '@/components/Retrato';
import { CapituloRow } from '@/lib/fichas';
import { Colors, serif } from '@/lib/theme';
import { t } from '@/lib/i18n';

export { Icono } from '@/components/Icono';

/** «En este versículo: David · Belén», debajo de la cabecera de la barra del versículo. */
export default function FichaChips({ rows, colors, onOpen }: { rows: CapituloRow[]; colors: Colors; onOpen: (f: { id: string; nombre: string }) => void }) {
  if (!rows.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.row}>
      {rows.map(([id, nombre, tipo, , , retrato]) => (
        <Pressable
          key={id}
          onPress={() => onOpen({ id, nombre })}
          style={({ pressed }) => [styles.chip, { borderColor: colors.border, backgroundColor: colors.background }, pressed && { opacity: 0.7 }]}
          accessibilityRole="link"
          accessibilityLabel={t('Ficha de {nombre}', { nombre })}
        >
          <Cara id={id} retrato={!!retrato} tipo={tipo} nombre={nombre} colors={colors} size={22} />
          <Text style={{ color: colors.text, fontFamily: serif, fontSize: 15 }}>{nombre.split(' (')[0]}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, marginTop: 10 },
  row: { gap: 8, paddingRight: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderRadius: 16, paddingLeft: 4, paddingRight: 11, paddingVertical: 4 },
});
