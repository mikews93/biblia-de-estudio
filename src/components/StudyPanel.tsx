import { tocar } from '@/lib/toques';
import { router, useIsFocused } from 'expo-router';
import { ComponentRef, ReactNode, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import AmbienteBoton from '@/components/Ambiente';
import CompartirEstudio from '@/components/CompartirEstudio';
import Appear from '@/components/Appear';
import { IconText } from '@/components/comunidad/ui';
import AskBar from '@/components/AskBar';
import Devotional from '@/components/Devotional';
import { ArrowDownIcon, ChevronDownIcon, ChevronRightIcon, CloseIcon, HeartIcon, type IconProps, LecternIcon, ShareIcon, SparkIcon } from '@/components/icons';
import Investigacion from '@/components/Investigacion';
import StudyContext from '@/components/StudyContext';
import StudySignals from '@/components/StudySignals';
import VersionPicker from '@/components/VersionPicker';
import { anotar } from '@/lib/actividad';
import { fechaLocal } from '@/lib/rachaTexto';
import { huella } from '@/lib/sellos';
import { useAmbienteEnPantalla } from '@/lib/ambiente';
import { Book, Version, getVersions, original } from '@/lib/data';
import { licensedById } from '@/lib/licenciadas';
import Welcome from '@/components/comunidad/Welcome';
import { NeedsConnection } from '@/components/SinConexion';
import { slide, useAutoHide } from '@/lib/chrome';
import { NEEDS_ACCOUNT } from '@/lib/comunidad';
import { NEEDS_CONNECTION } from '@/lib/conexion';
import { useConversations } from '@/lib/conversaciones';
import { Enfoque, Source, askStudy, esTope } from '@/lib/estudio';
import { estudioPrevio, prepararDesdeEstudio } from '@/lib/estudioASermon';
import { conversationKey, forgetConversation, saveConversation, savedConversation } from '@/lib/misPreguntas';
import { forgetKept, studyKeep } from '@/lib/recordado';
import { Colors, serif, useColors, useSettings } from '@/lib/theme';
import { usar } from '@/lib/usoFunciones';
import { BOOK_SLUGS, chapterHref, devocionalHref, verseHref } from '@/lib/routes';
import { navigate } from '@/lib/transition';
import { hrefDeCita } from '@/lib/destinoFuente';
import SembrarTope from '@/components/SembrarTope';
import StudyBackground from '@/components/StudyBackground';
import { Markdown, SourcePeek, Sources } from '@/components/StudyText';
import { NoEstasSolo } from '@/components/ParaTi';
import { useTecladoPanel } from '@/lib/teclado';

import { t as tr } from '@/lib/i18n';
export { Markdown, Sources };

type Props = {
  book: Book;
  chapter: number;
  verse?: number;
  /** Varios versículos elegidos en el lector: el estudio va de `verse` a `hasta`. */
  hasta?: number;
  /** «¿Por qué esta palabra?»: posición de la palabra griega en el versículo y cómo se muestra. */
  word?: { index: number; greek: string };
  onClose: () => void;
  /** Modo con el que se abre; si no, el último que eligió la persona. */
  enfoque?: Enfoque;
  /** La pregunta «Para pensar hoy» de Hoy: va al final del devocional del día en vez de cargar la portada. */
  pensar?: string;
};

const SUGGESTIONS = ['Explícamelo más sencillo', '¿Cómo lo aplico hoy?', '¿Qué aportan los pasajes relacionados?'];
const WORD_SUGGESTIONS = ['Explícamelo más sencillo', '¿Por qué no se tradujo de otra forma?', '¿Cómo lo aplico hoy?'];
// Cuánto deja quieta la cabecera tras un desplazamiento que hace la app al seguir una respuesta.
const FOLLOW_PAUSE = 1200;

/**
 * Estudio generado con IA a partir de las fuentes de la app, con citas y preguntas de seguimiento.
 * El estudio del pasaje es el mismo para todos; las preguntas de cada persona se guardan solo en su
 * dispositivo (src/lib/misPreguntas.ts). Al seguir un enlace la ventana se oculta y, al volver atrás,
 * reaparece donde estaba.
 */
export default function StudyPanel(props: Props) {
  // El devocional ya no es una ventana (Mike, 2026-12-18): se abre su pantalla completa (src/app/devocional).
  if (props.enfoque === 'devocional' && !props.word) return <AbrirDevocional {...props} />;
  return <Ventana {...props} />;
}

/** Abre la pantalla del devocional y cierra la ventana que lo pedía, sin mostrarla. */
function AbrirDevocional({ book, chapter, verse, hasta, pensar, onClose }: Props) {
  useEffect(() => {
    navigate(() => router.push(devocionalHref(book.id, chapter, verse, hasta, !!pensar) as never), 'forward');
    onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

function Ventana({ book, chapter, verse: given, hasta: hastaDado, word, onClose, enfoque: initial, pensar }: Props) {
  const teclado = useTecladoPanel();
  const colors = useColors();
  // Abierto en un versículo, se puede pasar al estudio de todo el capítulo (y volver): es otro estudio guardado.
  const [whole, setWhole] = useState(false);
  const verse = whole ? undefined : given;
  const hasta = verse !== undefined && !word && hastaDado && hastaDado > verse ? hastaDado : undefined;
  /** «16» o «16-18»: el versículo (o el tramo) en las claves y en la cita. */
  const tramo = hasta ? `${verse}-${hasta}` : verse;
  const { settings, update } = useSettings();
  // «¿Por qué esta palabra?» siempre es estudio profundo.
  const [chosen, setChosen] = useState<Enfoque>(initial ?? (settings.enfoque === 'devocional' ? 'profundo' : settings.enfoque));
  const mode: Enfoque = word ? 'profundo' : chosen;
  // Al seguir un enlace o ir a /entrar, la ventana se oculta para no tapar esa pantalla y vuelve al regresar.
  const focused = useIsFocused();
  // Para los accesos de Hoy: abrir el estudio (no el devocional de Hoy) cuenta como usar «Estudiar con IA».
  useEffect(() => {
    if (initial !== 'devocional') usar('estudiar').catch(() => {});
  }, [initial]);
  // Cuántos abren el devocional guiado (una vez al día por teléfono, sin saber quién).
  useEffect(() => {
    if (mode === 'devocional') void import('../lib/medir').then((m) => m.contar('funcion:devocional-abrir')).catch(() => {});
    tocar('estudio', word ? 'palabra' : mode);
  }, [mode, word]);
  // La música de ambiente sigue al seguir un enlace (el panel no se desmonta) y se apaga al cerrar el estudio.
  useAmbienteEnPantalla();
  const [question, setQuestion] = useState('');
  const [peek, setPeek] = useState<Source | null>(null);
  const [clearing, setClearing] = useState(false);
  // La hoja de compartir el estudio (con enlace) o guardarlo en «Mis estudios guardados».
  const [sharing, setSharing] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const passage = verse ? `${book.name} ${chapter}:${tramo}` : `${book.name} ${chapter}`;
  const title = word ? `${word.greek} en ${passage}` : passage;
  // La IA cita la versión que se lee. Con una versión con derechos, la RV1909: su texto no se puede pasar a la IA.
  const version = settings.version;
  const licensed = licensedById(version);
  const [versions, setVersions] = useState<Version[]>([]);
  const [picking, setPicking] = useState(false);
  useEffect(() => {
    getVersions().then(setVersions, () => {});
  }, []);
  const current = versions.find((v) => v.id === version);
  const aiVersion = licensed || !current ? { id: 'rv1909', abbr: 'RV1909', name: 'Reina-Valera 1909' } : current;
  const passageKey = `${book.id}.${chapter}.${tramo ?? ''}.${word?.index ?? ''}.${version}`;
  // Las preguntas de la RV1909 conservan la clave de siempre; las de otra versión van aparte.
  const storeKey = (e: Enfoque) => conversationKey(e, book.id, chapter, tramo, word?.index) + (version === 'rv1909' ? '' : `:${version}`);

  // Una conversación por modo: cambiar de Devocional a Profundo no vuelve a pedir nada ni detiene al otro.
  const convs = useConversations<Enfoque>(
    (enfoque, history, onUpdate, signal) =>
      askStudy({ book: book.id, chapter, verse, ...(hasta && { hasta }), word: word?.index, messages: history, enfoque, version }, onUpdate, signal),
    (enfoque, done) => {
      if (done.some((t) => t.role === 'user')) saveConversation(storeKey(enfoque), done);
    },
  );
  const { turns, busy, error } = convs.get(mode);
  // En Mi diario: el estudio profundo queda anotado cuando su primera respuesta llegó entera.
  const profundoLeido = mode === 'profundo' && !busy && !!turns[0]?.text && !turns[0]?.cortada;
  useEffect(() => {
    if (!profundoLeido) return;
    const ref = `${book.id}.${chapter}${verse ? `.${verse}` : ''}${word ? `.w${word.index}` : ''}`;
    anotar('profundo', ref, title, verse ? verseHref(book.id, chapter, verse) : chapterHref(book.id, chapter));
    huella('profundo', `${fechaLocal()}|${ref}`).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profundoLeido, passageKey]);
  const starting = useRef(new Set<string>());

  /** Abre un modo: lo guardado en el dispositivo si la persona ya preguntó aquí; si no, el estudio de todos. */
  const start = async (enfoque: Enfoque) => {
    const id = `${passageKey}:${enfoque}`;
    if (starting.current.has(id)) return;
    starting.current.add(id);
    const saved = await savedConversation(storeKey(enfoque));
    if (!starting.current.has(id)) return; // cambió el pasaje mientras se leía
    if (saved) convs.set(enfoque, saved);
    else convs.run(enfoque, []);
  };

  useEffect(() => {
    convs.reset();
    starting.current.clear();
    setPeek(null);
    start(mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passageKey]);

  // Lo recordado del devocional y del trasfondo se olvida al cerrar el estudio de verdad.
  useEffect(() => () => forgetKept(studyKeep(book.id, chapter, verse)), [book.id, chapter, verse]);

  const switchMode = (next: Enfoque) => {
    if (next === mode) return;
    // El devocional se hace en su pantalla completa; la ventana queda en el estudio profundo.
    if (next === 'devocional' && !word) {
      navigate(() => router.push(devocionalHref(book.id, chapter, verse, hasta) as never), 'forward');
      return;
    }
    setChosen(next);
    update({ enfoque: next });
    setPeek(null);
    setClearing(false);
    if (!convs.started(next)) start(next);
  };

  const ask = (q: string) => {
    const text = q.trim();
    if (!text || busy) return;
    tocar('estudio', 'pregunta');
    setQuestion('');
    setPeek(null);
    setClearing(false);
    // Si la pregunta anterior se quedó sin respuesta, esta la reemplaza (la IA espera preguntas y respuestas alternadas).
    convs.ask(mode, text);
  };

  const clearMine = () => {
    forgetConversation(storeKey(mode));
    convs.set(mode, turns.slice(0, 1));
    setClearing(false);
  };

  // Seguir un enlace no cierra el estudio: se oculta (focused) y al volver atrás sigue donde estaba.
  const open = (ref: string) => {
    tocar('estudio', 'fuente');
    navigate(() => router.push(hrefDeCita(ref) as never), 'forward');
  };

  const openMap = () => {
    navigate(() => router.push(`/mapa/${BOOK_SLUGS[book.id] ?? book.id}/${chapter}` as never), 'forward');
  };

  // La cabecera (título y modos) se aparta al bajar leyendo y vuelve al subir, como las barras del lector.
  const [bar] = useState(() => new Animated.Value(0));
  const barHidden = useRef(false);
  const [barHeight, setBarHeight] = useState(0);
  const setBarHidden = (hide: boolean) => {
    if (hide === barHidden.current) return;
    barHidden.current = hide;
    slide(bar, hide);
  };
  const autoHide = useAutoHide(setBarHidden, false);

  // Al volver de un enlace el contenido se monta de nuevo: se vuelve a la misma altura.
  const scrollY = useRef(0);
  const viewHeight = useRef(0);
  const restore = useRef<number | null>(null);
  useEffect(() => {
    if (focused && scrollY.current > 0) restore.current = scrollY.current;
  }, [focused]);

  // Mientras llega la respuesta a una pregunta, la app va bajando hasta el final: la cabecera vuelve al
  // preguntar (para cambiar de modo o cerrar) y ese desplazamiento, ni lo que queda de la animación al
  // terminar, no la aparta.
  const following = busy && turns.length > 1;
  // Si la persona toca o arrastra mientras llega la respuesta, la app deja de bajar sola: puede quedarse
  // leyendo donde va. «Ir al final» vuelve a seguir el texto; cada pregunta nueva empieza siguiéndolo.
  const [detached, setDetached] = useState(false);
  const detachedRef = useRef(false);
  const setDetach = (on: boolean) => {
    if (on === detachedRef.current) return;
    detachedRef.current = on;
    setDetached(on);
  };
  const grab = () => {
    if (following) setDetach(true);
  };
  const toEnd = () => {
    setDetach(false);
    autoHide.pause(FOLLOW_PAUSE);
    scroll.current?.scrollToEnd({ animated: true });
  };
  useEffect(() => {
    autoHide.pause(FOLLOW_PAUSE);
    if (following) setBarHidden(false);
    setDetach(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [following]);

  const onContentSizeChange = (_: number, height: number) => {
    if (restore.current !== null) {
      if (height - viewHeight.current >= restore.current - 4) {
        autoHide.pause();
        scroll.current?.scrollTo({ y: restore.current, animated: false });
        restore.current = null;
      }
      return;
    }
    // Mientras llega la respuesta a una pregunta, se sigue el final. Ese desplazamiento lo hace la app:
    // no aparta la cabecera (con ella, el botón de cerrar).
    if (following && !detachedRef.current) {
      autoHide.pause(FOLLOW_PAUSE);
      scroll.current?.scrollToEnd({ animated: true });
    }
  };

  const context = (
    <StudyContext book={book.id} chapter={chapter} verse={verse} onOpen={open} onOpenMap={openMap} />
  );
  const first = turns[0];
  const preguntas = turns.filter((t, i) => i > 0 && t.role === 'user').length;
  // Un estudio profundo convertido en sermón: el estudio y las preguntas de la persona pasan a «Preparar un mensaje».
  const aSermon = async () => {
    const e = estudioPrevio({ book: book.id, chapter, verse, cita: passage }, turns);
    if (!e) return;
    await prepararDesdeEstudio(e);
    navigate(() => router.push('/taller/preparar'), 'forward');
  };
  const retry = () => convs.retry(mode);
  // «Me ayudó», «Algo suena raro» y las preguntas que otros hicieron, cuando el estudio de todos ya está completo.
  // Las señales y preguntas frecuentes son de un versículo o del capítulo: no de un tramo elegido a mano.
  const signals = !hasta && !!first?.text && (busy ? turns.length > 1 : true) && (
    <StudySignals
      key={mode}
      pasaje={{ book: book.id, chapter, verse, word: word?.index, enfoque: mode }}
      frecuentes={settings.modo === 'general' && !word}
      colors={colors}
      onOpen={open}
      onCite={setPeek}
    />
  );
  const problem =
    error === NEEDS_CONNECTION ? (
                <View style={styles.waiting}>
                  <NeedsConnection title={tr('Estudiar con IA necesita internet')} intro={tr('La IA prepara el estudio en el servidor. Sin conexión puedes seguir leyendo, ver el texto original y las referencias que descargaste.')} />
                </View>
              ) : error === NEEDS_ACCOUNT ? (
                <View style={styles.waiting}>
                  <Welcome
                    kind="ia"
                    title={mode === 'devocional' ? 'Devocional guiado' : 'Estudia con IA'}
                    intro={
                      mode === 'devocional'
                        ? tr('Te ayuda a meditar el pasaje con preguntas, pistas para orar y un paso para hoy, sacados del texto. Solo necesitas una cuenta gratuita.')
                        : tr('Te explica el pasaje con el texto original y las referencias, y responde tus preguntas. Solo necesitas una cuenta gratuita.')
                    }
                    onReady={retry}
                  />
                </View>
              ) : error && (
                <View style={styles.waiting}>
                  <Text style={{ color: colors.text, textAlign: 'center' }}>{error}</Text>
                  {esTope(error) ? (
                    <SembrarTope error={error} colors={colors} />
                  ) : (
                    <Pressable
                      onPress={retry}
                      style={[styles.retry, { borderColor: colors.accent }]}
                    >
                      <Text style={{ color: colors.accent, fontWeight: '700' }}>{tr('Reintentar')}</Text>
                    </Pressable>
                  )}
                </View>
              );
  const waiting = busy && !turns[turns.length - 1]?.text;

  // Las preguntas de la persona y sus respuestas, en los dos modos, bajo «Tus preguntas».
  const mine = turns.length > 1 && (
    <View style={[styles.followUps, { borderColor: colors.border }]}>
      <View style={styles.mineHead}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.followKicker, { color: colors.accent }]}>{tr('TUS PREGUNTAS')}</Text>
          <Text style={[styles.mineHint, { color: colors.muted }]}>{tr('Se guardan en este dispositivo: solo tú las ves.')}</Text>
        </View>
        {!busy &&
          (clearing ? (
            <View style={styles.confirm}>
              <Pressable onPress={clearMine} hitSlop={6} accessibilityRole="button" accessibilityLabel={tr('Sí, borrar mis preguntas')}>
                <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>{tr('Borrar')}</Text>
              </Pressable>
              <Pressable onPress={() => setClearing(false)} hitSlop={6} accessibilityRole="button">
                <Text style={{ color: colors.muted, fontWeight: '600', fontSize: 13 }}>{tr('Cancelar')}</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={() => setClearing(true)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={tr('Borrar mis preguntas')}
              style={({ pressed }) => [styles.clear, { borderColor: colors.border }, pressed && { opacity: 0.6 }]}
            >
              <Text style={{ color: colors.muted, fontWeight: '600', fontSize: 12.5 }}>{tr('Borrar')}</Text>
            </Pressable>
          ))}
      </View>
      {turns.slice(1).map((turn, j) => {
        const i = j + 1;
        return turn.role === 'user' ? (
          <Appear key={i} style={[styles.question, { backgroundColor: colors.accentSoft }]}>
            <Text style={{ color: colors.text, fontSize: 15 }}>{turn.text}</Text>
          </Appear>
        ) : (
          <View key={i}>
            {turn.ayuda && <NoEstasSolo colors={colors} />}
            {!!turn.pasos?.length && <Investigacion pasos={turn.pasos} working={!turn.text && busy && i === turns.length - 1} colors={colors} />}
            {turn.text ? (
              <Markdown text={turn.text} colors={colors} escribiendo={busy && i === turns.length - 1} sources={turn.sources} onCite={setPeek} onOpenRef={open} />
            ) : (
              !turn.pasos?.length && (
                <View style={styles.waiting}>
                  <ActivityIndicator color={colors.accent} />
                  <Text style={{ color: colors.muted, marginTop: 10, textAlign: 'center' }}>{tr('Pensando por dónde buscar…')}</Text>
                </View>
              )
            )}
            {!!turn.text && (busy ? i < turns.length - 1 : true) && (
              <Appear>
                <Sources sources={turn.sources} text={turn.text} colors={colors} onOpen={open} />
              </Appear>
            )}
          </View>
        );
      })}
    </View>
  );

  return (
    <Modal transparent animationType="slide" visible={focused} onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.backdropTop} onPress={onClose} accessibilityLabel={tr('Cerrar estudio')} />
        <View style={[styles.sheet, { backgroundColor: colors.background, borderColor: colors.border }]}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, minHeight: 0, paddingBottom: teclado }}>
            {/* La cabecera va encima del texto y se aparta deslizándose: así no cambia el alto de lo que se desplaza.
                Antes encogía su alto, el área de lectura crecía o menguaba bajo el dedo y en Android eso contaba como
                desplazamiento: se apartaba, volvía y la pantalla subía y bajaba sin parar. */}
            <View style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
            <Animated.View
              style={
                barHeight
                  ? {
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      zIndex: 1,
                      backgroundColor: colors.background,
                      transform: [{ translateY: bar.interpolate({ inputRange: [0, 1], outputRange: [0, -barHeight] }) }],
                      opacity: bar.interpolate({ inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: 'clamp' }),
                    }
                  : undefined
              }
            >
              <View onLayout={(e) => setBarHeight(e.nativeEvent.layout.height)}>
                <View style={[styles.header, { borderColor: colors.border }, !word && { borderBottomWidth: 0, paddingBottom: 8 }]}>
                  <View style={{ flex: 1 }}>
                    <IconText icon={!word && mode === 'devocional' ? HeartIcon : SparkIcon} color={colors.accent} size={13}>
                      <Text style={[styles.kicker, { color: colors.accent }]}>
                        {word ? '¿POR QUÉ ESTA PALABRA?' : mode === 'devocional' ? 'DEVOCIONAL' : 'ESTUDIO PROFUNDO'}
                      </Text>
                    </IconText>
                    <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
                    <View style={styles.chips}>
                      <Pressable
                        onPress={() => setPicking(true)}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel={tr('Versión del estudio: {name}. Cambiar versión', { name: aiVersion.name })}
                        style={({ pressed }) => [styles.versionChip, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.6 }]}
                      >
                        <Text style={[styles.versionAbbr, { color: colors.accent }]}>{licensed ? licensed.abbr : aiVersion.abbr}</Text>
                        <Text style={[styles.versionText, { color: colors.muted }]} numberOfLines={1}>
                          {licensed ? tr('Versículos en tu versión') : tr('Cambiar versión')}
                        </Text>
                        <ChevronDownIcon color={colors.muted} size={13} />
                      </Pressable>
                      {given !== undefined && !word && (
                        <Pressable
                          onPress={() => setWhole(!whole)}
                          hitSlop={6}
                          accessibilityRole="button"
                          accessibilityLabel={whole ? (hastaDado ? tr('Estudiar solo los versículos {given}-{hastaDado}', { given, hastaDado }) : tr('Estudiar solo el versículo {given}', { given })) : tr('Estudiar todo el capítulo {chapter}', { chapter })}
                          style={({ pressed }) => [styles.versionChip, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.6 }]}
                        >
                          <Text style={[styles.versionText, { color: colors.muted }]} numberOfLines={1}>
                            {whole ? (hastaDado ? tr('Solo los versículos {given}-{hastaDado}', { given, hastaDado }) : tr('Solo el versículo {given}', { given })) : tr('Todo el capítulo')}
                          </Text>
                          <ChevronRightIcon color={colors.muted} size={13} />
                        </Pressable>
                      )}
                    </View>
                  </View>
                  <View style={styles.headActions}>
                    {!!first?.text && !busy && (
                      <Pressable
                        onPress={() => setSharing(true)}
                        hitSlop={10}
                        accessibilityRole="button"
                        accessibilityLabel={tr('Compartir o guardar este estudio')}
                        testID="compartir-estudio-boton"
                        style={({ pressed }) => pressed && { opacity: 0.6 }}
                      >
                        <ShareIcon color={colors.muted} size={21} />
                      </Pressable>
                    )}
                    <AmbienteBoton colors={colors} />
                    <Pressable onPress={onClose} hitSlop={12} accessibilityLabel={tr('Cerrar estudio')}>
                      <CloseIcon color={colors.muted} size={22} />
                    </Pressable>
                  </View>
                </View>
                {!word && <ModeSwitch mode={mode} onChange={switchMode} colors={colors} />}
              </View>
            </Animated.View>

            <ScrollView
              ref={scroll}
              style={{ flex: 1, minHeight: 0 }}
              contentContainerStyle={[styles.body, { paddingTop: styles.body.paddingTop + barHeight }]}
              scrollIndicatorInsets={{ top: barHeight }}
              scrollEventThrottle={16}
              onLayout={(e) => (viewHeight.current = e.nativeEvent.layout.height)}
              onTouchStart={grab}
              onScrollBeginDrag={grab}
              {...(Platform.OS === 'web' ? ({ onWheel: grab } as object) : null)}
              onScroll={(e) => {
                const y = e.nativeEvent.contentOffset.y;
                // Subir con la barra o el teclado también suelta el seguimiento: la app solo baja.
                if (following && y < scrollY.current - 2) setDetach(true);
                scrollY.current = y;
                if (following && !detachedRef.current) autoHide.pause(FOLLOW_PAUSE);
                autoHide.onScroll(e);
              }}
              onContentSizeChange={onContentSizeChange}
            >
              {mode === 'devocional' ? (
                <Devotional
                  key={`${book.id}.${chapter}.${verse}`}
                  book={book}
                  chapter={chapter}
                  verse={verse}
                  text={first?.text ?? ''}
                  sources={first?.sources ?? []}
                  version={aiVersion}
                  busy={busy && turns.length <= 1}
                  problem={turns.length <= 1 ? problem : null}
                  error={turns.length <= 1 ? error : null}
                  onOpen={open}
                  onCite={setPeek}
                  onStep={() => scroll.current?.scrollTo({ y: 0, animated: true })}
                />
              ) : null}
              {mode === 'devocional' && !!pensar && (
                <View style={[styles.pensar, { borderColor: colors.border }]} testID="devocional-pensar">
                  <Text style={[styles.kicker, { color: colors.muted }]}>{tr('PARA PENSAR HOY')}</Text>
                  <Text style={{ color: colors.text, fontSize: 17, lineHeight: 25, marginTop: 6, fontFamily: serif, fontStyle: 'italic' }}>{pensar}</Text>
                </View>
              )}
              {mode === 'devocional' && signals}
              {mode === 'devocional' && mine}
              {mode === 'devocional' && turns.length > 1 && problem}
              {mode === 'devocional' ? null : (
              <>
              {!word && (
                <StudyBackground book={book.id} bookName={book.name} chapter={chapter} verse={verse} />
              )}
              {/* El estudio profundo investiga antes de escribir (costumbres, temas, doctrina): se ve qué consulta. */}
              {!!first?.pasos?.length && (
                <Investigacion
                  pasos={first.pasos}
                  working={!first.text && busy && turns.length <= 1}
                  colors={colors}
                  hint={tr('Escribirá el estudio cuando termine de investigar.')}
                />
              )}
              {first?.text ? (
                <View>
                  <Markdown text={first.text} colors={colors} ornate escribiendo={busy && turns.length <= 1} sources={first.sources} onCite={setPeek} onOpenRef={open} />
                  {(busy ? turns.length > 1 : true) && (
                    <Appear>
                      <Sources sources={first.sources} text={first.text} colors={colors} onOpen={open} />
                    </Appear>
                  )}
                  {(busy ? turns.length > 1 : true) && context}
                  {signals}
                </View>
              ) : null}

              {waiting && turns.length <= 1 && !first?.pasos?.length && (
                <View style={styles.waiting}>
                  <ActivityIndicator color={colors.accent} />
                  <Text
                    style={{
                      color: colors.muted,
                      marginTop: 10,
                      textAlign: 'center',
                    }}
                  >
                    {word
                      ? tr('Comparando el {original} con la traducción y buscando dónde más aparece…', { original: original(book).name })
                      : mode === 'profundo'
                        ? tr('Preparando el estudio con el texto, el {original}, el diccionario y las referencias…', { original: original(book).name })
                        : tr('Preparando el estudio con el texto, el {original} y las referencias…', { original: original(book).name })}
                  </Text>
                </View>
              )}

              {mine}

              {problem}

              {error && !first?.text && context}

              {first?.text && !busy && turns.length === 1 && (
                <View style={styles.suggestions}>
                  {(word ? WORD_SUGGESTIONS : SUGGESTIONS).map((s) => (
                    <Pressable key={s} onPress={() => ask(s)} style={[styles.chip, { borderColor: colors.border }]}>
                      <Text style={{ color: colors.text, fontSize: 13 }}>{s}</Text>
                    </Pressable>
                  ))}
                  {!word && (
                    <Pressable
                      onPress={() => switchMode('devocional')}
                      style={[styles.chip, { borderColor: colors.accent, backgroundColor: colors.accentSoft }]}
                    >
                      <IconText icon={HeartIcon} color={colors.accent} size={14}>
                        <Text style={{ color: colors.accent, fontSize: 13, fontWeight: '700' }}>{tr('Hacer el devocional de este pasaje')}</Text>
                      </IconText>
                    </Pressable>
                  )}
                </View>
              )}

              {!word && first?.text && !busy && !first.cortada && (
                <Appear>
                  <Pressable
                    onPress={aSermon}
                    accessibilityRole="button"
                    accessibilityLabel={tr('Convertir este estudio en un sermón')}
                    style={({ pressed }) => [styles.aSermon, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.8 }]}
                  >
                    <View style={[styles.aSermonIcon, { backgroundColor: colors.accentSoft }]}>
                      <LecternIcon color={colors.accent} size={20} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.aSermonTitle, { color: colors.text }]}>{tr('Convertirlo en un sermón')}</Text>
                      <Text style={[styles.aSermonHint, { color: colors.muted }]}>
                        {preguntas
                          ? `Lleva el estudio y ${preguntas === 1 ? 'tu pregunta' : `tus ${preguntas} preguntas`} al Taller: la IA investiga más y te escribe un borrador.`
                          : tr('Lleva el estudio al Taller: la IA investiga más y te escribe un borrador. Tus preguntas también lo enriquecen.')}
                      </Text>
                    </View>
                    <ChevronRightIcon color={colors.muted} size={18} />
                  </Pressable>
                </Appear>
              )}
              </>
              )}

              {mode === 'profundo' && (
              <Text style={[styles.disclaimer, { color: colors.muted }]}>
                Generado con IA solo a partir de la {aiVersion.name}, el {original(book).name} de STEPBible, las referencias de
                OpenBible.info y los comentarios de la app; al responder preguntas también consulta teologías clásicas de dominio
                público (Hodge, Strong, Calvino…). Toca los números para ver de dónde sale cada idea.
                {licensed && tr(' La {abbr} tiene derechos de autor y no se le pasa a la IA: al tocar una cita ves el versículo en tu {abbr}.', { abbr: licensed.abbr })}
              </Text>
              )}
            </ScrollView>
            {following && detached && (
              <Appear style={styles.toEndWrap}>
                <Pressable
                  onPress={toEnd}
                  style={({ pressed }) => [
                    styles.toEnd,
                    { backgroundColor: colors.accent, opacity: pressed ? 0.85 : 1 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={tr('Ir al final de la respuesta')}
                >
                  <ArrowDownIcon color={colors.background} size={14} />
                  <Text style={[styles.toEndText, { color: colors.background }]}>{tr('Ir al final')}</Text>
                </Pressable>
              </Appear>
            )}
            </View>

            {peek && <SourcePeek source={peek} version={version} colors={colors} onOpen={open} onClose={() => setPeek(null)} />}

            {settings.modo === 'general' && !!first?.text && turns.length <= 1 && (
              <View style={[styles.shareRow, { backgroundColor: colors.background, borderTopColor: colors.border }]}>
                <Text style={[styles.shareText, { color: colors.muted }]}>
                  {settings.compartirPreguntas
                    ? tr('Tus preguntas pueden ayudar a otros a estudiar este pasaje: se guardan limpias y sin tu nombre.')
                    : tr('Tus preguntas no se comparten.')}
                </Text>
                <Pressable
                  onPress={() => update({ compartirPreguntas: !settings.compartirPreguntas })}
                  hitSlop={8}
                  accessibilityRole="switch"
                  aria-checked={settings.compartirPreguntas}
                >
                  <Text style={[styles.shareText, { color: colors.accent, fontWeight: '700' }]}>
                    {settings.compartirPreguntas ? tr('No compartir') : tr('Compartir')}
                  </Text>
                </Pressable>
              </View>
            )}

            {(mode === 'profundo' || !!first?.text) && (
              <AskBar
                value={question}
                onChange={setQuestion}
                onSend={() => ask(question)}
                placeholder={
                  word
                    ? tr('Pregunta sobre {greek}', { greek: word.greek })
                    : mode === 'devocional'
                      ? tr('¿Qué no entiendes de {title}?', { title })
                      : tr('Pregunta sobre {title}', { title })
                }
                busy={busy}
                onStop={turns.length > 1 ? () => convs.stop(mode) : undefined}
                disabled={!first?.text}
                colors={colors}
              />
            )}
          </KeyboardAvoidingView>
        </View>
      </View>
      {picking && (
        <VersionPicker
          versions={versions}
          estudio
          onClose={() => setPicking(false)}
        />
      )}
      <CompartirEstudio
        visible={sharing && focused}
        onClose={() => setSharing(false)}
        datos={{
          tipo: word ? 'palabra' : mode,
          titulo: title,
          pasaje: { book: book.id, chapter, ...(verse !== undefined && { verse }), ...(hasta && { hasta }) },
          version: aiVersion.id,
          turnos: turns,
        }}
      />
    </Modal>
  );
}

const MODES: { value: Enfoque; icon: (p: IconProps) => ReactNode; label: string; hint: string }[] = [
  { value: 'devocional', icon: HeartIcon, label: 'Devocional', hint: 'Lee, medita, vive y ora · unos 10 minutos' },
  { value: 'profundo', icon: SparkIcon, label: 'Profundo', hint: 'Original, costumbres, diccionario y pasajes de toda la Biblia' },
];

/** Selector entre el devocional guiado y el estudio profundo: una píldora con el modo activo resaltado. */
function ModeSwitch({ mode, onChange, colors }: { mode: Enfoque; onChange: (m: Enfoque) => void; colors: Colors }) {
  return (
    <View style={[styles.modeWrap, { borderColor: colors.border }]}>
      <View style={[styles.modes, { backgroundColor: colors.surface, borderColor: colors.border }]} accessibilityRole="tablist">
        {MODES.map((m) => {
          const on = m.value === mode;
          return (
            <Pressable
              key={m.value}
              onPress={() => onChange(m.value)}
              style={({ pressed }) => [styles.mode, on && { backgroundColor: colors.accent }, pressed && !on && { opacity: 0.6 }]}
              accessibilityRole="tab"
              aria-selected={on}
              accessibilityLabel={`${m.label}: ${m.hint}`}
            >
              <IconText icon={m.icon} color={on ? colors.surface : colors.text} size={15}>
                <Text style={[styles.modeLabel, { color: on ? colors.surface : colors.text }]} numberOfLines={1}>
                  {m.label}
                </Text>
              </IconText>
            </Pressable>
          );
        })}
      </View>
      {/* El devocional ya muestra su paso y su tiempo; el profundo dice qué trae. */}
      {mode === 'profundo' && <Text style={[styles.modeHint, { color: colors.muted }]}>{MODES[1].hint}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  pensar: { marginTop: 20, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth },
  aSermon: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 16, marginTop: 22 },
  aSermonIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  aSermonTitle: { fontFamily: serif, fontSize: 18, lineHeight: 24 },
  aSermonHint: { fontSize: 13, lineHeight: 19, marginTop: 2 },
  toEndWrap: { position: 'absolute', bottom: 12, left: 0, right: 0, alignItems: 'center' },
  toEnd: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  toEndText: { fontSize: 13, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  backdropTop: { height: '6%', minHeight: 32 },
  sheet: {
    flex: 1,
    minHeight: 0,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
    overflow: 'hidden',
  },
  headActions: { flexDirection: 'row', alignItems: 'center', gap: 14, alignSelf: 'flex-start' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modeWrap: { paddingHorizontal: 20, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  modes: { flexDirection: 'row', borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, padding: 3, gap: 3 },
  mode: { flex: 1, borderRadius: 19, paddingVertical: 9, alignItems: 'center' },
  modeLabel: { fontSize: 14, fontWeight: '700' },
  modeHint: { fontSize: 12, textAlign: 'center', marginTop: 8 },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  title: { fontSize: 22, fontFamily: serif, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 },
  versionChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingLeft: 9,
    paddingRight: 8,
    paddingVertical: 4,
    maxWidth: '100%',
  },
  versionAbbr: { fontFamily: serif, fontSize: 13, fontWeight: '700' },
  versionText: { fontSize: 12, flexShrink: 1 },
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 },
  question: {
    alignSelf: 'flex-end',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 20,
    maxWidth: '85%',
  },
  waiting: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 24 },
  followUps: { marginTop: 28, paddingTop: 20, borderTopWidth: StyleSheet.hairlineWidth },
  followKicker: { fontSize: 12, fontWeight: '800', letterSpacing: 1.5 },
  mineHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 2 },
  mineHint: { fontSize: 12, marginTop: 2 },
  clear: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4 },
  confirm: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  retry: {
    marginTop: 12,
    borderWidth: 1.5,
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  suggestions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 16,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  shareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  shareText: { fontSize: 12, lineHeight: 16, flexShrink: 1 },
  disclaimer: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 24,
    textAlign: 'center',
  },
});
