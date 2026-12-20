import { router, useIsFocused } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import {
  Book,
  CrossRef,
  Place,
  Word,
  formatRef,
  getChapter,
  getCrossRefs,
  getTsk,
  getInterlinear,
  getPlaces,
  original,
  parseRef,
} from '@/lib/data';
import { TextoError } from '@/components/ds';
import Commentary from '@/components/Commentary';
import { CompareVerse } from '@/components/Comparar';
import GroupNotes from '@/components/comunidad/GroupNotes';
import DiccionarioVersiculo from '@/components/DiccionarioVersiculo';
import LexicoUBS from '@/components/LexicoUBS';
import { ChevronDownIcon, ChevronRightIcon, ChevronUpIcon, CloseIcon, PromiseIcon } from '@/components/icons';
import PlaceMap from '@/components/PlaceMap';
import { PromesasDelPasaje, abrirHilo } from '@/components/Promesas';
import SermonesCapitulo from '@/components/SermonesCapitulo';
import StudyPanel from '@/components/StudyPanel';
import { ConcordanceButton, PalabraButton, WhyButton } from '@/components/WordCard';
import { describeMorph } from '@/lib/morph';
import { fichaHref, getFichaDeLugar } from '@/lib/fichas';
import { Encontrado, ROLES, hilosEn, pasoEnRef } from '@/lib/promesas';
import { Colors, serif, useColors } from '@/lib/theme';
import { verseHref } from '@/lib/routes';
import { navigate } from '@/lib/transition';
import { citaDe } from '@/lib/seleccion';

import { t as tr } from '@/lib/i18n';
export type Tab = 'interlineal' | 'versiones' | 'referencias' | 'diccionario' | 'mapa' | 'comentario' | 'grupo';

type Props = {
  book: Book;
  books: Book[];
  chapter: number;
  verse: number;
  /** Varios versículos elegidos a la vez (el primero es `verse`). */
  verses?: number[];
  text: string;
  initialTab?: Tab;
  /** Con la pestaña Comentario: la obra con que se abre. */
  comentario?: string;
  onClose: () => void;
};

export default function VersePanel({ book, books, chapter, verse: primero, verses, text, initialTab, comentario, onClose }: Props) {
  const varios = verses && verses.length > 1 ? verses : null;
  // Con varios: las pestañas de un solo versículo (original, diccionario, comentario…) se ven de uno en uno.
  const [foco, setFoco] = useState(primero);
  const verse = foco;
  const colors = useColors();
  // Al ir a /entrar o /registro desde aquí, la ventana se oculta para no tapar esa pantalla y vuelve al regresar.
  const focused = useIsFocused();
  // En pantallas anchas la hoja flota como una tarjeta centrada, separada del borde inferior.
  const wide = useWindowDimensions().width >= 900;
  const [tab, setTab] = useState<Tab>(initialTab ?? (book.interlinear ? 'interlineal' : 'referencias'));
  const promesas = useMemo(() => hilosEn(book.id, chapter, verse), [book, chapter, verse]);

  const tabs: [Tab, string][] = [
    ['interlineal', tr('Interlineal')],
    ['versiones', tr('Versiones')],
    ['referencias', tr('Referencias')],
    ['diccionario', tr('Diccionario')],
    ['mapa', tr('Mapa')],
    ['comentario', tr('Comentario')],
    ['grupo', tr('Grupo')],
  ];

  return (
    <Modal transparent animationType="slide" visible={focused} onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={tr('Cerrar')} />
      {/* Este contenedor centra la hoja: con position absolute, alignSelf no la centraba en pantallas anchas. */}
      <View style={styles.sheetWrap} pointerEvents="box-none">
        <View style={[styles.sheet, wide && styles.sheetWide, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.handleRow}>
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
          </View>
          <View style={styles.head}>
            <Text style={[styles.ref, { color: colors.accent, flexShrink: 1 }]} numberOfLines={1}>
              {varios ? citaDe(book.name, chapter, varios) : `${book.name} ${chapter}:${verse}`}
            </Text>
            <Pressable
              onPress={onClose}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={tr('Cerrar panel')}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.close, { backgroundColor: hovered || pressed ? colors.border : 'transparent' }]}
            >
              <CloseIcon color={colors.muted} size={18} />
            </Pressable>
          </View>
          {/* En Versiones el versículo ya está en la primera tarjeta */}
          {tab !== 'versiones' && (
            <Text style={[styles.verseText, { color: colors.text }]} numberOfLines={3}>
              {text}
            </Text>
          )}
          {promesas.length > 0 && tab !== 'referencias' && (
            <Pressable
              onPress={() => {
                // Con varios hilos, la pestaña de referencias los muestra todos
                if (promesas.length > 1) return setTab('referencias');
                onClose();
                abrirHilo(promesas[0].hilo);
              }}
              accessibilityRole="link"
              style={({ pressed }) => [styles.promesaChip, { backgroundColor: colors.warmSoft }, pressed && { opacity: 0.7 }]}
            >
              <PromiseIcon color={colors.warm} size={16} />
              <Text style={{ color: colors.warm, fontWeight: '700', fontSize: 12.5, flexShrink: 1 }} numberOfLines={1}>
                {ROLES[promesas[0].paso.rol]}: {promesas[0].hilo.titulo}
                {promesas.length > 1 ? ` y ${promesas.length - 1} más` : ''}
              </Text>
              <ChevronRightIcon color={colors.warm} size={15} />
            </Pressable>
          )}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={[styles.tabs, { borderColor: colors.border }]}
            contentContainerStyle={{ flexGrow: 0 }}
          >
            {tabs.map(([key, label]) => (
              <Pressable
                key={key}
                onPress={() => setTab(key)}
                style={[styles.tab, tab === key && { borderBottomColor: colors.accent }]}
                accessibilityRole="tab"
                aria-selected={tab === key}
              >
                <Text style={{ color: tab === key ? colors.text : colors.muted, fontWeight: '600' }}>{label}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <ScrollView contentContainerStyle={styles.body}>
            {varios && tab !== 'versiones' && tab !== 'referencias' && (
              <View style={styles.focoRow} accessibilityRole="tablist">
                <Text style={[styles.focoLabel, { color: colors.muted }]}>{tr('Versículo')}</Text>
                {varios.map((n) => (
                  <Pressable
                    key={n}
                    onPress={() => setFoco(n)}
                    accessibilityRole="tab"
                    aria-selected={n === foco}
                    style={({ pressed }) => [
                      styles.focoChip,
                      { borderColor: n === foco ? colors.accent : colors.border, backgroundColor: n === foco ? colors.accentSoft : 'transparent' },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <Text style={{ color: n === foco ? colors.accent : colors.text, fontWeight: '700', fontSize: 13.5 }}>{n}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            {tab === 'interlineal' && <Interlinear book={book} chapter={chapter} verse={verse} colors={colors} />}
            {tab === 'versiones' && (
              <CompareVerse book={book} chapter={chapter} verse={varios ?? verse} colors={colors} onNavigate={onClose} />
            )}
            {tab === 'referencias' &&
              (varios ? (
                // Con varios, las referencias de cada uno, una tras otra con su número.
                <View style={{ gap: 18 }}>
                  {varios.map((n) => (
                    <View key={n}>
                      <Text style={[styles.grupoRefs, { color: colors.muted }]}>
                        {book.name.toUpperCase()} {chapter}:{n}
                      </Text>
                      <CrossRefs book={book} books={books} chapter={chapter} verse={n} colors={colors} onNavigate={onClose} />
                    </View>
                  ))}
                </View>
              ) : (
                <CrossRefs book={book} books={books} chapter={chapter} verse={verse} colors={colors} onNavigate={onClose} />
              ))}
            {tab === 'diccionario' && (
              <DiccionarioVersiculo book={book} books={books} chapter={chapter} verse={verse} colors={colors} onNavigate={onClose} />
            )}
            {tab === 'mapa' && <Places book={book} chapter={chapter} verse={verse} colors={colors} onNavigate={onClose} />}
            {tab === 'comentario' && (
              <>
                <Commentary book={book} books={books} chapter={chapter} verse={verse} colors={colors} onNavigate={onClose} fuenteInicial={comentario} />
                <View style={{ marginTop: 18 }}>
                  <SermonesCapitulo book={book} chapter={chapter} versiculo={verse} colors={colors} onNavigate={onClose} />
                </View>
              </>
            )}
            {tab === 'grupo' && <GroupNotes book={book} books={books} chapter={chapter} verse={verse} onNavigate={onClose} />}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function Interlinear({ book, chapter, verse, colors }: { book: Book; chapter: number; verse: number; colors: Colors }) {
  const [words, setWords] = useState<Word[] | null>(null);
  // Sin conexión y sin el capítulo descargado: se dice, en vez de dejar la rueda girando.
  const [fallo, setFallo] = useState<{ clave: string; texto: string } | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const [why, setWhy] = useState(false);

  const lang = original(book);

  useEffect(() => {
    getInterlinear(book.id, chapter).then(
      (c) => setWords(c[String(verse)] ?? []),
      (e: Error) => setFallo({ clave: `${book.id}.${chapter}`, texto: e.message }),
    );
  }, [book, chapter, verse]);

  if (fallo?.clave === `${book.id}.${chapter}`) return <TextoError>{fallo.texto}</TextoError>;
  if (!words) return <ActivityIndicator color={colors.accent} />;
  if (!words.length) return <Text style={{ color: colors.muted }}>No hay datos del {lang.name} para este versículo.</Text>;

  const w = active !== null ? words[active] : null;

  return (
    <View>
      {w ? (
        <View style={[styles.detail, { backgroundColor: colors.accentSoft }]}>
          <Text style={[styles.greek, lang.rtl && styles.hebrew, { color: colors.text }]}>{w[4]}</Text>
          <Text style={{ color: colors.text, marginTop: 4 }}>
            Significado: {w[5]} · Traducción aquí: {w[2] || w[3]}
          </Text>
          <Text style={{ color: colors.muted, marginTop: 4, fontSize: 13 }}>
            {describeMorph(w[7])} · Strong {w[6]}
          </Text>
          <LexicoUBS strong={w[6]} en={{ book: book.id, chapter, verse }} colors={colors} />
          <ConcordanceButton strong={w[6]} from={`${book.id}.${chapter}.${verse}`} />
          <PalabraButton strong={w[6]} />
          <WhyButton onPress={() => setWhy(true)} />
        </View>
      ) : (
        <Text style={[styles.hint, { color: colors.muted }]}>{tr('Toca una palabra para ver su lema, significado y gramática.')}</Text>
      )}
      <View style={[styles.words, lang.rtl && styles.rtl]}>
        {words.map(([greek, translit, es], i) => (
          <Pressable
            key={i}
            onPress={() => setActive(active === i ? null : i)}
            style={[styles.word, { borderColor: active === i ? colors.accent : colors.border }]}
          >
            <Text style={[styles.greek, lang.rtl && styles.hebrew, { color: colors.greek }]}>{greek}</Text>
            <Text style={[styles.translit, { color: colors.muted }]}>{translit}</Text>
            <Text style={[styles.gloss, { color: colors.accent }]}>{es || '—'}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={[styles.credit, { color: colors.muted }]}>
        {lang.credit}
      </Text>
      {why && w && active !== null && (
        <StudyPanel
          book={book}
          chapter={chapter}
          verse={verse}
          word={{ index: active, greek: w[0] }}
          onClose={() => setWhy(false)}
        />
      )}
    </View>
  );
}

function CrossRefs({
  book,
  books,
  chapter,
  verse,
  colors,
  onNavigate,
}: {
  book: Book;
  books: Book[];
  chapter: number;
  verse: number;
  colors: Colors;
  onNavigate: () => void;
}) {
  const [refs, setRefs] = useState<CrossRef[] | null>(null);
  const [falloRefs, setFalloRefs] = useState<string | null>(null);
  const [tsk, setTsk] = useState<string[]>([]);
  const [verTsk, setVerTsk] = useState(false);
  const promesas = useMemo(() => hilosEn(book.id, chapter, verse), [book, chapter, verse]);

  useEffect(() => {
    let vivo = true;
    Promise.all([getCrossRefs(book.id, chapter), getTsk(book.id, chapter).catch(() => ({}) as Record<string, string[]>)]).then(([c, t]) => {
      if (!vivo) return;
      const propias = c[String(verse)] ?? [];
      // Del Treasury, las que OpenBible no trae ya (ni empiezan en el mismo versículo).
      const ya = new Set(propias.map(([r]) => r.split('-')[0]));
      setRefs(propias);
      setTsk((t[String(verse)] ?? []).filter((r) => !ya.has(r.split('-')[0])));
      setVerTsk(false);
    }, (e: Error) => vivo && setFalloRefs(e.message));
    return () => {
      vivo = false;
    };
  }, [book, chapter, verse]);

  const arriba = promesas.length > 0 && (
    <View style={{ marginBottom: 12 }}>
      <PromesasDelPasaje encontrados={promesas} books={books} colors={colors} onNavigate={onNavigate} />
    </View>
  );
  if (!refs && falloRefs) return <TextoError>{falloRefs}</TextoError>;
  if (!refs) return <ActivityIndicator color={colors.accent} />;
  const tesoro = tsk.length > 0 && (
    <View style={[styles.tesoro, { borderColor: colors.border }]}>
      <Pressable onPress={() => setVerTsk(!verTsk)} accessibilityRole="button" style={styles.tesoroToggle} testID="tsk-toggle">
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14.5 }}>
            {refs.length ? `${tsk.length} ${tsk.length === 1 ? 'referencia más' : 'referencias más'}` : `${tsk.length} ${tsk.length === 1 ? 'referencia' : 'referencias'}`}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 12.5, marginTop: 1 }}>{tr('Del Treasury of Scripture Knowledge (siglo XIX)')}</Text>
        </View>
        {verTsk ? <ChevronUpIcon color={colors.accent} size={18} /> : <ChevronDownIcon color={colors.accent} size={18} />}
      </Pressable>
      {verTsk && (
        <View style={styles.tsk}>
          {tsk.map((r) => {
            const { start } = parseRef(r);
            return (
              <Pressable
                key={r}
                onPress={() => {
                  onNavigate();
                  navigate(() => router.push(verseHref(start.book, start.chapter, start.verse)), 'forward');
                }}
                accessibilityRole="link"
                style={({ pressed }) => [styles.tskChip, { backgroundColor: colors.accentSoft }, pressed && { opacity: 0.7 }]}
              >
                <Text style={{ color: colors.accent, fontWeight: '600', fontSize: 13 }}>{formatRef(r, books)}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
  if (!refs.length)
    return (
      <View>
        {arriba}
        {tesoro || <Text style={{ color: colors.muted }}>{tr('No hay referencias cruzadas para este versículo.')}</Text>}
      </View>
    );

  return (
    <View>
      {arriba}
      {refs.map(([ref]) => (
        <RefRow key={ref} refId={ref} books={books} colors={colors} onNavigate={onNavigate} promesa={pasoEnRef(promesas, ref)} />
      ))}
      {tesoro}
      <Text style={[styles.credit, { color: colors.muted }]}>
        Referencias: OpenBible.info (CC BY), ordenadas por relevancia{tsk.length ? ', y Treasury of Scripture Knowledge (dominio público)' : ''}
      </Text>
    </View>
  );
}

function RefRow({
  refId,
  books,
  colors,
  onNavigate,
  promesa,
}: {
  refId: string;
  books: Book[];
  colors: Colors;
  onNavigate: () => void;
  /** La referencia es el otro extremo de un hilo de promesa que pasa por este versículo. */
  promesa?: Encontrado;
}) {
  const { start, end } = parseRef(refId);
  const [preview, setPreview] = useState('');

  useEffect(() => {
    getChapter(start.book, start.chapter).then((vs) => {
      const t = vs.find(([n]) => n === start.verse)?.[1] ?? '';
      const more = end.verse !== start.verse || end.chapter !== start.chapter;
      setPreview(more ? `${t} …` : t);
    }, () => setPreview(''));
  }, [refId]);

  return (
    <Pressable
      onPress={() => {
        onNavigate();
        navigate(() => router.push(verseHref(start.book, start.chapter, start.verse)), 'forward');
      }}
      style={[styles.refRow, { borderColor: colors.border }]}
    >
      {promesa ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text style={{ color: colors.accent, fontWeight: '600' }}>{formatRef(refId, books)}</Text>
          <View style={[styles.promesaBadge, { backgroundColor: colors.warmSoft }]}>
            <Text style={{ color: colors.warm, fontSize: 10.5, fontWeight: '700' }}>{ROLES[promesa.paso.rol].toUpperCase()}</Text>
          </View>
        </View>
      ) : (
        <Text style={{ color: colors.accent, fontWeight: '600' }}>{formatRef(refId, books)}</Text>
      )}
      <Text style={{ color: colors.text, marginTop: 2, fontFamily: serif }} numberOfLines={2}>
        {preview}
      </Text>
    </Pressable>
  );
}

function Places({
  book,
  chapter,
  verse,
  colors,
  onNavigate,
}: {
  book: Book;
  chapter: number;
  verse: number;
  colors: Colors;
  onNavigate: () => void;
}) {
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [fallo, setFallo] = useState<{ clave: string; texto: string } | null>(null);
  const [fichas, setFichas] = useState<Record<string, string>>({});

  useEffect(() => {
    getPlaces(book.id, chapter).then(setPlaces, (e: Error) => setFallo({ clave: `${book.id}.${chapter}`, texto: e.message }));
    getFichaDeLugar().then(setFichas, () => {});
  }, [book, chapter]);

  if (fallo?.clave === `${book.id}.${chapter}`) return <TextoError>{fallo.texto}</TextoError>;
  if (!places) return <ActivityIndicator color={colors.accent} />;
  if (!places.length) return <Text style={{ color: colors.muted }}>{tr('Este capítulo no nombra lugares que se puedan ubicar.')}</Text>;
  const here = places.filter((p) => p.verses.includes(verse));

  return (
    <View>
      <Text style={[styles.hint, { color: colors.muted }]}>
        {here.length
          ? `En este versículo: ${here.map((p) => p.name).join(', ')}. En gris, los demás lugares del capítulo.`
          : tr('Este versículo no nombra lugares; estos son los del capítulo.')}
      </Text>
      <PlaceMap
        places={places}
        verse={verse}
        colors={colors}
        onVerse={(v) => {
          onNavigate();
          navigate(() => router.push(verseHref(book.id, chapter, v)), 'forward');
        }}
        canOpen={(id) => !!fichas[id]}
        onOpen={(id) => {
          const p = places.find((x) => x.id === id);
          if (!fichas[id] || !p) return;
          onNavigate();
          navigate(() => router.push(fichaHref({ id: fichas[id], nombre: p.name }) as never), 'forward');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheetWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, top: 0, alignItems: 'center', justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '80%',
    minHeight: '55%',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
  },
  sheetWide: {
    marginBottom: 24,
    maxHeight: '84%',
    borderRadius: 20,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 10 },
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  close: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginRight: -6 },
  handleRow: { alignItems: 'center', paddingVertical: 8 },
  handle: { width: 40, height: 4, borderRadius: 2 },
  ref: { fontSize: 15, fontWeight: '700' },
  verseText: { fontFamily: serif, fontSize: 16, lineHeight: 24, marginTop: 4 },
  tabs: { flexGrow: 0, flexShrink: 0, borderBottomWidth: StyleSheet.hairlineWidth, marginTop: 12 },
  tab: { paddingVertical: 10, marginRight: 18, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  body: { paddingVertical: 16, paddingBottom: 40 },
  words: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  word: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, alignItems: 'center', minWidth: 64 },
  greek: { fontSize: 20, fontFamily: serif },
  hebrew: { fontSize: 24, writingDirection: 'rtl' },
  rtl: { flexDirection: 'row-reverse' },
  translit: { fontSize: 12, fontStyle: 'italic', marginTop: 2 },
  gloss: { fontSize: 14, fontWeight: '600', marginTop: 2 },
  detail: { borderRadius: 8, padding: 12, marginBottom: 12 },
  hint: { fontSize: 13, marginBottom: 12 },
  credit: { fontSize: 11, marginTop: 16 },
  tesoro: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 6, paddingTop: 4 },
  tesoroToggle: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  tsk: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingBottom: 4 },
  tskChip: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6 },
  refRow: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  focoRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 14 },
  focoLabel: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', marginRight: 4 },
  focoChip: { minWidth: 36, height: 32, borderRadius: 16, borderWidth: 1, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  grupoRefs: { fontSize: 12, fontWeight: '700', letterSpacing: 0.8, marginBottom: 2 },
  promesaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 10,
  },
  promesaBadge: { borderRadius: 7, paddingHorizontal: 6, paddingVertical: 2 },
});
