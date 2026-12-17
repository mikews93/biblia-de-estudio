// /apologetica: razones para la fe (src/lib/apologetica.ts). Las preguntas que se hacen quienes dudan, cada una con su
// explicación preparada por la IA (guardada para todos), los clásicos de dominio público que defienden la fe, para
// leerlos en español, y los libros modernos que los desarrollan, solo recomendados con un enlace.
import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import Appear from '@/components/Appear';
import { ChevronRightIcon, ExternalIcon, ScrollIcon } from '@/components/icons';
import { openRef, preguntarHref } from '@/components/Preguntar';
import { ARGUMENTOS, CLASICOS, GRUPOS, LIBROS, PRUEBAS, libroHref, type Argumento, type Clasico } from '@/lib/apologetica';
import { obraHref } from '@/lib/apologeticaLeer';
import { parseCita } from '@/lib/cita';
import { getBooks, getChapter, type Book } from '@/lib/data';
import { Colors, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t as tr } from '@/lib/i18n';
const go = (href: string) => navigate(() => router.push(href as never), 'forward');

export default function ApologeticaScreen() {
  const colors = useColors();
  const { width } = useWindowDimensions();
  const ancho = width >= 760;
  const [books, setBooks] = useState<Book[]>([]);
  const [lema, setLema] = useState('');
  useEffect(() => {
    getBooks().then(setBooks).catch(() => {});
    // 1 Pedro 3:15 tal cual en la Reina-Valera 1909, desde «estad siempre».
    getChapter('1pe', 3)
      .then((vs) => {
        const t = vs.find((v) => v[0] === 15)?.[1] ?? '';
        const i = t.search(/estad siempre/i);
        setLema((i >= 0 ? t.slice(i) : t).replace(/[:;,]\s*$/, '').replace(/^./, (c) => c.toUpperCase()));
      })
      .catch(() => {});
  }, []);

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={[styles.content, ancho && styles.contentAncho]}>
      <Stack.Screen options={{ title: tr('Defender la fe') }} />
      <Appear>
        <Text style={[styles.overline, { color: colors.warm }]}>{tr('Apologética')}</Text>
        <Text style={[styles.title, { color: colors.text, fontFamily: serif }]}>{tr('Defender la fe')}</Text>
        <Text style={[styles.intro, { color: colors.muted }]}>
          {tr('Creer no es apagar la razón. Aquí están las preguntas que se hacen quienes dudan, y las respuestas que los cristianos han dado con la Escritura, la historia y el sentido común, para que puedas responder con mansedumbre a quien te pregunte por tu esperanza.')}
        </Text>
        <Pressable
          onPress={() => openRef('1pe.3.15')}
          accessibilityRole="link"
          accessibilityLabel={tr('Leer 1 Pedro 3:15')}
          style={({ pressed }) => [styles.lema, { borderColor: colors.warm }, pressed && styles.pressed]}
        >
          {lema ? (
            <Text style={[styles.lemaText, { color: colors.text, fontFamily: serif }]}>«{lema}.»</Text>
          ) : (
            <View style={[styles.lemaHueco, { backgroundColor: colors.border }]} />
          )}
          <Text style={[styles.lemaRef, { color: colors.warm }]}>{tr('1 Pedro 3:15')}</Text>
        </Pressable>
      </Appear>

      {GRUPOS.map((g, gi) => {
        const lista = ARGUMENTOS.filter((a) => a.grupo === g.id);
        return (
          <Appear key={g.id} delay={40 + gi * 30} style={styles.grupo}>
            <View style={styles.grupoHead}>
              <Text style={[styles.numero, { color: colors.warm, fontFamily: serif }]}>{gi + 1}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.grupoNombre, { color: colors.text, fontFamily: serif }]}>{g.nombre}</Text>
                <Text style={[styles.grupoDetalle, { color: colors.muted }]}>{g.detalle}</Text>
              </View>
            </View>
            <View style={[styles.grid, ancho && styles.gridAncho]}>
              {lista.map((a) => (
                <Tarjeta key={a.id} a={a} colors={colors} books={books} ancho={ancho} />
              ))}
            </View>
            {g.id === 'espiritu' ? <Pruebas colors={colors} books={books} /> : null}
          </Appear>
        );
      })}

      <Appear delay={180} style={styles.seccion}>
        <Text style={[styles.overline, { color: colors.warm }]}>{tr('Para leer en español')}</Text>
        <Text style={[styles.seccionTitulo, { color: colors.text, fontFamily: serif }]}>{tr('Los clásicos')}</Text>
        <Text style={[styles.seccionIntro, { color: colors.muted }]}>
          {tr('Libros de dominio público que defendieron la fe antes que nadie. Se traducen con IA la primera vez que alguien abre cada parte y quedan guardados para todos. También son fuentes de la IA de la app.')}
        </Text>
        <View style={[styles.grid, ancho && styles.gridAncho]}>
          {CLASICOS.map((c) => (
            <ClasicoCard key={c.id} c={c} colors={colors} ancho={ancho} />
          ))}
        </View>
      </Appear>

      <Appear delay={220} style={styles.seccion}>
        <Text style={[styles.overline, { color: colors.warm }]}>{tr('Para seguir leyendo')}</Text>
        <Text style={[styles.seccionTitulo, { color: colors.text, fontFamily: serif }]}>{tr('Libros recomendados')}</Text>
        <Text style={[styles.seccionIntro, { color: colors.muted }]}>
          {tr('Autores de hoy que enseñan estos argumentos. Sus libros tienen derechos de autor: la app no los copia, te los recomienda.')}
        </Text>
        <View style={[styles.libros, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {LIBROS.map((l, i) => (
            <Pressable
              key={l.id}
              onPress={() => Linking.openURL(libroHref(l))}
              accessibilityRole="link"
              accessibilityLabel={tr('Buscar {titulo}, de {autor}', { titulo: l.titulo, autor: l.autor })}
              style={({ pressed }) => [
                styles.libro,
                i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
                pressed && { backgroundColor: colors.accentSoft },
              ]}
            >
              <View style={[styles.lomo, { backgroundColor: i % 3 === 0 ? colors.warm : i % 3 === 1 ? colors.accent : colors.muted }]} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.libroTitulo, { color: colors.text, fontFamily: serif }]}>{l.titulo}</Text>
                <Text style={[styles.libroAutor, { color: colors.muted }]}>
                  {l.autor} · {l.detalle}
                </Text>
              </View>
              <ExternalIcon color={colors.muted} size={16} />
            </Pressable>
          ))}
        </View>
      </Appear>

      <Text style={[styles.pie, { color: colors.muted }]}>
        {tr('Las explicaciones las prepara la IA de la app con la Biblia y los clásicos de dominio público de esta página, y presenta con sus propias palabras los argumentos que enseñan los autores recomendados. Puede equivocarse: revisa las citas.')}
      </Text>
    </ScrollView>
  );
}

function Tarjeta({ a, colors, books, ancho }: { a: Argumento; colors: Colors; books: Book[]; ancho: boolean }) {
  const ref = refDe(a.pasaje, books);
  return (
    <Pressable
      onPress={() => go(preguntarHref(a.pregunta))}
      accessibilityRole="link"
      accessibilityLabel={`${a.nombre}. ${a.pregunta}`}
      style={({ pressed }) => [
        styles.card,
        ancho && styles.cardAncho,
        { backgroundColor: colors.surface, borderColor: colors.border },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.pregunta, { color: colors.warm }]}>{a.pregunta}</Text>
      <Text style={[styles.nombre, { color: colors.text, fontFamily: serif }]}>{a.nombre}</Text>
      <Text style={[styles.idea, { color: colors.text }]}>{a.idea}</Text>
      <View style={styles.acciones}>
        <Pressable
          onPress={() => ref && openRef(ref)}
          disabled={!ref}
          accessibilityRole="link"
          accessibilityLabel={`Leer ${a.pasaje}`}
          hitSlop={4}
          style={({ pressed }) => [styles.pasaje, { backgroundColor: colors.accentSoft }, pressed && styles.pressed]}
        >
          <ScrollIcon color={colors.text} size={14} />
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{a.pasaje}</Text>
        </Pressable>
        <View style={styles.leer}>
          <Text style={{ color: colors.accent, fontSize: 14, fontWeight: '700' }}>{tr('Ver la respuesta')}</Text>
          <ChevronRightIcon color={colors.accent} size={15} />
        </View>
      </View>
    </Pressable>
  );
}

/** Probar los espíritus (1 Juan 4): cinco preguntas para examinar una enseñanza, un video o una «palabra». */
function Pruebas({ colors, books }: { colors: Colors; books: Book[] }) {
  return (
    <View style={[styles.pruebas, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.overline, { color: colors.warm, marginTop: 0 }]}>{tr('Guía para discernir')}</Text>
      <Text style={[styles.pruebasTitulo, { color: colors.text, fontFamily: serif }]}>{tr('Probar los espíritus')}</Text>
      <Text style={[styles.pruebasIntro, { color: colors.muted }]}>
        {tr('Juan pide no creer a todo espíritu, sino probarlo. Antes de aceptar una enseñanza, un video o una «palabra» que alguien dice tener de Dios, hazle estas cinco preguntas.')}
      </Text>
      {PRUEBAS.map((p, i) => {
        const ref = refDe(p.pasaje, books);
        return (
          <View key={p.pasaje} style={[styles.prueba, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
            <View style={[styles.pruebaNum, { backgroundColor: colors.warmSoft }]}>
              <Text style={[styles.pruebaNumText, { color: colors.warm }]}>{i + 1}</Text>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.pruebaPregunta, { color: colors.text, fontFamily: serif }]}>{p.pregunta}</Text>
              <Text style={[styles.pruebaDetalle, { color: colors.muted }]}>{p.detalle}</Text>
              <Pressable
                onPress={() => ref && openRef(ref)}
                disabled={!ref}
                accessibilityRole="link"
                accessibilityLabel={`Leer ${p.pasaje}`}
                hitSlop={4}
                style={({ pressed }) => [styles.pasaje, styles.pruebaPasaje, { backgroundColor: colors.accentSoft }, pressed && styles.pressed]}
              >
                <ScrollIcon color={colors.text} size={14} />
                <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{p.pasaje}</Text>
              </Pressable>
            </View>
          </View>
        );
      })}
      <Pressable
        onPress={() => go(preguntarHref('¿Cómo puedo saber si una enseñanza o una experiencia viene de Dios?'))}
        accessibilityRole="link"
        style={({ pressed }) => [styles.leer, { marginTop: 10, alignSelf: 'flex-start' }, pressed && styles.pressed]}
      >
        <Text style={{ color: colors.accent, fontSize: 14, fontWeight: '700' }}>{tr('Preguntar con un caso propio')}</Text>
        <ChevronRightIcon color={colors.accent} size={15} />
      </Pressable>
    </View>
  );
}

const refDe = (pasaje: string, books: Book[]) => {
  const cita = books.length ? parseCita(pasaje, books) : null;
  return cita && !cita.problem && cita.verse !== undefined ? `${cita.book}.${cita.chapter}.${cita.verse}` : null;
};

function ClasicoCard({ c, colors, ancho }: { c: Clasico; colors: Colors; ancho: boolean }) {
  return (
    <Pressable
      onPress={() => go(obraHref(c.id))}
      accessibilityRole="link"
      accessibilityLabel={tr('Leer {titulo}, de {autor}', { titulo: c.titulo, autor: c.autor })}
      style={({ pressed }) => [
        styles.clasico,
        ancho && styles.cardAncho,
        { backgroundColor: colors.surface, borderColor: colors.border },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.clasicoHead}>
        <View style={[styles.año, { backgroundColor: colors.warmSoft }]}>
          <Text style={[styles.añoText, { color: colors.warm }]}>{c.año}</Text>
        </View>
        <Text style={[styles.autor, { color: colors.muted }]} numberOfLines={1}>
          {c.autor}
        </Text>
      </View>
      <Text style={[styles.clasicoTitulo, { color: colors.text, fontFamily: serif }]}>{c.titulo}</Text>
      <Text style={[styles.idea, { color: colors.muted }]}>{c.resumen}</Text>
      <View style={[styles.leer, { marginTop: 4 }]}>
        <Text style={{ color: colors.accent, fontSize: 14, fontWeight: '700' }}>{tr('Leer en español')}</Text>
        <ChevronRightIcon color={colors.accent} size={15} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 64, maxWidth: 680, width: '100%', alignSelf: 'center' },
  contentAncho: { maxWidth: 920, paddingHorizontal: 32 },
  overline: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 8 },
  title: { fontSize: 34, lineHeight: 40, marginTop: 4 },
  intro: { fontSize: 16, lineHeight: 24, marginTop: 10, maxWidth: 640 },
  lema: { borderLeftWidth: 3, paddingLeft: 14, paddingVertical: 4, marginTop: 18, maxWidth: 640 },
  lemaText: { fontSize: 18, lineHeight: 26, fontStyle: 'italic' },
  lemaHueco: { height: 52, borderRadius: 8, opacity: 0.5 },
  lemaRef: { fontSize: 13, fontWeight: '700', marginTop: 6 },
  grupo: { marginTop: 34 },
  grupoHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, marginBottom: 14 },
  numero: { fontSize: 30, lineHeight: 34, width: 24, textAlign: 'center' },
  grupoNombre: { fontSize: 23, lineHeight: 29 },
  grupoDetalle: { fontSize: 14, lineHeight: 20, marginTop: 2 },
  grid: { gap: 12 },
  gridAncho: { flexDirection: 'row', flexWrap: 'wrap' },
  card: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 18, gap: 8 },
  cardAncho: { width: '48.9%' },
  pregunta: { fontSize: 13, lineHeight: 18, fontWeight: '700' },
  nombre: { fontSize: 20, lineHeight: 26 },
  idea: { fontSize: 15, lineHeight: 22, flexGrow: 1 },
  acciones: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 4, flexWrap: 'wrap' },
  pasaje: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  leer: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  pressed: { opacity: 0.75 },
  seccion: { marginTop: 44 },
  seccionTitulo: { fontSize: 26, lineHeight: 32, marginTop: 4 },
  seccionIntro: { fontSize: 15, lineHeight: 22, marginTop: 6, marginBottom: 14, maxWidth: 640 },
  clasico: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 18, gap: 8 },
  clasicoHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  año: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  añoText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.4 },
  autor: { fontSize: 13, fontWeight: '600', flex: 1 },
  clasicoTitulo: { fontSize: 21, lineHeight: 27 },
  libros: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  libro: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 14 },
  lomo: { width: 6, height: 38, borderRadius: 3 },
  libroTitulo: { fontSize: 17, lineHeight: 22 },
  libroAutor: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  pruebas: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 20, marginTop: 14 },
  pruebasTitulo: { fontSize: 24, lineHeight: 30, marginTop: 4 },
  pruebasIntro: { fontSize: 15, lineHeight: 22, marginTop: 6, marginBottom: 6, maxWidth: 640 },
  prueba: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: 14 },
  pruebaNum: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  pruebaNumText: { fontSize: 14, fontWeight: '800' },
  pruebaPregunta: { fontSize: 18, lineHeight: 24 },
  pruebaDetalle: { fontSize: 15, lineHeight: 22 },
  pruebaPasaje: { alignSelf: 'flex-start', marginTop: 4 },
  pie: { fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 32 },
});
