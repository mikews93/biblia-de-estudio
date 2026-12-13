// «¿Te diste cuenta?»: al final de un capítulo que tiene un hallazgo de «Descubrir» (src/lib/patrones.ts), una tarjeta
// con el dato, su gráfica tocable y dos salidas: verlo en /descubrir o preguntarlo a fondo. Se puede cerrar, y no vuelve.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CloseIcon } from '@/components/icons';
import Patron from '@/components/Patron';
import { openRef, preguntarHref } from '@/components/Preguntar';
import { hallazgosDe } from '@/lib/patrones';
import { Colors, serif } from '@/lib/theme';
import { navigate } from '@/lib/transition';

const KEY = 'descubrir-cerrados';

export default function TeDisteCuenta({ libro, capitulo, colors }: { libro: string; capitulo: number; colors: Colors }) {
  const [cerrados, setCerrados] = useState<string[] | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => setCerrados(raw ? JSON.parse(raw) : []))
      .catch(() => setCerrados([]));
  }, []);
  const h = cerrados ? hallazgosDe(libro, capitulo).find((x) => !cerrados.includes(x.id)) : undefined;
  if (!h) return null;
  const cerrar = () => {
    const nuevos = [...(cerrados ?? []), h.id];
    setCerrados(nuevos);
    AsyncStorage.setItem(KEY, JSON.stringify(nuevos)).catch(() => {});
  };
  const ir = (href: string) => navigate(() => router.push(href as never), 'forward');
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.cabeza}>
        <Text style={[styles.overline, { color: colors.warm }]}>¿Te diste cuenta?</Text>
        <Pressable onPress={cerrar} hitSlop={10} accessibilityRole="button" accessibilityLabel="Cerrar">
          <CloseIcon size={16} color={colors.muted} />
        </Pressable>
      </View>
      <Text style={[styles.cifra, { color: colors.text }]}>{h.cifra}</Text>
      <Text style={[styles.titulo, { color: colors.text }]}>{h.titulo}</Text>
      <Text style={[styles.texto, { color: colors.muted }]}>{h.texto}</Text>
      <View style={{ marginTop: 10 }}>
        <Patron grafica={h.grafica} colors={colors} onOpenRef={openRef} />
      </View>
      <View style={styles.acciones}>
        <Pressable onPress={() => ir(preguntarHref(h.pregunta, 'fondo'))} accessibilityRole="button" style={[styles.boton, { backgroundColor: colors.accent }]}>
          <Text style={{ color: colors.background, fontWeight: '700', fontSize: 14 }}>Preguntar a fondo</Text>
        </Pressable>
        <Pressable onPress={() => ir('/descubrir')} accessibilityRole="link" hitSlop={6}>
          <Text style={{ color: colors.accent, fontWeight: '600', fontSize: 14 }}>Más en Descubrir ›</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 16, marginTop: 18, alignSelf: 'stretch' },
  cabeza: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  overline: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  cifra: { fontFamily: serif, fontSize: 28, lineHeight: 34, marginTop: 6 },
  titulo: { fontFamily: serif, fontSize: 18, lineHeight: 24, marginTop: 2 },
  texto: { fontSize: 14.5, lineHeight: 21, marginTop: 6 },
  acciones: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 14, flexWrap: 'wrap' },
  boton: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 12 },
});
