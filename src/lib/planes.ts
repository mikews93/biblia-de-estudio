import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { lanzarConfeti } from './confeti';
import { tocar } from './toques';
import { Book, getWords } from './data';
import { getEstudioReel, planEstudioId } from './estudiosReel';
import { PLANS, PlanDef } from './planesCatalogo';
import { lecturasPorDia } from './planUsuario';
import { defPropio } from './planesPropios';
import { cambio, Entradas, registrar } from './sincronia';
import { addDays, dateKey, diasDeReto, nextSeason, parseDate, seasonDates, todayKey } from './temporadas';

// Planes de lectura personales, guardados en el dispositivo (y en la cuenta, si hay una). El avance se cuenta por capítulos leídos,
// no por fechas: si un día no se puede, el plan espera. Los de temporada tienen una fecha sugerida por día.

export { PLANS } from './planesCatalogo';
export type { PlanDef } from './planesCatalogo';

/** Lectura pausada, con tiempo para pensar: unas 150 palabras por minuto. */
const WORDS_PER_MINUTE = 150;
const DEFAULT_WORDS = 600;
export const MINUTE_OPTIONS = [5, 10, 15, 20, 30];
export const DAYS_OPTIONS = [3, 4, 5, 6, 7];

export type Reading = [book: string, chapter: number];

export type MyPlan = {
  /** El id del plan; en los de temporada lleva el año («adviento-2026»). */
  id: string;
  def: string;
  title: string;
  readings: Reading[];
  /** Minutos al día (solo en los planes a tu ritmo). */
  minutes: number;
  /** Días por semana que la persona quiere leer. */
  daysPerWeek: number;
  started: string;
  /** Índice de la lectura → fecha en que se leyó. */
  done: Record<number, string>;
  finished?: string;
  /** Solo en los retos de temporada: índice de la lectura → lo que la persona respondió a la pregunta del día. */
  reflections?: Record<number, string>;
  /** Cuándo dijo que leería (decir cuándo ayuda a hacerlo; hilo de la psicología de los retos). */
  momento?: MomentoLectura;
  /**
   * Solo en los retos de temporada: el día desde el que la persona decidió seguir («Seguir desde hoy»). Lo de antes
   * queda para leer cuando quiera, pero ya no cuenta como atrasado ni hace falta para terminar el reto.
   */
  desde?: number;
};

export type MomentoLectura = 'manana' | 'mediodia' | 'noche';
/** `minuto`: la hora del aviso si la persona quiere que se lo recuerden a ese momento (minutos del día). */
export const MOMENTOS_LECTURA: { id: MomentoLectura; label: string; frase: string; minuto: number }[] = [
  { id: 'manana', label: 'Al despertar', frase: 'al despertar', minuto: 7 * 60 },
  { id: 'mediodia', label: 'A mediodía', frase: 'a mediodía', minuto: 12 * 60 + 30 },
  { id: 'noche', label: 'Antes de dormir', frase: 'antes de dormir', minuto: 21 * 60 },
];

/**
 * Los capítulos terminados hoy (en este teléfono). Al empezar un plan, los que ya leyó hoy cuentan: quien empieza con
 * el día 1 hecho sigue más que quien empieza de cero (el impulso de arranque), y aquí es verdad, no un regalo.
 */
const HOY_KEY = 'planes.leidosHoy';
let leidosHoy: { fecha: string; caps: string[] } = { fecha: '', caps: [] };
const hoyListo = AsyncStorage.getItem(HOY_KEY)
  .then((raw) => {
    if (raw) leidosHoy = JSON.parse(raw);
  })
  .catch(() => {});
async function anotarHoy(book: string, chapter: number) {
  await hoyListo;
  const fecha = todayKey();
  const caps = leidosHoy.fecha === fecha ? leidosHoy.caps : [];
  const k = `${book}.${chapter}`;
  if (caps.includes(k)) return;
  leidosHoy = { fecha, caps: [...caps, k].slice(-40) };
  AsyncStorage.setItem(HOY_KEY, JSON.stringify(leidosHoy)).catch(() => {});
}

/** Índices de las lecturas del primer día del plan que ya se leyeron hoy. */
export function yaLeidasHoy(readings: Reading[], primerDia: number[], hoy: { fecha: string; caps: string[] }, fecha: string) {
  if (hoy.fecha !== fecha) return [];
  return primerDia.filter((i) => readings[i] && hoy.caps.includes(`${readings[i][0]}.${readings[i][1]}`));
}

export type PlanDay = { readings: number[]; title?: string; date?: string };

const KEY = 'planes';

let state: { plans: MyPlan[] } = { plans: [] };
let loaded: Promise<void> | null = null;
const listeners = new Set<() => void>();

function load() {
  loaded ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      if (raw) state = { ...state, ...JSON.parse(raw) };
    })
    .catch(() => {})
    .then(() => listeners.forEach((l) => l()));
  return loaded;
}

function write(plans: MyPlan[]) {
  state = { plans };
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  listeners.forEach((l) => l());
}

function save(plans: MyPlan[]) {
  write(plans);
  cambio();
}

// En la cuenta cada plan es una entrada, y cada lectura hecha y cada respuesta de un reto, otra
// («adviento-2026/d/3», «adviento-2026/r/3»): lo leído en dos dispositivos se suma en vez de pisarse.
registrar<MyPlan[]>({
  nombre: 'planes',
  leer: () => load().then(() => state.plans),
  escribir: write,
  partir: (plans) => {
    const out: Entradas = {};
    for (const { done, reflections, finished: _, ...base } of plans) {
      out[base.id] = base;
      for (const [i, date] of Object.entries(done)) out[`${base.id}/d/${i}`] = date;
      for (const [i, text] of Object.entries(reflections ?? {})) out[`${base.id}/r/${i}`] = text;
    }
    return out;
  },
  unir: (entradas, antes) => {
    const plans = new Map<string, MyPlan>();
    for (const [k, v] of Object.entries(entradas)) if (!k.includes('/')) plans.set(k, { ...(v as MyPlan), done: {} });
    for (const [k, v] of Object.entries(entradas)) {
      const [id, kind, i] = k.split('/');
      const plan = plans.get(id);
      if (!plan || !i) continue;
      if (kind === 'd') plan.done[Number(i)] = v as string;
      if (kind === 'r') (plan.reflections ??= {})[Number(i)] = v as string;
    }
    for (const plan of plans.values()) if (terminado(plan)) plan.finished = Object.values(plan.done).sort().at(-1);
    // Se conserva el orden que tenía el dispositivo; los planes que llegan de otro van primero.
    const order = antes.map((p) => p.id);
    return [...plans.values()].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  },
  hora: (v) => (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) ? Date.parse(v) : undefined),
});

// ——— Fechas: viven en temporadas.ts para que el servidor también las use ———

export { dateKey, nextSeason, parseDate, todayKey } from './temporadas';

// ——— Catálogo ———

/** Un plan del catálogo, o un plan propio con un libro («libro-rom»). */
export function planDef(id: string, books: Book[]): PlanDef | undefined {
  if (id.startsWith('libro-')) {
    const book = books.find((b) => b.id === id.slice(6));
    if (!book) return undefined;
    return { id, title: book.name, description: `Tu plan para leer ${book.name} completo.`, icon: '☰', icono: 'libro', spec: [[book.id]] };
  }
  if (id.startsWith('estudio-')) return planDeEstudio(id.slice(8));
  // Los que escribe la gente (src/lib/planUsuario.ts), desde la copia del dispositivo
  if (id.startsWith('c-')) return defPropio(id);
  return PLANS.find((p) => p.id === id);
}

/**
 * El plan corto de un estudio de reel (src/lib/estudiosReel.ts): no sale en la lista de planes, se abre por enlace
 * (el que llega por mensaje al comentar la palabra clave) o desde la página del estudio. Se lee como uno de un tema.
 */
function planDeEstudio(slug: string): PlanDef | undefined {
  const estudio = getEstudioReel(slug);
  if (!estudio?.plan) return undefined;
  const { dias, descripcion } = estudio.plan;
  const conSermon = dias.some((d) => d.sermon);
  return {
    id: planEstudioId(slug),
    title: estudio.titulo,
    description: descripcion,
    icon: '✦',
    icono: 'libro',
    tema: 'estudio',
    spec: dias.map((d) => {
      const [libro, cap] = d.cap.split('.');
      return [libro, Number(cap)];
    }),
    days: dias.map((d) => d.titulo),
    questions: dias.map((d) => d.pregunta),
    sermones: conSermon ? dias.map((d) => d.sermon ?? '') : undefined,
  };
}

export function expand(def: PlanDef, books: Book[]): Reading[] {
  return def.spec.flatMap(([book, chapter]) => {
    if (chapter) return [[book, chapter] as Reading];
    const n = books.find((b) => b.id === book)?.chapters ?? 0;
    return Array.from({ length: n }, (_, i) => [book, i + 1] as Reading);
  });
}

// ——— Tiempo ———

export type Words = Record<string, number[]>;

let words: Words | null = null;

export function useWords(): Words | null {
  const [w, setW] = useState(words);
  useEffect(() => {
    if (!words)
      getWords()
        .then((x) => setW((words = x)))
        .catch(() => setW((words = {})));
  }, []);
  return w;
}

export const minutesOf = ([book, chapter]: Reading, w: Words | null) =>
  (w?.[book]?.[chapter - 1] ?? DEFAULT_WORDS) / WORDS_PER_MINUTE;

/** Reparte los capítulos en días de unos `minutes` minutos, sin partir capítulos. */
export function splitByTime(readings: Reading[], minutes: number, w: Words | null): number[][] {
  const days: number[][] = [];
  let cur: number[] = [];
  let total = 0;
  readings.forEach((r, i) => {
    const m = minutesOf(r, w);
    // Se admite pasarse un poco antes que dejar un día casi vacío
    if (cur.length && total + m > minutes * 1.2) {
      days.push(cur);
      cur = [];
      total = 0;
    }
    cur.push(i);
    total += m;
  });
  if (cur.length) days.push(cur);
  return days;
}

/** Los días del plan: por tiempo en los de a tu ritmo; uno por fecha en los de temporada; uno por día en los de un tema y en «Con los predicadores». */
export function planDays(plan: MyPlan, def: PlanDef | undefined, w: Words | null): PlanDay[] {
  if (def?.season) {
    const dias = diasDeReto(def);
    const dates = seasonDates(def.season, Number(plan.id.split('-').pop()), dias.length);
    return dias.map((readings, i) => ({ readings, title: def.days?.[i], date: dates[i] }));
  }
  // Los que escribe la gente: cada día con sus capítulos (uno o varios), su título y su reflexión
  if (def?.porDia) {
    return lecturasPorDia(
      plan.readings.map((_, i) => i),
      def.porDia,
    ).map((readings, d) => ({ readings, title: def.days?.[d] }));
  }
  // Los planes para un momento de la vida van un capítulo por día, con su título
  if (def?.tema || def?.sermones) return plan.readings.map((_, i) => ({ readings: [i], title: def.days?.[i] }));
  return splitByTime(plan.readings, plan.minutes, w).map((readings) => ({ readings }));
}

export function dayMinutes(plan: MyPlan, day: PlanDay, w: Words | null) {
  return Math.max(1, Math.round(day.readings.reduce((s, i) => s + minutesOf(plan.readings[i], w), 0)));
}

/** Dónde va la persona: el primer día con algo sin leer y, en temporada, el día que toca por fecha. */
export function planStatus(plan: MyPlan, days: PlanDay[], today = todayKey()) {
  const isDone = (d: PlanDay) => d.readings.every((i) => plan.done[i]);
  const desde = days[0]?.date ? (plan.desde ?? 0) : 0;
  const next = days.findIndex((d, i) => i >= desde && !isDone(d));
  const doneDays = days.filter(isDone).length;
  let scheduled: number | null = null;
  if (days[0]?.date) {
    const idx = days.findLastIndex((d) => d.date! <= today);
    scheduled = idx;
  }
  /** Lecturas de temporada cuya fecha ya pasó y siguen sin leer. */
  const behind = scheduled === null ? 0 : days.slice(desde, scheduled + 1).filter((d) => !isDone(d)).length;
  const remaining = days.length - doneDays;
  const weeks = remaining / Math.max(1, plan.daysPerWeek);
  const estimatedEnd = dateKey(addDays(parseDate(today), Math.ceil(weeks * 7) - 1));
  return { next: next === -1 ? null : next, doneDays, scheduled, behind, remaining, estimatedEnd };
}

/**
 * Lo que toca hoy en un plan, para Hoy y el aviso: en los retos de temporada, el día de hoy (o el último que ya pasó) si
 * no se ha leído, para que quien se atrasó no vuelva al día 1 sino a lo que lee todo el mundo hoy; en los demás, el
 * primer día sin leer. `hechoHoy`: ya leyó algo del plan hoy. `atrasados`: días de temporada que pasaron sin leer.
 */
export function lecturaDeHoy(plan: MyPlan, days: PlanDay[], today = todayKey()) {
  const status = planStatus(plan, days, today);
  const isDone = (d: PlanDay) => d.readings.every((i) => plan.done[i]);
  const hechoHoy = Object.values(plan.done).includes(today);
  let dia = status.next;
  if (status.scheduled !== null && status.scheduled >= 0 && !isDone(days[status.scheduled]) && status.scheduled >= (plan.desde ?? 0)) dia = status.scheduled;
  const pendiente = dia !== null ? days[dia].readings.find((i) => !plan.done[i]) : undefined;
  // Los atrasados son los de antes del día que toca (el de hoy ya no es atraso).
  const atrasados = Math.max(0, status.behind - (dia !== null && dia === status.scheduled ? 1 : 0));
  const ultima = Object.values(plan.done).sort().at(-1);
  return { dia, pendiente, hechoHoy, atrasados, ultima, status };
}

/** ¿Terminó el plan? Todo leído, o (en un reto donde decidió seguir desde un día) todo lo de ese día en adelante. */
export function terminado(plan: Pick<MyPlan, 'readings' | 'done' | 'desde'>) {
  const desde = plan.desde ?? 0;
  return plan.readings.length > 0 && plan.readings.every((_, i) => i < desde || plan.done[i]);
}

// ——— Guardado ———

export async function startPlan(def: PlanDef, books: Book[], opts: { minutes: number; daysPerWeek: number }) {
  await load();
  const season = def.season ? nextSeason(def) : null;
  const id = season ? `${def.id}-${season.year}` : def.id;
  const plan: MyPlan = {
    id,
    def: def.id,
    title: def.title,
    readings: expand(def, books),
    minutes: opts.minutes,
    daysPerWeek: def.season || def.tema || def.sermones ? 7 : opts.daysPerWeek,
    started: season?.start ?? todayKey(),
    done: {},
  };
  // Lo que ya leyó hoy del primer día cuenta (solo en los planes que empiezan hoy).
  if (plan.started <= todayKey()) {
    await hoyListo;
    const primerDia = planDays(plan, def, null)[0]?.readings ?? [];
    for (const i of yaLeidasHoy(plan.readings, primerDia, leidosHoy, todayKey())) plan.done[i] = todayKey();
  }
  save([plan, ...state.plans.filter((p) => p.id !== id)]);
  return plan;
}

/** Cuándo leerá; null lo quita. */
export async function fijarMomentoPlan(id: string, momento: MomentoLectura | null) {
  await load();
  save(
    state.plans.map((p) => {
      if (p.id !== id) return p;
      const { momento: _, ...rest } = p;
      return momento ? { ...rest, momento } : rest;
    }),
  );
}

/** «Seguir desde hoy»: lo atrasado de un reto queda para cuando quiera, sin contar como pendiente. */
export async function seguirDesde(id: string, dia: number) {
  await load();
  save(state.plans.map((p) => (p.id === id ? { ...p, desde: dia } : p)));
}

export async function updatePlan(id: string, patch: Partial<Pick<MyPlan, 'minutes' | 'daysPerWeek'>>) {
  await load();
  save(state.plans.map((p) => (p.id === id ? { ...p, ...patch } : p)));
}

/** Guarda (o borra, si queda vacía) la respuesta a la pregunta de un día del reto. */
export async function saveReflection(id: string, index: number, value: string) {
  await load();
  save(
    state.plans.map((p) => {
      if (p.id !== id) return p;
      const reflections = { ...p.reflections };
      if (value.trim()) reflections[index] = value.trim();
      else delete reflections[index];
      return { ...p, reflections };
    }),
  );
}

export async function removePlan(id: string) {
  await load();
  save(state.plans.filter((p) => p.id !== id));
}

/** Al terminar un capítulo: cuenta para la primera lectura pendiente que coincida en cada plan ya empezado. */
export async function markPlanReading(book: string, chapter: number) {
  await load();
  await anotarHoy(book, chapter);
  const today = todayKey();
  let changed = false;
  const plans = state.plans.map((p) => {
    if (p.finished || p.started > today) return p;
    const i = p.readings.findIndex(([b, c], idx) => b === book && c === chapter && !p.done[idx]);
    if (i === -1) return p;
    changed = true;
    // Medir si se siguen los planes (sin saber quién): un día del plan leído, y si volvió tras 3 días o más.
    const antes = Object.values(p.done).sort().at(-1);
    tocar('plan', 'leyo-dia');
    if (antes && parseDate(today).getTime() - parseDate(antes).getTime() >= 3 * 86_400_000) tocar('plan', 'retomo');
    const done = { ...p.done, [i]: today };
    const finished = terminado({ ...p, done }) ? today : undefined;
    return { ...p, done, finished };
  });
  if (!changed) return;
  // Terminar un plan o un reto de temporada: fuegos artificiales
  const acabo = plans.some((p, i) => p.finished && !state.plans[i].finished);
  save(plans);
  if (acabo) lanzarConfeti('fuegos');
}

/** Planes activos que tienen este capítulo pendiente. */
export const plansWaitingFor = (plans: MyPlan[], book: string, chapter: number) =>
  plans.filter((p) => !p.finished && p.started <= todayKey() && p.readings.some(([b, c], i) => b === book && c === chapter && !p.done[i]));

export function usePlans() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    listeners.add(l);
    load();
    return () => {
      listeners.delete(l);
    };
  }, []);
  return state.plans;
}
