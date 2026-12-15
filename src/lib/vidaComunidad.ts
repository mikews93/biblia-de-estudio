// Vida sin marcador (Mike, 2026-12-15: «alternativas sin volverlo no sano»): en vez de «12 me gusta», quién de tus
// amigos reaccionó y, de los demás, solo «alguien» o «varias personas» y hace cuánto. Nadie ve un número que comparar.
// Puro: lo prueba src/lib/vidaComunidad.test.ts.

type R = 'amen' | 'ore' | 'mehablo' | 'megusta';

export type AmigoReaccion = { nombre: string; reaccion: R };
export type Presencia = { ultima: string; varias: boolean; reaccion: R | null };
export type Respuesta = { autor: string; texto: string; amigo: boolean };

const VERBO: Record<R, [uno: string, varios: string]> = {
  amen: ['dijo Amén', 'dijeron Amén'],
  ore: ['oró por esto', 'oraron por esto'],
  mehablo: ['dice que le habló', 'dicen que les habló'],
  megusta: ['lo marcó', 'lo marcaron'],
};

/** «hace 5 min», «hace 3 h», «ayer»; nada si pasó hace más de 2 días (no hace falta decirlo). */
export function haceCuanto(iso: string, ahora = Date.now()): string | null {
  const min = Math.max(0, Math.round((ahora - Date.parse(iso)) / 60_000));
  if (isNaN(min)) return null;
  if (min < 2) return 'ahora mismo';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  if (h < 48) return 'ayer';
  return null;
}

/**
 * La línea de vida bajo una publicación, o null si nadie más reaccionó.
 * Con amigos: «Ana y Tomás dijeron Amén», «Ana dijo Amén y otras personas también».
 * Sin amigos: «Alguien oró por esto hace 5 min», «Varias personas dijeron Amén».
 */
export function lineaVida(amigos: AmigoReaccion[] | null | undefined, presencia: Presencia | null | undefined, ahora = Date.now()) {
  const lista = amigos ?? [];
  if (lista.length) {
    const r = lista.every((a) => a.reaccion === lista[0].reaccion) ? lista[0].reaccion : 'megusta';
    const nombres = lista.map((a) => a.nombre);
    const quienes = nombres.length === 1 ? nombres[0] : `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;
    const verbo = r === 'megusta' && lista.length > 1 ? 'reaccionaron' : VERBO[r][lista.length === 1 ? 0 : 1];
    // ¿Hay más gente aparte de estos amigos? Solo si «varias» y los amigos no son todos los que hay (no se sabe el
    // número: se dice «también» solo cuando hay al menos uno más seguro, es decir, varias y un solo amigo).
    const otros = presencia?.varias && lista.length === 1 ? ' y otras personas también' : '';
    return `${quienes} ${verbo}${otros}`;
  }
  if (!presencia) return null;
  const r = presencia.reaccion ?? 'megusta';
  const cuando = haceCuanto(presencia.ultima, ahora);
  if (presencia.varias) {
    const base = r === 'megusta' ? 'Varias personas reaccionaron' : `Varias personas ${VERBO[r][1]}`;
    return cuando && cuando !== 'ayer' ? `${base} · la última ${cuando}` : base;
  }
  return `Alguien ${VERBO[r][0]}${cuando ? ` ${cuando}` : ''}`;
}

/** Preguntas para cerrar un video de Zarza que no trae la suya: abren la conversación sin pedir un número. */
const PREGUNTAS_CIERRE = [
  '¿Qué te habló de este video?',
  '¿A quién le mandarías esto hoy?',
  '¿Qué harías distinto esta semana después de ver esto?',
  '¿Cuál fue la frase que te quedó?',
  '¿Por qué podemos orar contigo hoy?',
];

/**
 * La pregunta con la que termina un video de Zarza (Mike, 2026-12-15): si el texto del video ya trae una pregunta, esa;
 * si no, una de la lista, siempre la misma para el mismo video.
 */
export function preguntaDelVideo(texto: string | null | undefined, id: string): string {
  const propias = (texto ?? '').match(/¿[^?¿]{6,140}\?/g);
  if (propias?.length) return propias[propias.length - 1];
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PREGUNTAS_CIERRE[h % PREGUNTAS_CIERRE.length];
}
