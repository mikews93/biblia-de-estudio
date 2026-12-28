// Qué dice el recordatorio diario y cuándo toca enviarlo. Sin dependencias: lo usan el servidor
// (api/notificaciones.ts, que lo envía) y la app (la vista previa en la pantalla de notificaciones).

import { datoDelDia, numeroDia, palabraDelDia } from './datoDelDia';
import type { EstadoRacha } from './rachaTexto';

export type Aviso = {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  /** El despertador: el service worker lo muestra hasta que se toque, vibra y ofrece «10 minutos más». */
  alarma?: boolean;
};

export type DiaReto = { fecha: string; dia: number; titulo?: string; lectura?: string };

/** Lo que el dispositivo cuenta al servidor para armar el recordatorio (todo vive en el teléfono). */
export type EstadoAvisos = {
  /** Último día (fecha local) en que se leyó un capítulo. */
  leido?: string;
  /** Lo que toca leer: la lectura pendiente del plan o donde se quedó. */
  lectura?: { titulo: string; url: string };
  /** Fechas de repaso de las tarjetas, ordenadas. */
  tarjetas?: string[];
  /**
   * El día que toca de un plan a tu ritmo o de un tema (no de temporada, que va en `reto`), para que el aviso diga «Día 4
   * de Juan: Juan 4» todos los días en vez de rotar con el dato o la palabra: es lo que la persona dijo que quería leer.
   * `dia` y `lectura` son lo siguiente sin leer; `hecho`, el último día en que leyó algo del plan (ese día no se avisa).
   */
  plan?: { titulo: string; dia?: number; de?: number; lectura: string; url: string; hecho?: string };
  /** El desafío de temporada en curso, con sus días aún sin leer. */
  reto?: { titulo: string; icono?: string; url: string; dias: DiaReto[] };
  /** La racha devocional (src/lib/rachaTexto.ts): cuántos días lleva y el último día para no perderla. Solo la mandan las apps viejas. */
  racha?: EstadoRacha;
  /** Las rachas con aviso (devocional, lectura, días en Zarza): cuántos días lleva cada una y su último día. */
  rachas?: EstadoRacha[];
  /** A qué hora (minutos del día) suele abrir la Biblia la persona, para el aviso de la racha. */
  habitual?: number;
  /** Último día (fecha local) en que se abrió Zarza en este aparato. Las apps viejas no lo mandan. */
  abierta?: string;
  /** Cómo usa la persona Zarza (src/lib/tipoPersona.ts): cambia qué avisos le llegan. Sin él, los de siempre. */
  persona?: PersonaAviso;
  /** Quien predica o enseña: el mensaje que está preparando en el Taller (el último sin terminar) y su último cambio. */
  mensaje?: { titulo: string; url: string; actualizado: string };
};

/** Las formas de usar Zarza que cambian los avisos (las de src/lib/tipoPersona.ts, sin «todo»). */
export type PersonaAviso = 'leer' | 'estudiar' | 'predicar' | 'guiar';
export const PERSONAS_AVISO: PersonaAviso[] = ['leer', 'estudiar', 'predicar', 'guiar'];

export type Preferencias = { lectura: boolean; tarjetas: boolean; reto: boolean };

export const HORA_POR_DEFECTO = 7 * 60;
/** Si el aviso se retrasa más que esto (el programador falló un rato), ya no se manda ese día. */
export const MAX_RETRASO = 4 * 60;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Días sin abrir Zarza en los que sí se avisa a quien se alejó: uno a los 3, a la semana, a las dos semanas y al mes;
 * después, uno al mes. Los demás días, silencio: el mismo recordatorio cada día a quien no vuelve cansa y lleva a
 * apagar los avisos.
 */
export const DIAS_VUELTA = [3, 7, 14, 30];
export const tocaVuelta = (dias: number) => DIAS_VUELTA.includes(dias) || (dias > 30 && dias % 30 === 0);

/** Días enteros entre dos fechas «AAAA-MM-DD». */
export const diasEntre = (desde: string, hasta: string) => numeroDia(hasta) - numeroDia(desde);

/** El aviso para quien lleva días sin abrir Zarza: algo interesante que le guardamos, nunca un reproche. */
export function avisoVuelta(dias: number, hoy: string, lectura?: EstadoAvisos['lectura']): Aviso {
  // Otro dato que el del día: si a alguien le tocó ese y no lo abrió, mejor ofrecer uno distinto.
  const dato = datoDelDia(hoy, 7);
  const cierre =
    dias < 7
      ? 'Te lo guardamos. Para no llenarte de avisos, desde hoy te escribimos menos.'
      : dias < 14
        ? `Tu lugar sigue aquí${lectura ? `: ${lectura.titulo}` : ''}.`
        : 'Sin prisa. Cuando quieras, aquí estamos.';
  return { title: dato.titulo, body: `${dato.intro} ${cierre}`, url: `${dato.url}?aviso=vuelta`, tag: 'vuelta' };
}

/** El dato del día como aviso, con la lectura pendiente al final si la hay. */
export function avisoDato(hoy: string, lectura?: EstadoAvisos['lectura']): Aviso {
  const dato = datoDelDia(hoy);
  return {
    title: dato.titulo,
    body: lectura ? `${dato.intro} Y ${lectura.titulo} te espera.` : dato.intro,
    url: `${dato.url}?aviso=dato`,
    tag: 'diario',
  };
}

/** El capítulo pendiente como pódcast: dos voces que lo conversan. */
export function avisoPodcast(lectura: NonNullable<EstadoAvisos['lectura']>): Aviso {
  return {
    title: `Escucha ${lectura.titulo}`,
    body: 'Dos voces conversan sobre el capítulo, con su contexto. Para el camino o la cocina.',
    url: `/podcast${lectura.url}?aviso=podcast`,
    tag: 'diario',
  };
}

/** Una palabra en griego o hebreo que cambia cómo se lee un pasaje. */
export function avisoPalabra(hoy: string): Aviso {
  const p = palabraDelDia(hoy);
  return {
    title: `${p.palabra} · ${p.translit}`,
    body: `${p.significa} ${p.titulo}`,
    url: `${p.url}?aviso=palabra`,
    tag: 'diario',
  };
}

/** Los títulos del recordatorio de lectura, para que no diga lo mismo cada vez. */
const TITULOS_LECTURA = ['Tu lectura de hoy', 'Un rato con la Palabra', '¿Seguimos leyendo?'];

/**
 * Qué clase de aviso diario toca hoy. Van rotando para que no sea el mismo cada día (el mismo mensaje repetido se
 * deja de mirar): la lectura, el dato que casi nadie nota, el capítulo como pódcast y una palabra original.
 */
export type TipoDiario = 'lectura' | 'dato' | 'podcast' | 'palabra';
export const ROTACION: TipoDiario[] = ['lectura', 'dato', 'podcast', 'lectura', 'palabra', 'dato'];

/**
 * La rotación según cómo usa cada quien Zarza: quien estudia recibe más palabras del original; quien solo lee, más
 * pódcast para escuchar el capítulo. Mismo largo que ROTACION, así el día de la semana cae igual.
 */
export const ROTACION_PERSONA: Partial<Record<PersonaAviso, TipoDiario[]>> = {
  leer: ['lectura', 'dato', 'podcast', 'lectura', 'podcast', 'dato'],
  estudiar: ['lectura', 'palabra', 'podcast', 'lectura', 'palabra', 'dato'],
};

export function tipoDiario(hoy: string, conLectura: boolean, persona?: PersonaAviso): TipoDiario {
  const n = numeroDia(hoy);
  const rot = (persona && ROTACION_PERSONA[persona]) || ROTACION;
  const t = rot[((n % rot.length) + rot.length) % rot.length];
  return t === 'podcast' && !conLectura ? 'palabra' : t;
}

/** Qué aviso abrió la app, para contarlo (src/lib/toquesClaves.ts): el dato del día, el de vuelta, o cualquier otro. */
export function botonDeAviso(url: string): 'dato' | 'vuelta' | 'podcast' | 'palabra' | 'plan' | 'mensaje' | 'grupo' | 'despertador' | 'abrir' {
  if (url.startsWith('/despertar')) return 'despertador';
  const m = /[?&]aviso=(dato|vuelta|podcast|palabra|plan|mensaje|grupo)\b/.exec(url);
  return m ? (m[1] as 'dato' | 'vuelta' | 'podcast' | 'palabra' | 'plan' | 'mensaje' | 'grupo') : 'abrir';
}

/** Día de la semana de una fecha «AAAA-MM-DD» (0 = domingo). */
export const diaSemana = (fecha: string) => new Date(`${fecha}T12:00:00Z`).getUTCDay();

/** El miércoles, a quien predica sin un mensaje en marcha: tiempo de sobra antes del domingo. */
export const DIA_PREPARAR = 3;
/** El lunes, a quien guía un grupo: la semana empieza y el encuentro está por venir. */
export const DIA_GRUPO = 1;
/** Un mensaje a medias se recuerda cada 3 días sin tocarlo, y se deja de recordar a las 3 semanas: no es una deuda. */
export const CADA_MENSAJE = 3;
export const HASTA_MENSAJE = 21;

/**
 * El recordatorio de quien predica o enseña (src/lib/tipoPersona.ts): el mensaje a medias, o el miércoles, preparar
 * el próximo. Null si hoy no toca.
 */
export function avisoMensaje(estado: EstadoAvisos, hoy: string): Aviso | null {
  const m = estado.mensaje;
  if (m) {
    const dias = diasEntre(m.actualizado, hoy);
    if (dias < CADA_MENSAJE || dias > HASTA_MENSAJE || dias % CADA_MENSAJE !== 0) return null;
    return {
      title: `Tu mensaje: ${m.titulo}`,
      body: 'Lo dejaste guardado tal cual. ¿Le das otra vuelta? Unos minutos y avanzas.',
      url: conAviso(m.url, 'mensaje'),
      tag: 'diario',
    };
  }
  if (diaSemana(hoy) !== DIA_PREPARAR) return null;
  return {
    title: '¿Qué vas a compartir esta semana?',
    body: 'Empieza tu mensaje desde un pasaje o un tema. La IA te ayuda con el borrador; el mensaje es tuyo.',
    url: conAviso('/taller', 'mensaje'),
    tag: 'diario',
  };
}

/** El lunes, a quien guía un grupo o una célula: preparar el encuentro de la semana. */
export function avisoGrupo(hoy: string): Aviso | null {
  if (diaSemana(hoy) !== DIA_GRUPO) return null;
  return {
    title: 'Tu grupo se reúne esta semana',
    body: 'Arma un reto de preguntas del pasaje o léanlo juntos en vivo. Sin puntajes públicos.',
    url: conAviso('/reto/nuevo', 'grupo'),
    tag: 'diario',
  };
}

const conAviso = (url: string, cual: string) => `${url}${url.includes('?') ? '&' : '?'}aviso=${cual}`;

/** Añade «aviso=plan» a una dirección, para contar cuántos abren la app desde el aviso del plan. */
const conAvisoPlan = (url: string) => `${url}${url.includes('?') ? '&' : '?'}aviso=plan`;

/** El recordatorio de un día, o null si no hay nada que decir (ya leyó y no tiene tarjetas ni reto). */
/**
 * `conContenido` en falso (avisos en otro idioma): no se mandan el dato, el pódcast ni la palabra del día, que solo
 * existen en español; va siempre el de lectura, que se traduce al enviarlo (src/lib/avisosIdioma.ts).
 */
export function dailyMessage(estado: EstadoAvisos, prefs: Preferencias, hoy: string, conContenido = true): Aviso | null {
  // Quien lleva 3 días o más sin abrir Zarza: solo algunos días, con algo interesante (src/lib/datoDelDia.ts).
  const sinAbrir = estado.abierta && estado.abierta <= hoy ? diasEntre(estado.abierta, hoy) : 0;
  if (sinAbrir >= DIAS_VUELTA[0]) {
    if (!prefs.lectura || !tocaVuelta(sinAbrir)) return null;
    if (conContenido) return avisoVuelta(sinAbrir, hoy, estado.lectura);
    const first = estado.lectura ? `${estado.lectura.titulo} te espera.` : 'Unos minutos con la Palabra hacen bien al alma.';
    return { title: TITULOS_LECTURA[0], body: `${first} Sin prisa. Cuando quieras, aquí estamos.`, url: estado.lectura?.url ?? '/', tag: 'vuelta' };
  }

  const due = prefs.tarjetas ? (estado.tarjetas ?? []).filter((d) => d <= hoy).length : 0;
  const reto = prefs.reto ? estado.reto : undefined;
  const retoHoy = reto?.dias.find((d) => d.fecha === hoy);
  const cards = due ? `${plural(due, 'tarjeta', 'tarjetas')} para repasar` : '';

  if (reto && retoHoy) {
    const parts = [retoHoy.titulo ? `«${retoHoy.titulo}».` : '', retoHoy.lectura ? `Hoy toca ${retoHoy.lectura}.` : 'Hoy hay lectura nueva.'];
    if (cards) parts.push(`Y tienes ${cards}.`);
    return {
      title: `${reto.icono ? `${reto.icono} ` : ''}${reto.titulo} · Día ${retoHoy.dia}`,
      body: parts.filter(Boolean).join(' '),
      url: conAvisoPlan(reto.url),
      tag: 'diario',
    };
  }
  // Quien predica o guía un grupo: su recordatorio propio, los días que toca, antes que la lectura (que sí sale los
  // demás días). Solo en español: el texto no se traduce todavía.
  if (prefs.lectura && conContenido && estado.persona === 'predicar') {
    const a = avisoMensaje(estado, hoy);
    if (a) return a;
  }
  if (prefs.lectura && conContenido && estado.persona === 'guiar') {
    const a = avisoGrupo(hoy);
    if (a) return a;
  }
  // El plan que la persona eligió: cada día su lectura, con el número de día (avanzar se nota). Sin rotar.
  if (prefs.lectura && estado.plan && estado.plan.hecho !== hoy) {
    const p = estado.plan;
    const second = cards ? `Y tienes ${cards}.` : 'Unos minutos y sigues.';
    return { title: p.dia && p.de ? `${p.titulo} · Día ${p.dia} de ${p.de}` : `Tu plan: ${p.titulo}`, body: `Hoy toca ${p.lectura}. ${second}`, url: conAvisoPlan(p.url), tag: 'diario' };
  }
  if (prefs.lectura && estado.leido !== hoy) {
    // Con las apps nuevas (que dicen cuándo se abrió Zarza), el aviso va rotando; con tarjetas, siempre el de lectura.
    const tipo = conContenido && estado.abierta && !cards ? tipoDiario(hoy, !!estado.lectura, estado.persona) : 'lectura';
    if (tipo === 'dato') return avisoDato(hoy, estado.lectura);
    if (tipo === 'podcast' && estado.lectura) return avisoPodcast(estado.lectura);
    if (tipo === 'palabra') return avisoPalabra(hoy);
    const titulo = estado.abierta ? TITULOS_LECTURA[Math.floor(numeroDia(hoy) / ROTACION.length) % TITULOS_LECTURA.length] : TITULOS_LECTURA[0];
    const first = estado.lectura ? `${estado.lectura.titulo} te espera.` : 'Unos minutos con la Palabra hacen bien al alma.';
    const second = cards ? `También tienes ${cards}.` : estado.lectura ? 'Unos minutos con la Palabra hacen bien al alma.' : '¿Abrimos la Biblia?';
    return { title: titulo, body: `${first} ${second}`, url: estado.lectura?.url ?? '/', tag: 'diario' };
  }
  if (due) {
    return {
      title: 'Repaso de hoy',
      body: `${plural(due, 'tarjeta te espera', 'tarjetas te esperan')} para no olvidar lo que estudiaste.`,
      url: '/repaso',
      tag: 'diario',
    };
  }
  return null;
}

/** El horario de silencio: de «desde» a «hasta» (minutos del día), que puede cruzar la medianoche (22:00 a 7:00). */
export type Silencio = { activo: boolean; desde: number; hasta: number };
export const SILENCIO_POR_DEFECTO: Silencio = { activo: false, desde: 22 * 60, hasta: 7 * 60 };

/** ¿Cae este minuto del día dentro del horario de silencio? */
export function enSilencio(minutos: number, desde: number | null | undefined, hasta: number | null | undefined) {
  if (desde == null || hasta == null || desde === hasta) return false;
  return desde < hasta ? minutos >= desde && minutos < hasta : minutos >= desde || minutos < hasta;
}

// Un formateador por zona: crearlos es lento y la agenda de avisos (avisosAgenda.ts) pregunta miles de veces.
const formatos = new Map<string, Intl.DateTimeFormat>();

/** Fecha y minuto del día en una zona horaria («America/Bogota»). Zona desconocida: UTC. */
export function localNow(zona: string, now = new Date()) {
  let parts: Intl.DateTimeFormatPart[];
  try {
    let formato = formatos.get(zona);
    if (!formato) {
      formato = new Intl.DateTimeFormat('en-CA', {
        timeZone: zona,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      });
      formatos.set(zona, formato);
    }
    parts = formato.formatToParts(now);
  } catch {
    return localNow('UTC', now);
  }
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return { fecha: `${get('year')}-${get('month')}-${get('day')}`, minutos: Number(get('hour')) * 60 + Number(get('minute')) };
}

export const validZone = (zona: unknown): zona is string => {
  if (typeof zona !== 'string' || !zona || zona.length > 60) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zona });
    return true;
  } catch {
    return false;
  }
};

/** ¿Toca mandar hoy el recordatorio? Ya pasó la hora elegida, no hace demasiado, y no se mandó hoy. */
export function isDue(s: { zona: string; hora: number; enviado: string | null }, now = new Date()) {
  const { fecha, minutos } = localNow(s.zona, now);
  const late = minutos - s.hora;
  return { due: late >= 0 && late <= MAX_RETRASO && s.enviado !== fecha, fecha };
}

/** «7:30 a. m.» → como lo dice la gente: 7:30 de la mañana, 1:00 de la tarde, 9:00 de la noche. */
export function horaLabel(minutos: number) {
  const h = Math.floor(minutos / 60);
  const m = String(minutos % 60).padStart(2, '0');
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const part = h < 5 ? 'de la madrugada' : h < 12 ? 'de la mañana' : h < 19 ? 'de la tarde' : 'de la noche';
  return { hora: `${h12}:${m}`, parte: part };
}
