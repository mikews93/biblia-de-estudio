import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { cambio, registrar } from './sincronia';

// Versículos resaltados, guardados en el dispositivo (y en la cuenta, si hay una). Clave «libro.capítulo.versículo» (numeración RV1909).

export type ColorBase = 'amarillo' | 'verde' | 'azul' | 'rosa';
/** Un color base o uno propio elegido en la paleta («#rrggbb»; Mike, 2026-12-18). */
export type HighlightColor = ColorBase | `#${string}`;

/** Tonos translúcidos: se leen bien sobre el fondo claro, sepia y oscuro. */
export const HIGHLIGHT_COLORS: Record<ColorBase, string> = {
  amarillo: 'rgba(250, 204, 21, 0.38)',
  verde: 'rgba(74, 222, 128, 0.32)',
  azul: 'rgba(96, 165, 250, 0.32)',
  rosa: 'rgba(244, 114, 182, 0.32)',
};

/** La paleta del botón multicolor: tonos que no repiten los cuatro de siempre. */
export const PALETA_PROPIA = [
  '#F97316', // naranja
  '#EF4444', // rojo
  '#A855F7', // morado
  '#6366F1', // índigo
  '#14B8A6', // turquesa
  '#84CC16', // lima
  '#EAB308', // mostaza
  '#A16207', // tierra
  '#EC4899', // fucsia
  '#0EA5E9', // celeste
  '#64748B', // pizarra
  '#B45309', // canela
];

export const esPropio = (c: string): c is `#${string}` => /^#[0-9a-f]{6}$/i.test(c);

/** El color con que se pinta un resaltado (base o propio), translúcido como los demás. */
export function colorDe(c: HighlightColor | null | undefined): string | undefined {
  if (!c) return undefined;
  if (esPropio(c)) {
    const n = parseInt(c.slice(1), 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, 0.32)`;
  }
  return HIGHLIGHT_COLORS[c as ColorBase] ?? HIGHLIGHT_COLORS.amarillo;
}

// El color propio elegido queda como quinto círculo para los siguientes resaltados.
const KEY_PROPIO = 'resaltado-propio';
let propio: `#${string}` | null = null;
let propioCargado: Promise<void> | null = null;
const propioListeners = new Set<() => void>();

export function setColorPropio(c: `#${string}`) {
  propio = c;
  AsyncStorage.setItem(KEY_PROPIO, c).catch(() => {});
  propioListeners.forEach((l) => l());
}

export function useColorPropio(): `#${string}` | null {
  const [, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    propioListeners.add(l);
    propioCargado ??= AsyncStorage.getItem(KEY_PROPIO)
      .then((v) => {
        if (v && esPropio(v)) propio = v;
      })
      .catch(() => {})
      .then(() => propioListeners.forEach((f) => f()));
    return () => {
      propioListeners.delete(l);
    };
  }, []);
  return propio;
}

const KEY = 'resaltados';

type Store = Record<string, { color: HighlightColor; at: number }>;

let state: Store = {};
let loaded: Promise<void> | null = null;
const listeners = new Set<() => void>();

function load() {
  loaded ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      if (raw) state = JSON.parse(raw);
    })
    .catch(() => {})
    .then(() => listeners.forEach((l) => l()));
  return loaded;
}

const key = (book: string, chapter: number, verse: number) => `${book}.${chapter}.${verse}`;

/** Pone o quita (color null) el resaltado de un versículo. */
export async function setHighlight(book: string, chapter: number, verse: number, color: HighlightColor | null) {
  await load();
  const next = { ...state };
  if (color) next[key(book, chapter, verse)] = { color, at: Date.now() };
  else delete next[key(book, chapter, verse)];
  write(next);
  cambio();
}

function write(next: Store) {
  state = next;
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  listeners.forEach((l) => l());
}

registrar<Store>({
  nombre: 'resaltados',
  leer: () => load().then(() => state),
  escribir: write,
  partir: (s) => s,
  unir: (entradas) => entradas as Store,
  hora: (v) => (v as Store[string]).at,
});

/** Colores de los versículos resaltados del capítulo, por número de versículo. */
export function useChapterHighlights(book: string, chapter: number): Record<number, HighlightColor> {
  const [, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    listeners.add(l);
    load();
    return () => {
      listeners.delete(l);
    };
  }, []);
  const prefix = `${book}.${chapter}.`;
  const out: Record<number, HighlightColor> = {};
  for (const [k, v] of Object.entries(state)) if (k.startsWith(prefix)) out[Number(k.slice(prefix.length))] = v.color;
  return out;
}

/** El color con que está resaltado un versículo, si lo está. */
export function highlightOf(book: string, chapter: number, verse: number): HighlightColor | null {
  return state[key(book, chapter, verse)]?.color ?? null;
}

/** Todos los resaltados, para la lista «Mis resaltados y notas». */
export function useAllHighlights(): Store {
  const [, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    listeners.add(l);
    load();
    return () => {
      listeners.delete(l);
    };
  }, []);
  return state;
}
