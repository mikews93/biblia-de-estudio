// Planes que crea la gente (pedido de Mike, 2026-12-17): lo que comparten la app y el servidor (api/_planes.ts).
//
// Un plan propio es una lista de días; cada día lleva uno o más capítulos, un título, una reflexión de quien lo escribió
// y una pregunta opcional. Se guarda como borrador privado que se comparte por enlace (zarzabiblia.com/p/CODIGO) o en un
// grupo; para salir en «Descubrir» pasa por la revisión de quienes cuidan Zarza (/cuidar → Planes).
//
// En la app se lee como los planes de un tema (src/lib/planesCatalogo.ts): un día tras otro, sin fechas ni ritmo. Su id
// en «Mis planes» es «c-CODIGO».

import type { PlanDef } from './planesCatalogo';

export const CODIGO_PLAN = /^[A-HJ-NP-Z2-9]{7}$/;
export const LETRAS_PLAN = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const MAX_TITULO_PLAN = 60;
export const MAX_DESCRIPCION_PLAN = 400;
export const MAX_DIAS_PLAN = 60;
export const MAX_LECTURAS_DIA = 5;
export const MAX_TITULO_DIA = 70;
export const MAX_NOTA_DIA = 2000;
export const MAX_PREGUNTA_DIA = 240;
export const MAX_CATEGORIAS_PLAN = 3;
/** Planes que una persona puede tener esperando revisión a la vez. */
export const MAX_EN_REVISION = 3;
/** Reportes de personas distintas que ocultan un plan publicado hasta que alguien lo revise. */
export const REPORTES_OCULTAN_PLAN = 3;

export type Estado = 'borrador' | 'revision' | 'publicado' | 'rechazado' | 'retirado';

export type DiaPlan = {
  titulo: string;
  /** [libro, capítulo], en orden. */
  lecturas: [string, number][];
  /** La reflexión de quien escribió el plan. */
  nota: string;
  pregunta: string;
};

export type Categoria =
  | 'empezar'
  | 'jesus'
  | 'ansiedad'
  | 'dolor'
  | 'familia'
  | 'oracion'
  | 'fe'
  | 'jovenes'
  | 'servir'
  | 'libros'
  | 'temporada';

export const CATEGORIAS: { id: Categoria; nombre: string }[] = [
  { id: 'empezar', nombre: 'Para empezar' },
  { id: 'jesus', nombre: 'Conocer a Jesús' },
  { id: 'ansiedad', nombre: 'Paz y ansiedad' },
  { id: 'dolor', nombre: 'Dolor y duelo' },
  { id: 'familia', nombre: 'Familia y pareja' },
  { id: 'oracion', nombre: 'Oración' },
  { id: 'fe', nombre: 'Fe y dudas' },
  { id: 'jovenes', nombre: 'Jóvenes' },
  { id: 'servir', nombre: 'Servir y liderar' },
  { id: 'libros', nombre: 'Libros de la Biblia' },
  { id: 'temporada', nombre: 'Año cristiano' },
];

export const nombreCategoria = (c: string) => CATEGORIAS.find((x) => x.id === c)?.nombre ?? c;

/** Lo que vuelve el servidor de un plan propio. */
export type PlanUsuario = {
  codigo: string;
  titulo: string;
  descripcion: string;
  categorias: Categoria[];
  dias: DiaPlan[];
  /** La portada: «zarza:<id>» (una acuarela de Zarza, public/planes/) o la dirección de una foto subida o creada con IA. */
  portada?: string | null;
  /** Quien lo escribió: su nombre y, si lo puso en su perfil, su iglesia. */
  autor: { nombre: string; iglesia: string | null; foto: string | null };
  estado: Estado;
  /** Lo vio quien cuida Zarza y lo puso arriba en Descubrir. */
  destacado?: boolean;
  /** Solo para quien lo escribió: por qué no se publicó. */
  motivo?: string | null;
  /** Solo para quien lo escribió. */
  mio?: boolean;
  /** Cuántos lo leen (solo desde 3; sin nombres). */
  leyendo?: number;
  actualizado?: string;
};

/** El borrador que se edita en /planes/crear: lo mismo sin lo que pone el servidor. */
export type Borrador = Pick<PlanUsuario, 'titulo' | 'descripcion' | 'categorias' | 'dias' | 'portada'>;

/** «zarza:<id>» o una dirección (el servidor comprueba que la subió o la creó quien escribe el plan). */
export function limpiarPortada(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  if (/^zarza:[a-z0-9-]{1,40}$/.test(v)) return v;
  if (v.length <= 300 && /^(https:\/\/|\/(?!\/))[^\s"'<>]+$/.test(v)) return v;
  return null;
}

/** La portada de Zarza que hay detrás de «zarza:<id>», o null si es una foto. */
export const portadaDeZarza = (portada?: string | null) => (portada?.startsWith('zarza:') ? portada.slice(6) : null);

export const planUsuarioId = (codigo: string) => `c-${codigo}`;
export const codigoDePlanId = (id: string) => (id.startsWith('c-') && CODIGO_PLAN.test(id.slice(2)) ? id.slice(2) : null);

/** Lo que se escribe a mano en un enlace: mayúsculas, sin espacios ni letras que se confunden. */
export const limpiarCodigoPlan = (s: string) =>
  s
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 7);

const recortar = (v: unknown, max: number) =>
  (typeof v === 'string' ? v : '')
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max);

const BOOK = /^[1-3a-z][a-z]{2}$/;

/**
 * Deja un borrador en limpio y dice qué falta. `capitulos` es cuántos capítulos tiene cada libro (para no aceptar
 * Génesis 80). Lo usan el editor (para avisar) y el servidor (para no guardar lo que no vale).
 */
export function limpiarBorrador(raw: unknown, capitulos: Record<string, number>): { plan: Borrador; faltas: string[] } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const faltas: string[] = [];
  const titulo = recortar(r.titulo, MAX_TITULO_PLAN).replace(/\s+/g, ' ');
  const descripcion = recortar(r.descripcion, MAX_DESCRIPCION_PLAN);
  const categorias = (Array.isArray(r.categorias) ? r.categorias : [])
    .filter((c): c is Categoria => CATEGORIAS.some((x) => x.id === c))
    .filter((c, i, a) => a.indexOf(c) === i)
    .slice(0, MAX_CATEGORIAS_PLAN);
  const dias: DiaPlan[] = (Array.isArray(r.dias) ? r.dias : []).slice(0, MAX_DIAS_PLAN).map((d) => {
    const x = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>;
    const lecturas = (Array.isArray(x.lecturas) ? x.lecturas : [])
      .map((l): [string, number] | null => (Array.isArray(l) ? [String(l[0]), Number(l[1])] : null))
      .filter((l): l is [string, number] => !!l && BOOK.test(l[0]) && Number.isInteger(l[1]) && l[1] >= 1 && l[1] <= (capitulos[l[0]] ?? 0))
      .slice(0, MAX_LECTURAS_DIA);
    return {
      titulo: recortar(x.titulo, MAX_TITULO_DIA).replace(/\s+/g, ' '),
      lecturas,
      nota: recortar(x.nota, MAX_NOTA_DIA),
      pregunta: recortar(x.pregunta, MAX_PREGUNTA_DIA).replace(/\s+/g, ' '),
    };
  });
  if (titulo.length < 3) faltas.push('Ponle un título al plan.');
  if (descripcion.length < 10) faltas.push('Cuenta en una o dos frases de qué trata.');
  if (!dias.length) faltas.push('Añade al menos un día.');
  dias.forEach((d, i) => {
    if (!d.lecturas.length) faltas.push(`El día ${i + 1} no tiene lectura.`);
  });
  const portada = limpiarPortada(r.portada);
  return { plan: { titulo, descripcion, categorias, dias, portada }, faltas };
}

/** Para publicar en Descubrir hace falta algo más que un borrador: categorías y una reflexión o pregunta por día. */
export function faltasParaPublicar(plan: Borrador): string[] {
  const faltas: string[] = [];
  if (!plan.categorias.length) faltas.push('Elige al menos un tema para que lo encuentren.');
  const vacios = plan.dias.map((d, i) => (!d.nota && !d.pregunta ? i + 1 : 0)).filter(Boolean);
  if (vacios.length) {
    faltas.push(
      vacios.length === 1
        ? `El día ${vacios[0]} necesita una reflexión o una pregunta.`
        : `Los días ${vacios.join(', ')} necesitan una reflexión o una pregunta.`,
    );
  }
  return faltas;
}

/** Un plan propio como plan de la app: se lee un día tras otro, con los títulos, preguntas y reflexiones de su autor. */
export function defDePlanUsuario(p: Pick<PlanUsuario, 'codigo' | 'titulo' | 'descripcion' | 'dias' | 'autor' | 'portada'>): PlanDef {
  return {
    id: planUsuarioId(p.codigo),
    title: p.titulo,
    description: p.descripcion,
    icon: '✦',
    icono: 'libro',
    tema: 'comunidad',
    spec: p.dias.flatMap((d) => d.lecturas.map(([b, c]) => [b, c] as [string, number])),
    porDia: p.dias.map((d) => d.lecturas.length),
    days: p.dias.map((d) => d.titulo),
    questions: p.dias.map((d) => d.pregunta),
    notas: p.dias.map((d) => d.nota),
    autor: p.autor.nombre,
    portada: p.portada ?? undefined,
  };
}

/** Los capítulos de cada día a partir de la lista seguida y de cuántos lleva cada día. */
export function lecturasPorDia<T>(spec: T[], porDia: number[]): T[][] {
  const out: T[][] = [];
  porDia.reduce((desde, n) => (out.push(spec.slice(desde, desde + n)), desde + n), 0);
  return out;
}

/** «7 días», «1 día». */
export const diasTexto = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;

export type Duracion = 'corto' | 'medio' | 'largo';
export const DURACIONES: { id: Duracion; nombre: string }[] = [
  { id: 'corto', nombre: 'Hasta 7 días' },
  { id: 'medio', nombre: '1 a 4 semanas' },
  { id: 'largo', nombre: 'Más de un mes' },
];
export const duracionDe = (dias: number): Duracion => (dias <= 7 ? 'corto' : dias <= 30 ? 'medio' : 'largo');

/** Quita tildes y pasa a minúsculas, para buscar «oracion» y encontrar «Oración». */
export const sinTildes = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Si un plan responde a lo que se busca: todas las palabras en el título, la descripción, el autor o sus temas. */
export function coincide(texto: string, campos: string[]) {
  const palabras = sinTildes(texto).split(/\s+/).filter((w) => w.length > 1);
  if (!palabras.length) return true;
  const todo = sinTildes(campos.join(' '));
  return palabras.every((w) => todo.includes(w));
}

/** Un borrador vacío para empezar: un día sin nada. */
export const borradorVacio = (): Borrador => ({
  titulo: '',
  descripcion: '',
  categorias: [],
  dias: [{ titulo: '', lecturas: [], nota: '', pregunta: '' }],
  portada: null,
});

export const ESTADO_TEXTO: Record<Estado, string> = {
  borrador: 'Solo con enlace',
  revision: 'En revisión',
  publicado: 'En Descubrir',
  rechazado: 'No se publicó',
  retirado: 'Retirado',
};

type LibroBreve = { id: string; name: string; abbr?: string; chapters: number };

/**
 * Lo que se escribe para añadir una lectura: «Juan 3», «jn 3», «Juan 3-5» (tres capítulos), «Salmo 23», «1 Co 13» o
 * un libro corto entero («Rut», «Filipenses»: hasta 6 capítulos). Los versículos se ignoran: el plan cuenta capítulos.
 */
export function parseLecturas(input: string, books: LibroBreve[]): [string, number][] | null {
  const t = sinTildes(input).replace(/\s+/g, ' ').trim();
  const m = t.match(/^(.+?)\s*(?:(\d+)(?:\s*[:.]\s*\d+(?:\s*[-–]\s*\d+)?|\s*[-–]\s*(\d+))?)?$/);
  if (!m) return null;
  const nombre = m[1].replace(/^(\d)\s*/, '$1 ').replace(/\.$/, '').trim();
  const libro =
    books.find((b) => sinTildes(b.name) === nombre || (b.abbr && sinTildes(b.abbr).replace(/\.$/, '') === nombre) || b.id === nombre) ??
    (/^salmos?$/.test(nombre) ? books.find((b) => b.id === 'psa') : undefined) ??
    (nombre.length >= 2 ? books.find((b) => sinTildes(b.name).startsWith(nombre)) : undefined);
  if (!libro) return null;
  if (!m[2]) return libro.chapters <= 6 ? Array.from({ length: libro.chapters }, (_, i) => [libro.id, i + 1]) : null;
  const desde = Number(m[2]);
  const hasta = m[3] ? Number(m[3]) : desde;
  if (desde < 1 || hasta < desde || hasta > libro.chapters || hasta - desde >= MAX_LECTURAS_DIA) return null;
  return Array.from({ length: hasta - desde + 1 }, (_, i) => [libro.id, desde + i]);
}
