import { useAudioPlayerStatus } from 'expo-audio';
import { router, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  AudioKind,
  AudioState,
  AvisoSonido,
  cerrarAvisoSonido,
  chapterDuration,
  chapterTime,
  closeAudio,
  currentVerse,
  getPlayer,
  playChapter,
  playDramatized,
  playDramatizedRemote,
  playOriginal,
  recordingId,
  seekBy,
  seekChapter,
  setLocation,
  setRate,
  setSoloVoces,
  setVersion,
  speakerNow,
  toggle,
  useAudio,
  useCatalog,
  useSpoken,
} from '@/lib/audio';
import { RouteIcon } from '@/components/icons';
import { getInterlinear, getPlaces, Word } from '@/lib/data';
import { journeysFor, recorridoHref } from '@/lib/recorridos';
import { Colors, serif, useColors } from '@/lib/theme';
import { fixedInTransition, navigate } from '@/lib/transition';
import { SPEAKERS } from '@/lib/podcast';
import { useExtrasPodcast } from '@/lib/podcastExtras';
import { Vecino, irAlVecino, useVecinos } from '@/lib/podcastVecinos';
import { type Dramatizado, consultarDrama } from '@/lib/dramaGrabado';
import { capituloVecino, empezarEscucha, escucharCapitulo, terminarEscucha, useEscuchaCompleta } from '@/lib/escuchaCompleta';
import { chapterHref } from '@/lib/routes';
import { useVersionPodcast } from '@/lib/herramientas';
import { FinalEscucha, PasosEscucha, PuenteConversacion } from './EscuchaCompletaBar';
import PodcastAjustes from './PodcastAjustes';
import PodcastPreguntas, { abrirPreguntasPodcast } from './PodcastPreguntas';

import {
  BackIcon,
  CallIcon,
  CloseIcon,
  DramaIcon,
  ForwardIcon,
  ListenIcon,
  NextChapterIcon,
  OriginalIcon,
  PauseIcon,
  PlayIcon,
  PrevChapterIcon,
  SkipBackIcon,
  SkipForwardIcon,
  TalkIcon,
} from './audioIcons';
import { usePantallaEncendida } from '@/lib/pantalla';

import { t as tr } from '@/lib/i18n';
const RATES = [1, 1.25, 1.5, 0.75];
// En la lengua original también se puede ir a media velocidad, para repetir palabra por palabra.
const ORIGINAL_RATES = [1, 0.75, 0.5];

const KIND_ICON: Record<AudioKind, typeof ListenIcon> = { lectura: ListenIcon, dramatizado: DramaIcon, podcast: TalkIcon, original: OriginalIcon };

const clock = (s: number) => {
  const t = Math.max(0, Math.floor(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

/** Reproductor único, encima de la barra de abajo: lectura, dramatizado y pódcast. Sigue sonando al cambiar de pantalla. */
export default function AudioBar() {
  const audio = useAudio();
  const path = usePathname();
  // Mientras se escucha, la pantalla no se apaga
  usePantallaEncendida(audio.open);

  useEffect(() => setLocation(path), [path]);

  if (!audio.open) return null;
  // El mapa que sigue la lectura ya trae sus controles para el capítulo que suena
  if (audio.book && audio.kind !== 'podcast' && path === recorridoHref(audio.book, audio.chapter)) return null;
  return <Bar />;
}

function Bar() {
  const colors = useColors();
  const audio = useAudio();
  const catalog = useCatalog();
  const status = useAudioPlayerStatus(getPlayer());
  const [width, setWidth] = useState(0);
  const [picking, setPicking] = useState(false);
  const path = usePathname();
  const [mappable, setMappable] = useState(false);
  useEffect(() => {
    setMappable(false);
    if (!audio.book) return;
    if (journeysFor(audio.book, audio.chapter).length) setMappable(true);
    else getPlaces(audio.book, audio.chapter).then((p) => setMappable(p.length > 0), () => {});
  }, [audio.book, audio.chapter]);
  const onMap = path.startsWith('/recorrido/');
  // La escucha completa del capítulo que suena (capítulo → conversación → preguntas).
  const escuchaTodo = useEscuchaCompleta();
  const escucha = escuchaTodo && escuchaTodo.book === audio.book && escuchaTodo.chapter === audio.chapter ? escuchaTodo : null;
  const versionPodcast = useVersionPodcast().id;
  const cerrar = () => {
    terminarEscucha();
    closeAudio();
  };

  // Se pasa al capítulo de al lado desde aquí, en cualquier pantalla: en el pódcast, a su pódcast; en lo demás, a lo
  // mismo que suena (el dramatizado, si el siguiente no lo tiene, cae en la lectura).
  const vecinos = useVecinos(audio.book, audio.chapter);
  const capitulos = !!(vecinos.anterior || vecinos.siguiente);
  const extras = useExtrasPodcast(audio.kind === 'podcast' ? audio.book : null, audio.chapter);
  const pasar = (v: Vecino | undefined, step: 1 | -1) => {
    if (!v || !audio.book) return;
    if (audio.kind === 'podcast') {
      closeAudio();
      irAlVecino(v, path.startsWith('/podcast/'));
      return;
    }
    const desde = { book: audio.book, chapter: audio.chapter };
    const kind = audio.kind;
    capituloVecino(desde.book, desde.chapter, step).then((sig) => {
      if (!sig) return;
      // Si se está leyendo el capítulo que suena, la pantalla lo acompaña.
      if (path === chapterHref(desde.book, desde.chapter)) router.replace(chapterHref(sig.book, sig.chapter) as never);
      if (escucha) empezarEscucha(sig.book, sig.chapter, sig.title, versionPodcast);
      else escucharCapitulo(sig.book, sig.chapter, sig.title, { version: versionPodcast, prefiere: kind === 'lectura' || kind === 'original' ? kind : 'dramatizado' });
    }, () => {}); // Sin conexión y sin la lista de libros guardada: el botón no hace nada, como sin capítulo siguiente.
  };

  const speech = audio.speech;
  const file = audio.audio;
  const playing = speech ? speech.playing : status.playing;
  const now = file ? chapterTime(status.currentTime) : 0;
  const total = file ? chapterDuration(status.duration) : 0;
  const progress = speech ? (speech.index + 1) / Math.max(1, speech.lines.length) : total ? now / total : 0;
  const verse = audio.kind !== 'podcast' ? currentVerse(now) : null;
  const podcastLines = speech?.lines ?? file?.lines ?? [];
  const others =
    audio.kind === 'lectura' && file?.version
      ? audio.versions.filter((v) => v.id !== file.version!.id && v[file.testament ?? 'nt'])
      : [];
  const id = audio.book ? recordingId(audio.book, audio.chapter) : '';
  // Un dramatizado hecho a pedido no está en el catálogo: mientras suena, su modo sigue a la vista.
  const handMade = catalog.dramatizado.includes(id);
  // Un dramatizado hecho a pedido tampoco está en el catálogo: se pregunta si ya existe para ofrecerlo primero.
  const [hallado, setHallado] = useState<{ id: string; drama: Dramatizado } | null>(null);
  const buscaDrama = !!audio.book && audio.kind !== 'podcast' && !handMade;
  useEffect(() => {
    if (!buscaDrama || !audio.book) return;
    const controller = new AbortController();
    const clave = `${id}:${versionPodcast}`;
    consultarDrama(audio.book, audio.chapter, versionPodcast, controller.signal)
      .then((d) => d.estado === 'listo' && setHallado({ id: clave, drama: d }))
      .catch(() => {});
    return () => controller.abort();
  }, [buscaDrama, audio.book, audio.chapter, id, versionPodcast]);
  const aPedido = buscaDrama && hallado?.id === `${id}:${versionPodcast}` ? hallado.drama : null;
  const hasDrama = handMade || !!aPedido || audio.kind === 'dramatizado';
  const hasOriginal = catalog.original.includes(id);
  const ready = !!speech || (!!file && !audio.loading);
  const Icon = KIND_ICON[audio.kind];
  const letter = file?.language === 'hebreo' ? 'א' : 'α';
  const step = speech ? 1 : audio.kind === 'original' ? 5 : 10;
  const rates = audio.kind === 'original' ? ORIGINAL_RATES : RATES;
  // El dramatizado va primero (Mike, 2026-12-04).
  const modes = [
    ...(hasDrama
      ? [
          [
            'dramatizado',
            tr('Dramatizado'),
            () =>
              handMade
                ? playDramatized(audio.book!, audio.chapter, audio.title)
                : aPedido && playDramatizedRemote(audio.book!, audio.chapter, audio.title, aPedido),
          ] as const,
        ]
      : []),
    ['lectura', tr('Lectura'), () => playChapter(audio.book!, audio.chapter, audio.title)] as const,
    ...(hasOriginal
      ? [['original', isHebrew(audio.book) ? tr('Hebreo') : tr('Griego'), () => playOriginal(audio.book!, audio.chapter, audio.title)] as const]
      : []),
  ];

  const rateButton = (
    <Pressable
      onPress={() => setRate(rates[(rates.indexOf(audio.rate) + 1) % rates.length])}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`Velocidad ${audio.rate}×. Cambiar`}
      style={({ pressed }) => [styles.rate, { borderColor: colors.border }, pressed && styles.pressed]}
    >
      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>{audio.rate}×</Text>
    </Pressable>
  );
  const chapterButton = (v: Vecino | undefined, next: boolean) => (
    <Pressable
      onPress={() => pasar(v, next ? 1 : -1)}
      disabled={!v}
      hitSlop={6}
      accessibilityRole="button"
      // Sin repetir «Capítulo siguiente», que ya nombra la flecha del lector.
      accessibilityLabel={v ? (audio.kind === 'podcast' ? `Pódcast del capítulo ${next ? 'siguiente' : 'anterior'}: ${v.label}` : `Escuchar ${v.label}, ${next ? 'el siguiente' : 'el anterior'}`) : undefined}
      style={({ pressed }) => [styles.small, pressed && styles.pressed]}
    >
      {next ? <NextChapterIcon color={v ? colors.text : colors.border} size={22} /> : <PrevChapterIcon color={v ? colors.text : colors.border} size={22} />}
    </Pressable>
  );

  return (
    <View style={[styles.bar, { backgroundColor: colors.surface, borderColor: colors.border }, fixedInTransition('audio')]}>
      <View style={styles.head}>
        <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
          <Icon color={colors.accent} size={18} {...(audio.kind === 'original' ? { letter } : {})} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.text, fontFamily: serif }]} numberOfLines={1}>
            {audio.title}
            {verse ? <Text style={{ color: colors.accent, fontFamily: undefined, fontSize: 13 }}>{`  ·  v. ${verse}`}</Text> : null}
          </Text>
          <Subtitle audio={audio} now={now} colors={colors} canPick={others.length > 0} onPick={() => setPicking(!picking)} />
        </View>
        {mappable && !onMap && audio.kind !== 'podcast' && (
          <Pressable
            onPress={() => navigate(() => router.push(recorridoHref(audio.book!, audio.chapter) as never), 'forward')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={tr('Seguir en el mapa')}
            style={({ pressed }) => [styles.mapBtn, { borderColor: colors.border }, pressed && styles.pressed]}
          >
            <RouteIcon color={colors.text} size={17} />
            <Text style={[styles.mapText, { color: colors.text }]}>{tr('Mapa')}</Text>
          </Pressable>
        )}
        <Pressable
          onPress={cerrar}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={tr('Cerrar el reproductor')}
          style={({ pressed }) => [styles.close, pressed && styles.pressed]}
        >
          <CloseIcon color={colors.muted} size={18} />
        </Pressable>
      </View>

      {escucha && <PasosEscucha escucha={escucha} colors={colors} />}

      {modes.length > 1 && audio.kind !== 'podcast' && escucha?.paso !== 'puente' && (
        <View style={[styles.switch, { backgroundColor: colors.background, borderColor: colors.border }]}>
          {modes.map(([kind, label, play]) => {
            const on = audio.kind === kind;
            return (
              <Pressable
                key={kind}
                onPress={() => !on && play()}
                accessibilityRole="tab"
                aria-selected={on}
                style={[styles.segment, on && { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Text style={{ color: on ? colors.accent : colors.muted, fontWeight: '700', fontSize: 12.5 }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {picking && (
        <View style={styles.versions}>
          {others.map((v) => (
            <Pressable
              key={v.id}
              onPress={() => {
                setPicking(false);
                setVersion(v.id);
              }}
              style={({ pressed }) => [styles.version, { borderColor: colors.border }, pressed && styles.pressed]}
            >
              <Text style={{ color: colors.text, fontSize: 13 }}>{v.name}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {audio.kind === 'original' && ready && !audio.error && audio.book && (
        <SpokenWord book={audio.book} chapter={audio.chapter} hebrew={file?.language === 'hebreo'} colors={colors} />
      )}

      {audio.avisoSonido && !audio.error && <AvisoLlamada aviso={audio.avisoSonido} colors={colors} />}

      {escucha?.paso === 'puente' ? (
        <PuenteConversacion key={`${escucha.book}-${escucha.chapter}`} escucha={escucha} colors={colors} desdePodcast={path.startsWith('/podcast/')} />
      ) : escucha?.paso === 'final' && audio.kind === 'podcast' ? (
        <>
          <FinalEscucha
            escucha={escucha}
            colors={colors}
            version={versionPodcast}
            onPreguntar={podcastLines.length ? abrirPreguntasPodcast : undefined}
          />
          {podcastLines.length > 0 && (
            <PodcastPreguntas
              book={escucha.book}
              chapter={escucha.chapter}
              title={audio.title}
              lines={podcastLines}
              index={podcastLines.length - 1}
              colors={colors}
              sinBoton
            />
          )}
        </>
      ) : audio.error ? (
        <Text style={[styles.message, { color: colors.muted }]}>{audio.error}</Text>
      ) : !ready ? (
        <ActivityIndicator color={colors.accent} style={{ marginVertical: 14 }} />
      ) : (
        <>
          {/* Lo que va y lo que falta a los lados de la barra, en la misma línea: el reproductor ocupa menos alto. */}
          <View style={styles.trackRow}>
            {!speech && total > 0 && (
              <Text style={[styles.timeSmall, { color: colors.muted }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                {clock(now)}
              </Text>
            )}
            <Pressable
              onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
              onPress={(e) => !speech && width && total && seekChapter((e.nativeEvent.locationX / width) * total)}
              style={styles.trackHit}
              accessibilityRole="adjustable"
              accessibilityLabel={
                speech
                  ? tr('Intervención {speech} de {length}', { speech: speech.index + 1, length: speech.lines.length })
                  : tr('Posición {clock} de {clock2}, faltan {clock3}', { clock: clock(now), clock2: clock(total), clock3: clock(total - now) })
              }
            >
              <View style={[styles.track, { backgroundColor: colors.border }]}>
                <View style={[styles.fill, { backgroundColor: colors.accent, width: `${Math.min(1, progress) * 100}%` }]} />
              </View>
            </Pressable>
            {!speech && total > 0 && (
              <Text
                style={[styles.timeSmall, styles.timeRight, { color: colors.muted }]}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                −{clock(total - now)}
              </Text>
            )}
          </View>
          <View style={styles.controls}>
            {capitulos ? (
              <>
                {rateButton}
                {chapterButton(vecinos.anterior, false)}
              </>
            ) : (
              <>
                <Text style={[styles.time, { color: colors.muted }]}>
                  {speech ? `${speech.index + 1}/${speech.lines.length}` : ''}
                </Text>
                {rateButton}
              </>
            )}
            <Pressable
              onPress={() => seekBy(-step)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={speech ? tr('Intervención anterior') : tr('Atrás {step} segundos', { step })}
              style={({ pressed }) => [styles.small, pressed && styles.pressed]}
            >
              {speech ? <BackIcon color={colors.text} size={26} /> : <SkipBackIcon color={colors.text} size={28} seconds={step} />}
            </Pressable>
            <Pressable
              onPress={toggle}
              accessibilityRole="button"
              accessibilityLabel={playing ? tr('Pausa') : tr('Reproducir')}
              style={({ pressed }) => [styles.play, { backgroundColor: colors.accent }, pressed && styles.pressed]}
            >
              {!speech && status.isBuffering && !status.playing ? (
                <ActivityIndicator color={colors.surface} />
              ) : playing ? (
                <PauseIcon color={colors.surface} size={20} />
              ) : (
                <PlayIcon color={colors.surface} size={22} />
              )}
            </Pressable>
            <Pressable
              onPress={() => seekBy(step)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={speech ? tr('Intervención siguiente') : tr('Adelante {step} segundos', { step })}
              style={({ pressed }) => [styles.small, pressed && styles.pressed]}
            >
              {speech ? <ForwardIcon color={colors.text} size={26} /> : <SkipForwardIcon color={colors.text} size={28} seconds={step} />}
            </Pressable>
            {capitulos ? (
              <>
                {chapterButton(vecinos.siguiente, true)}
                <Text style={[styles.time, { color: colors.muted, textAlign: 'right' }]}>
                  {speech ? `${speech.index + 1}/${speech.lines.length}` : ''}
                </Text>
              </>
            ) : (
              <>
                <View style={styles.rateSpacer} />
                <Text style={[styles.time, { color: colors.muted, textAlign: 'right' }]} />
              </>
            )}
          </View>
          {file?.note && <Text style={[styles.note, { color: colors.muted }]}>{file.note}</Text>}
          {/* Pódcast: una sola fila de botones pequeños. Preguntar (solo el de un capítulo: el de una palabra no tiene
              capítulo), la música y, si suena con el teléfono, sus voces y cómo va la grabación con voces naturales. */}
          {audio.kind === 'podcast' && (
            <View style={[styles.acciones, { borderColor: colors.border }]}>
              {audio.book && audio.chapter > 0 && podcastLines.length > 0 && (
                <PodcastPreguntas
                  book={audio.book}
                  chapter={audio.chapter}
                  title={audio.title}
                  lines={podcastLines}
                  index={speech ? speech.index : currentVerse(now)}
                  colors={colors}
                />
              )}
              <PodcastAjustes colors={colors} dispositivo={!!speech} extras={extras} />
            </View>
          )}
          {audio.kind === 'dramatizado' && file?.variantes && (
            <View style={styles.mezcla}>
              <View
                style={[styles.switch, styles.switchMezcla, { backgroundColor: colors.background, borderColor: colors.border }]}
                accessibilityRole="tablist"
                accessibilityLabel={tr('Qué se oye en el dramatizado')}
              >
                {(
                  [
                    [false, tr('Con música y ambiente')],
                    [true, tr('Solo voces')],
                  ] as const
                ).map(([solo, label]) => {
                  const on = audio.soloVoces === solo;
                  return (
                    <Pressable
                      key={label}
                      onPress={() => !on && setSoloVoces(solo)}
                      accessibilityRole="tab"
                      aria-selected={on}
                      style={[styles.segment, on && { backgroundColor: colors.surface, borderColor: colors.border }]}
                    >
                      <Text style={{ color: on ? colors.accent : colors.muted, fontWeight: '700', fontSize: 12.5 }}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
          {/* En el pódcast, el crédito de las voces está en su pantalla: aquí solo ocuparía alto. */}
          {audio.kind !== 'podcast' && !!file?.credit && (
            <Text style={[styles.credit, { color: colors.muted }]} numberOfLines={2}>
              {file.credit}
            </Text>
          )}
        </>
      )}
    </View>
  );
}

/** Libros del AT (se leen en hebreo): los ids de la app siguen el orden del canon, así que basta con la lista. */
const OT = new Set('gen exo lev num deu jos jdg rut 1sa 2sa 1ki 2ki 1ch 2ch ezr neh est job psa pro ecc sng isa jer lam ezk dan hos jol amo oba jon mic nam hab zep hag zec mal'.split(' '));
const isHebrew = (book: string | null) => !!book && OT.has(book);

/** La palabra que suena en la lectura original, grande, con su transliteración y su glosa en español. */
function SpokenWord({ book, chapter, hebrew, colors }: { book: string; chapter: number; hebrew: boolean; colors: Colors }) {
  const [loaded, setLoaded] = useState<{ id: string; words: Record<string, Word[]> } | null>(null);
  const key = useSpoken((w) => (w ? `${w.verse}:${w.index}` : ''));
  const id = recordingId(book, chapter);
  useEffect(() => {
    getInterlinear(book, chapter)
      .then((words) => setLoaded({ id: recordingId(book, chapter), words }))
      .catch(() => {});
  }, [book, chapter]);
  const [verse, index] = key.split(':');
  const word = key && loaded?.id === id ? loaded.words[verse]?.[Number(index)] : undefined;
  return (
    <View style={[styles.spoken, { backgroundColor: colors.accentSoft }]} accessibilityLiveRegion="polite">
      {word ? (
        <>
          <Text
            style={[styles.spokenWord, { color: colors.greek, fontFamily: serif, writingDirection: hebrew ? 'rtl' : 'ltr' }]}
            numberOfLines={1}
          >
            {word[0]}
          </Text>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }} numberOfLines={1}>
              {word[2] || '·'}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 12, fontStyle: 'italic' }} numberOfLines={1}>
              {word[1]} · v. {verse}
            </Text>
          </View>
        </>
      ) : (
        <Text style={{ color: colors.muted, fontSize: 12.5 }}>
          {tr('Sigue las palabras en el interlineal: se iluminan mientras suenan. Toca una para saltar a ella.')}
        </Text>
      )}
    </View>
  );
}

/**
 * Cuando una llamada (WhatsApp, Meet, el teléfono) tiene el sonido: en la app Zarza suena junto a ella; si el sistema no
 * deja (en el navegador, o si Android se niega), se dice por qué no suena en vez de quedarse callado.
 */
function AvisoLlamada({ aviso, colors }: { aviso: Exclude<AvisoSonido, null>; colors: Colors }) {
  const web = Platform.OS === 'web';
  const mezclado = aviso === 'mezclado';
  const titulo = mezclado ? 'Suena junto a tu llamada' : 'Tu llamada tiene el sonido';
  const texto = mezclado
    ? tr('Otra app estaba usando el audio. Zarza suena a la vez; ajusta el volumen con los botones del lado.')
    : web
      ? tr('El navegador no deja sonar el audio mientras hay una llamada. La app de Zarza sí suena junto a ella.')
      : tr('El sistema no deja sonar a Zarza mientras dure. Toca ▶ cuando termines y seguirá donde iba.');
  return (
    <View
      style={[
        styles.aviso,
        mezclado ? { backgroundColor: colors.accentSoft } : { backgroundColor: colors.warmSoft, borderColor: colors.warm },
      ]}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
    >
      <View style={[styles.avisoIcono, { backgroundColor: colors.surface }]}>
        <CallIcon color={mezclado ? colors.accent : colors.warm} size={17} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.avisoTitulo, { color: colors.text }]}>{titulo}</Text>
        <Text style={[styles.avisoTexto, { color: colors.muted }]}>{texto}</Text>
        {!mezclado && web && (
          <Pressable
            onPress={() => navigate(() => router.push('/instalar' as never), 'forward')}
            accessibilityRole="link"
            hitSlop={6}
            style={({ pressed }) => [styles.avisoEnlace, pressed && styles.pressed]}
          >
            <Text style={{ color: colors.warm, fontWeight: '700', fontSize: 12.5 }}>{tr('Instalar la app →')}</Text>
          </Pressable>
        )}
      </View>
      <Pressable
        onPress={cerrarAvisoSonido}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={tr('Cerrar el aviso')}
        style={({ pressed }) => [styles.avisoCerrar, pressed && styles.pressed]}
      >
        <CloseIcon color={colors.muted} size={15} />
      </Pressable>
    </View>
  );
}

/** Debajo del título: la versión (que se puede cambiar en la lectura), «Audio dramatizado» o quién habla en el pódcast. */
function Subtitle({ audio, now, colors, canPick, onPick }: { audio: AudioState; now: number; colors: Colors; canPick: boolean; onPick: () => void }) {
  // En el pódcast grabado, quién habla sale de los tiempos de cada intervención.
  const line = audio.audio?.lines?.[currentVerse(now) ?? -1];
  const text = audio.speech
    ? `Pódcast · habla ${speakerNow(audio.speech)}`
    : line
      ? `Pódcast · habla ${SPEAKERS[line.speaker]}`
      : audio.audio?.label;
  if (!text) return null;
  return (
    <Pressable
      onPress={onPick}
      disabled={!canPick}
      accessibilityRole={canPick ? 'button' : undefined}
      accessibilityLabel={canPick ? tr('Versión del audio: {text}. Cambiar', { text }) : text}
    >
      <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>
        {text}
        {canPick ? ' ▾' : ''}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.7, transform: [{ scale: 0.94 }] },
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '700' },
  mapBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: 16, paddingHorizontal: 10, height: 30 },
  mapText: { fontSize: 12.5, fontWeight: '700' },
  close: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  switch: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    padding: 2,
    marginTop: 10,
  },
  segment: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  mezcla: { alignItems: 'center' },
  switchMezcla: { alignSelf: 'center', marginTop: 6 },
  versions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  version: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5 },
  message: { fontSize: 13, marginVertical: 10 },
  aviso: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    paddingVertical: 10,
    paddingLeft: 10,
    paddingRight: 6,
    marginTop: 10,
  },
  avisoIcono: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  avisoTitulo: { fontSize: 13.5, fontWeight: '700' },
  avisoTexto: { fontSize: 12.5, lineHeight: 17 },
  avisoEnlace: { alignSelf: 'flex-start', marginTop: 4 },
  avisoCerrar: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  trackRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  trackHit: { flex: 1, paddingVertical: 9 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  time: { fontSize: 12, width: 44, fontVariant: ['tabular-nums'] },
  timeSmall: { fontSize: 11.5, fontVariant: ['tabular-nums'], minWidth: 34 },
  timeRight: { textAlign: 'right' },
  acciones: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
  rate: { minWidth: 40, borderWidth: 1, borderRadius: 10, paddingVertical: 3, alignItems: 'center' },
  rateSpacer: { minWidth: 40 },
  small: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  play: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  note: { fontSize: 12, textAlign: 'center', marginTop: 4 },
  spoken: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8, marginTop: 10, minHeight: 52 },
  spokenWord: { fontSize: 26, maxWidth: '55%' },
  credit: { fontSize: 10, textAlign: 'center', marginTop: 6 },
});
