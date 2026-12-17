// /apologetica/morison: un clásico de apologética (src/lib/apologetica.ts) con sus capítulos para leerlos en español.
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import Appear from '@/components/Appear';
import { ChevronRightIcon, ExternalIcon } from '@/components/icons';
import { CLASICOS } from '@/lib/apologetica';
import { type ObraLeer, capituloHref, getCatalogo, minutos } from '@/lib/apologeticaLeer';
import { serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
export default function ObraScreen() {
  const { obra } = useLocalSearchParams<{ obra: string }>();
  const colors = useColors();
  const c = CLASICOS.find((x) => x.id === obra);
  const [datos, setDatos] = useState<ObraLeer | null | undefined>(undefined);
  useEffect(() => {
    getCatalogo().then((cat) => setDatos(cat[String(obra)] ?? null), () => setDatos(null));
  }, [obra]);

  if (!c) {
    return (
      <View style={[styles.vacioBox, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ title: t('Clásicos') }} />
        <Text style={[styles.vacio, { color: colors.muted }]}>{t('No encontramos esta obra.')}</Text>
      </View>
    );
  }
  const total = datos?.capitulos.reduce((a, k) => a + k.w, 0) ?? 0;

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: c.titulo }} />
      <Appear>
        <View style={[styles.portada, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.filete, { backgroundColor: colors.warm }]} />
          <Text style={[styles.overline, { color: colors.warm }]}>
            {c.autor} · {c.año}
          </Text>
          <Text style={[styles.title, { color: colors.text, fontFamily: serif }]}>{c.titulo}</Text>
          <Text style={[styles.original, { color: colors.muted }]}>{c.original}</Text>
          <Text style={[styles.resumen, { color: colors.text }]}>{c.resumen}</Text>
          <Text style={[styles.quien, { color: colors.muted }]}>{c.quien}</Text>
          {datos && (
            <Text style={[styles.meta, { color: colors.muted }]}>
              {datos.capitulos.length} capítulos · unas {Math.max(1, Math.round(minutos(total) / 60))} horas de lectura
            </Text>
          )}
        </View>
      </Appear>

      <Appear delay={60}>
        <Text style={[styles.h2, { color: colors.text, fontFamily: serif }]}>{t('Capítulos')}</Text>
        {datos === undefined ? (
          <View style={{ gap: 10 }}>
            {[0, 1, 2, 3, 4].map((i) => (
              <View key={i} style={[styles.hueco, { backgroundColor: colors.border }]} />
            ))}
          </View>
        ) : datos === null ? (
          <Text style={[styles.vacio, { color: colors.muted }]}>{t('Esta obra todavía no está lista para leer. Vuelve pronto.')}</Text>
        ) : (
          <View style={[styles.lista, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {datos.capitulos.map((k, i) => (
              <Pressable
                key={i}
                onPress={() => navigate(() => router.push(capituloHref(c.id, i) as never), 'forward')}
                accessibilityRole="link"
                style={({ pressed }) => [
                  styles.fila,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
                  pressed && { backgroundColor: colors.accentSoft },
                ]}
              >
                <Text style={[styles.num, { color: colors.warm, fontFamily: serif }]}>{i + 1}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.filaTitulo, { color: colors.text }]}>{k.t}</Text>
                  <Text style={[styles.filaMeta, { color: colors.muted }]}>{minutos(k.w)} min</Text>
                </View>
                <ChevronRightIcon color={colors.muted} size={16} />
              </Pressable>
            ))}
          </View>
        )}
      </Appear>

      {datos?.url ? (
        <Pressable onPress={() => Linking.openURL(datos.url)} accessibilityRole="link" style={styles.originalLink}>
          <Text style={{ color: colors.accent, fontWeight: '600', fontSize: 14 }}>{t('Leer la obra original en inglés')}</Text>
          <ExternalIcon color={colors.accent} size={14} />
        </Pressable>
      ) : null}
      <Text style={[styles.pie, { color: colors.muted }]}>
        Obra de dominio público. La traducción la hace la IA de la app la primera vez que alguien abre cada parte; puede
        tener errores.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 64, maxWidth: 680, width: '100%', alignSelf: 'center' },
  portada: { borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, padding: 22, paddingTop: 26, overflow: 'hidden', marginTop: 8 },
  filete: { position: 'absolute', top: 0, left: 0, right: 0, height: 4 },
  overline: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  title: { fontSize: 32, lineHeight: 38, marginTop: 6 },
  original: { fontSize: 14, fontStyle: 'italic', marginTop: 4 },
  resumen: { fontSize: 16, lineHeight: 24, marginTop: 14 },
  quien: { fontSize: 14, lineHeight: 20, marginTop: 10 },
  meta: { fontSize: 13, fontWeight: '600', marginTop: 14 },
  h2: { fontSize: 22, lineHeight: 28, marginTop: 30, marginBottom: 12 },
  lista: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 14 },
  num: { fontSize: 20, width: 28, textAlign: 'center' },
  filaTitulo: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  filaMeta: { fontSize: 12.5, marginTop: 2 },
  hueco: { height: 54, borderRadius: 14, opacity: 0.5 },
  originalLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', marginTop: 24 },
  pie: { fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 14 },
  vacioBox: { flex: 1, padding: 20 },
  vacio: { fontSize: 15, textAlign: 'center', marginTop: 30 },
});
