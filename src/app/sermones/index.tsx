// /sermones: la biblioteca de sermones clásicos de dominio público (src/lib/sermones.ts). Se puede filtrar por
// predicador (?autor=spurgeon), por libro y capítulo (?libro=jhn&cap=3) o buscar por título o pasaje.
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';

import Appear from '@/components/Appear';
import SermonFila from '@/components/SermonFila';
import { ChevronRightIcon, CloseIcon, LecternIcon, SearchIcon } from '@/components/icons';
import { type Book, getBooks } from '@/lib/data';
import {
  ORDEN_PREDICADORES,
  PREDICADORES,
  type SermonInfo,
  getIndice,
  miles,
  predicaSobre,
  tituloDe,
  useMarcas,
  useTitulosEs,
} from '@/lib/sermones';
import { Colors, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t as tr } from '@/lib/i18n';
/** Para empezar: los sermones más conocidos de cada predicador. */
const PARA_EMPEZAR = [
  'spurgeon-1',
  'edwards-sinners-in-the-hands-of-an-angry-god',
  'wesley-1',
  'whitefield-2',
  'spurgeon-60',
  'wesley-45',
  'spurgeon-227',
  'spurgeon-176',
  'mcheyne-1',
  'moody-the-penitent-thief',
  'ryle-holiness',
  'maclaren-the-prodigal-and-his-father',
  'latimer-sermon-of-the-plough',
  'luther-the-parable-of-the-sower',
  'owen-the-divine-power-of-the-gospel',
];
const POR_PAGINA = 40;

const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Los predicadores: en el teléfono, un carril que se desliza; en pantallas anchas, una cuadrícula de tres columnas. */
function Carril({ ancho, children }: { ancho: boolean; children: ReactNode }) {
  if (ancho) return <View style={[styles.predicadores, styles.predicadoresAncho]}>{children}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.carrilScroll} contentContainerStyle={styles.carril}>
      {children}
    </ScrollView>
  );
}

export default function SermonesScreen() {
  const colors = useColors();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ autor?: string; libro?: string; cap?: string }>();
  const [todos, setTodos] = useState<SermonInfo[] | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [autor, setAutor] = useState<string | null>(params.autor && PREDICADORES[params.autor] ? params.autor : null);
  const [libro, setLibro] = useState<string | null>(params.libro ?? null);
  const [cap, setCap] = useState<number | null>(params.cap ? Number(params.cap) : null);
  const [mostrar, setMostrar] = useState(POR_PAGINA);
  const marcas = useMarcas();
  const ancho = width >= 760;

  useEffect(() => {
    getIndice().then(setTodos).catch((e) => setError(e.message));
    getBooks().then(setBooks).catch(() => {});
  }, []);
  useEffect(() => setMostrar(POR_PAGINA), [q, autor, libro, cap]);

  const nombre = (id: string) => books.find((b) => b.id === id)?.name ?? id;

  // Lo que se busca: «Juan 3» o «juan 3:16» filtra por pasaje; lo demás busca en los títulos.
  const lista = useMemo(() => {
    if (!todos) return [];
    let l = todos;
    if (autor) l = l.filter((s) => s.autor === autor);
    if (libro) l = l.filter((s) => (cap ? predicaSobre(s, libro, cap) : s.libro === libro));
    const t = sinTildes(q.trim());
    if (t) {
      const m = t.match(/^(.+?)\s+(\d+)(?::(\d+))?$/);
      const b = m && books.find((x) => sinTildes(x.name) === m[1] || sinTildes(x.name).startsWith(m[1]));
      if (b && m) l = l.filter((s) => predicaSobre(s, b.id, Number(m[2]), m[3] ? Number(m[3]) : undefined));
      else {
        const b2 = books.find((x) => sinTildes(x.name) === t);
        l = b2 ? l.filter((s) => s.libro === b2.id) : l.filter((s) => sinTildes(`${s.titulo} ${tituloDe(s)}`).includes(t));
      }
    }
    // Por predicador, en el orden en que los predicó; si no, en el orden de la Biblia.
    if (autor && !libro && !t) l = [...l].sort((a, b) => a.n - b.n || a.titulo.localeCompare(b.titulo));
    return l;
  }, [todos, autor, libro, cap, q, books]);

  const filtrando = !!(autor || libro || q.trim());
  const visibles = filtrando ? lista.slice(0, mostrar) : [];
  const destacados = useMemo(
    () => (todos ? PARA_EMPEZAR.map((id) => todos.find((s) => s.id === id)).filter((s): s is SermonInfo => !!s) : []),
    [todos],
  );
  // El último sermón abierto que no se terminó
  const siguiendo = useMemo(() => {
    if (!todos) return null;
    const [id] = Object.entries(marcas)
      .filter(([, m]) => !m.leido && (m.parte ?? 0) > 0)
      .sort((a, b) => b[1].visto - a[1].visto)[0] ?? [];
    return id ? (todos.find((s) => s.id === id) ?? null) : null;
  }, [todos, marcas]);
  const guardados = useMemo(
    () =>
      todos
        ? Object.entries(marcas)
            .filter(([, m]) => m.guardado)
            .sort((a, b) => (b[1].guardado ?? 0) - (a[1].guardado ?? 0))
            .map(([id]) => todos.find((s) => s.id === id))
            .filter((s): s is SermonInfo => !!s)
        : [],
    [todos, marcas],
  );
  useTitulosEs([...visibles, ...destacados, ...guardados, ...(siguiendo ? [siguiendo] : [])]);

  const porLibro = useMemo(() => {
    const c = new Map<string, number>();
    for (const s of todos ?? []) if (!autor || s.autor === autor) c.set(s.libro, (c.get(s.libro) ?? 0) + 1);
    return c;
  }, [todos, autor]);

  const abrir = (s: SermonInfo) => navigate(() => router.push(`/sermones/${s.id}` as never), 'forward');
  const limpiar = () => {
    setAutor(null);
    setLibro(null);
    setCap(null);
    setQ('');
  };

  const filtroTexto = [
    autor ? PREDICADORES[autor].nombre : null,
    libro ? (cap ? `${nombre(libro)} ${cap}` : nombre(libro)) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: tr('Sermones clásicos') }} />
      <Appear>
        <Text style={[styles.overline, { color: colors.warm }]}>{tr('Predicadores de la historia')}</Text>
        <Text style={[styles.title, { color: colors.text, fontFamily: serif }]}>{tr('Sermones clásicos')}</Text>
        <Text style={[styles.intro, { color: colors.muted }]}>
          De Lutero y los puritanos a Spurgeon y M'Cheyne: predicadores de hace siglos cuyos sermones siguen encendiendo
          corazones. Aquí están{todos ? ` los ${miles(todos.length)}` : ''}, cada uno junto al pasaje que predica, para
          leerlos en español.
        </Text>
      </Appear>

      <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <SearchIcon color={colors.muted} size={18} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={tr('Un título o un pasaje: «gracia», «Juan 3»')}
          placeholderTextColor={colors.muted}
          style={[styles.searchInput, { color: colors.text }]}
          returnKeyType="search"
          accessibilityLabel={tr('Buscar sermones')}
        />
        {q !== '' && (
          <Pressable onPress={() => setQ('')} hitSlop={8} accessibilityLabel={tr('Borrar búsqueda')}>
            <CloseIcon color={colors.muted} size={16} />
          </Pressable>
        )}
      </View>

      {error !== '' && <Text style={[styles.error, { color: colors.warm }]}>{error}</Text>}
      {!todos && !error && <ActivityIndicator color={colors.muted} style={{ marginTop: 32 }} />}

      {todos && (
        <>
          {/* Predicadores: elegir uno filtra la lista */}
          <Carril ancho={ancho}>
            {ORDEN_PREDICADORES.map((id, i) => {
              const p = PREDICADORES[id];
              const activo = autor === id;
              const n = todos.filter((s) => s.autor === id).length;
              return (
                <Appear key={id} delay={30 + Math.min(i, 6) * 30} style={ancho ? styles.predicadorAncho : styles.predicadorCarril}>
                  <Pressable
                    onPress={() => setAutor(activo ? null : id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: activo }}
                    style={({ pressed }) => [
                      styles.predicador,
                      { backgroundColor: activo ? colors.accent : colors.surface, borderColor: activo ? colors.accent : colors.border },
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={[styles.monograma, { backgroundColor: activo ? colors.background : colors.warmSoft }]}>
                      <Text style={[styles.monogramaText, { color: activo ? colors.text : colors.warm, fontFamily: serif }]}>
                        {p.corto[0]}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.predNombre, { color: activo ? colors.background : colors.text, fontFamily: serif }]} numberOfLines={2}>
                        {p.nombre}
                      </Text>
                      <Text style={[styles.predVida, { color: activo ? colors.background : colors.muted }]} numberOfLines={1}>
                        {p.vida}
                      </Text>
                      <Text style={[styles.predCuenta, { color: activo ? colors.background : colors.warm }]} numberOfLines={1}>
                        {miles(n)} {n === 1 ? 'sermón' : 'sermones'}
                      </Text>
                    </View>
                  </Pressable>
                </Appear>
              );
            })}
          </Carril>

          {autor && !libro && !q.trim() && (
            <Appear style={[styles.semblanza, { borderColor: colors.warm }]}>
              <Text style={[styles.semblanzaText, { color: colors.text }]}>{PREDICADORES[autor].semblanza}</Text>
            </Appear>
          )}

          {filtrando ? (
            <View style={{ marginTop: 22 }}>
              <View style={styles.resHead}>
                <Text style={[styles.resCount, { color: colors.muted }]}>
                  {lista.length === 0
                    ? tr('Ningún sermón')
                    : `${miles(lista.length)} ${lista.length === 1 ? 'sermón' : 'sermones'}`}
                  {filtroTexto ? ` · ${filtroTexto}` : ''}
                </Text>
                <Pressable onPress={limpiar} hitSlop={8} accessibilityRole="button">
                  <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 14 }}>{tr('Ver todo')}</Text>
                </Pressable>
              </View>
              {libro && books.length > 0 && (
                <Capitulos
                  book={books.find((b) => b.id === libro)}
                  lista={todos.filter((s) => s.libro === libro && (!autor || s.autor === autor))}
                  cap={cap}
                  onCap={setCap}
                  colors={colors}
                />
              )}
              <View style={[styles.lista, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                {visibles.map((s, i) => (
                  <SermonFila key={s.id} s={s} primero={i === 0} nombre={nombre(s.libro)} colors={colors} marca={marcas[s.id]} onPress={() => abrir(s)} />
                ))}
                {lista.length === 0 && (
                  <Text style={[styles.vacio, { color: colors.muted }]}>
                    {tr('No hay sermones con eso. Prueba con otra palabra o con el nombre de un libro, como «Romanos».')}
                  </Text>
                )}
              </View>
              {lista.length > mostrar && (
                <Pressable
                  onPress={() => setMostrar((m) => m + POR_PAGINA)}
                  style={({ pressed }) => [styles.mas, { borderColor: colors.border }, pressed && styles.pressed]}
                >
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{tr('Ver más')}</Text>
                </Pressable>
              )}
            </View>
          ) : (
            <>
              {siguiendo && (
                <Appear delay={120}>
                  <Pressable
                    onPress={() => abrir(siguiendo)}
                    style={({ pressed }) => [styles.seguir, { backgroundColor: colors.warmSoft }, pressed && styles.pressed]}
                  >
                    <LecternIcon color={colors.warm} size={22} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.seguirOver, { color: colors.warm }]}>{tr('Seguir leyendo')}</Text>
                      <Text style={[styles.seguirTitulo, { color: colors.text, fontFamily: serif }]} numberOfLines={2}>
                        {tituloDe(siguiendo) || siguiendo.titulo}
                      </Text>
                      <Text style={{ color: colors.muted, fontSize: 13 }}>{PREDICADORES[siguiendo.autor]?.nombre}</Text>
                    </View>
                    <ChevronRightIcon color={colors.warm} size={18} />
                  </Pressable>
                </Appear>
              )}

              <Seccion titulo={tr('Para empezar')} colors={colors}>
                <View style={[styles.lista, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                  {destacados.map((s, i) => (
                    <SermonFila key={s.id} s={s} primero={i === 0} nombre={nombre(s.libro)} colors={colors} marca={marcas[s.id]} onPress={() => abrir(s)} />
                  ))}
                </View>
              </Seccion>

              {guardados.length > 0 && (
                <Seccion titulo={tr('Guardados')} colors={colors}>
                  <View style={[styles.lista, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                    {guardados.map((s, i) => (
                      <SermonFila key={s.id} s={s} primero={i === 0} nombre={nombre(s.libro)} colors={colors} marca={marcas[s.id]} onPress={() => abrir(s)} />
                    ))}
                  </View>
                </Seccion>
              )}

              <Seccion titulo={tr('Por libro de la Biblia')} colors={colors}>
                {(['AT', 'NT'] as const).map((t) => (
                  <View key={t} style={{ marginBottom: 14 }}>
                    <Text style={[styles.testamento, { color: colors.muted }]}>{t === 'AT' ? 'Antiguo Testamento' : 'Nuevo Testamento'}</Text>
                    <View style={styles.libros}>
                      {books
                        .filter((b) => b.testament === t && porLibro.get(b.id))
                        .map((b) => (
                          <Pressable
                            key={b.id}
                            onPress={() => {
                              setLibro(b.id);
                              setCap(null);
                            }}
                            accessibilityLabel={`${b.name}: ${porLibro.get(b.id)} sermones`}
                            style={({ pressed }) => [styles.libro, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && styles.pressed]}
                          >
                            <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>{b.name}</Text>
                            <Text style={{ color: colors.muted, fontSize: 12 }}>{porLibro.get(b.id)}</Text>
                          </Pressable>
                        ))}
                    </View>
                  </View>
                ))}
              </Seccion>
            </>
          )}
        </>
      )}

      <Text style={[styles.pie, { color: colors.muted }]}>
        {tr('Los textos en inglés son de dominio público y vienen de la Christian Classics Ethereal Library (ccel.org) y, los de M’Cheyne y Moody, de libros escaneados del Internet Archive. La app los traduce al español con IA la primera vez que alguien abre cada sermón, y una segunda pasada de IA revisa la traducción. Desde ahí quedan para todos.')}
      </Text>
    </ScrollView>
  );
}

function Seccion({ titulo, colors, children }: { titulo: string; colors: Colors; children: ReactNode }) {
  return (
    <Appear delay={160} style={{ marginTop: 28 }}>
      <Text style={[styles.seccion, { color: colors.text, fontFamily: serif }]}>{titulo}</Text>
      {children}
    </Appear>
  );
}

/** Los capítulos del libro que tienen sermones, para afinar la lista. */
function Capitulos({
  book,
  lista,
  cap,
  onCap,
  colors,
}: {
  book?: Book;
  lista: SermonInfo[];
  cap: number | null;
  onCap: (c: number | null) => void;
  colors: Colors;
}) {
  if (!book) return null;
  const caps = Array.from({ length: book.chapters }, (_, i) => i + 1).filter((c) => lista.some((s) => predicaSobre(s, book.id, c)));
  if (caps.length < 2) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.caps} style={{ marginBottom: 12 }}>
      {caps.map((c) => {
        const activo = cap === c;
        return (
          <Pressable
            key={c}
            onPress={() => onCap(activo ? null : c)}
            accessibilityLabel={`Capítulo ${c}`}
            accessibilityState={{ selected: activo }}
            style={[styles.cap, { borderColor: activo ? colors.accent : colors.border, backgroundColor: activo ? colors.accent : colors.surface }]}
          >
            <Text style={{ color: activo ? colors.background : colors.text, fontWeight: '700', fontSize: 14 }}>{c}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 64, maxWidth: 760, width: '100%', alignSelf: 'center' },
  overline: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 8 },
  title: { fontSize: 32, lineHeight: 38, marginTop: 4 },
  intro: { fontSize: 16, lineHeight: 24, marginTop: 10 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 16, marginTop: 20, height: 48 },
  searchInput: { flex: 1, fontSize: 16, height: 48, outlineStyle: 'none' } as object,
  error: { marginTop: 16, fontSize: 15 },
  predicadores: { gap: 10, marginTop: 20 },
  predicadoresAncho: { flexDirection: 'row', flexWrap: 'wrap' },
  // Cada tarjeta llena la altura de su fila (o del carril), así todas miden lo mismo aunque el nombre ocupe una o dos líneas.
  predicadorAncho: { width: '32%', flexGrow: 1 },
  carril: { gap: 10, paddingHorizontal: 20, paddingVertical: 2 },
  carrilScroll: { marginTop: 20, marginHorizontal: -20 },
  predicadorCarril: { width: 248 },
  predicador: { flexGrow: 1, minHeight: 112, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth },
  monograma: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  monogramaText: { fontSize: 22, lineHeight: 26 },
  predNombre: { fontSize: 18, lineHeight: 23 },
  predVida: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  predCuenta: { fontSize: 12, lineHeight: 17, fontWeight: '700', letterSpacing: 0.2 },
  semblanza: { borderLeftWidth: 2, paddingLeft: 14, marginTop: 18 },
  semblanzaText: { fontSize: 15, lineHeight: 23 },
  resHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, gap: 12 },
  resCount: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, flex: 1 },
  lista: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  vacio: { padding: 18, fontSize: 15, lineHeight: 22 },
  mas: { alignSelf: 'center', marginTop: 14, borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 22, paddingVertical: 10 },
  seguir: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 18, marginTop: 22 },
  seguirOver: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  seguirTitulo: { fontSize: 18, lineHeight: 24, marginTop: 2 },
  seccion: { fontSize: 22, lineHeight: 28, marginBottom: 12 },
  testamento: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8 },
  libros: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  libro: { flexDirection: 'row', alignItems: 'baseline', gap: 6, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingVertical: 8 },
  caps: { gap: 8, paddingRight: 8 },
  cap: { minWidth: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 10 },
  pressed: { opacity: 0.75 },
  pie: { fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 36 },
});
