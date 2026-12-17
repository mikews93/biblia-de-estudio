// /sermones/<id>: un sermón clásico en español. Se traduce por partes mientras se lee (la primera al abrir, la
// siguiente al acercarse al final) y queda guardado para todos; «Original» muestra el texto en inglés.
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import Appear from '@/components/Appear';
import { CheckIcon, ChevronRightIcon, LecternIcon, ListenIcon, LiveIcon, PauseIcon, ScrollIcon, ShareIcon, StarIcon } from '@/components/icons';
import NoEncontrada from '@/components/NoEncontrada';
import { type Book, type Verse, getBooks, getChapter } from '@/lib/data';
import { useNarrador } from '@/lib/narrador';
import { usePantallaEncendida } from '@/lib/pantalla';
import { verseHref } from '@/lib/routes';
import { crearDesdeSermon } from '@/lib/taller';
import {
  PREDICADORES,
  type ParteSermon,
  type Resumen,
  type Sermon,
  abrirSermon,
  fechaLarga,
  getResumen,
  getSermon,
  marcarGuardado,
  marcarLeido,
  minutos,
  pasajeDe,
  reportarSermon,
  traducirParteSermon,
  useMarcas,
} from '@/lib/sermones';
import { bloques, enlazar } from '@/lib/sermonesTexto';
import { Colors, serif, useColors, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t as tr } from '@/lib/i18n';
const ESTADOS: Record<string, string> = {
  traducido: 'Traducido al español con IA. Una segunda revisión con IA está en camino.',
  revisado: 'Traducido al español con IA y revisado con una segunda pasada de IA.',
  humano: 'Traducción revisada por una persona.',
};

export default function SermonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const { settings } = useSettings();
  usePantallaEncendida(settings.pantallaEncendida);
  const [sermon, setSermon] = useState<Sermon | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [verses, setVerses] = useState<Verse[]>([]);
  const [parts, setParts] = useState<ParteSermon[]>([]);
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [noExiste, setNoExiste] = useState(false);
  const [original, setOriginal] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const cerca = useRef(false);
  const marcas = useMarcas();
  const marca = id ? marcas[id] : undefined;
  // «Escuchar»: la voz del teléfono (gratis) lee las partes ya traducidas, párrafo por párrafo, con la voz de Tomás.
  const leibles = useMemo(
    () => parts.flatMap((p) => p.texto.split(/\n{2,}/).map((t) => t.replace(/^(## |> )/, '').trim()).filter(Boolean)),
    [parts],
  );
  const voz = useNarrador(leibles, { hablante: 'tomas', ritmo: 1 });

  useEffect(() => {
    let alive = true;
    setSermon(null);
    setParts([]);
    setError('');
    getBooks().then((b) => alive && setBooks(b)).catch(() => {});
    getSermon(id)
      .then((s) => {
        if (!alive) return;
        setSermon(s);
        setParts(s.traducidas);
        abrirSermon(s.id);
        getChapter(s.libro, s.cap)
          .then((v) => alive && setVerses(v))
          .catch(() => {});
      })
      .catch((e: Error) => {
        if (!alive) return;
        if (/no encontrado|no válido/i.test(e.message)) setNoExiste(true);
        else setError(e.message);
      });
    return () => {
      alive = false;
      abort.current?.abort();
    };
  }, [id]);

  const next = sermon && parts.length < sermon.partes ? parts.length : null;
  const completo = !!sermon && parts.length === sermon.partes;

  const load = async () => {
    if (!sermon || next === null || draft !== null) return;
    const controller = new AbortController();
    abort.current = controller;
    setDraft('');
    setError('');
    try {
      const part = await traducirParteSermon(sermon.id, next, setDraft, controller.signal);
      setParts((p) => [...p, part]);
      abrirSermon(sermon.id, next + 1);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : tr('No se pudo traducir'));
    } finally {
      if (!controller.signal.aborted) setDraft(null);
    }
  };

  // La primera parte se trae sola al abrir; las demás, al acercarse al final de lo que hay.
  useEffect(() => {
    if (sermon && parts.length === 0 && next === 0 && !original) load();
  }, [sermon, original]);
  useEffect(() => {
    if (completo && sermon && !marcas[sermon.id]?.leido) marcarLeido(sermon.id, true);
  }, [completo]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    const near = contentOffset.y + layoutMeasurement.height > contentSize.height - 900;
    if (near && !cerca.current && !original && error === '') load();
    cerca.current = near;
  };

  const libro = books.find((b) => b.id === sermon?.libro);
  const pasaje = sermon && libro ? pasajeDe(sermon, libro.name) : '';
  const textoPasaje = useMemo(() => {
    if (!sermon || !verses.length) return '';
    const hasta = sermon.cap2 === sermon.cap && sermon.v2 ? sermon.v2 : sermon.v;
    return verses
      .filter(([n]) => (sermon.v ? n >= sermon.v && n <= hasta : n <= 3))
      .map(([, t]) => t)
      .join(' ');
  }, [sermon, verses]);

  const abrirRef = (book: string, chapter: number, verse: number) =>
    navigate(() => router.push(verseHref(book, chapter, verse) as never), 'forward');

  const compartir = () => {
    if (!sermon) return;
    const url = `https://zarzabiblia.com/sermones/${sermon.id}`;
    const titulo = sermon.es || sermon.titulo;
    Share.share(
      Platform.OS === 'ios'
        ? { message: `«${titulo}», de ${PREDICADORES[sermon.autor]?.nombre}`, url }
        : { message: `«${titulo}», de ${PREDICADORES[sermon.autor]?.nombre}\n${url}` },
    ).catch(() => {});
  };

  if (noExiste) return <NoEncontrada />;

  const p = sermon ? PREDICADORES[sermon.autor] : null;
  const peor = parts.find((x) => x.estado === 'traducido') ? 'traducido' : parts[0]?.estado;
  const fuente = settings.font === 'serif' ? serif : undefined;
  const size = Math.max(16, Math.min(settings.fontSize, 26));

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      onScroll={onScroll}
      scrollEventThrottle={200}
    >
      <Stack.Screen options={{ title: sermon ? sermon.es || sermon.titulo : tr('Sermón') }} />
      {!sermon && !error && <ActivityIndicator color={colors.muted} style={{ marginTop: 48 }} />}
      {!sermon && error !== '' && <Text style={[styles.error, { color: colors.warm }]}>{error}</Text>}

      {sermon && p && (
        <>
          <Appear>
            <Pressable
              onPress={() => navigate(() => router.push(`/sermones?autor=${sermon.autor}` as never), 'back')}
              accessibilityRole="link"
              hitSlop={6}
            >
              <Text style={[styles.overline, { color: colors.warm }]}>
                {p.nombre}
                {sermon.autor === 'spurgeon' && sermon.n ? ` · Sermón n.º ${sermon.n}` : ''}
              </Text>
            </Pressable>
            <Text style={[styles.title, { color: colors.text, fontFamily: serif }]}>{sermon.es || sermon.titulo}</Text>
            {sermon.es !== '' && <Text style={[styles.titleEn, { color: colors.muted, fontFamily: serif }]}>{sermon.titulo}</Text>}
            <Text style={[styles.meta, { color: colors.muted }]}>
              {[fechaLarga(sermon.fecha), sermon.lugar, tr('{minutos} min de lectura', { minutos: minutos(sermon.palabras) })].filter(Boolean).join(' · ')}
            </Text>
          </Appear>

          {/* El texto que predica, en la RV1909: se toca para abrirlo en la Biblia */}
          {libro && (
            <Appear delay={60}>
              <Pressable
                onPress={() => abrirRef(sermon.libro, sermon.cap, sermon.v || 1)}
                accessibilityRole="link"
                accessibilityLabel={tr('Leer {pasaje} en la Biblia', { pasaje })}
                style={({ pressed }) => [styles.texto, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && styles.pressed]}
              >
                <View style={styles.textoHead}>
                  <ScrollIcon color={colors.warm} size={15} />
                  <Text style={[styles.textoRef, { color: colors.warm }]}>{pasaje}</Text>
                  <View style={{ flex: 1 }} />
                  <Text style={{ color: colors.muted, fontSize: 13 }}>{tr('Leer en la Biblia')}</Text>
                  <ChevronRightIcon color={colors.muted} size={14} />
                </View>
                {textoPasaje !== '' && (
                  <Text style={[styles.textoCita, { color: colors.text, fontFamily: serif }]} numberOfLines={6}>
                    {textoPasaje}
                  </Text>
                )}
              </Pressable>
            </Appear>
          )}

          <Appear delay={90} style={styles.acciones}>
            <Accion
              activa={!!marca?.guardado}
              onPress={() => marcarGuardado(sermon.id, !marca?.guardado)}
              icon={<StarIcon color={marca?.guardado ? colors.warm : colors.text} size={17} />}
              label={marca?.guardado ? tr('Guardado') : tr('Guardar')}
              colors={colors}
            />
            <Accion
              activa={!!marca?.leido}
              onPress={() => marcarLeido(sermon.id, !marca?.leido)}
              icon={<CheckIcon color={marca?.leido ? colors.warm : colors.text} size={17} />}
              label={marca?.leido ? tr('Leído') : tr('Marcar leído')}
              colors={colors}
            />
            {!original && parts.length > 0 && (
              <Accion
                activa={voz.sonando}
                onPress={() => (voz.sonando ? voz.parar() : voz.leer())}
                icon={voz.sonando ? <PauseIcon color={colors.warm} size={17} /> : <ListenIcon color={colors.text} size={17} />}
                label={voz.sonando ? tr('Detener') : tr('Escuchar')}
                colors={colors}
              />
            )}
            <Accion onPress={compartir} icon={<ShareIcon color={colors.text} size={17} />} label={tr('Compartir')} colors={colors} />
            <View style={{ flex: 1 }} />
            <View style={[styles.idioma, { backgroundColor: colors.accentSoft }]} accessibilityRole="tablist">
              {[false, true].map((o) => (
                <Pressable
                  key={String(o)}
                  onPress={() => setOriginal(o)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: original === o }}
                  style={[styles.idiomaOp, original === o && { backgroundColor: colors.surface }]}
                >
                  <Text style={{ color: original === o ? colors.text : colors.muted, fontWeight: '700', fontSize: 13 }}>
                    {o ? tr('Original') : tr('Español')}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Appear>

          <ResumenSermon id={sermon.id} colors={colors} />

          <View style={[styles.rule, { backgroundColor: colors.border }]} />

          {original ? (
            sermon.originales.map((t, i) => (
              <Cuerpo key={i} texto={t} books={[]} colors={colors} size={size} fuente={fuente} onRef={abrirRef} />
            ))
          ) : (
            <>
              {parts.map((x) => (
                <Cuerpo key={x.parte} texto={x.texto} books={books} colors={colors} size={size} fuente={fuente} onRef={abrirRef} />
              ))}
              {draft !== null && (
                <View>
                  {draft === '' ? (
                    <View style={styles.traduciendo}>
                      <ActivityIndicator color={colors.muted} size="small" />
                      <Text style={{ color: colors.muted, fontSize: 14 }}>
                        {parts.length === 0
                          ? tr('Traduciendo el sermón al español… la primera vez tarda un poco y queda para todos.')
                          : tr('Traduciendo la parte {parts} de {partes}…', { parts: parts.length + 1, partes: sermon.partes })}
                      </Text>
                    </View>
                  ) : (
                    <Cuerpo texto={draft} books={[]} colors={colors} size={size} fuente={fuente} onRef={abrirRef} />
                  )}
                </View>
              )}
              {error !== '' && (
                <View style={styles.errorBox}>
                  <Text style={{ color: colors.warm, fontSize: 15, lineHeight: 22 }}>{error}</Text>
                  <Pressable onPress={load} style={({ pressed }) => [styles.boton, { borderColor: colors.accent }, pressed && styles.pressed]}>
                    <Text style={{ color: colors.accent, fontWeight: '700' }}>{tr('Intentar de nuevo')}</Text>
                  </Pressable>
                </View>
              )}
              {next !== null && draft === null && error === '' && parts.length > 0 && (
                <Pressable onPress={load} style={({ pressed }) => [styles.seguir, { borderColor: colors.border }, pressed && styles.pressed]}>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{tr('Seguir leyendo')}</Text>
                  <Text style={{ color: colors.muted, fontSize: 13 }}>
                    Parte {parts.length + 1} de {sermon.partes}
                  </Text>
                </Pressable>
              )}
            </>
          )}

          {(completo || original) && (
            <Appear style={[styles.fin, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={[styles.finOrn, { backgroundColor: colors.warm }]} />
              <Text style={[styles.finTitulo, { color: colors.text, fontFamily: serif }]}>
                {marca?.leido ? tr('Sermón leído') : tr('Fin del sermón')}
              </Text>
              <Text style={[styles.finTexto, { color: colors.muted }]}>
                {p.nombre} ({p.vida}). {p.breve}
              </Text>
              <View style={styles.finAcciones}>
                {libro && (
                  <Pressable
                    onPress={() => abrirRef(sermon.libro, sermon.cap, sermon.v || 1)}
                    style={({ pressed }) => [styles.finBoton, { backgroundColor: colors.accent }, pressed && styles.pressed]}
                  >
                    <Text style={{ color: colors.background, fontWeight: '700' }}>Leer {pasaje}</Text>
                  </Pressable>
                )}
                <Pressable
                  onPress={() => navigate(() => router.push(`/sermones?libro=${sermon.libro}&cap=${sermon.cap}` as never), 'forward')}
                  style={({ pressed }) => [styles.finBoton, { borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth }, pressed && styles.pressed]}
                >
                  <Text style={{ color: colors.text, fontWeight: '700' }}>
                    Más sermones sobre {libro ? `${libro.name} ${sermon.cap}` : 'este capítulo'}
                  </Text>
                </Pressable>
              </View>
            </Appear>
          )}

          <Llevarlo sermon={sermon} titulo={sermon.es || sermon.titulo} libro={libro} colors={colors} />

          <Text style={[styles.credito, { color: colors.muted }]}>
            {p.obra}. Texto en inglés de dominio público, de {ESCANEADOS.has(sermon.autor) ? 'un libro escaneado del Internet Archive (archive.org)' : 'la Christian Classics Ethereal Library (ccel.org)'}.
            {!original && peor && ESTADOS[peor] ? ` ${ESTADOS[peor]}` : ''}
          </Text>
          {!original && parts.length > 0 && (
            <Reportar colors={colors} send={(nota) => reportarSermon(sermon.id, parts.length - 1, nota)} />
          )}
        </>
      )}
    </ScrollView>
  );
}

/** «Resumen y bosquejo»: se pide al tocar (la IA lo prepara una vez para todos) y se abre y cierra en su sitio. */
function ResumenSermon({ id, colors }: { id: string; colors: Colors }) {
  const [abierto, setAbierto] = useState(false);
  const [r, setR] = useState<Resumen | null>(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  useEffect(() => {
    setAbierto(false);
    setR(null);
    setError('');
  }, [id]);
  const tocar = () => {
    const abrir = !abierto;
    setAbierto(abrir);
    if (!abrir || r || cargando) return;
    setCargando(true);
    setError('');
    getResumen(id)
      .then(setR)
      .catch((e) => setError(e instanceof Error ? e.message : tr('No se pudo preparar el resumen')))
      .finally(() => setCargando(false));
  };
  return (
    <View style={[styles.resumen, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Pressable onPress={tocar} accessibilityRole="button" accessibilityState={{ expanded: abierto }} style={({ pressed }) => [styles.resumenHead, pressed && styles.pressed]}>
        <ScrollIcon color={colors.warm} size={18} />
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15, flex: 1 }}>{tr('Resumen y bosquejo')}</Text>
        <View style={{ transform: [{ rotate: abierto ? '90deg' : '0deg' }] }}>
          <ChevronRightIcon color={colors.muted} size={16} />
        </View>
      </Pressable>
      {abierto && (
        <View style={styles.resumenCuerpo}>
          {cargando && (
            <View style={styles.traduciendo}>
              <ActivityIndicator color={colors.muted} size="small" />
              <Text style={{ color: colors.muted, fontSize: 14 }}>{tr('Leyendo el sermón completo para resumirlo…')}</Text>
            </View>
          )}
          {error !== '' && <Text style={{ color: colors.warm, fontSize: 14, lineHeight: 20 }}>{error}</Text>}
          {r && (
            <>
              <Text style={{ color: colors.text, fontSize: 16, lineHeight: 25, fontFamily: serif }}>{r.resumen}</Text>
              <View style={{ gap: 12, marginTop: 16 }}>
                {r.bosquejo.map((b, i) => (
                  <View key={i} style={styles.punto}>
                    <View style={[styles.puntoNum, { backgroundColor: colors.warmSoft }]}>
                      <Text style={{ color: colors.warm, fontWeight: '800', fontSize: 13 }}>{i + 1}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15, lineHeight: 21 }}>{b.punto}</Text>
                      {b.detalle !== '' && <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 2 }}>{b.detalle}</Text>}
                    </View>
                  </View>
                ))}
              </View>
              <Text style={{ color: colors.muted, fontSize: 12, marginTop: 14 }}>{tr('Hecho con IA a partir del sermón completo.')}</Text>
            </>
          )}
        </View>
      )}
    </View>
  );
}

/**
 * «Llévalo a tu grupo o a tu iglesia»: estudiar el mismo pasaje en vivo con el grupo, o empezar en el Taller un mensaje con
 * el pasaje y el bosquejo del sermón (que luego se puede presentar en vivo). El bosquejo es el de «Resumen y bosquejo».
 */
/** Predicadores cuyo texto viene de libros escaneados (OCR) y no de la CCEL. */
const ESCANEADOS = new Set(['mcheyne', 'moody']);

function Llevarlo({ sermon, titulo, libro, colors }: { sermon: Sermon; titulo: string; libro?: Book; colors: Colors }) {
  const [preparando, setPreparando] = useState(false);
  const p = PREDICADORES[sermon.autor];
  const vivo = () => navigate(() => router.push(`/vivo?libro=${sermon.libro}&capitulo=${sermon.cap}` as never), 'forward');
  const preparar = async () => {
    if (preparando) return;
    setPreparando(true);
    const r = await getResumen(sermon.id).catch(() => null);
    const anio = sermon.fecha.slice(0, 4);
    const id = await crearDesdeSermon({
      titulo,
      pasaje: {
        book: sermon.libro,
        chapter: sermon.cap,
        from: sermon.v || undefined,
        to: sermon.v && sermon.cap2 === sermon.cap && sermon.v2 > sermon.v ? sermon.v2 : undefined,
      },
      fuente: `A partir de «${titulo}», de ${p?.nombre ?? ''}${anio ? ` (${anio})` : ''}: zarzabiblia.com/sermones/${sermon.id}`,
      resumen: r?.resumen,
      bosquejo: r?.bosquejo,
    });
    setPreparando(false);
    navigate(() => router.push(`/taller/${id}` as never), 'forward');
  };
  const filas = [
    {
      icon: <LiveIcon color={colors.warm} size={20} />,
      titulo: tr('Estudiarlo en vivo con tu grupo'),
      texto: `Todos leen ${libro ? `${libro.name} ${sermon.cap}` : 'el pasaje'} a la vez, en sus teléfonos, con preguntas y respuestas en secreto.`,
      onPress: vivo,
    },
    {
      icon: preparando ? <ActivityIndicator color={colors.warm} size="small" /> : <LecternIcon color={colors.warm} size={20} />,
      titulo: preparando ? tr('Preparando el bosquejo…') : tr('Prepararlo para predicar o compartir'),
      texto: tr('Abre el Taller con el pasaje y los puntos de este sermón. Tú le pones tus palabras, y desde ahí lo presentas en vivo.'),
      onPress: preparar,
    },
  ];
  return (
    <View style={[styles.llevar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.llevarTitulo, { color: colors.text, fontFamily: serif }]}>{tr('Llévalo a tu grupo o a tu iglesia')}</Text>
      {filas.map((f, i) => (
        <Pressable
          key={i}
          onPress={f.onPress}
          accessibilityRole="button"
          style={({ pressed }) => [styles.llevarFila, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }, pressed && styles.pressed]}
        >
          <View style={[styles.llevarIcono, { backgroundColor: colors.warmSoft }]}>{f.icon}</View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{f.titulo}</Text>
            <Text style={{ color: colors.muted, fontSize: 13.5, lineHeight: 19, marginTop: 2 }}>{f.texto}</Text>
          </View>
          <ChevronRightIcon color={colors.muted} size={16} />
        </Pressable>
      ))}
    </View>
  );
}

function Accion({ onPress, icon, label, colors, activa }: { onPress: () => void; icon: React.ReactNode; label: string; colors: Colors; activa?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={activa === undefined ? undefined : { selected: activa }}
      style={({ pressed }) => [styles.accion, { borderColor: activa ? colors.warm : colors.border, backgroundColor: activa ? colors.warmSoft : 'transparent' }, pressed && styles.pressed]}
    >
      {icon}
      <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

/** Una parte del sermón: títulos, citas y párrafos, con las referencias bíblicas tocables. */
function Cuerpo({
  texto,
  books,
  colors,
  size,
  fuente,
  onRef,
}: {
  texto: string;
  books: Book[];
  colors: Colors;
  size: number;
  fuente?: string;
  onRef: (book: string, chapter: number, verse: number) => void;
}) {
  const conRefs = (t: string) =>
    enlazar(t, books).map((x, i) =>
      x.ref ? (
        <Text
          key={i}
          onPress={() => onRef(x.ref!.book, x.ref!.chapter, x.ref!.verse)}
          accessibilityRole="link"
          style={{ color: colors.warm, textDecorationLine: 'underline', textDecorationColor: colors.warmSoft }}
        >
          {x.texto}
        </Text>
      ) : (
        x.texto
      ),
    );
  return (
    <View>
      {bloques(texto).map((b, i) =>
        b.tipo === 'h' ? (
          <Text key={i} style={[styles.h, { color: colors.text, fontFamily: serif }]}>
            {b.texto}
          </Text>
        ) : b.tipo === 'c' ? (
          <View key={i} style={[styles.cita, { borderColor: colors.warm }]}>
            <Text style={{ color: colors.text, fontFamily: serif, fontStyle: 'italic', fontSize: size, lineHeight: size * 1.55 }}>
              {conRefs(b.texto)}
            </Text>
          </View>
        ) : (
          <Text key={i} style={[styles.p, { color: colors.text, fontFamily: fuente, fontSize: size, lineHeight: size * 1.65 }]}>
            {conRefs(b.texto)}
          </Text>
        ),
      )}
    </View>
  );
}

function Reportar({ colors, send }: { colors: Colors; send: (nota: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | string>('idle');
  if (state === 'sent') return <Text style={[styles.credito, { color: colors.muted }]}>{tr('Gracias, lo revisaremos.')}</Text>;
  if (!open) {
    return (
      <Pressable onPress={() => setOpen(true)} hitSlop={6}>
        <Text style={[styles.credito, { color: colors.accent, marginTop: 6 }]}>{tr('¿Ves un error en la traducción?')}</Text>
      </Pressable>
    );
  }
  return (
    <View style={{ marginTop: 12 }}>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={tr('Qué frase está mal y cómo debería decir')}
        placeholderTextColor={colors.muted}
        multiline
        maxLength={500}
        style={[styles.input, { color: colors.text, borderColor: colors.border }]}
      />
      <Pressable
        disabled={!text.trim() || state === 'sending'}
        onPress={async () => {
          setState('sending');
          try {
            await send(text.trim());
            setState('sent');
          } catch (err) {
            setState(err instanceof Error ? err.message : tr('No se pudo enviar'));
          }
        }}
        style={[styles.boton, { borderColor: colors.accent, opacity: text.trim() ? 1 : 0.5 }]}
      >
        <Text style={{ color: colors.accent, fontWeight: '700' }}>{state === 'sending' ? 'Enviando…' : 'Enviar aviso'}</Text>
      </Pressable>
      {!['idle', 'sending'].includes(state) && <Text style={{ color: colors.warm, marginTop: 6 }}>{state}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  resumen: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, marginTop: 16, overflow: 'hidden' },
  resumenHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 14 },
  resumenCuerpo: { paddingHorizontal: 16, paddingBottom: 16 },
  punto: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  puntoNum: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  content: { padding: 22, paddingBottom: 80, maxWidth: 700, width: '100%', alignSelf: 'center' },
  overline: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 8 },
  title: { fontSize: 32, lineHeight: 39, marginTop: 6 },
  titleEn: { fontSize: 16, lineHeight: 22, fontStyle: 'italic', marginTop: 4 },
  meta: { fontSize: 14, lineHeight: 20, marginTop: 10 },
  texto: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 16, marginTop: 20, gap: 8 },
  textoHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  textoRef: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  textoCita: { fontSize: 17, lineHeight: 26 },
  acciones: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16, flexWrap: 'wrap' },
  accion: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingVertical: 8 },
  idioma: { flexDirection: 'row', borderRadius: 999, padding: 3 },
  idiomaOp: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  rule: { height: StyleSheet.hairlineWidth, marginVertical: 24 },
  h: { fontSize: 22, lineHeight: 29, marginTop: 18, marginBottom: 12 },
  p: { marginBottom: 18 },
  cita: { borderLeftWidth: 2, paddingLeft: 16, marginBottom: 20, marginTop: 4 },
  traduciendo: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14 },
  errorBox: { gap: 10, marginVertical: 12 },
  error: { marginTop: 24, fontSize: 15 },
  boton: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8, marginTop: 8 },
  seguir: { alignItems: 'center', gap: 2, borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, paddingVertical: 14, marginTop: 8 },
  fin: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 22, marginTop: 24, alignItems: 'center', gap: 8 },
  finOrn: { width: 28, height: 3, borderRadius: 2, marginBottom: 4 },
  finTitulo: { fontSize: 22, lineHeight: 28 },
  finTexto: { fontSize: 14, lineHeight: 21, textAlign: 'center' },
  finAcciones: { gap: 10, marginTop: 8, alignSelf: 'stretch' },
  finBoton: { borderRadius: 999, paddingVertical: 12, paddingHorizontal: 18, alignItems: 'center' },
  llevar: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 6, marginTop: 20 },
  llevarTitulo: { fontSize: 19, lineHeight: 25, marginBottom: 6 },
  llevarFila: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  llevarIcono: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  credito: { fontSize: 12, lineHeight: 18, marginTop: 24, textAlign: 'center' },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 12, minHeight: 80, fontSize: 15 },
  pressed: { opacity: 0.75 },
});
