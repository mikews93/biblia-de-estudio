// Retos de preguntas en comunidad (Mike, 2026-12-15): un repaso de opción múltiple y una pregunta abierta que se
// hacen juntos, sin competir. Después de cada respuesta se ve la correcta, el versículo, lo que eligió la iglesia y
// un mensaje que anima; el muro de la pregunta abierta, solo después de escribir la tuya. Al final, la tarea de la
// semana con «Me sumo».
//
// Cuatro tipos: «mensaje» (lo crea quien predica en el Taller), «semana» (Zarza, uno cada semana), «grupo» (alguien del
// grupo, sobre un capítulo) y «dia» (Zarza, uno por cada día de «La Biblia en un año, juntos»: src/lib/retoDelDia.ts). Sin React ni red: lo usan la app y el servidor (api/_retos.ts), y se prueba con vitest.

import type { PreguntaRepaso } from './repaso';

export type TipoReto = 'mensaje' | 'semana' | 'grupo' | 'dia';

/** Una pregunta como llega al teléfono antes de responderla: sin la correcta ni la explicación. */
export type PreguntaReto = {
  texto: string;
  opciones: string[];
  cita: string | null;
  /** La pregunta especial del reto del día: «¿Quién lo dijo?», «Dos verdades y una mentira» o la ruleta. */
  juego?: 'quien' | 'mentira' | 'ruleta';
  /** En la de la ruleta: la casilla donde cae (la misma para todos, para comparar las respuestas). */
  categoria?: PreguntaRepaso['categoria'];
  nivel?: number;
};

/** Lo que vuelve al responder una pregunta. `elegida` es la de la persona. */
export type ResultadoPregunta = {
  correcta: number;
  elegida: number;
  solucion: string | null;
  cita: string | null;
  /** Cuántos eligieron cada opción (incluida la persona). Solo si respondieron 3 o más; si no, null. */
  votos: number[] | null;
  mensaje: string;
};

export type RespuestaMuro = { id: number; nombre: string | null; texto: string; mia: boolean };

export type RetoVista = {
  codigo: string;
  tipo: TipoReto;
  titulo: string;
  /** «Hechos 17:10-12» o «Juan 3». */
  pasaje: string | null;
  libro: string | null;
  capitulo: number | null;
  /** Quién lo preparó: «Iglesia Vida Nueva», el nombre de quien predica, el grupo o «Zarza». */
  de: string;
  preguntas: PreguntaReto[];
  abierta: string;
  tarea: string | null;
  hasta: string;
  terminado: boolean;
  /** Mío: lo creé yo (veo «Cómo va»). */
  mio: boolean;
  /** Presencia sin competir: total solo si son 3 o más, nombres solo de amigos (máx. 3). */
  presencia: { total: number | null; amigos: string[]; haceMin: number | null };
  /** Mi avance: lo que ya respondí. */
  yo: {
    resultados: (ResultadoPregunta | null)[];
    abierta: string | null;
    sumado: boolean;
    /** Cuándo dijo que hará la tarea (el recordatorio llega a esa hora). */
    momento: Momento | null;
    terminado: boolean;
  };
  /** Solo después de mi respuesta abierta (o si es mío). */
  muro: RespuestaMuro[] | null;
  /** Cuántos se sumaron a la tarea, si son 3 o más. */
  sumados: number | null;
  /** Quién me pasó el reto (su enlace o su invitación), por su primer nombre. */
  retador?: string | null;
  /** Cuántos lo terminaron por mí (solo lo veo yo) y cuáles de ellos son mis amigos (máx. 3). */
  porMi?: { total: number; amigos: string[] } | null;
  /** Mi código: va en el enlace que comparto (?por=) para que me avise quién lo hizo por mí. */
  miCodigo?: string | null;
};

/** Lo que ve quien lo creó en «Cómo va». */
export type ComoVa = {
  participantes: number;
  terminaron: number;
  sumados: number;
  abiertas: number;
  /** Por pregunta: el texto, sus opciones, la correcta y los votos. */
  preguntas: { texto: string; opciones: string[]; correcta: number; votos: number[] }[];
  muro: (RespuestaMuro & { oculta: boolean; anonima: boolean })[];
  /** Lo que escribió quien lo creó, tal cual, para cambiarlo. */
  original: { preguntas: PreguntaRepaso[]; abierta: string | null; tarea: string | null };
};

/** Lo que sale en Comunidad y Hoy: los retos abiertos que me tocan. */
export type RetoBreve = {
  codigo: string;
  tipo: TipoReto;
  titulo: string;
  pasaje: string | null;
  de: string;
  preguntas: number;
  hasta: string;
  presencia: RetoVista['presencia'];
  /** Ya lo terminé. */
  hecho: boolean;
  /** Me sumé a la tarea y el reto sigue abierto: la recuerdo. */
  tarea: string | null;
};

export const MAX_PREGUNTAS_RETO = 8;
export const MIN_PREGUNTAS_RETO = 3;
export const MAX_TEXTO_RETO = 300;
export const MAX_OPCION_RETO = 160;
export const MAX_ABIERTA = 600;
export const MAX_TAREA = 300;
export const MAX_TITULO_RETO = 90;
/** Desde cuántas personas se dicen números: nunca uno o dos, que se pueden reconocer. */
export const MIN_COLECTIVO = 3;
export const DIAS_RETO = { min: 1, max: 14, porDefecto: 7 } as const;
export const CODIGO_RETO = /^[A-Z2-9]{6}$/;

/** Un número de varias personas, o null si son menos de 3. */
export const colectivo = (n: number) => (n >= MIN_COLECTIVO ? n : null);

/** «zarzabiblia.com/r/ABC234» para escribir y QR. */
export const rutaReto = (codigo: string) => `/r/${codigo}`;

/** El código como lo escriba la persona, o el enlace entero. */
export function limpiarCodigoReto(input: string) {
  const raw = input.match(/\/r(?:eto)?\/([^/?#\s]+)/i)?.[1] ?? input;
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

// Mensajes que animan: también al fallar, sin burla ni presión. Se eligen por la pregunta, no al azar, para que dos
// personas en la misma pregunta lean lo mismo y lo puedan comentar.
const ACIERTOS = [
  '¡Así es! Fuiste a la fuente.',
  'Bien visto. La Palabra se deja encontrar.',
  '¡Correcto! Eso es leer con atención.',
  'Así lo dice el texto. Sigue así.',
  'Exacto. Escudriñar también es adorar.',
  '¡Muy bien! Esto se queda contigo.',
];
const FALLOS = [
  'Casi. Mira lo que dice el versículo: ahora ya no se te olvida.',
  'No era esa, y está bien: para eso repasamos juntos.',
  'Buen intento. Los de Berea también volvían al texto para comprobar.',
  'Esta costó. Lee el versículo con calma: ahí está la respuesta.',
  'No pasa nada. Aprender juntos es justamente esto.',
];

export function mensajePregunta(acierto: boolean, indice: number) {
  const lista = acierto ? ACIERTOS : FALLOS;
  return lista[indice % lista.length];
}

/** El cierre según cuántas acertó. Solo lo ve la persona. */
export function mensajeFinal(aciertos: number, total: number) {
  if (total === 0) return 'Gracias por hacerlo con tu iglesia.';
  const r = aciertos / total;
  if (r === 1) return 'Todas bien. Se nota que guardas la Palabra en el corazón.';
  if (r >= 0.6) return 'Fuiste a la fuente, como los de Berea.';
  if (r > 0) return 'Cada pregunta te llevó al texto. Eso es lo que cuenta.';
  return 'Hoy aprendiste más que nadie: cada versículo quedó contigo.';
}

/** «Ana, Tomás y 21 personas más ya lo hicieron», sin números de una o dos personas. */
export function lineaPresencia(p: RetoVista['presencia']) {
  const amigos = p.amigos.slice(0, 3);
  const nombres = amigos.length > 1 ? `${amigos.slice(0, -1).join(', ')} y ${amigos.at(-1)}` : (amigos[0] ?? '');
  const otros = p.total !== null ? p.total - amigos.length : 0;
  if (amigos.length && otros >= MIN_COLECTIVO) return `${amigos.join(', ')} y ${otros} personas más ya lo hicieron`;
  if (amigos.length) return `${nombres} ya lo ${amigos.length === 1 ? 'hizo' : 'hicieron'}`;
  if (p.total !== null) return `${p.total} personas ya lo hicieron`;
  return null;
}

/** «Alguien lo terminó hace 4 min» (presencia sin nombre ni número). */
export function lineaReciente(haceMin: number | null) {
  if (haceMin === null || haceMin > 180) return null;
  if (haceMin < 1) return 'Alguien lo terminó hace un momento';
  if (haceMin < 60) return `Alguien lo terminó hace ${haceMin} min`;
  const h = Math.round(haceMin / 60);
  return `Alguien lo terminó hace ${h} h`;
}

/** «Quedan 5 días», «Termina hoy». */
export function quedan(hasta: string, ahora = new Date()) {
  const ms = new Date(hasta).getTime() - ahora.getTime();
  if (ms <= 0) return 'Terminó';
  const dias = Math.floor(ms / 86_400_000);
  if (dias === 0) return 'Termina hoy';
  if (dias === 1) return 'Queda 1 día';
  return `Quedan ${dias} días`;
}

/** % de cada opción, enteros que suman 100 (o null sin votos). */
export function porcentajes(votos: number[] | null) {
  if (!votos) return null;
  const total = votos.reduce((a, b) => a + b, 0);
  if (!total) return null;
  const crudos = votos.map((v) => (v * 100) / total);
  const base = crudos.map(Math.floor);
  let falta = 100 - base.reduce((a, b) => a + b, 0);
  const orden = crudos.map((c, i) => [c - Math.floor(c), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of orden) if (falta-- > 0) base[i]++;
  return base;
}

/** «3 de cada 4 eligieron lo mismo que tú» o «La mayoría eligió otra»: una frase colectiva tras responder. */
export function fraseVotos(votos: number[] | null, elegida: number) {
  if (!votos) return null;
  const total = votos.reduce((a, b) => a + b, 0);
  if (total < MIN_COLECTIVO) return null;
  const igual = votos[elegida] ?? 0;
  const r = igual / total;
  const quienes = `${total} personas respondieron.`;
  if (r >= 0.95) return `${quienes} Casi todos eligieron lo mismo que tú.`;
  if (r >= 0.7) return `${quienes} 3 de cada 4 eligieron lo mismo que tú.`;
  if (r >= 0.45) return `${quienes} La mitad eligió lo mismo que tú.`;
  if (r >= 0.2) return `${quienes} Pocos eligieron lo mismo que tú.`;
  return `${quienes} Casi nadie eligió esta: no estás solo al dudar.`;
}

/** Valida y limpia las preguntas que manda quien crea un reto del mensaje. Devuelve null si no sirven. */
export function limpiarPreguntas(v: unknown): PreguntaRepaso[] | null {
  if (!Array.isArray(v)) return null;
  const out: PreguntaRepaso[] = [];
  for (const raw of v.slice(0, MAX_PREGUNTAS_RETO)) {
    if (!raw || typeof raw !== 'object') return null;
    const q = raw as Record<string, unknown>;
    const texto = typeof q.texto === 'string' ? q.texto.trim().slice(0, MAX_TEXTO_RETO) : '';
    const opciones = Array.isArray(q.opciones)
      ? q.opciones.filter((o): o is string => typeof o === 'string' && !!o.trim()).map((o) => o.trim().slice(0, MAX_OPCION_RETO))
      : [];
    const correcta = typeof q.correcta === 'number' && Number.isInteger(q.correcta) ? q.correcta : -1;
    if (!texto || opciones.length < 2 || opciones.length > 4 || correcta < 0 || correcta >= opciones.length) return null;
    out.push({
      texto,
      opciones,
      correcta,
      cita: typeof q.cita === 'string' && q.cita.trim() ? q.cita.trim().slice(0, 60) : null,
      ...(typeof q.solucion === 'string' && q.solucion.trim() && { solucion: q.solucion.trim().slice(0, 500) }),
    });
  }
  return out.length >= MIN_PREGUNTAS_RETO ? out : null;
}

/** Lo que llega al teléfono antes de responder: sin la correcta ni la solución. */
export const sinRespuesta = (qs: PreguntaRepaso[]): PreguntaReto[] =>
  qs.map((q) => ({
    texto: q.texto,
    opciones: q.opciones,
    cita: q.cita,
    ...(q.juego && { juego: q.juego }),
    ...(q.juego === 'ruleta' && q.categoria && q.nivel && { categoria: q.categoria, nivel: q.nivel }),
  }));

// El reto de la semana de Zarza: un capítulo por semana, de los que más se leen y se predican. La semana empieza el
// lunes (hora de Bogotá, como el resto de Zarza) y el reto dura hasta el domingo en la noche.
export const CAPITULOS_SEMANA: [string, number, string][] = [
  ['jhn', 3, 'Juan 3'],
  ['psa', 23, 'Salmo 23'],
  ['rom', 8, 'Romanos 8'],
  ['gen', 1, 'Génesis 1'],
  ['mat', 5, 'Mateo 5'],
  ['1co', 13, '1 Corintios 13'],
  ['isa', 53, 'Isaías 53'],
  ['luk', 15, 'Lucas 15'],
  ['eph', 2, 'Efesios 2'],
  ['exo', 14, 'Éxodo 14'],
  ['act', 2, 'Hechos 2'],
  ['heb', 11, 'Hebreos 11'],
  ['psa', 1, 'Salmo 1'],
  ['jhn', 15, 'Juan 15'],
  ['gal', 5, 'Gálatas 5'],
  ['1sa', 17, '1 Samuel 17'],
  ['php', 4, 'Filipenses 4'],
  ['mat', 6, 'Mateo 6'],
  ['jas', 1, 'Santiago 1'],
  ['dan', 3, 'Daniel 3'],
  ['luk', 2, 'Lucas 2'],
  ['jhn', 11, 'Juan 11'],
  ['rom', 12, 'Romanos 12'],
  ['psa', 139, 'Salmo 139'],
  ['act', 17, 'Hechos 17'],
  ['gen', 22, 'Génesis 22'],
  ['col', 3, 'Colosenses 3'],
  ['mrk', 4, 'Marcos 4'],
  ['neh', 1, 'Nehemías 1'],
  ['1jn', 4, '1 Juan 4'],
  ['jon', 1, 'Jonás 1'],
  ['mat', 28, 'Mateo 28'],
  ['psa', 91, 'Salmo 91'],
  ['jhn', 20, 'Juan 20'],
  ['rut', 1, 'Rut 1'],
  ['2ti', 3, '2 Timoteo 3'],
  ['luk', 10, 'Lucas 10'],
  ['jos', 1, 'Josué 1'],
  ['rev', 21, 'Apocalipsis 21'],
  ['pro', 3, 'Proverbios 3'],
];

/** El lunes (AAAA-MM-DD) de la semana de una fecha local. */
export function lunesDe(fecha: string) {
  const d = new Date(`${fecha}T12:00:00Z`);
  const dia = (d.getUTCDay() + 6) % 7; // lunes 0
  d.setUTCDate(d.getUTCDate() - dia);
  return d.toISOString().slice(0, 10);
}

/** El reto de la semana de una fecha: su código fijo (6 letras que salen de la semana) y su capítulo. */
export function retoSemana(fecha: string) {
  const lunes = lunesDe(fecha);
  const semanas = Math.floor(Date.parse(`${lunes}T12:00:00Z`) / (7 * 86_400_000));
  const [libro, capitulo, nombre] = CAPITULOS_SEMANA[((semanas % CAPITULOS_SEMANA.length) + CAPITULOS_SEMANA.length) % CAPITULOS_SEMANA.length];
  // Un código de 6 letras que se deduce de la semana: nunca choca con los al azar (que no empiezan por «Z»).
  const n = semanas % 100000;
  const codigo = `Z${codigoDeNumero(n)}`;
  const domingo = new Date(`${lunes}T12:00:00Z`);
  domingo.setUTCDate(domingo.getUTCDate() + 6);
  // Hasta el domingo a las 23:59 de Bogotá (UTC−5).
  const hasta = `${domingo.toISOString().slice(0, 10)}T23:59:00-05:00`;
  return { codigo, libro, capitulo, nombre, lunes, hasta };
}

const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXY23456789';
/** Cinco letras que salen de un número (el de la semana, o el del día de La Biblia en un año). */
export function codigoDeNumero(n: number) {
  let s = '';
  for (let i = 0; i < 5; i++) {
    s = ALFABETO[n % ALFABETO.length] + s;
    n = Math.floor(n / ALFABETO.length);
  }
  return s;
}

/** Las letras de los códigos al azar: sin «Z» (reservada para la semana), ni 0/O ni 1/I/L. */
export const LETRAS_RETO = 'ABCDEFGHJKMNPQRSTUVWXY23456789';

/** La pregunta abierta y la tarea del reto de la semana y de los de grupo, si quien lo crea no escribe otras. */
export const abiertaDe = (pasaje: string) => `¿Qué te llevas de ${pasaje} para esta semana?`;
export const tareaDe = (pasaje: string) => `Lee ${pasaje} otra vez esta semana y compártelo con alguien.`;

/** Cuándo hará la tarea quien se suma: el recordatorio llega a esa hora (minutos desde medianoche, hora local). */
export type Momento = 'manana' | 'mediodia' | 'noche';
export const MOMENTOS: { id: Momento; label: string; frase: string; hoy: string; minuto: number }[] = [
  { id: 'manana', label: 'En la mañana', frase: 'en la mañana', hoy: 'esta mañana', minuto: 7 * 60 },
  { id: 'mediodia', label: 'Al mediodía', frase: 'al mediodía', hoy: 'este mediodía', minuto: 12 * 60 + 30 },
  { id: 'noche', label: 'En la noche', frase: 'en la noche', hoy: 'esta noche', minuto: 20 * 60 },
];
export const momentoDe = (v: unknown): Momento | null => (MOMENTOS.some((m) => m.id === v) ? (v as Momento) : null);
/** El recordatorio de la tarea puede salir desde su minuto y hasta dos horas después (si la ronda llega tarde). */
export const VENTANA_MOMENTO = 120;

/**
 * La meta de toda la iglesia (o la comunidad, o el grupo): el siguiente número redondo por encima de los que ya lo
 * terminaron. Se ve solo desde MIN_COLECTIVO, como los demás números colectivos.
 */
export function metaColectiva(total: number | null) {
  if (total === null || total < MIN_COLECTIVO) return null;
  const metas = [10, 25, 50, 100, 150, 200, 300, 500, 750, 1000];
  const meta = metas.find((m) => m > total) ?? Math.ceil((total + 1) / 500) * 500;
  return { total, meta };
}

/** Sin tildes ni mayúsculas ni signos, para comparar una palabra escrita de memoria. */
export const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-zñ0-9]/g, '');

const COMUNES = new Set(
  'aquel aquella aquellos aquellas entonces porque cuando donde estos estas ellos ellas nosotros vosotros todos todas sobre entre hasta desde tambien despues antes mientras siendo habia habian dijo dijeron diciendo vuestro vuestra nuestro nuestra'.split(' '),
);

/**
 * La palabra que se completa de memoria en un versículo: la más larga que no sea de las comunes (así suele ser la que
 * lleva el sentido). Devuelve el texto con el hueco y la palabra, o null si el versículo no da para eso.
 */
export function huecoDelVersiculo(texto: string) {
  const limpio = texto.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const palabras = limpio.match(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+/g) ?? [];
  let mejor = '';
  for (const w of palabras) if (w.length > mejor.length && w.length >= 5 && !COMUNES.has(normalizar(w))) mejor = w;
  if (!mejor) return null;
  const i = limpio.search(new RegExp(`(^|[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ])${mejor}(?![A-Za-zÁÉÍÓÚÜÑáéíóúüñ])`));
  const inicio = i === 0 && limpio.startsWith(mejor) ? 0 : i + 1;
  return { antes: limpio.slice(0, inicio), despues: limpio.slice(inicio + mejor.length), palabra: mejor };
}

/** ¿Lo que escribió es la palabra? Sin tildes, y perdona una letra de más o de menos en palabras largas. */
export function aciertaPalabra(escrito: string, palabra: string) {
  const a = normalizar(escrito);
  const b = normalizar(palabra);
  if (!a) return false;
  if (a === b) return true;
  if (b.length < 7 || Math.abs(a.length - b.length) > 1) return false;
  // Una sola diferencia (Levenshtein 1).
  let i = 0;
  let j = 0;
  let dif = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++dif > 1) return false;
    if (a.length >= b.length) i++;
    if (a.length <= b.length) j++;
  }
  return dif + (a.length - i) + (b.length - j) <= 1;
}

/** Las preguntas del repaso de mitad de semana: primero las que fallé, luego las demás; dos. */
export function preguntasDeRepaso(resultados: (ResultadoPregunta | null)[], n = 2) {
  const idx = resultados.map((r, i) => ({ r, i })).filter((x) => x.r);
  const falladas = idx.filter((x) => x.r!.elegida !== x.r!.correcta).map((x) => x.i);
  const bien = idx.filter((x) => x.r!.elegida === x.r!.correcta).map((x) => x.i);
  // Las acertadas, desde la mitad: no siempre las primeras.
  const mitad = Math.floor(bien.length / 2);
  return [...falladas, ...bien.slice(mitad), ...bien.slice(0, mitad)].slice(0, n).sort((a, b) => a - b);
}
