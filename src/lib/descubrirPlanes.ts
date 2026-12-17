// «Descubrir planes» (/planes/descubrir): los planes de Zarza y los que publicó la comunidad en una sola lista, con
// temas, duración y búsqueda. «Porque terminaste…» se decide aquí, en el teléfono, con los planes que la persona ya
// terminó: no se manda nada al servidor.

import type { MyPlan } from './planes';
import type { PlanDef, PlanIcono } from './planesCatalogo';
import { type Categoria, type Duracion, type PlanUsuario, coincide, duracionDe, nombreCategoria, planUsuarioId } from './planUsuario';

export type PlanDescubrir = {
  /** El id en la app: «juan», «adviento» o «c-CODIGO». */
  id: string;
  titulo: string;
  descripcion: string;
  dias: number;
  /** En los de Zarza «a tu ritmo», `dias` son capítulos: los días dependen de los minutos que tenga la persona. */
  aTuRitmo?: boolean;
  categorias: Categoria[];
  icono: PlanIcono;
  /** De la comunidad: «zarza:<id>» o la dirección de su foto. Los de Zarza la buscan por su id. */
  portada?: string | null;
  /** Quien lo escribió (en los de la comunidad). */
  autor?: string;
  iglesia?: string | null;
  deZarza: boolean;
  destacado: boolean;
  /** Cuántos lo leen ahora (desde 3). */
  leyendo: number;
};

/** Los temas de los planes de Zarza (src/lib/planesCatalogo.ts). */
const TEMAS_ZARZA: Record<string, Categoria[]> = {
  juan: ['empezar', 'jesus', 'libros'],
  marcos: ['empezar', 'jesus', 'libros'],
  salmos: ['oracion', 'libros'],
  proverbios: ['jovenes', 'libros'],
  romanos: ['fe', 'libros'],
  genesis: ['libros'],
  nt: ['jesus', 'libros'],
  biblia: ['libros'],
  'paz-ansiedad': ['ansiedad'],
  'alma-abatida': ['dolor', 'ansiedad'],
  'esperanza-duelo': ['dolor'],
  'nunca-solo': ['dolor'],
  'libre-condenacion': ['fe'],
  'no-temas': ['ansiedad', 'fe'],
  libres: ['fe', 'jovenes'],
  predicadores: ['servir', 'fe'],
};

/** Los que Zarza pone arriba en Descubrir: un buen primer plan y los de la temporada. */
const DESTACADOS_ZARZA = new Set(['juan', 'paz-ansiedad', 'predicadores']);

/** Un capítulo al día en los de a tu ritmo: es solo para filtrar por duración. */
export function diasDePlanZarza(def: PlanDef, capitulos: (book: string) => number) {
  if (def.porDia) return def.porDia.length;
  return def.spec.reduce((n, [b, c]) => n + (c ? 1 : capitulos(b)), 0);
}

export function deZarza(def: PlanDef, capitulos: (book: string) => number, leyendo = 0): PlanDescubrir {
  return {
    id: def.id,
    titulo: def.title,
    descripcion: def.description,
    dias: diasDePlanZarza(def, capitulos),
    aTuRitmo: !def.season && !def.tema && !def.sermones && !def.porDia,
    categorias: def.season ? ['temporada'] : (TEMAS_ZARZA[def.id] ?? []),
    icono: def.icono,
    deZarza: true,
    destacado: DESTACADOS_ZARZA.has(def.id),
    leyendo,
  };
}

export function deComunidad(p: PlanUsuario): PlanDescubrir {
  return {
    id: planUsuarioId(p.codigo),
    titulo: p.titulo,
    descripcion: p.descripcion,
    dias: p.dias.length,
    categorias: p.categorias,
    icono: 'libro',
    portada: p.portada ?? null,
    autor: p.autor.nombre,
    iglesia: p.autor.iglesia,
    deZarza: false,
    destacado: !!p.destacado,
    leyendo: p.leyendo ?? 0,
  };
}

export type Filtro = { texto: string; categoria: Categoria | null; duracion: Duracion | null };

export function filtrar(planes: PlanDescubrir[], f: Filtro) {
  return planes.filter(
    (p) =>
      (!f.categoria || p.categorias.includes(f.categoria)) &&
      (!f.duracion || duracionDe(p.dias) === f.duracion) &&
      coincide(f.texto, [p.titulo, p.descripcion, p.autor ?? '', p.iglesia ?? '', ...p.categorias.map(nombreCategoria)]),
  );
}

/**
 * «Porque terminaste…»: los temas de los planes terminados (el último primero) y planes de esos temas que la persona
 * no ha empezado. Devuelve el plan que lo motiva y hasta 6 sugerencias.
 */
export function porqueTerminaste(mios: MyPlan[], planes: PlanDescubrir[]): { de: string; planes: PlanDescubrir[] } | null {
  const terminados = mios.filter((p) => p.finished).sort((a, b) => (b.finished ?? '').localeCompare(a.finished ?? ''));
  const empezados = new Set(mios.map((p) => p.def));
  for (const t of terminados) {
    const base = planes.find((p) => p.id === t.def);
    if (!base?.categorias.length) continue;
    const temas: Categoria[] = base.categorias.filter((c) => c !== 'libros' && c !== 'temporada');
    const sugeridos = planes
      .filter((p) => p.id !== base.id && !empezados.has(p.id) && p.categorias.some((c) => temas.includes(c)))
      .slice(0, 6);
    if (sugeridos.length) return { de: t.title, planes: sugeridos };
  }
  return null;
}

/** Destacados primero (los de la comunidad antes que los de Zarza) y luego los que más gente lee. */
export const ordenar = (planes: PlanDescubrir[]) =>
  [...planes].sort((a, b) => Number(b.destacado) - Number(a.destacado) || Number(a.deZarza) - Number(b.deZarza) || b.leyendo - a.leyendo);

/** «7 días» o, en los de a tu ritmo, «16 capítulos». */
export const duracionTexto = (p: Pick<PlanDescubrir, 'dias' | 'aTuRitmo'>) =>
  p.aTuRitmo ? `${p.dias} ${p.dias === 1 ? 'capítulo' : 'capítulos'}` : `${p.dias} ${p.dias === 1 ? 'día' : 'días'}`;
