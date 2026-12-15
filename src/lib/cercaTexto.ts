// «Comunidad sana» (investigación del 2026-12-02, doc «Comunidad sana en Zarza»): textos y reglas que comparten la app y
// el servidor (api/comunidades.ts, api/_semana.ts), así que aquí no hay React Native.
//
// - «Cerca de ti»: tus amigos, lo que leyeron hoy, los capítulos que leyeron contigo y quién necesita oración.
// - Leer juntos: la charla de un capítulo solo se abre después de leerlo (como BeReal: primero lo tuyo).
// - «Oré por ti» con una línea: un gesto que llega a quien publicó, nunca un contador público.
// - El resumen del domingo reemplaza los avisos sueltos de reacciones.
// - Pausa antes de publicar: si un comentario suena áspero, un aviso suave con Santiago 1:19.

import { contiene } from './paraTi';

/** Días en que un capítulo leído cuenta como «leído juntos» y su charla sigue abierta. */
export const DIAS_JUNTOS = 7;
/** A los cuántos días se le pregunta a quien pidió oración si su petición sigue vigente. */
export const DIAS_REVISAR = 7;
/** Una línea al orar o reaccionar: unas palabras, no un comentario. */
export const MAX_LINEA = 200;
/** Lo que cabe en un mensaje de la charla de un capítulo. */
export const MAX_CHARLA = 500;

/** «Ana», «Ana y Pablo», «Ana y 2 más». */
export function nombresJuntos(nombres: string[]) {
  const primeros = nombres.map((n) => n.split(' ')[0]).filter(Boolean);
  if (primeros.length <= 1) return primeros[0] ?? '';
  if (primeros.length === 2) return `${primeros[0]} y ${primeros[1]}`;
  return `${primeros[0]} y ${primeros.length - 1} más`;
}

/** «Juan 3» o «Juan 3 y 4»: los capítulos que alguien leyó de un libro. */
export function capitulosDe(libro: string, capitulos: number[]) {
  const c = [...new Set(capitulos)].sort((a, b) => a - b);
  if (c.length <= 1) return `${libro} ${c[0] ?? ''}`.trim();
  return `${libro} ${c.slice(0, -1).join(', ')} y ${c[c.length - 1]}`;
}

/** ¿Toca preguntarle a quien pidió si su petición sigue vigente? */
export function tocaRevisar(p: { respondida: boolean; revisada?: boolean; creado: string | number }, ahora = Date.now()) {
  return !p.respondida && !p.revisada && ahora - new Date(p.creado).getTime() >= DIAS_REVISAR * 86_400_000;
}

/** Lo que pasó en la semana de una persona en Comunidad (api/_semana.ts lo cuenta). */
export type Semana = {
  /** Personas distintas que oraron por ella: «Estoy orando», un ánimo o «Oré» en algo que compartió. */
  oraron: number;
  /** «Amén» y «Me habló» (y los «me gusta» viejos) a lo que compartió. */
  reacciones: number;
  comentarios: number;
  /** Capítulos que leyeron sus amigos. */
  capitulosAmigos: number;
  /** Mensajes de amigos en las charlas de capítulos que ella también leyó. */
  charlas: number;
  /** Personas distintas a las que le habló lo que compartió (reaccionaron o respondieron). Solo lo ve ella. */
  ayudaste?: number;
};

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/**
 * El aviso del domingo: uno solo, con lo humano de la semana, en vez de un aviso por cada reacción. Sin culpa: si no
 * pasó nada, no se manda nada.
 */
export function resumenSemana(s: Semana): { title: string; body: string; url: string; tag: string } | null {
  const partes: string[] = [];
  if (s.oraron) partes.push(`${plural(s.oraron, 'persona oró', 'personas oraron')} por ti`);
  // Personas antes que conteos: «le habló a 4 personas» dice más que «9 reacciones».
  if (s.ayudaste) partes.push(`lo que compartiste le habló a ${s.ayudaste === 1 ? 'una persona' : `${s.ayudaste} personas`}`);
  else if (s.reacciones) partes.push(`${plural(s.reacciones, 'reacción', 'reacciones')} a lo que compartiste`);
  if (s.comentarios) partes.push(plural(s.comentarios, 'comentario nuevo', 'comentarios nuevos'));
  if (s.charlas) partes.push(`${plural(s.charlas, 'mensaje', 'mensajes')} sobre capítulos que leíste`);
  if (s.capitulosAmigos) partes.push(`tus amigos leyeron ${plural(s.capitulosAmigos, 'capítulo', 'capítulos')}`);
  if (!partes.length) return null;
  const texto = partes.join(' · ');
  return {
    title: s.oraron ? 'Esta semana oraron por ti' : s.ayudaste ? 'Lo que compartiste ayudó a alguien' : 'Tu semana en Comunidad',
    body: `${texto.charAt(0).toUpperCase()}${texto.slice(1)}.`,
    url: '/comunidades',
    tag: 'resumen-semana',
  };
}

// Palabras que suelen encender una discusión (en minúsculas y sin tildes; cuentan como comienzo de palabra). No se
// bloquea nada: solo se ofrece un momento para releer.
const ASPERAS = [
  'idiota', 'estupid', 'imbecil', 'tonto', 'tonta', 'ignorante', 'hereje', 'herejia', 'blasfem', 'mentiros',
  'falso profeta', 'falsa doctrina', 'apostata', 'callate', 'ridicul', 'basura', 'asco', 'odio', 'maldit',
  'vete al infierno', 'te vas a condenar', 'no sabes nada', 'no entiendes nada', 'que verguenza', 'hipocrita', 'fariseo',
];

/** ¿Suena áspero? Palabras duras o escrito todo en mayúsculas (gritar). */
export function suenaAspero(texto: string) {
  const letras = texto.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, '');
  const gritando = letras.length >= 12 && letras === letras.toUpperCase();
  return gritando || contiene(texto, ASPERAS);
}

/** La pausa: Santiago 1:19 (RV1909). */
export const PAUSA = {
  titulo: '¿Lo lees una vez más?',
  cita: 'Todo hombre sea pronto para oir, tardío para hablar, tardío para airarse.',
  ref: 'Santiago 1:19',
};
