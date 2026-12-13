// «¿Te diste cuenta?»: al final de un capítulo que tiene un hallazgo de «Descubrir» (src/lib/patrones.ts), una tarjeta
// de una línea con el dato; al tocarla se pregunta a fondo (con su gráfica). Se puede cerrar, y no vuelve.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CloseIcon } from '@/components/icons';
import { preguntarHref } from '@/components/Preguntar';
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
  const ir = () => navigate(() => router.push(preguntarHref(h.pregunta, 'fondo') as never), 'forward');
  // Una sola línea: al final del capítulo ya hay mucho (Mike, 2026-12-13). La gráfica está en /descubrir y en la respuesta.
  return (
    <View style={[styles.fila, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Pressable onPress={ir} accessibilityRole="button" style={styles.toque}>
        <Text style={[styles.cifra, { color: colors.warm }]}>{h.cifra}</Text>
        <View style={{ flex: 1 }}>
          <Text style={[styles.overline, { color: colors.muted }]}>¿Te diste cuenta?</Text>
          <Text style={[styles.titulo, { color: colors.text }]} numberOfLines={2}>
            {h.titulo}
          </Text>
        </View>
      </Pressable>
      <Pressable onPress={cerrar} hitSlop={10} accessibilityRole="button" accessibilityLabel="No mostrar más">
        <CloseIcon size={14} color={colors.muted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingVertical: 10, paddingLeft: 14, paddingRight: 12, marginTop: 14, alignSelf: 'stretch' },
  toque: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  cifra: { fontFamily: serif, fontSize: 18, lineHeight: 22 },
  overline: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.7 },
  titulo: { fontSize: 14, lineHeight: 19, marginTop: 1 },
});
