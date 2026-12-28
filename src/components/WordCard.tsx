import { router, useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { IconText } from '@/components/comunidad/ui';
import { ChevronRightIcon, ConcordanceIcon, SparkIcon, WordJourneyIcon } from '@/components/icons';
import LexicoUBS from '@/components/LexicoUBS';
import Pronunciacion from '@/components/Pronunciacion';
import StudyPanel from '@/components/StudyPanel';
import { type Summary, concordanceHref, normalizeStrong, summarize } from '@/lib/concordancia';
import { Book, Word, getBooks, getConcordance } from '@/lib/data';
import { describeMorph } from '@/lib/morph';
import { palabraDeStrong, palabraHref } from '@/lib/palabras';
import { huellaPalabra } from '@/lib/sellos';
import { serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
const HEBREW = /[\u0590-\u05FF]/;

type Props = {
  word: Word;
  reference: string;
  /** Pasaje y posición de la palabra, para «¿Por qué esta palabra?». */
  study?: { book: Book; chapter: number; verse: number; index: number };
  onClose: () => void;
};

export default function WordCard({ word, reference, study, onClose }: Props) {
  const colors = useColors();
  // Al ir a /entrar o /registro desde aquí, la ventana se oculta para no tapar esa pantalla y vuelve al regresar.
  const focused = useIsFocused();
  const [why, setWhy] = useState(false);
  const [greek, translit, es, en, lemma, meaning, strong, morph] = word;
  useEffect(() => {
    huellaPalabra(strong);
  }, [strong]);

  return (
    <Modal transparent animationType="fade" visible={focused} onRequestClose={onClose}>
      {/* El fondo va aparte y no envuelve la ficha: un Pressable alrededor del ScrollView le roba el gesto
          en Android y la ficha no se desplazaba. */}
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('Cerrar')} />
      <View style={styles.center} pointerEvents="box-none">
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.inner}
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled
          >
          <Text style={[styles.ref, { color: colors.muted }]}>{reference}</Text>
          <Text style={[styles.greek, { color: colors.greek, writingDirection: HEBREW.test(greek) ? 'rtl' : 'ltr' }]}>{greek}</Text>
          <Text style={[styles.translit, { color: colors.muted }]}>{translit}</Text>
          <Text style={[styles.gloss, { color: colors.accent }]}>«{es || en}»</Text>
          {study && <Pronunciacion book={study.book.id} chapter={study.chapter} verse={study.verse} index={study.index} />}

          <View style={[styles.rule, { backgroundColor: colors.border }]} />

          <Row label={t('Forma de diccionario')} colors={colors}>
            <Text style={{ fontFamily: serif, fontSize: 18, color: colors.text }}>{lemma}</Text>
          </Row>
          <Row label={t('Significado')} colors={colors}>
            <Text style={{ color: colors.text }}>{meaning}</Text>
          </Row>
          <UsosPalabra strong={strong} />
          <Row label={t('Gramática')} colors={colors}>
            <Text style={{ color: colors.text }}>{describeMorph(morph)}</Text>
          </Row>
          <Text style={[styles.codes, { color: colors.muted }]}>
            Strong {strong} · {morph}
          </Text>
          <LexicoUBS
            strong={strong}
            en={study && { book: study.book.id, chapter: study.chapter, verse: study.verse }}
            colors={colors}
            onNavigate={onClose}
          />
          <ConcordanceButton strong={strong} from={study && `${study.book.id}.${study.chapter}.${study.verse}`} />
          <PalabraButton strong={strong} />
          {study && <WhyButton onPress={() => setWhy(true)} />}
          </ScrollView>
        </View>
      </View>
      {why && study && (
        <StudyPanel
          book={study.book}
          chapter={study.chapter}
          verse={study.verse}
          word={{ index: study.index, greek }}
          onClose={() => setWhy(false)}
        />
      )}
    </Modal>
  );
}

/**
 * Cómo se usa la palabra en toda la Biblia: cuántas veces sale y las maneras en que más se traduce, de la
 * concordancia (las glosas españolas de STEPBible, agrupadas).
 */
export function UsosPalabra({ strong }: { strong: string }) {
  const colors = useColors();
  const key = normalizeStrong(strong);
  const [resumen, setResumen] = useState<{ key: string; s: Summary } | null>(null);
  useEffect(() => {
    if (!key) return;
    let vivo = true;
    Promise.all([getConcordance(key), getBooks()])
      .then(([c, books]) => vivo && c && c.uses.length > 0 && setResumen({ key, s: summarize(c.uses, books) }))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [key]);
  const s = resumen?.key === key ? resumen.s : null;
  if (!s) return null;
  const libros = s.books.length;
  return (
    <Row label={t('Cómo se usa')} colors={colors}>
      <Text style={{ color: colors.text }}>
        {`Sale ${s.total.toLocaleString('es')} ${s.total === 1 ? 'vez' : 'veces'}`}
        {libros > 1 ? ` en ${libros} libros` : ''}
        {s.ot && s.nt ? ` (${s.ot} en el AT, ${s.nt} en el NT)` : ''}. Se traduce:
      </Text>
      <View style={styles.usos}>
        {s.glosses.slice(0, 6).map((g) => (
          <View key={g.key} style={[styles.uso, { backgroundColor: colors.accentSoft }]}>
            <Text style={{ color: colors.text, fontSize: 13.5 }}>
              {g.key}
              <Text style={{ color: colors.muted, fontSize: 12 }}>{` ${g.count}`}</Text>
            </Text>
          </View>
        ))}
      </View>
    </Row>
  );
}

/** «Todas las veces en la Biblia»: abre la concordancia de la palabra; el número llega cuando carga. */
export function ConcordanceButton({ strong, from, onOpen }: { strong: string; from?: string; onOpen?: () => void }) {
  const colors = useColors();
  const key = normalizeStrong(strong);
  const [loaded, setLoaded] = useState<{ key: string; count: number } | null>(null);
  const count = loaded && loaded.key === key ? loaded.count : null;
  useEffect(() => {
    if (key) getConcordance(key).then((c) => setLoaded({ key, count: c?.uses.length ?? 0 })).catch(() => {});
  }, [key]);
  if (!key || count === 0) return null;
  return (
    <Pressable
      onPress={() => {
        onOpen?.();
        navigate(() => router.push(concordanceHref(key, from) as never), 'forward');
      }}
      accessibilityRole="link"
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.concordance,
        { backgroundColor: hovered || pressed ? colors.border : colors.accentSoft },
      ]}
    >
      <ConcordanceIcon color={colors.text} size={20} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14.5 }}>{t('Todas las veces en la Biblia')}</Text>
        <Text style={{ color: colors.muted, fontSize: 12.5, marginTop: 1 }}>
          {count === null ? 'Concordancia' : `${count.toLocaleString('es')} ${count === 1 ? 'vez' : 'veces'} · concordancia`}
        </Text>
      </View>
      <ChevronRightIcon color={colors.muted} size={18} strokeWidth={2} />
    </Pressable>
  );
}

/** «La historia de esta palabra»: solo para las palabras del catálogo (jésed, ágape…). */
export function PalabraButton({ strong, onOpen }: { strong: string; onOpen?: () => void }) {
  const colors = useColors();
  const palabra = palabraDeStrong(normalizeStrong(strong));
  if (!palabra) return null;
  return (
    <Pressable
      onPress={() => {
        onOpen?.();
        navigate(() => router.push(palabraHref(palabra.id) as never), 'forward');
      }}
      accessibilityRole="link"
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.concordance,
        styles.palabra,
        { backgroundColor: hovered || pressed ? colors.warmSoft : colors.surface, borderColor: colors.warm },
      ]}
    >
      <WordJourneyIcon color={colors.warm} size={20} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14.5 }}>{t('La historia de esta palabra')}</Text>
        <Text style={{ color: colors.muted, fontSize: 12.5, marginTop: 1 }}>{t('{nombre} por toda la Biblia, con pódcast', { nombre: palabra.nombre })}</Text>
      </View>
      <ChevronRightIcon color={colors.muted} size={18} strokeWidth={2} />
    </Pressable>
  );
}

/** Botón «¿Por qué esta palabra?»: abre la explicación con IA de la palabra en su versículo. */
export function WhyButton({ onPress }: { onPress: () => void }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.why, { borderColor: colors.accent }, pressed && { opacity: 0.6 }]}
      accessibilityRole="button"
    >
      <IconText icon={SparkIcon} color={colors.accent} size={16}>
        <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 14 }}>{t('¿Por qué esta palabra?')}</Text>
      </IconText>
    </Pressable>
  );
}

function Row({ label, colors, children }: { label: string; colors: ReturnType<typeof useColors>; children: React.ReactNode }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.label, { color: colors.muted }]}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.3)' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 380, maxHeight: '88%', borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  // flexShrink: en React Native vale 0 por defecto, y sin él el ScrollView crecía a todo su contenido y la
  // tarjeta (con overflow hidden) lo cortaba sin dejarlo desplazar.
  scroll: { flexGrow: 0, flexShrink: 1 },
  inner: { padding: 22, alignItems: 'center' },
  ref: { fontSize: 12, fontWeight: '600', letterSpacing: 0.5, textTransform: 'uppercase' },
  greek: { fontFamily: serif, fontSize: 40, marginTop: 8 },
  translit: { fontStyle: 'italic', fontSize: 15, marginTop: 2 },
  gloss: { fontSize: 18, fontWeight: '600', marginTop: 6 },
  rule: { height: StyleSheet.hairlineWidth, alignSelf: 'stretch', marginVertical: 16 },
  row: { alignSelf: 'stretch', marginBottom: 12 },
  label: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 2 },
  usos: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  uso: { borderRadius: 10, paddingHorizontal: 9, paddingVertical: 4 },
  codes: { fontSize: 12, alignSelf: 'stretch' },
  concordance: { flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'stretch', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, marginTop: 14 },
  palabra: { marginTop: 8, borderWidth: 1 },
  why: { borderWidth: 1.5, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 9, marginTop: 16, alignSelf: 'center' },
});
