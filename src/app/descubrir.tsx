// /descubrir: preguntas que abarcan toda la Biblia (edades, números, palabras, temas) y la galería «Lo que casi nadie
// nota». Las cifras las cuenta la app en el texto (src/lib/patrones.ts, public/data/descubrir); la IA solo las explica
// cuando se pregunta a fondo, y cada hallazgo dice quién ya lo había notado.
import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';

import Appear from '@/components/Appear';
import { ArrowRightIcon, ChartIcon, RouteIcon, SearchIcon, WordJourneyIcon, ClockIcon } from '@/components/icons';
import Patron from '@/components/Patron';
import { openRef, preguntarHref } from '@/components/Preguntar';
import { HALLAZGOS, RECORRIDOS, type Hallazgo } from '@/lib/patrones';
import { MAX_PREGUNTA } from '@/lib/preguntarTexto';
import { Colors, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

const FORMAS = [
  { icono: ClockIcon, titulo: 'Edades y años', pregunta: '¿Cómo cambian las edades de las personas desde Adán hasta Moisés?' },
  { icono: ChartIcon, titulo: 'Números', pregunta: '¿Dónde aparece el número cuarenta en la Biblia y qué tienen en común esos momentos?' },
  { icono: WordJourneyIcon, titulo: 'Palabras', pregunta: '¿En qué libros se habla más de la gracia y cómo cambia de Génesis a Apocalipsis?' },
  { icono: RouteIcon, titulo: 'Un tema de punta a punta', pregunta: '¿Cómo aparece el cordero desde Génesis hasta Apocalipsis?' },
];

const preguntar = (texto: string) => navigate(() => router.push(preguntarHref(texto, 'fondo') as never), 'forward');

export default function Descubrir() {
  const colors = useColors();
  const { width } = useWindowDimensions();
  const [q, setQ] = useState('');
  const ancho = width >= 820;
  const enviar = () => q.trim() && preguntar(q.trim().slice(0, MAX_PREGUNTA));

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Descubrir' }} />
      <Appear>
        <Text style={[styles.overline, { color: colors.warm }]}>Toda la Biblia de una vez</Text>
        <Text style={[styles.title, { color: colors.text }]}>Descubrir</Text>
        <Text style={[styles.intro, { color: colors.muted }]}>
          Hay cosas que solo se ven mirando muchos capítulos juntos: cómo se acortan las vidas, dónde se repite un número,
          por dónde pasa un tema. La app cuenta en el texto y te enseña cada cifra con su versículo; la IA te ayuda a
          entenderlo y te dice quién lo notó antes.
        </Text>
        <View style={[styles.caja, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <SearchIcon size={18} color={colors.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            onSubmitEditing={enviar}
            placeholder="Pregunta algo de toda la Biblia…"
            placeholderTextColor={colors.muted}
            returnKeyType="search"
            maxLength={MAX_PREGUNTA}
            style={[styles.input, { color: colors.text }]}
            accessibilityLabel="Pregunta algo de toda la Biblia"
          />
          <Pressable
            onPress={enviar}
            disabled={!q.trim()}
            accessibilityRole="button"
            accessibilityLabel="Preguntar a fondo"
            style={[styles.enviar, { backgroundColor: q.trim() ? colors.accent : colors.accentSoft }]}
          >
            <ArrowRightIcon size={18} color={q.trim() ? colors.background : colors.muted} />
          </Pressable>
        </View>
      </Appear>

      <Appear delay={40} style={{ marginTop: 28 }}>
        <Text style={[styles.seccion, { color: colors.text }]}>Cuatro formas de mirar</Text>
        <View style={[styles.formas, ancho && { flexDirection: 'row', flexWrap: 'wrap' }]}>
          {FORMAS.map((f) => (
            <Pressable
              key={f.titulo}
              onPress={() => preguntar(f.pregunta)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.forma,
                ancho && { width: '48.8%' },
                { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <View style={[styles.formaIcono, { backgroundColor: colors.accentSoft }]}>
                <f.icono size={18} color={colors.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.formaTitulo, { color: colors.text }]}>{f.titulo}</Text>
                <Text style={[styles.formaPregunta, { color: colors.muted }]}>{f.pregunta}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      </Appear>

      <Appear delay={70} style={{ marginTop: 34 }}>
        <Text style={[styles.seccion, { color: colors.text }]}>Lo que casi nadie nota</Text>
        <Text style={[styles.sub, { color: colors.muted }]}>Contado en el texto de la Reina-Valera. Toca una barra o un número para ver su versículo.</Text>
      </Appear>
      {HALLAZGOS.map((h, i) => (
        <Appear key={h.id} delay={90 + i * 30} style={{ marginTop: 14 }}>
          <TarjetaHallazgo h={h} colors={colors} />
        </Appear>
      ))}

      <Appear delay={180} style={{ marginTop: 34 }}>
        <Text style={[styles.seccion, { color: colors.text }]}>De Génesis a Apocalipsis</Text>
        <Text style={[styles.sub, { color: colors.muted }]}>Un tema que atraviesa toda la Biblia, parada por parada.</Text>
      </Appear>
      {RECORRIDOS.map((r, i) => (
        <Appear key={r.id} delay={200 + i * 30} style={{ marginTop: 14 }}>
          <View style={[styles.tarjeta, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.hTitulo, { color: colors.text }]}>{r.tema}</Text>
            <Text style={[styles.hTexto, { color: colors.muted }]}>{r.intro}</Text>
            <View style={{ marginTop: 10 }}>
              <Patron grafica={{ tipo: 'recorrido', tema: r.tema, paradas: r.paradas }} colors={colors} onOpenRef={openRef} />
            </View>
            <BotonPreguntar texto={r.pregunta} colors={colors} />
          </View>
        </Appear>
      ))}

      <Text style={[styles.pie, { color: colors.muted }]}>
        Los números no esconden mensajes secretos: la Biblia no es un código. Estos datos sirven para leer con más atención
        lo que el texto ya dice.
      </Text>
    </ScrollView>
  );
}

function TarjetaHallazgo({ h, colors }: { h: Hallazgo; colors: Colors }) {
  return (
    <View style={[styles.tarjeta, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.cifra, { color: colors.warm }]}>{h.cifra}</Text>
      <Text style={[styles.hTitulo, { color: colors.text }]}>{h.titulo}</Text>
      <Text style={[styles.hTexto, { color: colors.text }]}>{h.texto}</Text>
      <View style={{ marginTop: 12 }}>
        <Patron grafica={h.grafica} colors={colors} onOpenRef={openRef} />
      </View>
      {!!h.notado?.length && (
        <View style={[styles.notado, { borderColor: colors.border }]}>
          <Text style={[styles.etiqueta, { color: colors.muted }]}>Quién ya lo notó</Text>
          {h.notado.map((n) => (
            <Text key={n.quien} style={[styles.notadoLinea, { color: colors.text }]}>
              <Text style={{ fontWeight: '700' }}>{n.quien}</Text>
              <Text style={{ color: colors.muted }}> · {n.donde}</Text>
            </Text>
          ))}
        </View>
      )}
      <View style={[styles.notado, { borderColor: colors.border }]}>
        <Text style={[styles.etiqueta, { color: colors.muted }]}>Una lectura prudente</Text>
        <Text style={[styles.hTexto, { color: colors.text, marginTop: 2 }]}>{h.lectura}</Text>
      </View>
      <BotonPreguntar texto={h.pregunta} colors={colors} />
    </View>
  );
}

function BotonPreguntar({ texto, colors }: { texto: string; colors: Colors }) {
  return (
    <Pressable
      onPress={() => preguntar(texto)}
      accessibilityRole="button"
      style={({ pressed }) => [styles.boton, { backgroundColor: colors.accentSoft, opacity: pressed ? 0.85 : 1 }]}
    >
      <Text style={[styles.botonTexto, { color: colors.text }]} numberOfLines={2}>
        Preguntar a fondo: {texto}
      </Text>
      <ArrowRightIcon size={16} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 72, maxWidth: 760, width: '100%', alignSelf: 'center' },
  overline: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 8 },
  title: { fontFamily: serif, fontSize: 34, lineHeight: 40, marginTop: 4 },
  intro: { fontSize: 15.5, lineHeight: 23, marginTop: 10 },
  caja: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, paddingLeft: 14, paddingRight: 6, marginTop: 18, minHeight: 52 },
  input: { flex: 1, fontSize: 16, paddingVertical: 12 },
  enviar: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  seccion: { fontFamily: serif, fontSize: 22 },
  sub: { fontSize: 14, lineHeight: 20, marginTop: 4 },
  formas: { gap: 10, marginTop: 12, justifyContent: 'space-between' },
  forma: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', padding: 14, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  formaIcono: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  formaTitulo: { fontSize: 15, fontWeight: '700' },
  formaPregunta: { fontSize: 13.5, lineHeight: 19, marginTop: 2 },
  tarjeta: { padding: 18, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth },
  cifra: { fontFamily: serif, fontSize: 30, lineHeight: 36, letterSpacing: 0.5 },
  hTitulo: { fontFamily: serif, fontSize: 19, lineHeight: 25, marginTop: 2 },
  hTexto: { fontSize: 14.5, lineHeight: 21, marginTop: 6 },
  notado: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 14, paddingTop: 12, gap: 4 },
  etiqueta: { fontSize: 11.5, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.7 },
  notadoLinea: { fontSize: 14, lineHeight: 20 },
  boton: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 14 },
  botonTexto: { flex: 1, fontSize: 14, fontWeight: '600', lineHeight: 19 },
  pie: { fontSize: 13, lineHeight: 19, marginTop: 30, textAlign: 'center' },
});
