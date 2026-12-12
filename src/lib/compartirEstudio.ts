import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { api } from './comunidad';
import type { Turn } from './estudio';
import {
  type EstudioCompartido,
  type Forma,
  type PasajeCompartido,
  type TipoCompartido,
  type TurnoCompartido,
  publicar,
} from './estudioCompartidoTexto';
import { cambio, registrar } from './sincronia';
import { origenCompartir } from './sitio';

// Compartir con enlace un estudio o una conversación con la IA (zarzabiblia.com/e/<id>) y guardarlo en «Mis estudios
// guardados». Lo que se comparte lo elige la persona en la hoja (CompartirEstudio): qué preguntas suyas van, si va
// completo o en corto y si se ve su nombre. El servidor comprueba la firma de cada respuesta (api/_compartidos.ts).

export type { EstudioCompartido, Forma, PasajeCompartido, TipoCompartido, TurnoCompartido };

/** Lo que una pantalla ofrece para compartir: su conversación entera, con las respuestas firmadas. */
export type ParaCompartir = {
  tipo: TipoCompartido;
  titulo: string;
  pasaje?: PasajeCompartido;
  version?: string;
  turnos: Turn[];
};

/** El enlace público de un estudio compartido. */
export const enlaceEstudio = (id: string) => `${origenCompartir()}/e/${id}`;

/** Una respuesta se puede compartir si llegó entera con su firma; las de antes de esta versión no la tienen. */
export const compartible = (t: Turn) => t.role === 'user' || (!!t.firma && !t.cortada && !!t.text.trim());

/**
 * Las vueltas elegidas: la primera respuesta siempre (si se puede), y de cada pregunta de la persona, la pregunta con
 * su respuesta solo si la marcó. `elegidas` son los índices de las preguntas (role 'user') que van.
 */
export function elegir(turnos: Turn[], elegidas: Set<number>): Turn[] {
  const salida: Turn[] = [];
  for (let i = 0; i < turnos.length; i++) {
    const t = turnos[i];
    if (t.role === 'user') {
      const r = turnos[i + 1];
      if (elegidas.has(i) && r?.role === 'assistant' && compartible(r)) salida.push(t, r);
      i++;
    } else if (compartible(t) && !salida.length) salida.push(t);
  }
  return salida;
}

/** Crea (o recupera) el enlace del estudio y lo recuerda en este dispositivo para poder quitarlo. */
export async function compartirEstudio(c: ParaCompartir, turnos: Turn[], forma: Forma, conNombre: boolean) {
  const r = await api<{ id: string; llave: string }>('compartirEstudio', {
    tipo: c.tipo,
    titulo: c.titulo,
    pasaje: c.pasaje,
    version: c.version,
    forma,
    conNombre,
    turnos: turnos.map(({ role, text, sources, firma }) => ({ role, text, ...(sources?.length && { sources }), ...(firma && { firma }) })),
  });
  await recordarEnlace(r.id, r.llave, c.titulo);
  return { id: r.id, enlace: enlaceEstudio(r.id) };
}

export async function leerEstudioCompartido(id: string): Promise<EstudioCompartido> {
  const r = await api<{ estudio: EstudioCompartido }>('estudioCompartido', { id });
  return r.estudio;
}

// ─── Los enlaces que compartí (en este dispositivo, con su llave para quitarlos) ────────────────────────────────────

const ENLACES = 'estudios-compartidos';
type MiEnlace = { llave: string; titulo: string; creado: number };

async function misEnlaces(): Promise<Record<string, MiEnlace>> {
  try {
    return JSON.parse((await AsyncStorage.getItem(ENLACES)) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

async function recordarEnlace(id: string, llave: string, titulo: string) {
  const todos = await misEnlaces();
  todos[id] = { llave, titulo, creado: todos[id]?.creado ?? Date.now() };
  await AsyncStorage.setItem(ENLACES, JSON.stringify(todos)).catch(() => {});
}

/** Si este dispositivo compartió ese enlace (y puede quitarlo). */
export async function esMio(id: string) {
  return !!(await misEnlaces())[id];
}

/** Quita el enlace: quien lo abra verá que ya no está compartido. */
export async function dejarDeCompartir(id: string) {
  const todos = await misEnlaces();
  const mio = todos[id];
  if (!mio) throw new Error('Este enlace no lo compartiste desde este dispositivo.');
  await api('dejarDeCompartir', { id, llave: mio.llave });
  delete todos[id];
  await AsyncStorage.setItem(ENLACES, JSON.stringify(todos)).catch(() => {});
}

// ─── Mis estudios guardados (en el dispositivo y, con cuenta, en ella) ──────────────────────────────────────────────

export type Guardado = {
  tipo: TipoCompartido;
  titulo: string;
  forma: Forma;
  pasaje?: PasajeCompartido | null;
  version?: string | null;
  turnos: TurnoCompartido[];
  /** El enlace compartido del que viene (o que se creó desde aquí), si hay uno. */
  enlace?: string;
  autor?: string | null;
  guardado: number;
};

const KEY = 'estudios-guardados';
const LIMITE = 200;
let state: Record<string, Guardado> = {};
let loaded: Promise<void> | null = null;
const oyentes = new Set<() => void>();

function load() {
  loaded ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      const p = raw ? JSON.parse(raw) : null;
      if (p && typeof p === 'object') state = p;
    })
    .catch(() => {})
    .then(() => oyentes.forEach((l) => l()));
  return loaded;
}

function write(next: Record<string, Guardado>) {
  state = next;
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  oyentes.forEach((l) => l());
}

/** La clave de un guardado: el id del enlace, o una propia si no se compartió. */
const nuevaClave = () => `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Guarda en «Mis estudios guardados». Devuelve su clave. */
export async function guardarEstudio(g: Omit<Guardado, 'guardado'>, clave?: string): Promise<string> {
  await load();
  const k = clave ?? nuevaClave();
  const next = { ...state, [k]: { ...g, guardado: Date.now() } };
  const claves = Object.keys(next);
  if (claves.length > LIMITE) {
    claves
      .sort((a, b) => next[a].guardado - next[b].guardado)
      .slice(0, claves.length - LIMITE)
      .forEach((x) => delete next[x]);
  }
  write(next);
  cambio();
  return k;
}

/**
 * Lo que una pantalla tiene, como se guarda: las respuestas enteras, con su firma (así se puede compartir después
 * desde «Mis estudios guardados»), sin las que quedaron a medias. «En corto» se aplica al mostrarlo.
 */
export function comoGuardado(c: ParaCompartir, turnos: Turn[], forma: Forma): Omit<Guardado, 'guardado'> {
  const limpias = turnos
    .filter((t) => t.text.trim() && !t.cortada)
    .map(({ role, text, sources, firma }) => ({ role, text, ...(sources?.length && { sources }), ...(firma && { firma }) }));
  return { tipo: c.tipo, titulo: c.titulo, forma, pasaje: c.pasaje ?? null, version: c.version ?? null, turnos: limpias };
}

/** Las vueltas como se leen: en corto si se guardó así, sin «Sigue:» y con solo las fuentes citadas. */
export const paraLeer = (g: Pick<Guardado, 'turnos' | 'forma'>) => publicar(g.turnos, g.forma);

export async function borrarGuardado(clave: string) {
  await load();
  const next = { ...state };
  delete next[clave];
  write(next);
  cambio();
}

export function useGuardados(): [string, Guardado][] {
  const [, setN] = useState(0);
  useEffect(() => {
    const l = () => setN((n) => n + 1);
    oyentes.add(l);
    load();
    return () => {
      oyentes.delete(l);
    };
  }, []);
  return Object.entries(state).sort((a, b) => b[1].guardado - a[1].guardado);
}

export async function guardadoPorClave(clave: string): Promise<Guardado | null> {
  await load();
  return state[clave] ?? null;
}

registrar<Record<string, Guardado>>({
  nombre: 'guardados',
  leer: () => load().then(() => state),
  escribir: write,
  partir: (s) => s,
  unir: (entradas) => entradas as Record<string, Guardado>,
  hora: (v) => (v as Guardado).guardado,
});
