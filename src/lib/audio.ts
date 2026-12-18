// Reproductor único de la app. Todo lo que suena pasa por aquí: la lectura del capítulo (Bible Brain o LibriVox, vía
// /api/audio), el audio dramatizado, los pódcasts grabados y el pódcast leído con la voz del dispositivo. Así solo
// suena una cosa a la vez, el audio sigue al cambiar de pantalla y en segundo plano, y se controla desde la barra
// de abajo, la pantalla de bloqueo o los auriculares (Media Session en la web).

import AsyncStorage from '@react-native-async-storage/async-storage';
import { AudioPlayer, AudioStatus, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { router } from 'expo-router';
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';
import { useEffect, useSyncExternalStore } from 'react';

import { anotar } from './actividad';
import { getBooks } from './data';
import { Line, SPEAKERS, chunks, pickVoices } from './podcast';
import { lineStarts } from './podcastTiempos';
import { chapterHref } from './routes';
import { huella } from './sellos';
import { estimarTiempos, limitesTramo, MARGEN_ESTIMADO } from './tramoAudio';
import { paraHablar } from './voces';

const API = process.env.EXPO_PUBLIC_API_URL ?? '';
const VERSION_KEY = 'audio-version';

export type AudioKind = 'lectura' | 'dramatizado' | 'podcast' | 'original';
export type AudioVersion = { id: string; name: string; nt: boolean; ot: boolean };
type Track = { url: string; duration: number };
/** Lo que suena desde un archivo. Los tiempos marcan dónde empieza cada versículo (o cada intervención del pódcast). */
export type ChapterAudio = {
  label: string;
  version?: { id: string; name: string };
  testament?: 'nt' | 'ot';
  tracks: Track[];
  timestamps: [number, number][];
  credit: string;
  note?: string;
  /** Lectura en hebreo o griego: [inicio, fin] de cada palabra del interlineal, por versículo (null si no se lee). */
  words?: Record<string, ([number, number] | null)[]>;
  language?: 'hebreo' | 'griego';
  /** Pódcast grabado: las intervenciones del guion (los tiempos marcan dónde empieza cada una). */
  lines?: Line[];
  /** Dramatizado a pedido: la mezcla completa y la de solo voces, en los mismos tiempos (para cambiar sin perder el sitio). */
  variantes?: { mezcla: string; voces: string };
};
/** El pódcast con la voz del dispositivo no tiene archivo: se lee intervención por intervención. */
export type SpeechAudio = { lines: Line[]; index: number; playing: boolean };
/** Capítulos con grabaciones propias, por tipo («mrk-1»). Lo escriben las acciones de audio dramatizado y original. */
export type Catalog = { dramatizado: string[]; podcast: string[]; original: string[] };

export type AudioState = {
  open: boolean;
  kind: AudioKind;
  book: string | null;
  chapter: number;
  title: string;
  loading: boolean;
  error: string | null;
  audio: ChapterAudio | null;
  speech: SpeechAudio | null;
  track: number;
  versions: AudioVersion[];
  rate: number;
  catalog: Catalog;
  /** En el dramatizado, solo las voces: sin música, ambientes ni efectos (se guarda en el dispositivo). */
  soloVoces: boolean;
  /**
   * Cuando otra app tiene el sonido (una llamada de WhatsApp, por ejemplo): «mezclado» si Zarza suena junto a ella,
   * «bloqueado» si el sistema no deja sonar hasta que termine.
   */
  avisoSonido: AvisoSonido;
};

export type AvisoSonido = 'mezclado' | 'bloqueado' | null;

let state: AudioState = {
  open: false,
  kind: 'lectura',
  book: null,
  chapter: 0,
  title: '',
  loading: false,
  error: null,
  audio: null,
  speech: null,
  track: 0,
  versions: [],
  rate: 1,
  catalog: { dramatizado: [], podcast: [], original: [] },
  soloVoces: false,
  avisoSonido: null,
};
const SOLO_VOCES_KEY = 'drama-solo-voces';
let soloVocesLeido: Promise<void> | null = null;
const leerSoloVoces = () =>
  (soloVocesLeido ??= AsyncStorage.getItem(SOLO_VOCES_KEY)
    .then((v) => {
      if (v === '1') set({ soloVoces: true });
    })
    .catch(() => {}));
const listeners = new Set<() => void>();

function set(patch: Partial<AudioState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useAudio(): AudioState {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

/** Una parte del estado del reproductor (un número o un booleano): así solo se vuelve a dibujar cuando esa parte cambia. */
export function useAudioSelect<T>(select: (s: AudioState) => T): T {
  return useSyncExternalStore(subscribe, () => select(state), () => select(state));
}

export const recordingId = (book: string, chapter: number) => `${book}-${chapter}`;

let catalogLoad: Promise<void> | null = null;

/** Pide el catálogo una vez por sesión; termina cuando ya está en el estado (o no se pudo pedir). */
/** Lo más que se espera el catálogo. Se pide una vez por sesión: si esa petición se quedaba colgada (la red dormida al
 * volver a la app), la pantalla del pódcast giraba para siempre hasta cerrar la app del todo. */
const CATALOGO_MS = 10_000;

function fetchConLimite(url: string, ms: number) {
  const limite = new AbortController();
  const timer = setTimeout(() => limite.abort(), ms);
  return fetch(url, { signal: limite.signal }).finally(() => clearTimeout(timer));
}

export function cargarCatalogo(): Promise<Catalog> {
  catalogLoad ??= fetchConLimite(`${API}/audio/index.json`, CATALOGO_MS)
    .then((res) => (res.ok ? res.json() : null))
    .then((body: Partial<Catalog> | null) => {
      if (body) set({ catalog: { dramatizado: body.dramatizado ?? [], podcast: body.podcast ?? [], original: body.original ?? [] } });
    })
    .catch(() => {
      // sin catálogo solo se pierden los botones de las grabaciones
      catalogLoad = null;
    });
  return catalogLoad.then(() => state.catalog);
}

/** Qué capítulos tienen audio dramatizado o pódcast grabado. Se pide una vez por sesión. */
export function useCatalog(): Catalog {
  // Solo el catálogo: así el lector no se vuelve a dibujar cada vez que cambia el reproductor.
  const catalog = useSyncExternalStore(subscribe, () => state.catalog, () => state.catalog);
  useEffect(() => {
    cargarCatalogo();
  }, []);
  return catalog;
}

let player: AudioPlayer | null = null;
let request = 0;
/**
 * Un tramo de versículos (el pasaje del devocional, Mike 2026-12-18): suena desde el primero y se para donde empieza el
 * que sigue al último, sin pasar de capítulo. `fin` null = el tramo llega al final del capítulo.
 */
let tramo: { fin: number | null } | null = null;
let location = '';

/** La barra del reproductor avisa de la pantalla abierta: solo se pasa de página si se está leyendo ese capítulo. */
export function setLocation(path: string) {
  location = decodeURIComponent(path);
}

export function getPlayer(): AudioPlayer {
  if (!player) {
    player = createAudioPlayer(null, { updateInterval: 250 });
    player.addListener('playbackStatusUpdate', onStatus);
    modoSonido(false);
  }
  return player;
}

// ---------------------------------------------------------------- sonar con una llamada abierta
// En Android, «doNotMix» pide el foco de audio. Durante una llamada (WhatsApp, Meet, el teléfono) la llamada lo tiene y
// el sistema responde «más tarde»: expo-audio deja el reproductor en pausa sin decir nada y empieza solo al colgar.
// Por eso, tras pedir que suene, se mira si avanza. Si está cargado y quieto, en la app se pasa a «mixWithOthers»
// (no pide el foco y suena junto a la llamada); en la web el navegador no deja elegir, así que solo se avisa.

/** Si ahora suena mezclado con las demás apps (solo mientras hace falta: cada audio nuevo vuelve a pedir el foco). */
let mezclando = false;
/** Si la persona pidió que suene (y no pausó después). */
let quiereSonar = false;
let vigia: ReturnType<typeof setInterval> | null = null;
/** Cada cuánto se mira, y cuántas miradas quieto (cargado, sin cargar más y sin avanzar) cuentan como «no lo dejan». */
const VIGIA_MS = 500;
const QUIETO_VECES = 3;
/** Hasta cuándo se vigila: después ya no es la llamada (o ya se avisó). */
const VIGIA_MAX_MS = 20000;

function modoSonido(mezclar: boolean) {
  mezclando = mezclar;
  return setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: true,
    interruptionMode: mezclar ? 'mixWithOthers' : 'doNotMix',
  }).catch(() => {});
}

/** Reproduce y vigila que de verdad suene. Úsese en vez de player.play(). */
export function sonar() {
  const p = getPlayer();
  quiereSonar = true;
  p.play();
  vigilar();
}

/** Pausa a pedido de la persona (o de la app): ya no se espera que suene. */
function callar() {
  quiereSonar = false;
  pararVigia();
  player?.pause();
}

function pararVigia() {
  if (vigia) clearInterval(vigia);
  vigia = null;
}

function vigilar() {
  pararVigia();
  const desde = Date.now();
  let ultimo = -1;
  let quieto = 0;
  let probada = mezclando || Platform.OS === 'web';
  vigia = setInterval(() => {
    const p = player;
    if (!p || !quiereSonar || !state.audio || Date.now() - desde > VIGIA_MAX_MS) return pararVigia();
    const t = p.currentTime;
    const avanza = ultimo >= 0 && t > ultimo + 0.05;
    ultimo = t;
    if (avanza) {
      // Suena. Si antes no dejaban, el aviso cambia; si suena sin mezclar, ya no hace falta ninguno.
      if (state.avisoSonido === 'bloqueado') set({ avisoSonido: mezclando ? 'mezclado' : null });
      else if (!mezclando && state.avisoSonido) set({ avisoSonido: null });
      return pararVigia();
    }
    if (!p.isLoaded || p.isBuffering) {
      quieto = 0;
      return;
    }
    if (++quieto < QUIETO_VECES) return;
    quieto = 0;
    if (!probada) {
      probada = true;
      // El foco quedó pedido para «más tarde»: se pausa para que no arranque solo al colgar, y se suena mezclado.
      p.pause();
      modoSonido(true).then(() => {
        if (!quiereSonar || player !== p) return;
        set({ avisoSonido: 'mezclado' });
        p.play();
      });
      return;
    }
    set({ avisoSonido: 'bloqueado' });
    pararVigia();
  }, VIGIA_MS);
}

/** El aviso de la llamada que se ve ahora (para las pruebas y quien no use el hook). */
export const avisoSonidoAhora = () => state.avisoSonido;

/** Cierra el aviso de la llamada (sigue sonando como esté). */
export function cerrarAvisoSonido() {
  set({ avisoSonido: null });
}

// ---------------------------------------------------------------- avisos de empezar y terminar un capítulo
// src/lib/escuchado.ts los usa para que escuchar cuente como leer (el progreso y «Seguir leyendo»). Van como avisos y no
// como import para que el reproductor no dependa del progreso, la cuenta ni los planes.

type Escucha = { kind: AudioKind; book: string; chapter: number; title: string };
const alEmpezarListeners = new Set<(e: Escucha) => void>();
const alTerminarListeners = new Set<(e: Escucha) => void>();

/** Cuando empieza a sonar algo de un capítulo (la lectura, el dramatizado, el pódcast…). */
export function alEmpezar(fn: (e: Escucha) => void) {
  alEmpezarListeners.add(fn);
  return () => alEmpezarListeners.delete(fn);
}

/** Cuando termina de sonar entero (la última pista llegó al final, o la voz del dispositivo leyó la última intervención). */
export function alTerminar(fn: (e: Escucha) => void) {
  alTerminarListeners.add(fn);
  return () => alTerminarListeners.delete(fn);
}

type AlAcabar = (e: Escucha) => boolean | void;
const alAcabarListeners = new Set<AlAcabar>();

/**
 * Cuando llega de verdad al final (no al 90 % de «alTerminar»). Si alguno devuelve true, se encarga de lo que sigue y
 * la lectura no pasa sola al capítulo siguiente (la escucha completa, src/lib/escuchaCompleta.ts, sigue con el pódcast).
 */
export function alAcabar(fn: AlAcabar) {
  alAcabarListeners.add(fn);
  return () => alAcabarListeners.delete(fn);
}

function avisarAcabo(): boolean {
  if (!state.book) return false;
  const e = { kind: state.kind, book: state.book, chapter: state.chapter, title: state.title };
  let tomado = false;
  alAcabarListeners.forEach((fn) => {
    try {
      if (fn(e)) tomado = true;
    } catch {
      // un aviso que falla no para el audio
    }
  });
  return tomado;
}

/** Escuchar casi todo cuenta como escuchado: quien pasa al siguiente en la pregunta final no lo pierde. */
const CASI_TODO = 0.9;
/** Si ya se avisó que el capítulo que suena se escuchó (una vez por cada vez que empieza). */
let terminoAvisado = false;

function avisarTermino() {
  if (terminoAvisado || !state.book) return;
  terminoAvisado = true;
  avisar(alTerminarListeners, { kind: state.kind, book: state.book, chapter: state.chapter, title: state.title });
}

function avisar(listeners: Set<(e: Escucha) => void>, e: Escucha) {
  listeners.forEach((fn) => {
    try {
      fn(e);
    } catch {
      // un aviso que falla no para el audio
    }
  });
}

// ---------------------------------------------------------------- cuando suena o se para el archivo
// La música de fondo del pódcast (musicaPodcast.ts) se entera por aquí cuando se pausa o se reanuda desde la
// notificación: con la app en segundo plano Android detiene los setInterval de JS, pero estos avisos siguen llegando.

const alCambiarSonandoListeners = new Set<(sonando: boolean) => void>();
let sonandoAntes = false;

/** Cuando el archivo empieza a sonar o se para (pausa, final o la llamada), venga de la app o de la notificación. */
export function alCambiarSonando(fn: (sonando: boolean) => void) {
  alCambiarSonandoListeners.add(fn);
  return () => alCambiarSonandoListeners.delete(fn);
}

function onStatus(status: AudioStatus) {
  if (status.playing !== sonandoAntes) {
    sonandoAntes = status.playing;
    alCambiarSonandoListeners.forEach((fn) => {
      try {
        fn(status.playing);
      } catch {
        // un aviso que falla no para el audio
      }
    });
  }
  if (!state.audio) return;
  if (tramo?.fin != null && status.playing && chapterTime(status.currentTime) >= tramo.fin) {
    tramo = null;
    callar();
    avisarTermino();
    return;
  }
  const ultima = state.track + 1 >= state.audio.tracks.length;
  if (ultima && !terminoAvisado && status.duration > 0 && status.currentTime >= status.duration * CASI_TODO) avisarTermino();
  if (!status.didJustFinish) return;
  if (!ultima) {
    playTrack(state.track + 1, 0);
    return;
  }
  avisarTermino();
  // Un tramo que llega al final del capítulo se queda ahí: no sigue con el capítulo siguiente.
  if (tramo) {
    tramo = null;
    return;
  }
  const tomado = avisarAcabo();
  if (state.kind === 'lectura' && !tomado) playNextChapter();
}

function playTrack(index: number, at: number) {
  const p = getPlayer();
  const track = state.audio!.tracks[index];
  set({ track: index });
  p.replace({ uri: track.url });
  p.setPlaybackRate(state.rate);
  if (at > 0) p.seekTo(at);
  sonar();
  showOnLockScreen(p);
}

/** Título y controles en la pantalla de bloqueo, la notificación de Android y, en la web, la Media Session. */
function showOnLockScreen(p: AudioPlayer) {
  try {
    p.setActiveForLockScreen(
      true,
      { title: state.title, artist: state.audio?.label ?? '', albumTitle: 'Zarza' },
      // Todo lo que suena aquí es un archivo con final. Si no se dice, Android mira al abrir la sesión si el audio parece
      // «en vivo» (lo cree cuando no sabe cuánto mide el archivo) y entonces quita de la notificación el poder adelantar.
      { showSeekBackward: true, showSeekForward: true, isLiveStream: false },
    );
  } catch {
    // la pantalla de bloqueo no está en todas las plataformas
  }
  if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !navigator.mediaSession) return;
  // expo-audio solo pasa de pista en sus listas; en la lectura, «siguiente» y «anterior» cambian de capítulo.
  const chapters = state.kind === 'lectura';
  try {
    navigator.mediaSession.setActionHandler('nexttrack', chapters ? () => playNextChapter() : null);
    navigator.mediaSession.setActionHandler('previoustrack', chapters ? () => playPreviousChapter() : null);
  } catch {
    // navegadores sin esas acciones
  }
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `No se pudo cargar el audio (${res.status})`);
  return body as T;
}

async function loadVersions() {
  if (state.versions.length) return;
  try {
    const { versions } = await fetchJson<{ versions: AudioVersion[] }>(`${API}/api/audio?versiones=1`);
    set({ versions });
  } catch {
    // sin lista solo se pierde la opción de cambiar de versión
  }
}

/** Abre la barra para algo nuevo y para lo que estuviera sonando antes. Devuelve el turno de esta petición. */
function start(kind: AudioKind, book: string, chapter: number, title: string): number {
  const id = ++request;
  tramo = null;
  stopSpeech();
  getPlayer();
  callar();
  // Cada audio nuevo vuelve a pedir el foco: si la llamada ya terminó, Zarza vuelve a pausar la música de otras apps.
  if (mezclando) modoSonido(false);
  set({ open: true, kind, book, chapter, title, loading: true, error: null, audio: null, speech: null, track: 0 });
  followWords(kind === 'original');
  terminoAvisado = false;
  avisar(alEmpezarListeners, { kind, book, chapter, title });
  return id;
}

/** Carga y reproduce un archivo; `at` dice desde qué segundo, ya con los tiempos cargados. */
async function playFile(id: number, load: () => Promise<ChapterAudio>, at?: (audio: ChapterAudio) => number) {
  try {
    const audio = await load();
    if (id !== request) return;
    set({ audio, loading: false });
    playTrack(0, at?.(audio) ?? 0);
  } catch (e) {
    if (id !== request) return;
    set({ loading: false, error: e instanceof Error ? e.message : String(e) });
  }
}

type LecturaResponse = Omit<ChapterAudio, 'label'> & { version: { id: string; name: string } };

/**
 * Lectura del capítulo con la versión elegida (Bible Brain, o LibriVox si no hay clave). Con `rango`, solo esos
 * versículos (si la grabación no trae los tiempos de cada versículo, suena el capítulo entero).
 */
export function playChapter(
  book: string,
  chapter: number,
  title: string,
  versionId?: string,
  rango?: { desde: number; hasta: number; versiculos?: [number, string][] },
) {
  anotar('escuchar', `${book}.${chapter}`, title);
  const id = start('lectura', book, chapter, title);
  loadVersions();
  const alCargar = rango
    ? (audio: ChapterAudio) => {
        // Sin tiempos por versículo en la grabación, se estiman con el texto del capítulo (con un margen).
        const estimado = !audio.timestamps.length && !!rango.versiculos?.length;
        const duracion = audio.tracks.reduce((s, t) => s + t.duration, 0);
        const tiempos = estimado ? estimarTiempos(duracion, rango.versiculos!) : audio.timestamps;
        const exacto = limitesTramo(tiempos, rango.desde, rango.hasta);
        if (!exacto) return 0;
        const limites = estimado
          ? {
              inicio: Math.max(0, exacto.inicio - MARGEN_ESTIMADO.antes),
              fin: exacto.fin == null ? null : Math.min(duracion, exacto.fin + MARGEN_ESTIMADO.despues),
            }
          : exacto;
        tramo = { fin: limites.fin };
        // Con varios archivos el inicio puede caer en otro: se busca después de empezar a sonar.
        if (audio.tracks.length > 1) {
          queueMicrotask(() => id === request && seekChapter(limites.inicio));
          return 0;
        }
        return limites.inicio;
      }
    : undefined;
  return playFile(id, leerLectura, alCargar);
  async function leerLectura(): Promise<ChapterAudio> {
    const bible = versionId ?? (await AsyncStorage.getItem(VERSION_KEY).catch(() => null)) ?? '';
    const res = await fetchJson<LecturaResponse>(
      `${API}/api/audio?book=${book}&chapter=${chapter}${bible ? `&bible=${encodeURIComponent(bible)}` : ''}`,
    );
    return { ...res, label: res.version.name };
  }
}

/** Lo que guarda la acción de grabación junto a cada MP3 (pipeline/audio_dramatizado). */
type Recording = { titulo: string; duracion: number; timestamps: [number, number][]; credito: string };

function playRecording(kind: 'dramatizado' | 'podcast', book: string, chapter: number, title: string, label: string) {
  anotar(kind, `${book}.${chapter}`, title);
  const id = start(kind, book, chapter, title);
  const base = `${API}/audio/${kind}/${recordingId(book, chapter)}`;
  return playFile(id, async () => {
    const meta = await fetchJson<Recording>(`${base}.json`);
    return { label, tracks: [{ url: `${base}.mp3`, duration: meta.duracion }], timestamps: meta.timestamps ?? [], credit: meta.credito };
  });
}

export const playDramatized = (book: string, chapter: number, title: string) =>
  playRecording('dramatizado', book, chapter, title, 'Audio dramatizado');

/** Un dramatizado hecho a pedido (api/dramatizado.ts): el MP3 está en Vercel Blob y sus tiempos llegan con él. */
export function playDramatizedRemote(
  book: string,
  chapter: number,
  title: string,
  rec: { url: string; duracion: number; tiempos: [number, number][]; credito: string; soloVoces?: string },
) {
  anotar('dramatizado', `${book}.${chapter}`, title);
  const id = start('dramatizado', book, chapter, title);
  return playFile(id, async () => {
    await leerSoloVoces();
    const variantes = rec.soloVoces ? { mezcla: rec.url, voces: rec.soloVoces } : undefined;
    return {
      label: 'Audio dramatizado',
      tracks: [{ url: variantes && state.soloVoces ? variantes.voces : rec.url, duration: rec.duracion }],
      timestamps: rec.tiempos,
      credit: rec.credito,
      variantes,
    };
  });
}

/** Cambia entre la mezcla completa y solo las voces sin perder el sitio ni la pausa. La elección queda guardada. */
export function setSoloVoces(on: boolean) {
  AsyncStorage.setItem(SOLO_VOCES_KEY, on ? '1' : '0').catch(() => {});
  set({ soloVoces: on });
  const audio = state.audio;
  if (!audio?.variantes) return;
  const url = on ? audio.variantes.voces : audio.variantes.mezcla;
  if (audio.tracks[0]?.url === url) return;
  const p = getPlayer();
  const at = p.currentTime;
  const sonando = p.playing;
  set({ audio: { ...audio, tracks: [{ ...audio.tracks[0], url }] } });
  p.replace({ uri: url });
  p.setPlaybackRate(state.rate);
  if (at > 0) p.seekTo(at);
  if (sonando) sonar();
}

/** Lo que guarda la acción de audio original junto a cada capítulo (pipeline/audio_original/alinear.py). */
type OriginalTimings = {
  idioma: 'hebreo' | 'griego';
  src: string;
  duracion: number;
  lector: string;
  credito: string;
  timestamps: [number, number][];
  palabras: Record<string, ([number, number] | null)[]>;
};

/** El capítulo leído en hebreo o en griego, con los tiempos de cada palabra para resaltar el interlineal. */
export function playOriginal(book: string, chapter: number, title: string) {
  huella('original', `${book}.${chapter}`);
  anotar('original', `${book}.${chapter}`, title);
  const id = start('original', book, chapter, title);
  return playFile(id, async () => {
    const meta = await fetchJson<OriginalTimings>(`${API}/audio/original/${recordingId(book, chapter)}.json`);
    return {
      label: `En ${meta.idioma} · ${meta.lector}`,
      tracks: [{ url: meta.src, duration: meta.duracion }],
      timestamps: meta.timestamps,
      credit: meta.credito,
      words: meta.palabras,
      language: meta.idioma,
    };
  });
}

// La palabra que suena se consulta varias veces por segundo (el estado del reproductor llega cada 250 ms, poco para
// seguir palabras cortas). Va aparte del estado general para que solo se vuelva a dibujar la palabra que cambia.
type Spoken = { verse: number; index: number } | null;
let spoken: Spoken = null;
let ticker: ReturnType<typeof setInterval> | null = null;
const wordListeners = new Set<() => void>();

function setSpoken(next: Spoken) {
  if (next?.verse === spoken?.verse && next?.index === spoken?.index) return;
  spoken = next;
  wordListeners.forEach((l) => l());
}

function followWords(on: boolean) {
  if (ticker) clearInterval(ticker);
  ticker = null;
  setSpoken(null);
  if (on) ticker = setInterval(() => player && setSpoken(wordAt(chapterTime(player.currentTime))), 80);
}

/** Lo que el componente necesita de la palabra que suena (un número o un booleano, para no dibujar de más). */
export function useSpoken<T>(select: (w: Spoken) => T): T {
  return useSyncExternalStore(
    (l) => {
      wordListeners.add(l);
      return () => {
        wordListeners.delete(l);
      };
    },
    () => select(spoken),
    () => select(null),
  );
}

/** Palabra del interlineal que suena ahora en la lectura original (null si no suena ninguna). */
export function wordAt(seconds: number): { verse: number; index: number } | null {
  const words = state.kind === 'original' ? state.audio?.words : undefined;
  const verse = words ? currentVerse(seconds) : null;
  if (!words || verse === null) return null;
  const row = words[String(verse)] ?? [];
  let found = -1;
  for (let i = 0; i < row.length; i++) {
    const t = row[i];
    if (t && t[0] <= seconds + 0.05) found = i;
    else if (t && t[0] > seconds) break;
  }
  return found < 0 ? null : { verse, index: found };
}

/** Salta a una palabra de la lectura original (al tocarla en el interlineal). */
export function seekWord(verse: number, index: number): boolean {
  const t = state.kind === 'original' ? state.audio?.words?.[String(verse)]?.[index] : null;
  if (!t) return false;
  seekChapter(t[0]);
  if (!getPlayer().playing) sonar();
  return true;
}

/** Una grabación que no está en /audio (por ejemplo, un pódcast grabado bajo demanda). */
export type RemoteRecording = { url: string; duracion: number; credito: string; tiempos?: number[] };

/**
 * El pódcast con voces naturales: el que viene con la app (/audio/podcast) o uno grabado bajo demanda. Con el guion
 * (`lines`), cada intervención lleva su tiempo para que la pantalla siga el texto; `from` empieza en una intervención.
 */
export function playRecordedPodcast(
  book: string,
  chapter: number,
  title: string,
  { remote, lines = [], from = 0 }: { remote?: RemoteRecording; lines?: Line[]; from?: number } = {},
) {
  anotar('podcast', `${book}.${chapter}`, title);
  const id = start('podcast', book, chapter, title);
  const base = `${API}/audio/podcast/${recordingId(book, chapter)}`;
  return playFile(
    id,
    async () => {
      const src: RemoteRecording =
        remote ?? (await fetchJson<Recording>(`${base}.json`).then((m) => ({ url: `${base}.mp3`, duracion: m.duracion, credito: m.credito })));
      // Los tiempos del servidor sirven si son del mismo guion; si no, se reparten por la longitud de cada intervención.
      const starts =
        src.tiempos?.length === lines.length ? src.tiempos : lineStarts(lines.map((l) => l.text), src.duracion);
      return {
        label: 'Pódcast · Ana y Tomás',
        tracks: [{ url: src.url, duration: src.duracion }],
        timestamps: starts.map((t, i) => [i, t] as [number, number]),
        credit: src.credito,
        lines,
      };
    },
    (audio) => audio.timestamps[from]?.[1] ?? 0,
  );
}

// ---------------------------------------------------------------- pódcast con la voz del dispositivo

let speechToken = 0;

function stopSpeech() {
  speechToken++;
  Speech.stop();
}

/** Lee el guion del pódcast desde una intervención. Reanudar repite la intervención en la que se pausó. */
export function playSpeech(book: string, chapter: number, title: string, lines: Line[], from = 0) {
  const same = state.kind === 'podcast' && state.speech && state.book === book && state.chapter === chapter;
  if (!same) {
    anotar('podcast', `${book}.${chapter}`, title);
    start('podcast', book, chapter, title);
    set({ loading: false, audio: null, speech: { lines, index: 0, playing: false } });
  } else {
    set({ speech: { ...state.speech!, lines } });
  }
  speakFrom(from);
}

async function speakFrom(index: number) {
  stopSpeech();
  const my = speechToken;
  const speech = state.speech;
  if (!speech) return;
  if (index >= speech.lines.length) {
    set({ speech: { ...speech, index: 0, playing: false } });
    avisarTermino();
    avisarAcabo();
    return;
  }
  set({ speech: { ...speech, index, playing: true } });
  if (index >= Math.floor(speech.lines.length * CASI_TODO)) avisarTermino();
  const voices = await pickVoices();
  const line = speech.lines[index];
  const parts = chunks(paraHablar(line.text));
  const voice = voices[line.speaker];
  const speakPart = (i: number) => {
    if (my !== speechToken) return;
    if (i >= parts.length) {
      speakFrom(index + 1);
      return;
    }
    Speech.speak(parts[i], {
      language: 'es',
      voice: voice.voice,
      pitch: voice.pitch,
      rate: state.rate,
      onDone: () => speakPart(i + 1),
      onError: () => {
        if (my === speechToken && state.speech) set({ speech: { ...state.speech, playing: false } });
      },
    });
  };
  speakPart(0);
}

/** Quién habla ahora en el pódcast leído, para la barra. */
export const speakerNow = (speech: SpeechAudio) => SPEAKERS[speech.lines[speech.index]?.speaker ?? 'ana'];

// ---------------------------------------------------------------- controles

/** Pausa lo que esté sonando (por ejemplo, al grabar una nota de voz). */
/** Si suena algo del reproductor (para que la música de ambiente se aparte). No crea el reproductor. */
export const mainPlaying = () => !!player?.playing || !!state.speech?.playing;
/** Si el reproductor tiene abierto un pódcast (para su música de fondo, src/lib/musicaPodcast.ts). */
export const podcastAbierto = () => state.open && state.kind === 'podcast';

export function pauseAudio() {
  if (player?.playing || quiereSonar) callar();
  if (state.speech?.playing) {
    stopSpeech();
    set({ speech: { ...state.speech, playing: false } });
  }
}

export function toggle() {
  if (state.speech) {
    if (state.speech.playing) pauseAudio();
    else speakFrom(state.speech.index);
    return;
  }
  const p = getPlayer();
  if (!state.audio) return;
  if (p.playing) callar();
  else sonar();
}

/** Tiempo de inicio de cada pista dentro del capítulo (si viene en varias partes). */
function offsets(): number[] {
  const out: number[] = [];
  let sum = 0;
  for (const t of state.audio?.tracks ?? []) {
    out.push(sum);
    sum += t.duration;
  }
  return out;
}

/** Posición en segundos dentro del capítulo entero. */
export function chapterTime(current: number): number {
  return (offsets()[state.track] ?? 0) + current;
}

export function chapterDuration(currentTrackDuration: number): number {
  const tracks = state.audio?.tracks ?? [];
  if (tracks.length === 1) return currentTrackDuration || tracks[0].duration;
  return tracks.reduce((s, t) => s + t.duration, 0);
}

export function seekChapter(seconds: number) {
  if (!state.audio) return;
  const starts = offsets();
  let i = starts.length - 1;
  while (i > 0 && starts[i] > seconds) i--;
  const at = Math.max(0, seconds - starts[i]);
  if (i === state.track) getPlayer().seekTo(at);
  else playTrack(i, at);
}

/** Atrás o adelante: segundos en un archivo, intervenciones en el pódcast leído. */
export function seekBy(delta: number) {
  if (state.speech) {
    const { index, lines } = state.speech;
    speakFrom(Math.max(0, Math.min(lines.length - 1, index + Math.sign(delta))));
    return;
  }
  seekChapter(Math.max(0, chapterTime(getPlayer().currentTime) + delta));
}

/** Salta a una intervención del pódcast leído. */
export const speakLine = (index: number) => speakFrom(index);

/** Versículo (o intervención) que suena ahora, según los tiempos del audio (null si no hay tiempos). */
export function currentVerse(seconds: number): number | null {
  const stamps = state.audio?.timestamps ?? [];
  if (!stamps.length) return null;
  let verse = stamps[0][0];
  for (const [v, t] of stamps) {
    if (t <= seconds) verse = v;
    else break;
  }
  return verse;
}

export function setRate(rate: number) {
  set({ rate });
  getPlayer().setPlaybackRate(rate);
  if (state.speech?.playing) speakFrom(state.speech.index);
}

export async function setVersion(id: string) {
  await AsyncStorage.setItem(VERSION_KEY, id).catch(() => {});
  if (state.book) playChapter(state.book, state.chapter, state.title, id);
}

/** El capítulo vecino, cruzando de libro si hace falta. */
async function neighbour(step: 1 | -1) {
  if (!state.book) return null;
  const books = await getBooks();
  const i = books.findIndex((b) => b.id === state.book);
  const book = books[i];
  if (!book) return null;
  const chapter = state.chapter + step;
  if (chapter >= 1 && chapter <= book.chapters) return { from: book, to: book, chapter };
  const other = books[i + step];
  if (!other) return null;
  return { from: book, to: other, chapter: step > 0 ? 1 : other.chapters };
}

async function playChapterAt(step: 1 | -1) {
  const next = await neighbour(step);
  if (!next) return;
  // Si se está leyendo el capítulo que suena, la pantalla lo acompaña.
  const here = chapterHref(next.from.id, state.chapter);
  if (location === here || location.startsWith(`${here}/`)) router.replace(chapterHref(next.to.id, next.chapter));
  // También el mapa que sigue la lectura (/recorrido/hechos/13)
  else if (location.split('?')[0] === `/recorrido${here}`) router.replace(`/recorrido${chapterHref(next.to.id, next.chapter)}` as never);
  playChapter(next.to.id, next.chapter, `${next.to.name} ${next.chapter}`, state.audio?.version?.id);
}

const playNextChapter = () => playChapterAt(1);
const playPreviousChapter = () => playChapterAt(-1);

export function closeAudio() {
  request++;
  followWords(false);
  stopSpeech();
  if (player) {
    callar();
    try {
      player.clearLockScreenControls();
    } catch {
      // igual que arriba
    }
  }
  set({ open: false, audio: null, speech: null, loading: false, error: null, avisoSonido: null });
}
