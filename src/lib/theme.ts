import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, createElement, ReactNode, useContext, useEffect, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { BIBLIA_POR_IDIOMA, idiomaDelDispositivo } from './idiomaDispositivo';
import { PARA_TI_INICIAL, type AjustesParaTi } from './paraTi';
import type { TipoPersona } from './tipoPersona';
import { cambio, registrar } from './sincronia';

// Los colores de texto cumplen el contraste AA (4,5:1) sobre el fondo, las tarjetas y los fondos suaves de cada tema.
const light = {
  background: '#F9F8F6',
  surface: '#FFFFFF',
  text: '#1C1B19',
  muted: '#625E58',
  border: '#E3E0DB',
  accent: '#2A2826',
  accentSoft: '#ECEAE6',
  /** El toque cálido: solo en lo destacado (versículo del día, el día de hoy, el aviso de la campana). */
  warm: '#94561A',
  warmSoft: '#F5E9D8',
  highlight: '#FFF1C7',
  greek: '#2F4A6B',
  /** Texto e íconos sobre accent lleno (el botón principal). */
  onAccent: '#FFFFFF',
  /** Texto e íconos sobre warm lleno (el interruptor, el chulo del logro). */
  onWarm: '#FFFFFF',
  /** Lo que brota y lo completado (la semilla, un aviso de logro). */
  leaf: '#3F6B3A',
  leafSoft: '#E4EEDF',
  leafLight: '#7FAE5A',
  soil: '#9A7350',
  soilDeep: '#6E4F35',
  /** Solo errores, siempre con palabra o ícono. */
  danger: '#A4302A',
};

export type Colors = typeof light;

const sepia: Colors = {
  background: '#F4ECD8',
  surface: '#FBF5E6',
  text: '#3B2F22',
  muted: '#66573F',
  border: '#E0D3B8',
  accent: '#3E362E',
  accentSoft: '#E6DAC2',
  warm: '#874D16',
  warmSoft: '#EED9B8',
  highlight: '#F2DFA6',
  greek: '#3D5470',
  /** Texto e íconos sobre accent lleno (el botón principal). */
  onAccent: '#FBF5E6',
  /** Texto e íconos sobre warm lleno (el interruptor, el chulo del logro). */
  onWarm: '#FFFFFF',
  /** Lo que brota y lo completado (la semilla, un aviso de logro). */
  leaf: '#46683C',
  leafSoft: '#DCE4C9',
  leafLight: '#86A85C',
  soil: '#8E6A48',
  soilDeep: '#664A31',
  /** Solo errores, siempre con palabra o ícono. */
  danger: '#9A2F25',
};

const dark: Colors = {
  background: '#131313',
  surface: '#1C1C1B',
  text: '#ECEAE6',
  muted: '#9D9A94',
  border: '#302F2D',
  accent: '#E6E3DE',
  accentSoft: '#2C2B29',
  warm: '#E2A868',
  warmSoft: '#36291B',
  highlight: '#4A3F1E',
  greek: '#9DB8D9',
  /** Texto e íconos sobre accent lleno (el botón principal). */
  onAccent: '#131313',
  /** Texto e íconos sobre warm lleno (el interruptor, el chulo del logro). */
  onWarm: '#1A1208',
  /** Lo que brota y lo completado (la semilla, un aviso de logro). */
  leaf: '#8DBF84',
  leafSoft: '#1F2A1D',
  leafLight: '#B4DA8F',
  soil: '#6B4E36',
  soilDeep: '#4A3625',
  /** Solo errores, siempre con palabra o ícono. */
  danger: '#F09A8F',
};

/**
 * La noche cálida de las pantallas «como historias» (el devocional, Mike 2026-12-18: «no se ve tan bien como en el
 * diseño»): siempre oscura, con el ámbar como luz, sea cual sea el tema de la app.
 */
export const historia: Colors = {
  background: '#120E0B',
  surface: '#1E1813',
  text: '#F4ECDF',
  muted: '#B4A792',
  border: '#3A3028',
  accent: '#E8B06C',
  accentSoft: '#33261A',
  warm: '#E8A45C',
  warmSoft: '#2B1F14',
  highlight: '#5A4420',
  greek: '#A9C2E0',
  /** Texto e íconos sobre accent lleno (el botón principal). */
  onAccent: '#120E0B',
  /** Texto e íconos sobre warm lleno (el interruptor, el chulo del logro). */
  onWarm: '#1A1208',
  /** Lo que brota y lo completado (la semilla, un aviso de logro). */
  leaf: '#9CCB8F',
  leafSoft: '#1F2619',
  leafLight: '#BFDF9C',
  soil: '#6E5038',
  soilDeep: '#4C3726',
  /** Solo errores, siempre con palabra o ícono. */
  danger: '#F2988C',
};

/** Fuerza una paleta en una parte de la app (las pantallas «como historias»). */
const Forzados = createContext<Colors | null>(null);
export function ColoresForzados({ colors, children }: { colors: Colors; children: ReactNode }) {
  return createElement(Forzados.Provider, { value: colors }, children);
}

export type ThemeName = 'auto' | 'claro' | 'sepia' | 'oscuro';

export type Settings = {
  theme: ThemeName;
  fontSize: number;
  font: 'serif' | 'sans';
  layout: 'parrafo' | 'versiculo';
  study: boolean;
  version: string;
  /** Último modo elegido en el estudio con IA. */
  enfoque: 'devocional' | 'profundo';
  /** Versiones elegidas para comparar (vacío: las de src/lib/comparar.ts). */
  comparar: string[];
  /** Para quién se ve la app: para todos, el Modo Jóvenes (src/lib/jovenes.ts) o el Espacio Niños (src/lib/ninos.ts). */
  modo: Modo;
  /** Dejar que las preguntas al estudio se guarden limpias y sin nombre para las preguntas frecuentes (api/_preguntas.ts). */
  compartirPreguntas: boolean;
  /** «Para ti» en Hoy: encendido, temas elegidos y ocultos (src/lib/paraTi.ts). Se decide en el dispositivo. */
  paraTi: AjustesParaTi;
  /** Que la pantalla no se apague mientras se lee (src/lib/pantalla.ts). Al escuchar y presentar no se apaga nunca. */
  pantallaEncendida: boolean;
  /** «Lectura tranquila»: sin rachas, insignias ni porcentajes (src/lib/tranquila.ts). */
  tranquila: boolean;
  /** La espada que suena al abrir la app en frío (src/lib/espada.ts). */
  sonidoAlAbrir: boolean;
  /** Idioma de la app y de la IA: el del dispositivo («auto») o uno elegido (src/lib/i18n.ts). */
  idioma: 'auto' | 'es' | 'en' | 'pt';
  /** Cómo usa la persona Zarza (src/lib/tipoPersona.ts): acomoda las pestañas, los accesos y Hoy. «todo», la de siempre. */
  persona: TipoPersona;
};

export type Modo = 'general' | 'jovenes' | 'ninos';

const DEFAULTS: Settings = { theme: 'auto', fontSize: 19, font: 'serif', layout: 'parrafo', study: false, version: 'rv1909', enfoque: 'devocional', comparar: [], modo: 'general', compartirPreguntas: true, paraTi: PARA_TI_INICIAL, pantallaEncendida: true, tranquila: false, sonidoAlAbrir: true, idioma: 'auto', persona: 'todo' };
const KEY = 'ajustes';

type Ctx = { settings: Settings; update: (patch: Partial<Settings>) => void };

const SettingsContext = createContext<Ctx>({ settings: DEFAULTS, update: () => {} });

// El Espacio Niños (6 a 11 años) solo está en la web: en las tiendas la app se publica para mayores de 13 y el modo
// para niños irá en una app aparte. Si unos ajustes de la cuenta piden ese modo en el teléfono, se usa la app para todos.
export const ESPACIO_NINOS = Platform.OS === 'web';
const ajustar = (s: Settings): Settings => (!ESPACIO_NINOS && s.modo === 'ninos' ? { ...s, modo: 'general' } : s);

/**
 * Los ajustes guardados sobre los de siempre. Quien aún no eligió versión empieza con la Biblia libre del idioma de la
 * app (src/lib/idiomaDispositivo.ts): en inglés la BSB, en portugués la Bíblia Livre.
 */
function conBibliaDelIdioma(guardados: Partial<Settings>): Settings {
  const idioma = guardados.idioma && guardados.idioma !== 'auto' ? guardados.idioma : idiomaDelDispositivo();
  return { ...DEFAULTS, version: BIBLIA_POR_IDIOMA[idioma], ...guardados };
}

/** En la web los ajustes se leen ya en el primer render: si no, la app se pinta un instante con el tema por defecto. */
function initialSettings(): Settings {
  if (Platform.OS !== 'web') return DEFAULTS;
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    return conBibliaDelIdioma(raw ? { ...JSON.parse(raw) } : {});
  } catch {
    return DEFAULTS;
  }
}

// Los ajustes viven fuera de React para que la sincronía con la cuenta (sincronia.ts) los lea y los cambie.
let current: Settings = initialSettings();
let loaded: Promise<void> | null = null;
const listeners = new Set<() => void>();

function load() {
  loaded ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      current = ajustar(conBibliaDelIdioma(raw ? JSON.parse(raw) : {}));
    })
    .catch(() => {})
    .then(() => listeners.forEach((l) => l()));
  return loaded;
}

function write(next: Settings) {
  current = ajustar(next);
  AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  listeners.forEach((l) => l());
}

/**
 * Ajustes que dependen de la pantalla: cada dispositivo guarda los suyos y no se mandan a la cuenta. Así la letra
 * grande de la tablet no agranda la del teléfono, ni la pantalla siempre encendida del atril se pasa al bolsillo.
 */
export const SOLO_DISPOSITIVO = ['fontSize', 'pantallaEncendida', 'idioma'] as const satisfies readonly (keyof Settings)[];
type SoloDispositivo = (typeof SOLO_DISPOSITIVO)[number];

export function partirAjustes(s: Settings): Partial<Settings> {
  const copia: Partial<Settings> = { ...s };
  for (const k of SOLO_DISPOSITIVO) delete copia[k];
  return copia;
}

/** Une lo que llegó de la cuenta con lo propio del dispositivo, que siempre se queda como estaba. */
export function unirAjustes(entradas: Partial<Settings>, antes: Settings): Settings {
  const propios = Object.fromEntries(SOLO_DISPOSITIVO.map((k) => [k, antes[k]])) as Pick<Settings, SoloDispositivo>;
  return { ...DEFAULTS, ...entradas, ...propios };
}

// En la cuenta cada ajuste es una entrada: cambiar el tema en el teléfono no pisa la versión elegida en el computador.
// Los de SOLO_DISPOSITIVO no viajan; si un dispositivo con una versión vieja de la app aún los manda, se ignoran.
registrar<Settings>({
  nombre: 'ajustes',
  leer: () => load().then(() => current),
  escribir: write,
  partir: partirAjustes,
  unir: (entradas, antes) => unirAjustes(entradas as Partial<Settings>, antes),
});

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(current);

  useEffect(() => {
    const l = () => setSettings(current);
    listeners.add(l);
    load();
    return () => {
      listeners.delete(l);
    };
  }, []);

  const update = (patch: Partial<Settings>) => {
    write({ ...current, ...patch });
    cambio();
  };

  return createElement(SettingsContext.Provider, { value: { settings, update } }, children);
}

export const useSettings = () => useContext(SettingsContext);

/** Cambia ajustes y espera a que queden guardados (para el idioma, que reinicia la app justo después). */
export async function guardarAjustesYa(patch: Partial<Settings>) {
  const next = ajustar({ ...current, ...patch });
  current = next;
  listeners.forEach((l) => l());
  await AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
}

/** Espera a que los ajustes guardados estén leídos (en la web ya lo están desde el principio). */
export const ajustesListos = () => load();

/** Los ajustes fuera de React (por ejemplo, para saber el modo al pedir un estudio a la IA). */
export const getSettings = () => current;

export function useColors(): Colors {
  const scheme = useColorScheme();
  const { theme } = useSettings().settings;
  const forzados = useContext(Forzados);
  if (forzados) return forzados;
  if (theme === 'sepia') return sepia;
  if (theme === 'oscuro' || (theme === 'auto' && scheme === 'dark')) return dark;
  return light;
}

export const isDark = (c: Colors) => c === dark || c === historia;

export const serif = Platform.select({
  web: 'Georgia, "Iowan Old Style", "Times New Roman", serif',
  ios: 'Georgia',
  default: 'serif',
});

export const sans = Platform.select({
  web: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  default: undefined,
});

export const themeSwatches: { name: ThemeName; label: string; colors: Colors | null }[] = [
  { name: 'auto', label: 'Auto', colors: null },
  { name: 'claro', label: 'Claro', colors: light },
  { name: 'sepia', label: 'Sepia', colors: sepia },
  { name: 'oscuro', label: 'Oscuro', colors: dark },
];

const LAST = 'ultima-lectura';

const lastListeners = new Set<(last: { book: string; chapter: number } | null) => void>();

export function saveLastRead(book: string, chapter: number) {
  cambio();
  return AsyncStorage.setItem(LAST, JSON.stringify({ book, chapter })).catch(() => {});
}

/** La última lectura; cambia si llega una más nueva de otro dispositivo. */
export function useLastRead() {
  const [last, setLast] = useState<{ book: string; chapter: number } | null>(null);
  useEffect(() => {
    getLastRead().then(setLast);
    lastListeners.add(setLast);
    return () => {
      lastListeners.delete(setLast);
    };
  }, []);
  return last;
}

export async function getLastRead(): Promise<{ book: string; chapter: number } | null> {
  try {
    const raw = await AsyncStorage.getItem(LAST);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

registrar<{ book: string; chapter: number } | null>({
  nombre: 'ultima-lectura',
  leer: getLastRead,
  escribir: (last) => {
    if (last) AsyncStorage.setItem(LAST, JSON.stringify(last)).catch(() => {});
    else AsyncStorage.removeItem(LAST).catch(() => {});
    lastListeners.forEach((l) => l(last));
  },
  partir: (last) => (last ? { ultima: last } : {}),
  unir: (entradas) => (entradas.ultima as { book: string; chapter: number } | undefined) ?? null,
});
