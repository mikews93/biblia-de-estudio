// Un hallazgo de toda la Biblia (src/lib/patrones.ts) dentro de lo que la app ya tiene: una fila corta (lector, línea
// de tiempo) o una tarjeta con su gráfica (genealogías). Al tocarlo se pregunta a fondo y la IA lo explica con la
// gráfica y «Quién ya lo notó».
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ArrowRightIcon, CloseIcon } from '@/components/icons';
import Patron from '@/components/Patron';
import { openRef, preguntarHref } from '@/components/Preguntar';
import type { Hallazgo } from '@/lib/patrones';
import { Colors, serif } from '@/lib/theme';
import { navigate } from '@/lib/transition';

const preguntar = (h: Hallazgo) => navigate(() => router.push(preguntarHref(h.pregunta, 'fondo') as never), 'forward');

export function HallazgoFila({ h, colors, onCerrar, rotulo = '¿Te diste cuenta?' }: { h: Hallazgo; colors: Colors; onCerrar?: () => void; rotulo?: string }) {
  return (
    <View style={[styles.fila, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Pressable onPress={() => preguntar(h)} accessibilityRole="button" accessibilityHint="Pregunta a fondo" style={styles.toque}>
        <Text style={[styles.cifraFila, { color: colors.warm }]}>{h.cifra}</Text>
        <View style={{ flex: 1 }}>
          <Text style={[styles.overline, { color: colors.muted }]}>{rotulo}</Text>
          <Text style={[styles.tituloFila, { color: colors.text }]} numberOfLines={2}>
            {h.titulo}
          </Text>
        </View>
      </Pressable>
      {onCerrar ? (
        <Pressable onPress={onCerrar} hitSlop={10} accessibilityRole="button" accessibilityLabel="No mostrar más">
          <CloseIcon size={14} color={colors.muted} />
        </Pressable>
      ) : (
        <ArrowRightIcon size={14} color={colors.muted} />
      )}
    </View>
  );
}

export function HallazgoTarjeta({ h, colors }: { h: Hallazgo; colors: Colors }) {
  return (
    <View style={[styles.tarjeta, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.cifra, { color: colors.warm }]}>{h.cifra}</Text>
      <Text style={[styles.titulo, { color: colors.text }]}>{h.titulo}</Text>
      <Text style={[styles.texto, { color: colors.text }]}>{h.texto}</Text>
      <View style={{ marginTop: 12 }}>
        <Patron grafica={h.grafica} colors={colors} onOpenRef={openRef} />
      </View>
      {!!h.notado?.length && (
        <View style={[styles.notado, { borderColor: colors.border }]}>
          <Text style={[styles.overline, { color: colors.muted }]}>Quién ya lo notó</Text>
          {h.notado.map((n) => (
            <Text key={n.quien} style={[styles.notadoLinea, { color: colors.text }]}>
              <Text style={{ fontWeight: '700' }}>{n.quien}</Text>
              <Text style={{ color: colors.muted }}> · {n.donde}</Text>
            </Text>
          ))}
        </View>
      )}
      <Pressable
        onPress={() => preguntar(h)}
        accessibilityRole="button"
        style={({ pressed }) => [styles.boton, { backgroundColor: colors.accentSoft, opacity: pressed ? 0.85 : 1 }]}
      >
        <Text style={[styles.botonTexto, { color: colors.text }]} numberOfLines={2}>
          Preguntar a fondo: {h.pregunta}
        </Text>
        <ArrowRightIcon size={16} color={colors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingVertical: 10, paddingLeft: 14, paddingRight: 12, alignSelf: 'stretch' },
  toque: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  cifraFila: { fontFamily: serif, fontSize: 18, lineHeight: 22 },
  overline: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.7 },
  tituloFila: { fontSize: 14, lineHeight: 19, marginTop: 1 },
  tarjeta: { padding: 16, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, marginTop: 10 },
  cifra: { fontFamily: serif, fontSize: 26, lineHeight: 32 },
  titulo: { fontFamily: serif, fontSize: 18, lineHeight: 24, marginTop: 2 },
  texto: { fontSize: 14.5, lineHeight: 21, marginTop: 6 },
  notado: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 14, paddingTop: 12, gap: 4 },
  notadoLinea: { fontSize: 14, lineHeight: 20 },
  boton: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 14 },
  botonTexto: { flex: 1, fontSize: 14, fontWeight: '600', lineHeight: 19 },
});
