// El pódcast de Ana y Tomás: un reproductor y la transcripción, que se ilumina y avanza con lo que suena. Lo usan el
// resumen de un capítulo (/podcast/juan/3) y la historia de una palabra (/palabras/jesed/podcast).
// Suena con voces naturales (ElevenLabs) por defecto: al preparar el guion se manda a grabar en seguida, y si ya
// estaba preparado, al tocar «Escuchar». Mientras se graba se puede escuchar ya con la voz del teléfono (y pasa sola a
// la grabación desde la misma frase). Cuando la cuenta llega a su límite del día o no hay cuenta, suena con la voz del
// teléfono y una línea dice por qué.
// Escribir el guion y grabar las voces se ven como un solo proceso (PreparandoPodcast): una tarjeta con sus pasos y una
// barra de principio a fin, y al terminar empieza a sonar solo, sin otro toque.
import { router } from 'expo-router';
import { ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PlayIcon } from '@/components/audioIcons';

import { TalkIcon } from '@/components/icons';
import { Sources } from '@/components/StudyPanel';
import PreparandoPodcast, { FasePodcast } from '@/components/PreparandoPodcast';
import { ToolFooter, ToolState } from '@/components/ToolState';
import { IconText } from '@/components/comunidad/ui';
import SembrarTrasPodcast from '@/components/SembrarTrasPodcast';
import SembrarVoces from '@/components/SembrarVoces';
import { VersionPodcast, useHerramienta } from '@/lib/herramientas';
import {
  RemoteRecording,
  chapterTime,
  closeAudio,
  currentVerse,
  getPlayer,
  playRecordedPodcast,
  playSpeech,
  seekChapter,
  sonar,
  toggle,
  useAudio,
} from '@/lib/audio';
import { Line, SPEAKERS, minutes, parseScript } from '@/lib/podcast';
import { EstadoGrabacion, useCuotaVoces, usePodcastGrabado } from '@/lib/podcastGrabado';
import { publicarExtras, retirarExtras } from '@/lib/podcastExtras';
import { Colors, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';
import { hrefDeCita } from '@/lib/destinoFuente';

import { t as tr } from '@/lib/i18n';
type Props = {
  /** Clave en el reproductor: el libro («jhn») o, para una palabra, «palabra:jesed» con capítulo 0. */
  book: string;
  chapter: number;
  title: string;
  kicker?: string;
  subtitle: string;
  tool: ReturnType<typeof useHerramienta>;
  /** En qué versión se escribió y se graba (cada versión libre tiene su guion y su grabación). */
  version: VersionPodcast;
  /** Grabado con voces naturales y guardado en la app (public/audio/podcast). */
  recorded: boolean;
  palabra?: string;
  waiting: string;
  /** Lo que va arriba del título (por ejemplo, la palabra en el original). */
  header?: React.ReactNode;
  /** De dónde salió el guion, debajo de las fuentes. */
  disclaimer?: string;
  /** Se llegó desde el capítulo de al lado: empieza a sonar en cuanto está listo. */
  seguir?: boolean;
};

export default function PodcastView({
  book: bookId,
  chapter,
  title,
  kicker,
  subtitle,
  tool,
  version,
  recorded,
  palabra,
  waiting,
  header,
  disclaimer,
  seguir,
}: Props) {
  const colors = useColors();
  const lines = useMemo(() => parseScript(tool.text), [tool.text]);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const positions = useRef<Record<number, number>>({});
  const listY = useRef(0);

  const grabado = usePodcastGrabado(bookId, chapter, palabra, version.id, tool.done ? tool.text : undefined);
  // Ya grabado con voces naturales (en la app o bajo demanda): el reproductor suena con esas voces y no con las del
  // dispositivo. Mientras se pregunta al servidor, el botón espera para no cambiar de voz a mitad.
  const natural = recorded ? {} : grabado.estado === 'listo' ? { remote: grabado } : null;
  const ready = tool.done && lines.length > 0 && (recorded || grabado.estado !== 'cargando');
  const player = usePodcastPlayer(bookId, chapter, title, lines, natural);
  const colorOf = (speaker: string) => (speaker === 'ana' ? colors.accent : colors.greek);

  // Al pasar de capítulo, el nuevo empieza solo en cuanto su guion (y su grabación, si la hay) está listo.
  const arranco = useRef(false);
  useEffect(() => {
    if (!seguir || !ready || arranco.current) return;
    arranco.current = true;
    player.jump(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seguir, ready]);

  // Voces naturales por defecto. Se manda a grabar sola si el guion se preparó en esta visita (o se llegó desde el
  // capítulo de al lado); si no, al tocar «Escuchar». Una sola vez por guion.
  const { record } = grabado;
  const pedida = useRef(false);
  /** Se tocó «Escuchar» y se espera la grabación: suena sola en cuanto esté. */
  const quiere = useRef(false);
  /** Se graba en esta visita y, al estar, suena sola (aunque nadie haya tocado «Escuchar»). */
  const alTerminar = useRef(false);
  /** El guion que se mandó a grabar en esta visita (otro guion, otra versión: se puede volver a mandar). */
  const [enviado, setEnviado] = useState<string | null>(null);
  const enCamino = enviado === tool.text;
  useEffect(() => {
    pedida.current = false;
    alTerminar.current = false;
  }, [tool.text]);
  const grabar = () => {
    if (pedida.current) return;
    pedida.current = true;
    alTerminar.current = true;
    setEnviado(tool.text);
    record();
  };
  useEffect(() => {
    if (recorded || !ready || grabado.estado !== 'ninguno') return;
    if (tool.pedido || seguir) grabar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorded, ready, grabado.estado, seguir, tool.pedido]);
  const escribiendo = tool.busy && !tool.error && !tool.done;
  const cuota = useCuotaVoces(!recorded && (escribiendo || (ready && grabado.estado === 'ninguno')));

  const escuchar = () => {
    if (!natural && grabado.estado === 'ninguno') {
      quiere.current = true;
      grabar();
      return;
    }
    player.toggle();
  };
  // Mientras se graba, se puede escuchar ya con la voz del teléfono.
  const yaConElTelefono = () => {
    quiere.current = false;
    alTerminar.current = false;
    player.jump(0);
  };

  // Un solo progreso: guion → voces → listo. Se graba sola si el guion se escribe ahora (o se llegó desde el capítulo de
  // al lado), así que mientras se pregunta al servidor la tarjeta ya está en «grabando» y no asoma un «Escuchar» suelto.
  const vaAGrabar = !recorded && (tool.pedido || !!seguir || enCamino);
  const sinVocesHoy = !!cuota && !cuota.cuida && cuota.quedan <= 0;
  const fase: FasePodcast | null = escribiendo
    ? lines.length || tool.text
      ? 'escribiendo'
      : 'leyendo'
    : tool.done && lines.length > 0 && !recorded && (grabado.estado === 'grabando' || (vaAGrabar && (grabado.estado === 'cargando' || grabado.estado === 'ninguno')))
      ? 'grabando'
      : null;
  const desdeGuion = useMarca(fase === 'leyendo' || fase === 'escribiendo');
  const marcaVoces = useMarca(fase === 'grabando');
  const desdeVoces = grabado.estado === 'grabando' ? grabado.desde : marcaVoces;
  // Al terminar de grabar, la tarjeta se queda un momento en «Listo» mientras empieza a sonar.
  const [despedida, setDespedida] = useState(false);
  const seVeia = useRef(false);
  const visible = !!fase && !player.started;
  useEffect(() => {
    const antes = seVeia.current;
    seVeia.current = visible;
    if (antes && !fase && grabado.estado === 'listo') {
      setDespedida(true);
      const t = setTimeout(() => setDespedida(false), 2200);
      return () => clearTimeout(t);
    }
  }, [visible, fase, grabado.estado]);
  const conVoces = fase === 'grabando' || despedida || (!recorded && !sinVocesHoy);

  // El reproductor de abajo enseña cómo va la grabación mientras suena con la voz del dispositivo.
  const errorGrabado = grabado.estado === 'error' ? grabado.error : '';
  const motivoGrabado = grabado.estado === 'error' ? grabado.motivo : undefined;
  const desdeGrabado = grabado.estado === 'grabando' ? grabado.desde : 0;
  useEffect(() => {
    if (recorded || !ready) return;
    const estado: EstadoGrabacion | null =
      grabado.estado === 'error'
        ? { estado: 'error', error: errorGrabado, motivo: motivoGrabado }
        : grabado.estado === 'grabando'
          ? { estado: 'grabando', desde: desdeGrabado }
          : grabado.estado === 'listo'
            ? null
            : { estado: grabado.estado };
    if (!estado) return;
    publicarExtras({ book: bookId, chapter, grabado: estado, record });
    return () => retirarExtras(bookId, chapter);
  }, [bookId, chapter, recorded, ready, grabado.estado, errorGrabado, motivoGrabado, desdeGrabado, record]);

  // Si termina de grabarse con voces naturales mientras suena con la voz del dispositivo, sigue en la grabación desde la
  // misma intervención.
  const remota = natural?.remote;
  // Quien tocó «Escuchar» y esperó la grabación la oye en cuanto está.
  // También suena sola si se grabó en esta visita (el guion se acaba de escribir): ya no hace falta otro toque.
  useEffect(() => {
    if (!remota || !(quiere.current || alTerminar.current) || player.started) return;
    quiere.current = false;
    alTerminar.current = false;
    player.jump(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remota?.url]);
  // Si hoy no se puede grabar (límite, sin cuenta, un fallo), quien tocó «Escuchar» no espera: suena con el teléfono.
  const fallo = grabado.estado === 'error';
  useEffect(() => {
    if (!fallo || !quiere.current || player.started) return;
    quiere.current = false;
    player.jump(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fallo]);
  const audioAhora = useAudio();
  const conVozDelDispositivo =
    audioAhora.open && audioAhora.kind === 'podcast' && audioAhora.book === bookId && audioAhora.chapter === chapter && audioAhora.speech;
  useEffect(() => {
    if (!remota || !conVozDelDispositivo) return;
    playRecordedPodcast(bookId, chapter, title, { remote: remota, lines, from: conVozDelDispositivo.index });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remota?.url]);

  // Llegó a la última intervención: al final se invita (una vez al mes) a sembrar el próximo.
  const [alFinal, setAlFinal] = useState(false);
  useEffect(() => {
    if (ready && player.started && lines.length > 1 && player.index >= lines.length - 1) setAlFinal(true);
  }, [ready, player.started, player.index, lines.length]);

  // Sigue la intervención que suena
  useEffect(() => {
    const y = positions.current[player.index];
    if (player.playing && y !== undefined && player.index > 0)
      scroll.current?.scrollTo({
        y: Math.max(0, listY.current + y - 160),
        animated: true,
      });
  }, [player.index, player.playing]);

  const open = (ref: string) => {
    // El pódcast sigue sonando en la barra mientras se lee el versículo.
    navigate(() => router.push(hrefDeCita(ref) as never), 'forward');
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView ref={scroll} contentContainerStyle={styles.content}>
        {header}
        {kicker && (
          <IconText icon={TalkIcon} color={colors.accent} size={14}>
            <Text style={[styles.kicker, { color: colors.accent }]}>{kicker}</Text>
          </IconText>
        )}
        <Text style={[styles.title, { color: colors.text, fontFamily: serif }]}>{title}</Text>
        <Text style={{ color: colors.muted, marginTop: 4 }}>
          {subtitle}
          {` · ${version.sigla}`}
          {ready ? tr(' · unos {minutes} min', { minutes: minutes(lines) }) : ''}
        </Text>

        {/* El reproductor es la barra de abajo; aquí solo se empieza. Mientras suena, la transcripción lo sigue. */}
        {/* Mientras se escribe el guion, la tarjeta de abajo dice en qué va: el botón aparece cuando hay algo que escuchar. */}
        {visible || despedida ? (
          <PreparandoPodcast
            colors={colors}
            fase={fase && !despedida ? fase : 'listo'}
            desdeGuion={desdeGuion}
            desdeVoces={desdeVoces}
            conVoces={conVoces}
            retomando={tool.retomando}
            palabra={!!palabra}
            onTelefono={yaConElTelefono}
          />
        ) : (
          !player.started &&
          !escribiendo && (
          <Empezar
            colors={colors}
            ready={ready}
            loading={player.loading}
            natural={!!natural}
            grabado={grabado}
            quedan={cuota && !cuota.cuida ? cuota.quedan : null}
            onEscuchar={escuchar}
            onReintentar={() => {
              pedida.current = false;
              quiere.current = true;
              grabar();
            }}
          />
          )
        )}

        {!fase && <ToolState colors={colors} busy={tool.busy} error={tool.error} waiting={lines.length ? null : waiting} onRetry={tool.retry} />}

        <View style={{ marginTop: 16 }} onLayout={(e) => (listY.current = e.nativeEvent.layout.y)}>
          {lines.map((line, i) => {
            const on = ready && i === player.index;
            return (
              <Pressable
                key={i}
                onPress={() => ready && player.jump(i)}
                onLayout={(e) => (positions.current[i] = e.nativeEvent.layout.y)}
                style={[styles.line, on && { backgroundColor: colors.accentSoft }]}
                accessibilityHint={tr('Escuchar desde aquí')}
              >
                <Text style={[styles.speaker, { color: colorOf(line.speaker) }]}>{SPEAKERS[line.speaker]}</Text>
                <Text
                  style={{
                    color: colors.text,
                    fontSize: 16,
                    lineHeight: 24,
                    flex: 1,
                  }}
                >
                  {line.text}
                  {line.cites.map((n) => (
                    <Text
                      key={n}
                      style={{
                        color: colors.accent,
                        fontSize: 11,
                        fontWeight: '700',
                      }}
                    >
                      {' '}
                      {n}
                    </Text>
                  ))}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {alFinal && <SembrarTrasPodcast colors={colors} />}

        {/* Las voces naturales llevan su crédito aquí (el reproductor de abajo ya no lo repite, para ocupar menos). */}
        {grabado.estado === 'listo' && !!grabado.credito && (
          <Text style={[styles.credito, { color: colors.muted }]}>{grabado.credito}</Text>
        )}
        {tool.done && !!tool.sources.length && <Sources sources={tool.sources} colors={colors} onOpen={open} />}
        <ToolFooter
          colors={colors}
          done={tool.done}
          text={disclaimer}
          onRegenerate={() => {
            player.stop();
            tool.regenerate();
          }}
        />
      </ScrollView>
    </View>
  );
}

/**
 * El comienzo: «Escuchar» con qué voces sonará. Si hoy no toca (límite, sin cuenta), una línea dice por qué. Mientras se
 * escribe o se graba, en su lugar va la tarjeta de PreparandoPodcast.
 */
function Empezar({
  colors,
  ready,
  loading,
  natural,
  grabado,
  quedan,
  onEscuchar,
  onReintentar,
}: {
  colors: Colors;
  ready: boolean;
  loading: boolean;
  natural: boolean;
  grabado: EstadoGrabacion;
  quedan: number | null;
  onEscuchar: () => void;
  onReintentar: () => void;
}) {
  const conTelefono = grabado.estado === 'error';
  const detalle = natural || !conTelefono ? `Con voces naturales${quedan != null && !natural ? ` · te quedan ${quedan} hoy` : ''}` : 'Con la voz del teléfono';
  return (
    <View style={{ marginTop: 18, gap: 10 }}>
      <Pressable
        onPress={onEscuchar}
        disabled={!ready || loading}
        accessibilityRole="button"
        accessibilityLabel={ready ? tr('Escuchar') : tr('Preparando')}
        accessibilityHint={ready ? detalle : undefined}
        style={({ pressed }) => [styles.start, { backgroundColor: ready ? colors.accent : colors.border }, pressed && styles.pressed]}
      >
        {!ready || loading ? <ActivityIndicator color={colors.surface} /> : <PlayIcon color={colors.surface} size={22} />}
        <View>
          <Text style={[styles.startText, { color: colors.surface }]}>{ready ? 'Escuchar' : 'Preparando…'}</Text>
          {ready && <Text style={[styles.startDetail, { color: colors.surface }]}>{detalle}</Text>}
        </View>
      </Pressable>
      {ready && grabado.estado === 'error' && (
        <View style={styles.motivo}>
          <Text style={[styles.motivoTexto, { color: colors.muted }]}>
            {grabado.motivo === 'sinCuenta'
              ? tr('Entra con tu cuenta gratuita para oírlo con voces naturales.')
              : grabado.motivo === 'limite'
                ? grabado.error
                : tr('No se pudo grabar con voces naturales.')}
          </Text>
          {!grabado.motivo && (
            <Pressable onPress={onReintentar} hitSlop={8} accessibilityRole="button">
              <Text style={[styles.motivoEnlace, { color: colors.accent }]}>{tr('Intentar otra vez')}</Text>
            </Pressable>
          )}
          {grabado.motivo === 'limite' && grabado.sostener && <SembrarVoces que="pódcasts" hechos={grabado.hechos} colors={colors} />}
        </View>
      )}
    </View>
  );
}

/**
 * El pódcast suena en el reproductor único; esta pantalla solo muestra y mueve la intervención actual. Con voces
 * naturales es una grabación (la intervención sale de sus tiempos); si no, lo lee la voz del dispositivo.
 */
function usePodcastPlayer(book: string, chapter: number, title: string, lines: Line[], natural: { remote?: RemoteRecording } | null) {
  const audio = useAudio();
  const here = audio.open && audio.kind === 'podcast' && audio.book === book && audio.chapter === chapter;
  const speech = here ? audio.speech : null;
  const file = here && !speech && natural ? audio : null;
  const recording = file?.audio ?? null;
  const at = useRecordingLine(!!recording);

  if (!natural) {
    const jump = (i: number) => playSpeech(book, chapter, title, lines, clamp(i, lines));
    return {
      index: speech?.index ?? 0,
      started: !!speech,
      playing: speech?.playing ?? false,
      loading: false,
      toggle: () => (speech ? toggle() : jump(0)),
      jump,
      stop: () => speech && closeAudio(),
    };
  }
  const jump = (i: number) => {
    const to = clamp(i, lines);
    if (!recording)
      return playRecordedPodcast(book, chapter, title, {
        remote: natural.remote,
        lines,
        from: to,
      });
    seekChapter(recording.timestamps[to]?.[1] ?? 0);
    if (!getPlayer().playing) sonar();
  };
  return {
    index: recording ? at.index : 0,
    started: !!recording,
    playing: !!recording && at.playing,
    loading: !!file?.loading,
    toggle: () => (recording ? toggle() : !file?.loading && jump(0)),
    jump,
    stop: () => file && closeAudio(),
  };
}

/** Cuándo se encendió `activo` (se queda con esa hora mientras siga encendido). */
function useMarca(activo: boolean) {
  const [marca, setMarca] = useState(() => Date.now());
  const antes = useRef(activo);
  useEffect(() => {
    if (activo && !antes.current) setMarca(Date.now());
    antes.current = activo;
  }, [activo]);
  return marca;
}

const clamp = (i: number, lines: Line[]) => Math.max(0, Math.min(lines.length - 1, i));

/** La intervención que suena en la grabación. Solo cambia de estado cuando cambia de intervención o se pausa. */
function useRecordingLine(active: boolean) {
  const [at, setAt] = useState({ index: 0, playing: false });
  useEffect(() => {
    if (!active) return;
    const p = getPlayer();
    const update = () => {
      const index = currentVerse(chapterTime(p.currentTime)) ?? 0;
      setAt((prev) => (prev.index === index && prev.playing === p.playing ? prev : { index, playing: p.playing }));
    };
    update();
    const sub = p.addListener('playbackStatusUpdate', update);
    return () => sub.remove();
  }, [active]);
  return at;
}

const styles = StyleSheet.create({
  content: {
    padding: 20,
    paddingBottom: 64,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  title: { fontSize: 30, marginTop: 4 },
  start: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    alignSelf: 'flex-start',
    height: 56,
    paddingLeft: 18,
    paddingRight: 24,
    borderRadius: 28,
  },
  startText: { fontSize: 16, fontWeight: '700' },
  startDetail: { fontSize: 12, opacity: 0.8 },
  pressed: { opacity: 0.7, transform: [{ scale: 0.96 }] },
  credito: { fontSize: 12, textAlign: 'center', marginTop: 18 },
  motivo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 4 },
  motivoTexto: { fontSize: 12.5, lineHeight: 18, flexShrink: 1 },
  motivoEnlace: { fontSize: 12.5, fontWeight: '700' },
  line: {
    flexDirection: 'row',
    gap: 10,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginHorizontal: -10,
  },
  speaker: { width: 52, fontWeight: '700', fontSize: 13, marginTop: 3 },
});
