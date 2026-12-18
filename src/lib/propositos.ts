import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { nuevaOracion, responder } from './oraciones';
import { type Area, type Encomienda, type Estado, type Proposito, MAX_TEXTO } from './propositosDatos';
import { cambio, registrar } from './sincronia';

export * from './propositosDatos';

// Lo que la persona encomienda para el año (src/lib/propositosDatos.ts). Privado: en el dispositivo y, si hay cuenta,
// en ella (almacén «propositos» de api/sincronizar.ts).

type Estado_ = { propositos: Proposito[]; encomiendas: Encomienda[] };

const KEY = 'propositos';
let state: Estado_ = { propositos: [], encomiendas: [] };
let loaded: Promise<void> | null = null;
const listeners = new Set<() => void>();

function load() {
  loaded ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      if (raw) state = { propositos: [], encomiendas: [], ...JSON.parse(raw) };
    })
    .catch(() => {})
    .then(() => listeners.forEach((l) => l()));
  return loaded;
}

function write(next: Estado_) {
  state = next;
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  listeners.forEach((l) => l());
}

function save(next: Estado_) {
  write(next);
  cambio();
}

registrar<Estado_>({
  nombre: 'propositos',
  leer: () => load().then(() => state),
  escribir: write,
  partir: (s) => ({
    ...Object.fromEntries(s.propositos.map((p) => [`p:${p.id}`, p])),
    ...Object.fromEntries(s.encomiendas.map((e) => [`a:${e.ano}`, e])),
  }),
  unir: (entradas) => {
    const propositos: Proposito[] = [];
    const encomiendas: Encomienda[] = [];
    for (const [k, v] of Object.entries(entradas)) {
      if (k.startsWith('p:')) propositos.push(v as Proposito);
      else if (k.startsWith('a:')) encomiendas.push(v as Encomienda);
    }
    return { propositos: propositos.sort((a, b) => a.created - b.created), encomiendas };
  },
  hora: (v) => (v as Proposito).created ?? (v as Encomienda).entregado,
});

const nuevoId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Añade un propósito. Los de «Por otros» también quedan en el diario de oración, para orar por ellos todo el año. */
export async function agregar(ano: number, area: Area, texto: string) {
  await load();
  const limpio = texto.trim().slice(0, MAX_TEXTO);
  if (!limpio) return;
  const p: Proposito = { id: nuevoId(), ano, area, texto: limpio, created: Date.now(), estados: [] };
  if (area === 'otros') p.oracion = await nuevaOracion(limpio, `Por quien oro en ${ano}`);
  save({ ...state, propositos: [...state.propositos, p] });
}

export async function editar(id: string, texto: string) {
  await load();
  const limpio = texto.trim().slice(0, MAX_TEXTO);
  if (!limpio) return;
  save({ ...state, propositos: state.propositos.map((p) => (p.id === id ? { ...p, texto: limpio } : p)) });
}

export async function quitar(id: string) {
  await load();
  save({ ...state, propositos: state.propositos.filter((p) => p.id !== id) });
}

/** Cómo va: una marca por mes (la de este mes se reemplaza). «Dios respondió» marca también la oración del diario. */
export async function marcar(id: string, estado: Estado) {
  await load();
  const ahora = Date.now();
  const d = new Date(ahora);
  const mismoMes = (t: number) => new Date(t).getFullYear() === d.getFullYear() && new Date(t).getMonth() === d.getMonth();
  const p = state.propositos.find((x) => x.id === id);
  if (!p) return;
  if (estado === 'respondio' && p.oracion) await responder(p.oracion, '');
  save({
    ...state,
    propositos: state.propositos.map((x) =>
      x.id === id ? { ...x, estados: [...x.estados.filter((e) => !mismoMes(e.fecha)), { fecha: ahora, estado }] } : x,
    ),
  });
}

function conEncomienda(ano: number, cambio_: (e: Encomienda) => Encomienda) {
  const antes = state.encomiendas.find((e) => e.ano === ano) ?? { ano };
  return { ...state, encomiendas: [...state.encomiendas.filter((e) => e.ano !== ano), cambio_(antes)] };
}

export async function guardarGracias(ano: number, gracias: string) {
  await load();
  save(conEncomienda(ano, (e) => ({ ...e, gracias: gracias.slice(0, 600) })));
}

/** «Amén»: el año queda entregado en oración. */
export async function entregar(ano: number) {
  await load();
  save(conEncomienda(ano, (e) => ({ ...e, entregado: Date.now() })));
}

/** Volver a abrir el año para cambiar lo que escribió. */
export async function reabrir(ano: number) {
  await load();
  save(conEncomienda(ano, ({ entregado: _, ...e }) => e));
}

export function usePropositos(): Estado_ {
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
