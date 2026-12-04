// La racha devocional: cuántos días seguidos lleva la persona haciendo su devocional. Sin dependencias: la usan la
// app (src/lib/racha.ts, Mi diario, Hoy) y el servidor (api/notificaciones.ts, que avisa antes de perderla).
//
// La racha perdona: hay un día libre por semana. Si un día no se pudo, la racha sigue, siempre que no se haya usado
// otro día libre en los seis días anteriores. Dos días seguidos sin devocional la reinician. Los días libres no
// suman a la cuenta: solo se cuentan los días con devocional.

import type { Aviso } from './avisosTexto';

export type Racha = {
  /** Días con devocional en la racha que sigue viva (0 si no hay). */
  actual: number;
  /** La racha más larga de todas. */
  mejor: number;
  hoyHecho: boolean;
  /**
   * Último día («AAAA-MM-DD») en que un devocional mantiene viva la racha: hoy si hoy es el último, mañana si hoy
   * puede ser el día libre… null sin racha.
   */
  vence: string | null;
  /** Días libres que la racha usó (ya pasados). */
  descansos: string[];
  /** Hoy (si aún no hay devocional) o mañana (si ya lo hay) puede ser día libre sin perder la racha. */
  descansoDisponible: boolean;
  /**
   * sin: no hay racha · hecha: hoy ya hubo devocional · libre: hoy aún no, pero hoy puede ser el día libre ·
   * riesgo: hoy es el último día para no perderla · pausa: la persona pausó sus rachas y hoy no cuenta.
   */
  estado: 'sin' | 'hecha' | 'libre' | 'riesgo' | 'pausa';
};

/** Días entre dos usos del día libre: uno por semana. */
export const SEMANA = 7;

/** Las metas de la racha, con su sello (src/lib/racha.ts). */
export const HITOS = [3, 7, 21, 40, 100, 365, 2555] as const;

const DIA = 86_400_000;
const num = (fecha: string) => {
  const [y, m, d] = fecha.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DIA);
};
const fechaDe = (n: number) => new Date(n * DIA).toISOString().slice(0, 10);

/** Fecha local («AAAA-MM-DD») de un momento. */
export function fechaLocal(t: number | Date = Date.now()) {
  const d = typeof t === 'number' ? new Date(t) : t;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function sumarDias(fecha: string, n: number) {
  return fechaDe(num(fecha) + n);
}

/**
 * La racha a partir de los días con devocional (fechas locales «AAAA-MM-DD», en cualquier orden y con repetidos).
 *
 * `pausas`: días en que la persona pausó sus rachas (un viaje, una enfermedad). Un día en pausa no suma ni rompe:
 * es como si no existiera en el calendario. Si ese día igual hizo el devocional, cuenta como un día normal.
 */
export function calcularRacha(dias: Iterable<string>, hoy: string, pausas: Iterable<string> = []): Racha {
  const h = num(hoy);
  const hechos = new Set<number>();
  for (const d of dias) if (/^\d{4}-\d{2}-\d{2}$/.test(d) && num(d) <= h) hechos.add(num(d));
  const vacia: Racha = { actual: 0, mejor: 0, hoyHecho: false, vence: null, descansos: [], descansoDisponible: false, estado: 'sin' };
  if (!hechos.size) return vacia;

  const pausados = new Set<number>();
  for (const d of pausas) if (/^\d{4}-\d{2}-\d{2}$/.test(d) && !hechos.has(num(d))) pausados.add(num(d));
  if (!pausados.size) return calcular(hechos, h, false, (c) => c);

  // Con pausas, la cuenta se hace en un calendario «comprimido» sin los días en pausa, y luego se vuelve al real.
  const desde = Math.min(...hechos, ...pausados);
  const hasta = Math.max(h, ...pausados) + 3;
  const aComprimido = new Map<number, number>();
  const aReal = new Map<number, number>();
  let c = desde;
  for (let d = desde; d <= hasta; d++) {
    if (pausados.has(d)) continue;
    aComprimido.set(d, c);
    aReal.set(c, d);
    c++;
  }
  const hoyEnPausa = pausados.has(h);
  // Hoy en pausa: el «hoy» de la cuenta es el primer día después de la pausa (aún sin hacer).
  let hc = h;
  while (pausados.has(hc)) hc++;
  const comprimidos = new Set([...hechos].map((d) => aComprimido.get(d)!));
  return calcular(comprimidos, aComprimido.get(hc)!, hoyEnPausa, (x) => aReal.get(x) ?? x);
}

function calcular(hechos: Set<number>, h: number, enPausa: boolean, real: (c: number) => number): Racha {
  const vacia: Racha = { actual: 0, mejor: 0, hoyHecho: false, vence: null, descansos: [], descansoDisponible: false, estado: 'sin' };
  let actual = 0;
  let mejor = 0;
  let ultimoLibre = -Infinity;
  let descansos: number[] = [];
  // Del primer devocional hasta ayer: hoy aún puede llegar.
  for (let d = Math.min(...hechos); d < h; d++) {
    if (hechos.has(d)) {
      actual++;
      mejor = Math.max(mejor, actual);
    } else if (actual > 0 && d - ultimoLibre >= SEMANA) {
      ultimoLibre = d;
      descansos.push(d);
    } else {
      actual = 0;
      ultimoLibre = -Infinity;
      descansos = [];
    }
  }
  const hoyHecho = !enPausa && hechos.has(h);
  if (hoyHecho) {
    actual++;
    mejor = Math.max(mejor, actual);
  }
  if (!actual) return { ...vacia, mejor };

  // Si hoy ya hubo devocional, mañana puede ser el día libre; si no, hoy.
  const libre = hoyHecho ? h + 1 : h;
  const descansoDisponible = libre - ultimoLibre >= SEMANA;
  const vence = hoyHecho ? (descansoDisponible ? h + 2 : h + 1) : descansoDisponible ? h + 1 : h;
  return {
    actual,
    mejor,
    hoyHecho,
    vence: fechaDe(real(vence)),
    descansos: descansos.map((d) => fechaDe(real(d))),
    descansoDisponible,
    estado: enPausa ? 'pausa' : hoyHecho ? 'hecha' : descansoDisponible ? 'libre' : 'riesgo',
  };
}

/** La siguiente meta de la racha (null pasados los 365 días). */
export const siguienteHito = (dias: number) => HITOS.find((h) => h > dias) ?? null;

export const diasLabel = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;

// ——— Los avisos para no perderla ———
//
// Hay tres rachas, una dentro de otra: la devocional (terminar el devocional), la de lectura (leer al menos un
// capítulo, o el devocional) y la de entrar a Zarza (abrir la app, o cualquiera de las anteriores). Hacer el
// devocional cuida las tres. El día en que alguna está por perderse llegan, como mucho, dos avisos: uno a la hora
// en que la persona suele abrir la Biblia y otro, el último, antes de dormir. Si ya la cuidó, no llega nada.

export type TipoRacha = 'devocional' | 'lectura' | 'visita';
/** De la más importante a la más sencilla: el aviso habla de la primera que esté en riesgo. */
export const TIPOS_RACHA: TipoRacha[] = ['devocional', 'lectura', 'visita'];

export const NOMBRE_RACHA: Record<TipoRacha, string> = {
  devocional: 'Racha devocional',
  lectura: 'Racha de lectura',
  visita: 'Días en Zarza',
};

/** Hora local (minutos) del aviso cuando aún no se sabe a qué hora suele leer la persona. */
export const HORA_RACHA = 20 * 60;
/** El último aviso, antes de dormir: por defecto a las 10 de la noche. */
export const HORA_FINAL = 22 * 60;
/** Hasta qué hora se puede poner el último aviso (después ya no da tiempo). */
export const FINAL_MAXIMO = 23 * 60 + 30;
export const FINAL_MINIMO = 19 * 60;
/** Desde cuántos días se avisa: una racha de un día aún no es algo que perder. */
export const RACHA_MINIMA = 2;
/** Cuánto después de su hora de siempre llega el primer aviso (si a esa hora aún no abrió la Biblia). */
export const MARGEN_HABITUAL = 45;

/** Lo que el dispositivo cuenta al servidor sobre una racha. */
export type EstadoRacha = { dias: number; vence: string; tipo?: TipoRacha };

export function rachaParaAvisos(r: Racha, tipo: TipoRacha = 'devocional'): EstadoRacha | undefined {
  return r.estado !== 'pausa' && r.actual >= RACHA_MINIMA && r.vence ? { dias: r.actual, vence: r.vence, tipo } : undefined;
}

/** Las rachas que llegan del dispositivo (las apps viejas mandan solo la devocional, en `racha`). */
export function rachasDe(estado: { racha?: EstadoRacha; rachas?: EstadoRacha[] } | null | undefined): EstadoRacha[] {
  if (estado?.rachas?.length) return estado.rachas;
  return estado?.racha ? [{ ...estado.racha, tipo: 'devocional' }] : [];
}

/** Las rachas que hoy viven su último día, de la más importante a la más sencilla. */
export function enRiesgo(rachas: EstadoRacha[], fecha: string) {
  const orden = (t?: TipoRacha) => TIPOS_RACHA.indexOf(t ?? 'devocional');
  return rachas.filter((r) => r.dias >= RACHA_MINIMA && r.vence === fecha).sort((a, b) => orden(a.tipo) - orden(b.tipo));
}

const redondear = (m: number, paso = 15) => Math.round(m / paso) * paso;

/**
 * A qué hora suele abrir la Biblia la persona: la mediana de la primera actividad de cada día en las últimas cuatro
 * semanas (momentos en ms, hora local del dispositivo). Hacen falta al menos tres días; si no, null.
 */
export function horaHabitual(momentos: number[], ahora = Date.now()): number | null {
  const desde = ahora - 28 * 86_400_000;
  const primera = new Map<string, number>();
  for (const t of momentos) {
    if (t < desde || t > ahora) continue;
    const d = new Date(t);
    const f = fechaLocal(d);
    const m = d.getHours() * 60 + d.getMinutes();
    if (!primera.has(f) || m < primera.get(f)!) primera.set(f, m);
  }
  if (primera.size < 3) return null;
  const orden = [...primera.values()].sort((a, b) => a - b);
  const mitad = Math.floor(orden.length / 2);
  const mediana = orden.length % 2 ? orden[mitad] : (orden[mitad - 1] + orden[mitad]) / 2;
  return redondear(mediana) % 1440;
}

/** Cuándo llega el primer aviso: un rato después de su hora de siempre, entre las 7 de la mañana y antes del último. */
export function horaDelAviso(habitual: number | null | undefined, final: number | null | undefined) {
  const tope = Math.min(21 * 60, final != null ? final - 60 : 21 * 60);
  const base = habitual == null ? HORA_RACHA : redondear(habitual + MARGEN_HABITUAL);
  return Math.max(7 * 60, Math.min(tope, base));
}

export type MomentoRacha = 'habitual' | 'final';

/** Lo que la ronda necesita saber de una suscripción para los avisos de la racha. */
export type PrefsRacha = {
  /** Aviso a la hora de siempre (la manda el dispositivo en `habitual`; sin ella, a las 8 de la noche). */
  habitual: boolean;
  /** Minuto del último aviso, o null si está apagado. */
  final: number | null;
};

/**
 * ¿Toca ahora un aviso de la racha? Solo el último día de alguna, y cada momento una vez al día: el de su hora
 * (hasta 3 horas tarde, y nunca a la vez que el último) y el último (hasta medianoche).
 */
export function rachaDue(
  rachas: EstadoRacha[],
  local: { fecha: string; minutos: number },
  enviado: { habitual: string | null; final: string | null },
  prefs: PrefsRacha & { hora?: number | null },
): MomentoRacha | null {
  if (!enRiesgo(rachas, local.fecha).length) return null;
  const m = local.minutos;
  if (prefs.final != null && enviado.final !== local.fecha && m >= prefs.final) return 'final';
  if (prefs.habitual && enviado.habitual !== local.fecha && enviado.final !== local.fecha) {
    const hora = horaDelAviso(prefs.hora, prefs.final);
    const fin = Math.min(hora + 180, prefs.final ?? 1440);
    if (m >= hora && m < fin) return 'habitual';
  }
  return null;
}

// ——— Lo que dice el aviso ———
// Cálido y sin presión: invita, recuerda el día libre y la pausa, y nunca culpa. Cambia de un día a otro.

type Texto = { title: string; body: string };
type Plantilla = (n: string, cerca: string) => Texto;

const FRASES: Record<TipoRacha, Record<MomentoRacha, Plantilla[]>> = {
  devocional: {
    habitual: [
      (n, cerca) => ({ title: `Tu racha de ${n} te espera`, body: `Sueles abrir la Biblia por esta hora. Hoy es el último día para no perderla: diez minutos bastan.${cerca}` }),
      (n, cerca) => ({ title: 'Un rato a solas con Dios', body: `Llevas ${n} con tu devocional. Un pasaje, una pregunta y una oración, cuando puedas hoy.${cerca}` }),
      (n, cerca) => ({ title: `${n} caminando con la Palabra`, body: `Ya usaste tu día libre de esta semana. Si hoy haces tu devocional, la racha sigue.${cerca}` }),
      (n, cerca) => ({ title: '«Venid a mí…»', body: `Jesús sigue invitando. Tu devocional de hoy cuida tu racha de ${n}.${cerca}` }),
      (n, cerca) => ({ title: 'Tu momento de hoy', body: `Sin prisa: el devocional de hoy toma unos diez minutos y mantiene tus ${n}.${cerca}` }),
    ],
    final: [
      (n, cerca) => ({ title: 'Aún hay tiempo hoy', body: `Quedan unas horas para cuidar tus ${n}. Un pasaje corto y una oración bastan. Y si hoy no alcanzas, lo vivido no se pierde.${cerca}` }),
      (n, cerca) => ({ title: 'Antes de dormir', body: `Cerrar el día con la Palabra hace bien. Tu racha de ${n} sigue si haces el devocional antes de medianoche.${cerca}` }),
      (n, cerca) => ({ title: 'Tu llama sigue encendida', body: `${n} seguidos. Diez minutos antes de dormir y mañana sigue ardiendo.${cerca}` }),
      (n, cerca) => ({ title: '«En paz me acostaré…»', body: `Un último momento con Dios hoy cuida tus ${n} de devocional.${cerca}` }),
    ],
  },
  lectura: {
    habitual: [
      (n, cerca) => ({ title: `${n} leyendo la Biblia`, body: `Sueles leer por esta hora. Un capítulo hoy y tu racha de lectura sigue.${cerca}` }),
      (n, cerca) => ({ title: 'Tu capítulo de hoy', body: `Llevas ${n} con la Palabra. Hoy es el último día para no perder la racha.${cerca}` }),
      (n, cerca) => ({ title: 'Una página más', body: `Un capítulo, a tu ritmo. Así sigue tu racha de ${n}.${cerca}` }),
    ],
    final: [
      (n, cerca) => ({ title: 'Aún puedes leer hoy', body: `Un capítulo antes de medianoche mantiene tus ${n} de lectura. Si no alcanzas, mañana empiezas de nuevo con gusto.${cerca}` }),
      (n, cerca) => ({ title: 'Para cerrar el día', body: `Unos minutos con la Biblia antes de dormir cuidan tu racha de ${n}.${cerca}` }),
      (n, cerca) => ({ title: 'Lámpara es a mis pies', body: `Tu racha de lectura de ${n} sigue si lees un capítulo hoy.${cerca}` }),
    ],
  },
  visita: {
    habitual: [
      (n, cerca) => ({ title: 'Pasa a saludar', body: `Llevas ${n} entrando a Zarza. El versículo de hoy te espera.${cerca}` }),
      (n, cerca) => ({ title: 'El versículo de hoy', body: `Ábrelo un momento y tus ${n} en Zarza siguen.${cerca}` }),
      (n, cerca) => ({ title: 'Un minuto basta', body: `Entrar hoy mantiene tu racha de ${n}. ¿Un versículo para el camino?${cerca}` }),
    ],
    final: [
      (n, cerca) => ({ title: 'Antes de que acabe el día', body: `Abre Zarza un momento y tus ${n} siguen. Un versículo para dormir en paz.${cerca}` }),
      (n, cerca) => ({ title: 'Un versículo para la noche', body: `Tu racha de ${n} en Zarza sigue si entras hoy.${cerca}` }),
    ],
  },
};

const URL: Record<TipoRacha, string> = { devocional: '/diario?hoy=1', lectura: '/', visita: '/' };

/** Un número estable a partir de un texto: la misma frase todo el día, otra al día siguiente. */
function semilla(texto: string) {
  let h = 0;
  for (const c of texto) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

/**
 * El aviso del día en que una racha está por perderse. Habla de la más importante en riesgo y, si hay otras,
 * recuerda que con eso también se cuidan. `lectura`: adónde lleva el aviso de la racha de lectura.
 */
export function rachaMessage(rachas: EstadoRacha[], momento: MomentoRacha, fecha: string, lectura?: { titulo: string; url: string }): Aviso | null {
  const riesgo = enRiesgo(rachas, fecha);
  const r = riesgo[0];
  if (!r) return null;
  const tipo = r.tipo ?? 'devocional';
  const meta = siguienteHito(r.dias);
  const falta = meta ? meta - r.dias : 0;
  const cerca = meta && falta <= 2 ? ` ${falta === 1 ? 'Te falta un día' : `Te faltan ${falta} días`} para los ${meta}.` : '';
  const plantillas = FRASES[tipo][momento];
  let { title, body } = plantillas[semilla(`${fecha}|${tipo}|${momento}`) % plantillas.length](diasLabel(r.dias), cerca);
  if (tipo === 'lectura' && lectura) body = body.replace('Un capítulo', `${lectura.titulo}`).replace('un capítulo', lectura.titulo);
  if (riesgo.length > 1) body += ` Con eso también cuidas tu ${riesgo.length > 2 ? 'racha de lectura y tus días en Zarza' : riesgo[1].tipo === 'lectura' ? 'racha de lectura' : 'racha de días en Zarza'}.`;
  return { title, body, url: tipo === 'lectura' && lectura ? lectura.url : URL[tipo], tag: 'racha' };
}
