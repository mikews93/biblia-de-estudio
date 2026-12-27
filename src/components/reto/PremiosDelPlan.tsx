// Lo que regala «La Biblia en un año» (src/lib/premiosBibliaAnio.ts), para invitar al plan (Mike, 2026-12-27:
// «promocionar también lo que daremos en el plan, en las tarjetas que ya existen y en el inicio del plan»).
// Dos formas: la tarjeta entera del inicio del plan y una línea corta con los sellos en fila para las tarjetas.
import { StyleSheet, Text, View } from 'react-native';

import { Aparecer, Tarjeta, espacio, radio, tipo } from '@/components/ds';
import Sello from '@/components/Sello';
import { PROMESA } from '@/lib/premiosBibliaAnio';
import type { Tint } from '@/lib/retos';
import type { Dibujo } from '@/lib/sellos';
import { type Colors, serif } from '@/lib/theme';

/** La tarjeta del inicio del plan: «Lo que ganas en el camino», con un sello por regalo. */
export function PremiosDelPlan({ tint, colors, titulo = 'Lo que ganas en el camino' }: { tint: Tint; colors: Colors; titulo?: string }) {
  const tinta = { ...colors, warm: tint.accent, warmSoft: tint.soft };
  return (
    <Tarjeta style={[styles.tarjeta, { borderColor: tint.accent + '55' }]} testID="premios-del-plan">
      <Text style={[tipo.sobretitulo, { color: tint.accent }]}>Regalos del camino</Text>
      <Text style={[styles.titulo, { color: colors.text }]}>{titulo}</Text>
      {PROMESA.map((p, i) => (
        <Aparecer key={p.titulo} retraso={i * 50}>
          <View style={styles.fila} accessible accessibilityLabel={`${p.titulo}. ${p.texto}`}>
            <Sello dibujo={p.dibujo as Dibujo} colors={tinta} size={46} ganado />
            <View style={{ flex: 1 }}>
              <Text style={[tipo.etiqueta, { color: colors.text }]}>{p.titulo}</Text>
              <Text style={[tipo.nota, { color: colors.muted }]}>{p.texto}</Text>
            </View>
          </View>
        </Aparecer>
      ))}
    </Tarjeta>
  );
}

/** La línea corta para las tarjetas: los sellos en fila y una frase. */
export function PremiosLinea({
  tint,
  colors,
  texto,
  apilada,
  dibujos,
}: {
  tint: Tint;
  colors: Colors;
  texto?: string;
  apilada?: boolean;
  /** Los sellos a enseñar (por defecto, los de la promesa). Uno solo se ve más grande y sin ganar todavía. */
  dibujos?: Dibujo[];
}) {
  const lista = dibujos ?? PROMESA.map((p) => p.dibujo as Dibujo);
  const solo = lista.length === 1;
  const tinta = { ...colors, warm: tint.accent, warmSoft: tint.soft };
  return (
    <View
      style={[styles.linea, apilada && styles.apilada, { backgroundColor: tint.soft, borderColor: tint.accent + '33' }]}
      accessible
      accessibilityLabel={texto ?? frase}
      testID="premios-linea"
    >
      <View style={styles.sellos}>
        {lista.map((d, i) => (
          <View key={`${d}${i}`} style={[styles.chico, i > 0 && { marginLeft: -10 }]}>
            <Sello dibujo={d} colors={tinta} size={solo ? 44 : 30} ganado={!solo} />
          </View>
        ))}
      </View>
      <Text style={[tipo.nota, { color: colors.text }, !apilada && { flex: 1 }]}>{texto ?? frase}</Text>
    </View>
  );
}

const frase = 'Sellos, dramatizados de regalo, más preguntas a la IA y un certificado al final.';

const styles = StyleSheet.create({
  tarjeta: { gap: espacio.s, borderWidth: 1.5 },
  titulo: { fontFamily: serif, fontSize: 22, lineHeight: 28, fontWeight: '700', marginBottom: espacio.xxs },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espacio.s },
  linea: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, borderRadius: radio.campo, borderWidth: 1, padding: espacio.xs, paddingRight: espacio.s },
  apilada: { flexDirection: 'column', alignItems: 'flex-start', gap: espacio.xxs },
  sellos: { flexDirection: 'row' },
  chico: { borderRadius: radio.redondo },
});
