// Compartir con enlace un estudio o una conversación con la IA (zarzabiblia.com/e/<id>): lo que no depende de la app y
// lo usan igual la app y el servidor (api/_compartidos.ts, api/_firma.ts). La versión «En corto» se arma en el
// servidor, después de comprobar la firma de cada respuesta, para que nadie publique un texto inventado.

import { separar } from './preguntarTexto';

/** De dónde sale lo compartido: cambia la etiqueta de la página y lo que la persona puede abrir en la app. */
export type TipoCompartido = 'pregunta' | 'devocional' | 'profundo' | 'palabra' | 'podcast' | 'taller';
export const TIPOS: TipoCompartido[] = ['pregunta', 'devocional', 'profundo', 'palabra', 'podcast', 'taller'];

/** Completa o «En corto»: lo esencial de cada respuesta (la primera idea de cada parte), más fácil de leer en el teléfono. */
export type Forma = 'corto' | 'completo';

export type FuenteFirmable = { n: number; label: string; ref?: string; url?: string; nota?: string };

/** `firma` solo la llevan las respuestas guardadas enteras en el dispositivo; lo publicado ya no la tiene. */
export type TurnoCompartido = { role: 'user' | 'assistant'; text: string; sources?: FuenteFirmable[]; firma?: string };

/** El pasaje del estudio, para abrirlo en la app y para la página que leen los buscadores. */
export type PasajeCompartido = { book: string; chapter: number; verse?: number; hasta?: number };

/** Lo que guarda el servidor y lee quien abre el enlace. */
export type EstudioCompartido = {
  id: string;
  tipo: TipoCompartido;
  titulo: string;
  forma: Forma;
  pasaje?: PasajeCompartido | null;
  version?: string | null;
  turnos: TurnoCompartido[];
  /** El nombre de quien lo compartió, si eligió mostrarlo. */
  autor?: string | null;
  creado: string;
};

export const ETIQUETA: Record<TipoCompartido, string> = {
  pregunta: 'Pregúntale a la Biblia',
  devocional: 'Devocional',
  profundo: 'Estudio profundo',
  palabra: '¿Por qué esta palabra?',
  podcast: 'Preguntas del pódcast',
  taller: 'Taller',
};

export const MAX_TITULO = 140;
export const MAX_TURNOS = 24;
export const MAX_TEXTO = 24_000;
/** Lo más que ocupa una respuesta «En corto». */
const MAX_CORTO = 1600;

/** El texto que se firma: la respuesta y sus fuentes, con los mismos campos en la app y en el servidor. */
export function canonico(texto: string, fuentes: readonly FuenteFirmable[] = []): string {
  const f = fuentes.map((s) => [s.n, s.label ?? '', s.ref ?? '', s.url ?? '', s.nota ?? '']);
  return `zarza-respuesta\u0000${texto.trim()}\u0000${JSON.stringify(f)}`;
}

const TITULO = /^#{1,3}\s+/;
const MARCA = /^⟪[^⟪⟫\n]{3,60}⟫$/;
const LISTA = /^\s*(?:[-*•]|\d+[.)])\s+/;

/**
 * Lo esencial de una respuesta: cada parte con su título, su primer párrafo (y el versículo que lo abre, si empieza
 * con uno) y como mucho tres puntos de una lista. Sin las sugerencias «Sigue:». Corta en MAX_CORTO, siempre al final
 * de un bloque.
 */
export function resumir(texto: string): string {
  const { cuerpo } = separar(texto);
  type Parte = { titulo?: string; bloques: string[][] };
  const partes: Parte[] = [{ bloques: [] }];
  let bloque: string[] = [];
  const cerrar = () => {
    if (bloque.length) partes[partes.length - 1].bloques.push(bloque);
    bloque = [];
  };
  for (const linea of cuerpo.split('\n')) {
    if (TITULO.test(linea)) {
      cerrar();
      partes.push({ titulo: linea.trim(), bloques: [] });
    } else if (!linea.trim()) cerrar();
    else bloque.push(linea);
  }
  cerrar();

  const salida: string[] = [];
  let largo = 0;
  for (const p of partes) {
    const elegidos: string[] = [];
    for (const b of p.bloques) {
      if (b.every((l) => MARCA.test(l.trim()))) {
        // Un versículo que abre la parte va con el párrafo que lo explica.
        if (!elegidos.length) elegidos.push(b.join('\n'));
        continue;
      }
      const puntos = b.filter((l) => LISTA.test(l));
      elegidos.push(puntos.length >= 2 ? [...b.filter((l) => !LISTA.test(l)).slice(0, 1), ...puntos.slice(0, 3)].join('\n') : b.join('\n'));
      break;
    }
    if (!elegidos.length && !p.titulo) continue;
    const trozo = [p.titulo, ...elegidos].filter(Boolean).join('\n\n');
    if (largo && largo + trozo.length > MAX_CORTO) break;
    salida.push(trozo);
    largo += trozo.length;
  }
  // Una parte con título y nada más al final no dice nada.
  while (salida.length && TITULO.test(salida[salida.length - 1]) && !salida[salida.length - 1].includes('\n')) salida.pop();
  return salida.join('\n\n').trim() || cuerpo.trim();
}

/** Solo las fuentes que el texto cita (⟦n⟧). */
export function citadas<F extends { n: number }>(texto: string, fuentes: readonly F[] = []): F[] {
  const usadas = new Set([...texto.matchAll(/⟦(\d+)⟧/g)].map((m) => Number(m[1])));
  return fuentes.filter((f) => usadas.has(f.n));
}

/** Las respuestas como se publican: sin «Sigue:», y en corto si se eligió; con solo las fuentes que se citan. */
export function publicar(turnos: TurnoCompartido[], forma: Forma): TurnoCompartido[] {
  return turnos.map((t) => {
    if (t.role === 'user') return { role: 'user', text: t.text.trim() };
    const text = forma === 'corto' ? resumir(t.text) : separar(t.text).cuerpo.trim();
    const sources = citadas(text, t.sources ?? []);
    return { role: 'assistant', text, ...(sources.length ? { sources } : {}) };
  });
}

/** El texto sin marcas, para la vista previa de WhatsApp y los buscadores. */
export function textoPlano(md: string): string {
  return md
    .replace(/\s*⟦\d+⟧/g, '')
    .replace(/⦅[^⦆]*⦆/g, '')
    .replace(/⟪([^⟫]+)⟫/g, '$1')
    .replace(/^#{1,3}\s+.*$/gm, '')
    .replace(/^\s*(?:[-*•]|\d+[.)])\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Una o dos frases de la primera respuesta, hasta unos 180 caracteres. */
export function descripcion(turnos: TurnoCompartido[]): string {
  const primera = turnos.find((t) => t.role === 'assistant');
  const plano = textoPlano(primera ? separar(primera.text).cuerpo : '');
  if (plano.length <= 180) return plano;
  const corte = plano.slice(0, 180);
  const punto = Math.max(corte.lastIndexOf('. '), corte.lastIndexOf('? '));
  return (punto > 80 ? corte.slice(0, punto + 1) : corte.replace(/\s+\S*$/, '') + '…').trim();
}

/** El id del enlace: 8 letras y números, sin los que se confunden al dictarlos (0/O, 1/l/I). */
export const ID_COMPARTIDO = /^[a-km-zA-HJ-NP-Z2-9]{8}$/;
