// /estudio/meson: el estudio corto que llega por mensaje al comentar la palabra clave de un reel de Zarza. Se abre casi
// siempre en el navegador de Instagram o Facebook, sin la app: por eso termina con «Descarga Zarza gratis» en la web.
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import Appear from '@/components/Appear';
import { text } from '@/components/comunidad/ui';
import { ArrowRightIcon, BooksIcon, CommentaryIcon, ConcordanceIcon, LecternIcon, PhoneDownloadIcon, PlansIcon, SearchIcon } from '@/components/icons';
import NoEncontrada from '@/components/NoEncontrada';
import { Book, formatRef, getBooks, getChapter, parseRef } from '@/lib/data';
import { AccionZarza, BloqueEstudio, claveEstudio, EstudioReel, FuenteEstudio, getEstudioReel, planEstudioId } from '@/lib/estudiosReel';
import { ENLACE_PLAY, intentPlay } from '@/lib/resena';
import { verseHref } from '@/lib/routes';
import { PREDICADORES, autorDe } from '@/lib/sermones';
import { Colors, isDark, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t as tr } from '@/lib/i18n';
const EN_LA_WEB = Platform.OS === 'web';

function descargar() {
  if (typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)) window.location.href = intentPlay();
  else window.open(ENLACE_PLAY, '_blank');
}

/** El texto RV1909 de una referencia ('luk.2.7' o 'luk.2.7-luk.2.8'), cargado al abrir. */
function useVersiculo(ref: string) {
  const [texto, setTexto] = useState<string | null>(null);
  useEffect(() => {
    const { start, end } = parseRef(ref);
    const hasta = end.chapter === start.chapter ? end.verse : 999;
    getChapter(start.book, start.chapter).then(
      (vs) => setTexto(vs.filter(([n]) => n >= start.verse && n <= hasta).map(([, t]) => t).join(' ') || null),
      () => setTexto(null),
    );
  }, [ref]);
  return texto;
}

function Versiculo({ refe, books, colors }: { refe: string; books: Book[]; colors: Colors }) {
  const texto = useVersiculo(refe);
  const { start } = parseRef(refe);
  return (
    <Pressable
      onPress={() => navigate(() => router.push(verseHref(start.book, start.chapter, start.verse)), 'forward')}
      accessibilityRole="link"
      accessibilityLabel={tr('Leer {formatRef} en contexto', { formatRef: formatRef(refe, books) })}
      style={({ pressed }) => [styles.verse, { borderLeftColor: colors.warm }, pressed && { opacity: 0.7 }]}
    >
      {texto ? <Text style={[styles.verseText, { color: colors.text }]}>«{texto.trim()}»</Text> : null}
      <View style={styles.verseRef}>
        <Text style={[text.small, { color: colors.warm, fontWeight: '700' }]}>{formatRef(refe, books)}</Text>
        <Text style={[text.small, { color: colors.muted }]}>{tr('· RV1909 · leer en contexto')}</Text>
        <ArrowRightIcon color={colors.muted} size={13} />
      </View>
    </Pressable>
  );
}

function Bloque({ b, books, colors }: { b: BloqueEstudio; books: Book[]; colors: Colors }) {
  const tarjeta = [styles.card, { backgroundColor: colors.surface, borderColor: colors.border }];
  const kicker = <Text style={[styles.kicker, { color: colors.warm }]}>{b.kicker}</Text>;
  const refs = (rs?: string[]) => rs?.map((r) => <Versiculo key={r} refe={r} books={books} colors={colors} />);
  switch (b.tipo) {
    case 'palabra':
      return (
        <View style={tarjeta}>
          {kicker}
          <View style={[styles.word, { backgroundColor: colors.warmSoft }]}>
            <Text style={[styles.wordGreek, { color: colors.greek }]}>{b.palabra}</Text>
            <Text style={[text.body, { color: colors.text, fontStyle: 'italic' }]}>{b.translit}</Text>
            <Text style={[text.small, { color: colors.muted }]}>{b.strong}</Text>
          </View>
          <Text style={[styles.heading, { color: colors.text }]}>{b.significa}</Text>
          <Text style={[text.body, { color: colors.text }]}>{b.cuerpo}</Text>
          {refs(b.refs)}
        </View>
      );
    case 'posturas':
      return (
        <View style={tarjeta}>
          {kicker}
          {b.posturas.map((p, i) => (
            <View key={p.titulo} style={[styles.postura, i > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
              <View style={styles.posturaHead}>
                <View style={[styles.num, { backgroundColor: colors.accentSoft }]}>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{i + 1}</Text>
                </View>
                <Text style={[styles.heading, { color: colors.text, flex: 1 }]}>{p.titulo}</Text>
              </View>
              <Text style={[text.body, { color: colors.text }]}>{p.cuerpo}</Text>
              {refs(p.refs)}
            </View>
          ))}
        </View>
      );
    case 'preguntas':
      return (
        <View style={tarjeta}>
          {kicker}
          {b.items.map((q) => (
            <View key={q} style={styles.point}>
              <Text style={[styles.qMark, { color: colors.warm }]}>?</Text>
              <Text style={[text.body, { color: colors.text, flex: 1 }]}>{q}</Text>
            </View>
          ))}
        </View>
      );
    default:
      return (
        <View style={tarjeta}>
          {kicker}
          <Text style={[styles.heading, { color: colors.text }]}>{b.titulo}</Text>
          <Text style={[text.body, { color: colors.text }]}>{b.cuerpo}</Text>
          {refs(b.refs)}
        </View>
      );
  }
}

function Fuentes({ fuentes, abrir, colors }: { fuentes: FuenteEstudio[]; abrir: (a: AccionZarza) => void; colors: Colors }) {
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 4 }]} testID="estudio-fuentes">
      <Text style={[styles.kicker, { color: colors.warm, marginBottom: 6 }]}>{tr('Fuentes')}</Text>
      {fuentes.map((f, i) => {
        const Icono = f.ruta?.startsWith('/sermones') ? LecternIcon : f.ruta?.startsWith('/concordancia') ? ConcordanceIcon : f.ruta?.startsWith('/preguntar') ? SearchIcon : f.ref ? CommentaryIcon : BooksIcon;
        const abre = f.ruta || f.ref ? () => abrir({ etiqueta: f.titulo, ruta: f.ruta, ref: f.ref }) : undefined;
        return (
          <Pressable
            key={f.titulo}
            onPress={abre}
            disabled={!abre}
            accessibilityRole={abre ? 'link' : 'text'}
            style={({ pressed }) => [
              styles.fuente,
              i > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
              pressed && { opacity: 0.7 },
            ]}
          >
            <Icono color={colors.muted} size={18} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[text.body, { color: colors.text, fontWeight: '600' }]}>{f.titulo}</Text>
              <Text style={[text.small, { color: colors.muted, lineHeight: 18 }]}>{f.detalle}</Text>
            </View>
            {abre ? <ArrowRightIcon color={colors.muted} size={15} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** El plan corto del estudio: lo que se promete en el mensaje («te mando un plan de 3 días»). Va arriba, antes del estudio. */
function PlanCorto({ plan, slug, books, colors }: { plan: NonNullable<EstudioReel['plan']>; slug: string; books: Book[]; colors: Colors }) {
  const nombre = (cap: string) => {
    const [libro, c] = cap.split('.');
    return `${books.find((b) => b.id === libro)?.name ?? libro} ${c}`;
  };
  return (
    <View
      style={[
        styles.card,
        styles.zarza,
        { backgroundColor: colors.surface, borderColor: colors.warm },
        !isDark(colors) && { boxShadow: '0 1px 2px rgba(60, 40, 20, 0.05), 0 6px 20px rgba(60, 40, 20, 0.06)' },
      ]}
      testID="estudio-plan"
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <PlansIcon color={colors.warm} size={18} />
        <Text style={[styles.kicker, { color: colors.warm }]}>Plan de {plan.dias.length} días</Text>
      </View>
      <Text style={[text.body, { color: colors.text }]}>{plan.descripcion}</Text>
      <View>
        {plan.dias.map((d, i) => (
          <View key={i} style={[styles.planDia, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
            <Text style={[styles.planN, { color: colors.accent }]}>{i + 1}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontFamily: serif, fontSize: 16 }}>{d.titulo}</Text>
              <Text style={{ color: colors.muted, fontSize: 13, marginTop: 1 }}>
                {nombre(d.cap)}
                {d.sermon ? ` · con ${PREDICADORES[autorDe(d.sermon)]?.corto ?? 'un sermón clásico'}` : ''}
              </Text>
            </View>
          </View>
        ))}
      </View>
      <Pressable
        onPress={() => navigate(() => router.push(`/planes/${planEstudioId(slug)}` as never), 'forward')}
        accessibilityRole="link"
        testID="estudio-plan-empezar"
        style={({ pressed }) => [styles.button, { backgroundColor: colors.accent }, pressed && { opacity: 0.85 }]}
      >
        <Text style={{ color: colors.background, fontWeight: '700', fontSize: 15 }}>{tr('Empezar el plan')}</Text>
        <ArrowRightIcon color={colors.background} size={17} />
      </Pressable>
      <Text style={[text.small, { color: colors.muted, textAlign: 'center' }]}>{tr('Un capítulo al día con una pregunta para pensar. Gratis.')}</Text>
    </View>
  );
}

export default function EstudioReelScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const estudio = useMemo(() => getEstudioReel(String(slug ?? '')), [slug]);
  const colors = useColors();
  const [books, setBooks] = useState<Book[]>([]);
  useEffect(() => {
    getBooks().then(setBooks, () => {});
  }, []);

  if (!estudio) return <NoEncontrada />;

  const abrir = (a: AccionZarza) => {
    if (a.ref) {
      const { start } = parseRef(a.ref);
      navigate(() => router.push(verseHref(start.book, start.chapter, start.verse)), 'forward');
    } else if (a.ruta) navigate(() => router.push(a.ruta as never), 'forward');
  };

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content} testID="estudio-reel">
      <Stack.Screen options={{ title: tr('Estudio') }} />
      <Appear>
        <View style={styles.hero}>
          <Text style={[styles.kicker, { color: colors.warm }]}>{estudio.serie} · Estudio</Text>
          <Text style={[styles.title, { color: colors.text }]}>{estudio.titulo}</Text>
          <Text style={[text.body, { color: colors.muted, fontSize: 16, lineHeight: 24 }]}>{estudio.intro}</Text>
        </View>
      </Appear>

      {estudio.plan && (
        <Appear delay={40}>
          <PlanCorto plan={estudio.plan} slug={claveEstudio(String(slug))} books={books} colors={colors} />
        </Appear>
      )}

      {estudio.bloques.map((b, i) => (
        <Appear key={i} delay={60 + i * 50}>
          <Bloque b={b} books={books} colors={colors} />
        </Appear>
      ))}

      <Appear delay={60 + estudio.bloques.length * 50}>
        <Fuentes fuentes={estudio.fuentes} abrir={abrir} colors={colors} />
      </Appear>

      <Appear delay={110 + estudio.bloques.length * 50}>
        <View
          style={[
            styles.card,
            styles.zarza,
            { backgroundColor: colors.surface, borderColor: colors.warm },
            !isDark(colors) && { boxShadow: '0 1px 2px rgba(60, 40, 20, 0.05), 0 6px 20px rgba(60, 40, 20, 0.06)' },
          ]}
        >
          <Text style={[styles.kicker, { color: colors.warm }]}>{tr('Estúdialo tú mismo')}</Text>
          <Text style={[text.body, { color: colors.text }]}>{estudio.zarza.texto}</Text>
          {EN_LA_WEB && (
            <Pressable
              onPress={descargar}
              accessibilityRole="link"
              testID="estudio-descargar"
              style={({ pressed }) => [styles.button, { backgroundColor: colors.accent }, pressed && { opacity: 0.85 }]}
            >
              <PhoneDownloadIcon color={colors.background} size={18} />
              <Text style={{ color: colors.background, fontWeight: '700', fontSize: 15 }}>{tr('Descarga Zarza gratis')}</Text>
            </Pressable>
          )}
          {estudio.zarza.acciones.map((a) => (
            <Pressable
              key={a.etiqueta}
              onPress={() => abrir(a)}
              accessibilityRole="link"
              style={({ pressed }) => [styles.button, { borderColor: colors.accent, borderWidth: 1 }, pressed && { opacity: 0.8 }]}
            >
              {a.ruta?.startsWith('/concordancia') ? (
                <ConcordanceIcon color={colors.accent} size={17} />
              ) : a.ruta?.startsWith('/preguntar') ? (
                <SearchIcon color={colors.accent} size={17} />
              ) : null}
              <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 15, flexShrink: 1 }}>{a.etiqueta}</Text>
            </Pressable>
          ))}
          {EN_LA_WEB && (
            <Text style={[text.small, { color: colors.muted, textAlign: 'center' }]}>
              {tr('Gratis, sin anuncios. También funciona aquí en la web.')}
            </Text>
          )}
        </View>
      </Appear>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 64, gap: 14, maxWidth: 620, width: '100%', alignSelf: 'center' },
  hero: { gap: 10, paddingTop: 8, paddingBottom: 4 },
  kicker: { fontSize: 12, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  title: { fontFamily: serif, fontSize: 30, lineHeight: 36, fontWeight: '700' },
  card: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 18, gap: 12 },
  heading: { fontFamily: serif, fontSize: 19, lineHeight: 25, fontWeight: '700' },
  word: { borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16, alignItems: 'center', gap: 2 },
  wordGreek: { fontFamily: serif, fontSize: 30 },
  verse: { borderLeftWidth: 3, paddingLeft: 12, paddingVertical: 2, gap: 6 },
  verseText: { fontFamily: serif, fontSize: 16, lineHeight: 24, fontStyle: 'italic' },
  verseRef: { flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' },
  postura: { gap: 10, paddingTop: 12 },
  posturaHead: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  num: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  point: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  qMark: { fontFamily: serif, fontSize: 20, fontWeight: '700', width: 14, lineHeight: 22 },
  zarza: { borderWidth: 1.5, gap: 12 },
  fuente: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 10 },
  planDia: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 9 },
  planN: { fontFamily: serif, fontSize: 22, width: 22, textAlign: 'center' },
  button: { borderRadius: 24, paddingVertical: 13, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
});
