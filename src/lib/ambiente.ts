// Música de ambiente para estudiar (Mike, 24-10): pads suaves que suenan debajo del devocional, el estudio profundo
// y el modo presentar del Taller. Van aparte del reproductor de la app (audio.ts), así se pueden oír a la vez que la
// lectura del capítulo; cuando la lectura suena, el ambiente se aparta y baja solo.
//
// Los archivos (public/audio/ambiente/<id>.mp3, de pipeline/ambiente/pads.py) duran el bucle más COLA segundos
// iguales al principio. Al llegar al final del bucle empieza la vuelta siguiente en el otro reproductor y los dos se
// cruzan: así no se oye el hueco que deja el MP3 al repetirse.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { mainPlaying } from './audio';

const API = process.env.EXPO_PUBLIC_API_URL ?? '';
const KEY = 'ambiente';

export type Pista = {
  id: string;
  nombre: string;
  detalle: string;
  bucle: number;
  /** Entra en la música del día del devocional (src/lib/ambiente.ts pistaDelDia). */
  diaria?: boolean;
  /** Nueva desde el rediseño del devocional (2026-12-18): se marca «NUEVA» en la hoja. */
  nueva?: boolean;
};

/** Las pistas, con la duración del bucle en segundos (sin la cola). */
export const PISTAS: Pista[] = [
  { id: 'quietud', nombre: 'Quietud', detalle: 'Cálido y sereno', bucle: 64, diaria: true },
  { id: 'amanecer', nombre: 'Amanecer', detalle: 'Claro, con campanas', bucle: 60, diaria: true },
  { id: 'noche', nombre: 'Noche', detalle: 'Grave, para concentrarse', bucle: 72, diaria: true },
  { id: 'presencia', nombre: 'Presencia', detalle: 'Casi quieto, bajo la voz', bucle: 64 },
  // La única que no es sintetizada: un loop de piano CC0 de Freesound (pipeline/ambiente/piano.json). La que suena
  // por defecto debajo del pódcast (src/lib/musicaPodcast.ts).
  { id: 'piano', nombre: 'Piano', detalle: 'Piano lento, para el pódcast', bucle: 109 },
  // Las cinco nuevas del devocional (Mike, 2026-12-18: «añadir más opciones y que sea aleatoria cada día»), también de
  // pipeline/ambiente/pads.py.
  { id: 'cuerdas', nombre: 'Cuerdas', detalle: 'Un pad de cuerdas que entra despacio', bucle: 64, diaria: true, nueva: true },
  { id: 'lluvia', nombre: 'Lluvia en el techo', detalle: 'Lluvia suave y un acorde cálido', bucle: 64, diaria: true, nueva: true },
  { id: 'guitarra', nombre: 'Guitarra', detalle: 'Un arpegio lento, pulsado', bucle: 60, diaria: true, nueva: true },
  { id: 'arpa', nombre: 'Arpa', detalle: 'Notas sueltas sobre un fondo quieto', bucle: 64, diaria: true, nueva: true },
  { id: 'monte', nombre: 'Monte de madrugada', detalle: 'Viento suave y quintas abiertas', bucle: 72, diaria: true, nueva: true },
  // Himnos antiguos de dominio público tocados en piano suave sobre el pad (Mike, 2026-12-18), también de pads.py.
  { id: 'gracia', nombre: 'Gracia', detalle: 'Sublime gracia, en piano lento', bucle: 51.3, diaria: true, nueva: true },
  { id: 'doxologia', nombre: 'Doxología', detalle: '«A Dios el Padre celestial», en piano', bucle: 47.6, diaria: true, nueva: true },
  // Grabaciones libres de Freesound (CC0, sin crédito obligatorio; ficha en pipeline/ambiente/traidas.json), hechas
  // bucle con pipeline/ambiente/bucle.py. Mike las eligió el 2026-12-18.
  { id: 'penumbra', nombre: 'Penumbra', detalle: 'Un fondo quieto, casi en sombra', bucle: 142.0, diaria: true, nueva: true },
  { id: 'orilla', nombre: 'Orilla', detalle: 'Guitarra junto al mar', bucle: 132.22, diaria: true, nueva: true },
];

/** Las que se turnan como música del día del devocional. */
export const PISTAS_DIARIAS = PISTAS.filter((p) => p.diaria);

/** La pista del día para una fecha «AAAA-MM-DD»: la misma todo el día, distinta (casi siempre) al día siguiente. */
export function pistaDelDia(fecha: string): Pista {
  let h = 2166136261;
  for (const c of fecha) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return PISTAS_DIARIAS[(h >>> 0) % PISTAS_DIARIAS.length];
}

/** Otra pista del día al azar, distinta de la que suena. */
export function otraAlAzar(actual: string | null, azar = Math.random): Pista {
  const resto = PISTAS_DIARIAS.filter((p) => p.id !== actual);
  return resto[Math.floor(azar() * resto.length) % resto.length];
}

/** Segundos que se cruzan dos vueltas, y lo que tarda en entrar o salir. */
export const CRUCE = 4;
const ENTRADA = 2.5;
const SALIDA = 1.5;
/** Cuánto baja el ambiente mientras suena la lectura o el pódcast. */
export const APARTE = 0.4;
const TICK = 100;
/** Segundos que se espera a que cargue una pista antes de pasar a otra (Mike, 2026-12-18: «fallback si no carga»). */
export const ESPERA_CARGA = 8;
/** Pistas que se intentan seguidas antes de rendirse (sin red no carga ninguna). */
export const INTENTOS_CARGA = 3;

export type AmbienteState = {
  /** Lo que suena ahora, o null. */
  sonando: string | null;
  /** La última pista elegida: la que suena al tocar el botón. */
  elegida: string;
  /** 0 a 1. */
  volumen: number;
  /** El devocional empieza con música sola (Mike, 2026-12-18). */
  auto: boolean;
  /** La pista que la persona dejó fija para el devocional; si no, la del día. */
  fija: string | null;
};

let state: AmbienteState = { sonando: null, elegida: 'quietud', volumen: 0.5, auto: true, fija: null };
const listeners = new Set<() => void>();

function set(patch: Partial<AmbienteState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

let loaded: Promise<void> | null = null;
function load() {
  loaded ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      const saved = raw ? (JSON.parse(raw) as Partial<AmbienteState>) : {};
      set({
        elegida: PISTAS.some((p) => p.id === saved.elegida) ? saved.elegida! : state.elegida,
        volumen: typeof saved.volumen === 'number' ? clamp(saved.volumen) : state.volumen,
        auto: typeof saved.auto === 'boolean' ? saved.auto : state.auto,
        fija: PISTAS.some((p) => p.id === saved.fija) ? saved.fija! : null,
      });
    })
    .catch(() => {});
  return loaded;
}

const save = () =>
  AsyncStorage.setItem(KEY, JSON.stringify({ elegida: state.elegida, volumen: state.volumen, auto: state.auto, fija: state.fija })).catch(() => {});

/** Que el devocional empiece (o no) con música sola. */
export async function setAuto(auto: boolean) {
  await load();
  set({ auto });
  save();
}

/** Deja una pista fija para el devocional, o vuelve a la del día con null. */
export async function setFija(fija: string | null) {
  await load();
  set({ fija });
  save();
}

/**
 * Al abrir el devocional: si la persona no la apagó, la música entra sola y despacio, con su pista fija o la del día.
 * Devuelve la pista que suena, o null.
 */
export async function empezarDevocional(fecha: string): Promise<string | null> {
  await load();
  if (!state.auto) return null;
  if (state.sonando) return state.sonando;
  const id = state.fija ?? pistaDelDia(fecha).id;
  await playAmbiente(id);
  return id;
}

export function useAmbiente(): AmbienteState {
  useEffect(() => {
    load();
  }, []);
  return useSyncExternalStore(subscribe, () => state, () => state);
}

export const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Acerca una ganancia a su meta: `fade` segundos para recorrer de 0 a 1. */
export function paso(gain: number, target: number, dt: number, fade: number): number {
  const d = dt / fade;
  return gain < target ? Math.min(target, gain + d) : Math.max(target, gain - d);
}

/** El volumen que se le da al reproductor: el elegido, en curva (el oído oye en escala de potencia), por la ganancia. */
export function volumenReal(volumen: number, gain: number, aparte: boolean): number {
  return clamp(volumen * volumen * gain * (aparte ? APARTE : 1));
}

// Dos reproductores que se turnan para cada vuelta.
type Voz = { player: AudioPlayer; gain: number; target: number; fade: number };
let voces: Voz[] = [];
let activa = 0;
let pista: Pista | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
/** Cuándo empezó a cargar la pista que suena, y cuántas seguidas no cargaron. */
let cargaDesde = 0;
let fallos: string[] = [];
/**
 * Si la pista que suena ya cargó alguna vez. Desde ahí no se vigila la carga: al cruzar una vuelta, la voz que entra
 * puede tardar un momento en cargar (Chrome de Android no la baja hasta que suena) y eso no es un fallo. Antes se
 * tomaba por fallo y saltaba a otra pista en cada vuelta, hasta rendirse y callarse (Mike, 2026-12-19).
 */
let cargada = false;

const url = (id: string) => `${API}/audio/ambiente/${id}.mp3`;

function soltar() {
  if (timer) clearInterval(timer);
  timer = null;
  for (const v of voces) {
    try {
      v.player.pause();
      v.player.remove();
    } catch {
      // ya estaba suelto
    }
  }
  voces = [];
  pista = null;
}

/** Si la pista no cargó a tiempo, suena otra de las del día; tras INTENTOS_CARGA seguidas, se apaga. */
function vigilarCarga(): boolean {
  const cur = voces[activa];
  if (cargada || !pista || !cur || !state.sonando) return false;
  if (voces.some((v) => v.player.isLoaded)) {
    cargada = true;
    fallos = [];
    return false;
  }
  if (Date.now() - cargaDesde < ESPERA_CARGA * 1000) return false;
  fallos = [...fallos, pista.id];
  const elegida = state.elegida;
  soltar();
  if (fallos.length >= INTENTOS_CARGA) {
    fallos = [];
    set({ sonando: null });
    return true;
  }
  const resto = PISTAS_DIARIAS.filter((p) => !fallos.includes(p.id));
  const otra = resto[Math.floor(Math.random() * resto.length)] ?? PISTAS_DIARIAS[0];
  set({ sonando: null });
  void playAmbiente(otra.id, { respaldo: true }).then(() => {
    set({ elegida });
    save();
  });
  return true;
}

function tick() {
  if (!pista) return;
  if (vigilarCarga()) return;
  const aparte = mainPlaying();
  const cur = voces[activa];
  // Al final del bucle: la otra voz empieza desde el principio y las dos se cruzan.
  if (cur && cur.target > 0 && cur.player.currentTime >= pista.bucle) {
    const otra = voces[1 - activa];
    otra.player.seekTo(0);
    otra.player.play();
    otra.gain = 0;
    otra.target = 1;
    otra.fade = CRUCE;
    cur.target = 0;
    cur.fade = CRUCE;
    activa = 1 - activa;
  }
  let viva = false;
  for (const v of voces) {
    v.gain = paso(v.gain, v.target, TICK / 1000, v.fade);
    try {
      v.player.volume = volumenReal(state.volumen, v.gain, aparte);
      if (v.gain === 0 && v.target === 0 && v.player.playing) v.player.pause();
    } catch {
      // el reproductor se soltó mientras tanto
    }
    if (v.gain > 0 || v.target > 0) viva = true;
  }
  if (!viva && !state.sonando) soltar();
}

/**
 * En el teléfono, el modo de sonido es de toda la app y lo deja quien sonó último. La espada al abrir (espada.ts) lo
 * deja en «respetar el modo silencio»: con el teléfono en vibración, expo-audio no deja empezar ningún reproductor y
 * la música del devocional se quedaba muda sin avisar (Mike, 2026-12-21). El ambiente pide su propio modo: suena
 * aunque el teléfono esté en silencio, como la lectura, y sin cortar la música de otras apps. Si la lectura o el
 * pódcast ya suenan, su modo (audio.ts) ya deja sonar y no se toca.
 */
async function modoAmbiente() {
  if (Platform.OS === 'web' || mainPlaying()) return;
  await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => {});
}

/**
 * En la web el navegador no deja sonar nada hasta el primer toque en la página: si el devocional se abre directo
 * (desde un aviso o recargando), la música entra con el primer toque en cualquier parte, en vez de quedarse muda
 * con la pastilla diciendo que suena.
 */
function sonarAlPrimerToque() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const activacion = (globalThis.navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  if (!activacion || activacion.hasBeenActive) return;
  const tocar = () => {
    document.removeEventListener('pointerdown', tocar, true);
    document.removeEventListener('keydown', tocar, true);
    const v = voces[activa];
    if (state.sonando && v && v.target > 0) v.player.play();
  };
  document.addEventListener('pointerdown', tocar, true);
  document.addEventListener('keydown', tocar, true);
}

/**
 * Pone una pista (o la elegida) con una entrada suave. Si ya sonaba otra, se cruzan. Con `ya`, a su volumen de una
 * vez (en segundo plano la entrada suave no avanzaría).
 */
export async function playAmbiente(id?: string, { ya = false, respaldo = false }: { ya?: boolean; respaldo?: boolean } = {}) {
  await load();
  await modoAmbiente();
  if (!respaldo) fallos = [];
  const next = PISTAS.find((p) => p.id === (id ?? state.elegida)) ?? PISTAS[0];
  if (state.sonando === next.id && pista?.id === next.id) return;
  if (pista && pista.id !== next.id) soltar();
  if (!voces.length) {
    voces = [0, 1].map(() => ({ player: createAudioPlayer({ uri: url(next.id) }, { updateInterval: 500 }), gain: 0, target: 0, fade: ENTRADA }));
    activa = 0;
    cargaDesde = Date.now();
    cargada = false;
  }
  pista = next;
  const v = voces[activa];
  v.target = 1;
  v.fade = ENTRADA;
  if (ya) v.gain = 1;
  v.player.volume = volumenReal(state.volumen, v.gain, mainPlaying());
  v.player.play();
  sonarAlPrimerToque();
  set({ sonando: next.id, elegida: next.id });
  save();
  timer ??= setInterval(tick, TICK);
}

/**
 * Apaga el ambiente con una salida suave. Con `ya`, de golpe: con la app en segundo plano (pausa desde la
 * notificación) Android detiene los setInterval y la salida suave no llegaría nunca a bajar el volumen.
 */
export function stopAmbiente({ ya = false }: { ya?: boolean } = {}) {
  if (!state.sonando) return;
  for (const v of voces) {
    v.target = 0;
    v.fade = SALIDA;
    if (!ya) continue;
    v.gain = 0;
    try {
      v.player.pause();
    } catch {
      // soltado
    }
  }
  set({ sonando: null });
}

/** La pista que suena ahora (sin esperar a que React vuelva a pintar, que en segundo plano no pasa). */
export const ambienteSonando = () => state.sonando;

export function toggleAmbiente() {
  if (state.sonando) stopAmbiente();
  else playAmbiente();
}

export function setVolumen(v: number) {
  set({ volumen: clamp(v) });
  // Mientras se arrastra no hay que esperar al siguiente paso para oírlo.
  const aparte = mainPlaying();
  for (const voz of voces) {
    try {
      voz.player.volume = volumenReal(state.volumen, voz.gain, aparte);
    } catch {
      // soltado
    }
  }
}

export const saveVolumen = save;

/** El ambiente es de la pantalla donde se estudia: al salir de ella se apaga solo. */
export function useAmbienteEnPantalla() {
  useEffect(() => () => stopAmbiente(), []);
}
