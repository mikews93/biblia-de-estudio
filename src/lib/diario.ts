import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { anotar } from './actividad';
import { markStudyDay } from './progress';
import { chapterHref, verseHref } from './routes';
import { cambio, registrar } from './sincronia';

// Diario devocional: lo que la persona escribe al terminar un devocional (la frase que la detuvo,
// su oración y el paso para hoy). Se guarda en el dispositivo y, si hay cuenta, en ella, como las notas.

export type Entrada = {
  id: string;
  book: string;
  chapter: number;
  verse?: number;
  /** «Juan 3:16», para mostrarla sin cargar los libros. */
  reference: string;
  /** La palabra o frase que detuvo a la persona al meditar. */
  palabra: string;
  oracion: string;
  /** Lo que tocó en «Pide» al orar (sin escribir): «Por mi familia», «Por paz»… */
  pidio?: string[];
  paso: string;
  /** Versículo para llevar durante el día, con su texto. */
  llevar?: { verse: number; text: string };
  created: number;
  /** Si la persona marcó que ya dio el paso. */
  hecho?: boolean;
};

const KEY = 'diario';

let state: Entrada[] = [];
let loaded: Promise<void> | null = null;
const listeners = new Set<() => void>();

function load() {
  loaded ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      if (raw) state = juntarDelDia(JSON.parse(raw));
    })
    .catch(() => {})
    .then(() => listeners.forEach((l) => l()));
  return loaded;
}

function write(next: Entrada[]) {
  state = next;
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  listeners.forEach((l) => l());
}

function save(next: Entrada[]) {
  write(next);
  cambio();
}

registrar<Entrada[]>({
  nombre: 'diario',
  leer: () => load().then(() => state),
  escribir: write,
  partir: (s) => Object.fromEntries(s.map((e) => [e.id, e])),
  unir: (entradas) => juntarDelDia((Object.values(entradas) as Entrada[]).sort((a, b) => b.created - a.created)),
  hora: (v) => (v as Entrada).created,
});

const diaDe = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** Une dos entradas del mismo devocional: lo nuevo manda, pero no se pierde lo que solo tenía la otra. */
function unirDos(nueva: Entrada, vieja: Entrada): Entrada {
  const pidio = [...new Set([...(nueva.pidio ?? []), ...(vieja.pidio ?? [])])];
  return {
    ...vieja,
    ...nueva,
    id: vieja.id,
    palabra: nueva.palabra || vieja.palabra,
    oracion: nueva.oracion || vieja.oracion,
    paso: nueva.paso || vieja.paso,
    llevar: nueva.llevar ?? vieja.llevar,
    hecho: nueva.paso && nueva.paso !== vieja.paso ? nueva.hecho : vieja.hecho || nueva.hecho,
    ...(pidio.length ? { pidio } : {}),
    created: Math.max(nueva.created, vieja.created),
  };
}

/**
 * Un devocional por pasaje y día: si se hace dos veces el mismo día (o se volvió a abrir), queda una sola entrada con
 * todo lo de las dos (Mike, 2026-12-19: salían dos tarjetas de Romanos 6:23 el mismo día). Mantiene el orden.
 */
export function juntarDelDia(entradas: Entrada[]): Entrada[] {
  const vistas = new Map<string, number>();
  const out: Entrada[] = [];
  for (const e of entradas) {
    const k = `${diaDe(e.created)}|${e.reference}`;
    const i = vistas.get(k);
    if (i === undefined) {
      vistas.set(k, out.length);
      out.push(e);
    } else out[i] = unirDos(out[i], e);
  }
  return out;
}

/** Guarda la entrada (o la une a la del mismo pasaje y día) y la deja la primera. */
export async function saveEntrada(entrada: Entrada) {
  await load();
  const misma = state.find((e) => e.id !== entrada.id && e.reference === entrada.reference && diaDe(e.created) === diaDe(entrada.created));
  const lista = [entrada, ...state.filter((e) => e.id !== entrada.id)];
  save(misma ? juntarDelDia(lista) : lista);
  // En Mi diario y en la racha devocional: el día cuenta aunque luego se borre la entrada.
  const { book, chapter, verse } = entrada;
  markStudyDay();
  void import('./medir').then((m) => m.contar('funcion:devocional-terminar')).catch(() => {});
  anotar('devocional', `${book}.${chapter}${verse ? `.${verse}` : ''}`, entrada.reference, verse ? verseHref(book, chapter, verse) : chapterHref(book, chapter));
}

export async function toggleHecho(id: string) {
  await load();
  save(state.map((e) => (e.id === id ? { ...e, hecho: !e.hecho } : e)));
}

export async function deleteEntrada(id: string) {
  await load();
  save(state.filter((e) => e.id !== id));
}

/** Entradas del diario, de la más reciente a la más antigua. */
export function useDiario(): Entrada[] {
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

export type Devocional = {
  observa: string;
  medita: string[];
  ora: { label: string; text: string }[];
  vive: string[];
  /** Pedidos para tocar en «Pide» sacados del pasaje (Mike, 2026-12-19). Los devocionales de antes no los traen. */
  pedidos: string[];
  llevar?: number;
};

const ORA_LABELS = ['Adora', 'Confiesa', 'Agradece', 'Pide'];

/** Separa la respuesta de la IA en los pasos del devocional; tolera que llegue a medias mientras se escribe. */
export function parseDevocional(text: string): Devocional {
  const sections: Record<string, string> = {};
  let current = '';
  for (const line of text.split('\n')) {
    const h = line.match(/^#{1,3}\s+(.+?)\s*$/);
    if (h) {
      current = h[1].toLowerCase();
      sections[current] = '';
    } else if (current) {
      sections[current] += line + '\n';
    }
  }
  const find = (word: string) => Object.entries(sections).find(([k]) => k.includes(word))?.[1] ?? '';
  const bullets = (s: string) =>
    s
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => /^[-*•]\s|^\d+[.)]\s/.test(l))
      .map((l) => l.replace(/^([-*•]|\d+[.)])\s+/, ''));
  const ora = bullets(find('ora')).map((line) => {
    const m = line.match(/^\**([A-Za-zÁÉÍÓÚáéíóúñ]+)\**\s*:\s*\**\s*(.*)$/);
    return m && ORA_LABELS.includes(m[1]) ? { label: m[1], text: m[2] } : { label: '', text: line };
  });
  const llevar = Number(find('llév').match(/\d+/)?.[0] ?? find('llev').match(/\d+/)?.[0]);
  return {
    observa: find('observa').trim(),
    medita: bullets(find('medita')),
    ora,
    vive: bullets(find('vive')),
    pedidos: bullets(find('pedido'))
      .map((l) => l.replace(/⟦\d+⟧|\*+|[«»"“”]/g, '').replace(/[.;,]+$/, '').trim())
      .filter((l) => l.length >= 4 && l.length <= 48)
      .slice(0, 3),
    llevar: Number.isInteger(llevar) && llevar > 0 ? llevar : undefined,
  };
}
