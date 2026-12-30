// La hoja libre del Taller (Mike, 2026-12-28: «una hoja en blanco y empezar bocetos, y dar la opción para preguntar y
// copiar, introducir dentro de esa hoja»). Quien prepara escribe de corrido; un «Punto» parte el mensaje, como los
// títulos de Logos. La hoja se guarda en bloques, y de ella salen las `secciones` de siempre para que Presentar, el
// documento, el evento de iglesia, el reto y la célula en vivo sigan leyendo lo mismo. Los mensajes de antes se abren
// convertidos en hoja (seccionesAHoja).

import type { Seccion, Tipo } from './taller';

export type TipoBloque = 'texto' | 'punto' | 'versiculo' | 'nota' | 'pregunta' | 'dinamica' | 'anuncio';

export type Bloque = {
  id: string;
  tipo: TipoBloque;
  /** Lo escrito. En un punto, su título; en un versículo, el texto del versículo. */
  texto: string;
  /** Solo versículos: la cita («Lucas 15:20»). */
  cita?: string;
  /** Solo dinámicas: el id del catálogo (src/lib/dinamicas.ts). */
  dinamica?: string;
};

let n = 0;
export const idBloque = () => `b${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const bloque = (tipo: TipoBloque, texto = '', extra: Partial<Bloque> = {}): Bloque => ({ id: idBloque(), tipo, texto, ...extra });

/** Cómo empieza una hoja nueva según lo que eligió en el inicio del Taller. */
export function hojaInicial(forma: 'blanco' | 'sermon' | 'encuentro'): Bloque[] {
  if (forma === 'sermon') return [bloque('texto'), bloque('punto'), bloque('texto'), bloque('punto'), bloque('texto'), bloque('punto'), bloque('texto')];
  if (forma === 'encuentro')
    return [bloque('punto', 'Conectar'), bloque('pregunta'), bloque('punto', 'El texto'), bloque('texto'), bloque('punto', 'Para la vida'), bloque('pregunta')];
  return [bloque('texto')];
}

const MINUTOS: Record<Tipo, number> = { sermon: 7, encuentro: 10, reflexion: 3 };

/** Un versículo como queda en el texto de la sección: «…» (Lucas 15:20). Presentar reconoce la cita entre paréntesis. */
export const versiculoEnTexto = (b: Pick<Bloque, 'texto' | 'cita'>) => {
  const t = b.texto.trim();
  const c = b.cita?.trim();
  if (!t) return c ?? '';
  return c ? `«${t}» (${c})` : `«${t}»`;
};
/** Un párrafo entre corchetes es una nota para quien prepara (como notaPropia de src/lib/presentador.ts). */
const notaPropia = (p: string) => p.trim().match(/^\[([^[\]]+)\]$/)?.[1].trim() ?? null;
const VERSICULO = /^«([\s\S]+)»\s*\(([^()]+\d[^()]*)\)$/;

/**
 * Las secciones que salen de la hoja. Lo de antes del primer punto es la introducción (o todo el mensaje, si no hay
 * puntos); cada punto abre una sección. Lo que no se ve en la hoja (minutos, quién guía, el apoyo de un tema) se conserva
 * de la sección anterior con el mismo id.
 */
export function hojaASecciones(hoja: Bloque[], previas: Seccion[], tipo: Tipo): { secciones: Seccion[]; anuncios: string } {
  const porId = new Map(previas.map((s) => [s.id, s]));
  const hayPuntos = hoja.some((b) => b.tipo === 'punto');
  const introPrevia = previas.find((s) => /introducci/i.test(s.titulo)) ?? (hayPuntos ? undefined : previas[0]);
  type Armando = { id: string; titulo: string; parrafos: string[]; preguntas: string[]; dinamica?: string; intro?: boolean };
  const partes: Armando[] = [{ id: introPrevia?.id ?? 'intro', titulo: hayPuntos ? 'Introducción' : 'El mensaje', parrafos: [], preguntas: [], intro: true }];
  const anuncios: string[] = [];
  let puntos = 0;
  for (const b of hoja) {
    const actual = partes[partes.length - 1];
    const t = b.texto.trim();
    if (b.tipo === 'punto') {
      puntos++;
      partes.push({ id: b.id, titulo: t || `Punto ${puntos}`, parrafos: [], preguntas: [] });
    } else if (b.tipo === 'texto') {
      if (t) actual.parrafos.push(t);
    } else if (b.tipo === 'versiculo') {
      const v = versiculoEnTexto(b);
      if (v) actual.parrafos.push(v);
    } else if (b.tipo === 'nota') {
      if (t) actual.parrafos.push(`[${t.replace(/[[\]]/g, '')}]`);
    } else if (b.tipo === 'pregunta') {
      if (t) actual.preguntas.push(t);
    } else if (b.tipo === 'dinamica') {
      if (b.dinamica) actual.dinamica = b.dinamica;
    } else if (b.tipo === 'anuncio') {
      if (t) anuncios.push(t);
    }
  }
  const [intro, ...resto] = partes;
  const vaciaIntro = !intro.parrafos.length && !intro.preguntas.length && !intro.dinamica;
  const usadas = vaciaIntro && resto.length ? resto : partes;
  const secciones = usadas.map((p): Seccion => {
    const antes = porId.get(p.id);
    const mismaDinamica = !!p.dinamica && antes?.dinamica === p.dinamica;
    return {
      id: p.id,
      titulo: p.titulo,
      ayuda: antes?.ayuda ?? '',
      texto: p.parrafos.join('\n\n'),
      minutos: antes?.minutos ?? (p.intro ? 3 : MINUTOS[tipo]),
      ...(p.preguntas.length && { paraGrupo: p.preguntas.join('\n') }),
      ...(antes?.responsable && { responsable: antes.responsable }),
      ...(p.dinamica && { dinamica: p.dinamica, dinamicaElegida: mismaDinamica ? (antes?.dinamicaElegida ?? true) : true }),
      ...(mismaDinamica && antes?.dinamicaPasos && { dinamicaPasos: antes.dinamicaPasos }),
      ...(antes?.apoyo && { apoyo: antes.apoyo }),
    };
  });
  return { secciones, anuncios: anuncios.join('\n') };
}

/** Un mensaje de antes (con secciones y sin hoja) como hoja, para seguir escribiéndolo ahí. */
export function seccionesAHoja(m: { secciones: Seccion[]; observacion?: string; anuncios?: string }): Bloque[] {
  const out: Bloque[] = [];
  if (m.observacion?.trim()) out.push(bloque('nota', m.observacion.trim()));
  m.secciones.forEach((s, i) => {
    const esIntro = i === 0 && (/introducci/i.test(s.titulo) || (m.secciones.length === 1 && s.titulo === 'El mensaje'));
    if (!esIntro) out.push({ id: s.id, tipo: 'punto', texto: s.titulo });
    if (s.dinamica) out.push(bloque('dinamica', '', { dinamica: s.dinamica }));
    for (const p of s.texto.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)) {
      const nota = notaPropia(p);
      const v = p.match(VERSICULO);
      out.push(nota !== null ? bloque('nota', nota) : v ? bloque('versiculo', v[1].trim(), { cita: v[2].trim() }) : bloque('texto', p));
    }
    if (s.claves?.trim()) out.push(bloque('texto', s.claves.trim()));
    for (const q of (s.paraGrupo ?? '').split('\n').map((x) => x.trim()).filter(Boolean)) out.push(bloque('pregunta', q));
  });
  for (const a of (m.anuncios ?? '').split('\n').map((x) => x.trim()).filter(Boolean)) out.push(bloque('anuncio', a));
  return out.length ? out : [bloque('texto')];
}

/** Pone bloques después de otro (o al final), y quita el bloque de texto vacío donde estaba el cursor si sobra. */
export function insertar(hoja: Bloque[], despuesDe: string | null, nuevos: Bloque[]): Bloque[] {
  const i = despuesDe ? hoja.findIndex((b) => b.id === despuesDe) : -1;
  if (i < 0) return [...hoja, ...nuevos];
  const aqui = hoja[i];
  const reemplaza = aqui.tipo === 'texto' && !aqui.texto.trim();
  return [...hoja.slice(0, reemplaza ? i : i + 1), ...nuevos, ...hoja.slice(i + 1)];
}

/** Un punto con todo lo que tiene debajo, hasta el siguiente punto. */
function tramo(hoja: Bloque[], id: string): [number, number] {
  const i = hoja.findIndex((b) => b.id === id);
  if (i < 0) return [-1, -1];
  let fin = i + 1;
  while (fin < hoja.length && hoja[fin].tipo !== 'punto') fin++;
  return [i, fin];
}

/** Sube o baja un punto con lo que lleva debajo, saltando un punto entero. La introducción no se mueve. */
export function moverPunto(hoja: Bloque[], id: string, dir: -1 | 1): Bloque[] {
  const [i, fin] = tramo(hoja, id);
  if (i < 0 || hoja[i].tipo !== 'punto') return hoja;
  const puntos = hoja.map((b, k) => (b.tipo === 'punto' ? k : -1)).filter((k) => k >= 0);
  const pos = puntos.indexOf(i);
  const otro = puntos[pos + dir];
  if (otro === undefined) return hoja;
  const [oi, ofin] = tramo(hoja, hoja[otro].id);
  const este = hoja.slice(i, fin);
  const aquel = hoja.slice(oi, ofin);
  return dir < 0 ? [...hoja.slice(0, oi), ...este, ...aquel, ...hoja.slice(fin)] : [...hoja.slice(0, i), ...aquel, ...este, ...hoja.slice(ofin)];
}

/** La respuesta de la IA como bloques de la hoja: párrafos sin marcas, y las fuentes en una nota solo para quien prepara. */
export function bloquesDeRespuesta(md: string, sources: { n: number; label: string }[] = []): Bloque[] {
  const citadas = new Set([...md.matchAll(/⟦(\d+)⟧/g)].map((x) => Number(x[1])));
  const limpio = (s: string) =>
    s
      .replace(/\s*⟦\d+⟧/g, '')
      .replace(/⦅[^⦆]*⦆/g, '')
      .replace(/⟪([^⟫]+)⟫/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/(^|\s)\*([^*]+)\*/g, '$1$2')
      .replace(/^#{1,4}\s+/, '')
      .replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '')
      .trim();
  const out: Bloque[] = [];
  for (const parrafo of md.split(/\n\s*\n/)) {
    const lineas = parrafo.split('\n').filter((l) => l.trim());
    const lista = lineas.length > 1 && lineas.every((l) => /^\s*(?:[-*•]|\d+[.)])\s+/.test(l));
    for (const t of lista ? lineas.map(limpio) : [limpio(lineas.map((l) => l.trim()).join(' '))]) {
      if (t) out.push(bloque(/\?\s*$/.test(t) && lista ? 'pregunta' : 'texto', t));
    }
  }
  const fuentes = sources.filter((s) => citadas.has(s.n)).map((s) => s.label);
  if (fuentes.length) out.push(bloque('nota', `Fuentes: ${fuentes.join('; ')}`));
  return out;
}

/** La respuesta como texto para copiar: sin marcas, con las fuentes al final. */
export function textoDeRespuesta(md: string, sources: { n: number; label: string }[] = []): string {
  return bloquesDeRespuesta(md, sources)
    .map((b) => (b.tipo === 'pregunta' ? `- ${b.texto}` : b.texto))
    .join('\n\n');
}

/** Lo escrito de corrido, para las miniaturas de «Recientes» y la búsqueda. */
export function resumenDeHoja(hoja: Bloque[], max = 160): string {
  const t = hoja
    .filter((b) => b.tipo === 'texto' || b.tipo === 'versiculo')
    .map((b) => b.texto.trim())
    .filter(Boolean)
    .join(' ');
  return t.length > max ? `${t.slice(0, max).replace(/\s+\S*$/, '')}…` : t;
}

export const puntosDe = (hoja: Bloque[]) => hoja.filter((b) => b.tipo === 'punto');

/** I, II, III… para numerar los puntos como en un manuscrito. */
export function romano(n: number): string {
  const tabla: [number, string][] = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '';
  for (const [v, r] of tabla) {
    while (n >= v) {
      out += r;
      n -= v;
    }
  }
  return out || String(n);
}
