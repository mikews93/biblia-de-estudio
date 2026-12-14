// Los estudios cortos que se mandan por mensaje cuando alguien comenta la palabra clave de un reel de Zarza
// («Comenta MESÓN y te mando el estudio»): zarzabiblia.com/estudio/meson. Cada uno amplía lo que dice el video, con
// los versículos para leer en contexto y un paso para seguir en Zarza. Los textos bíblicos no van aquí: se cargan en
// RV1909 al abrir la página (las traducciones con derechos no se guardan en el repositorio).
import datos from './estudiosReel.json';

export type BloqueEstudio =
  | { tipo: 'texto'; kicker: string; titulo: string; cuerpo: string; refs?: string[] }
  | {
      tipo: 'palabra';
      kicker: string;
      palabra: string;
      translit: string;
      strong: string;
      significa: string;
      cuerpo: string;
      refs?: string[];
    }
  | { tipo: 'posturas'; kicker: string; posturas: { titulo: string; cuerpo: string; refs?: string[] }[] }
  | { tipo: 'preguntas'; kicker: string; items: string[] };

export type AccionZarza = { etiqueta: string; ref?: string; ruta?: string };

/** Una fuente del estudio. Abre su lugar exacto dentro de Zarza (ruta o versículo); sin ninguno, es una obra impresa. */
export type FuenteEstudio = { titulo: string; detalle: string; ruta?: string; ref?: string };

/**
 * El plan corto de un estudio: lo que se manda por mensaje a quien comenta la palabra clave. Un capítulo al día con su
 * título, una pregunta para pensar y, si hay, un sermón clásico sobre ese pasaje (id de src/lib/sermones.ts).
 * `cap` es «libro.capítulo» (luk.2). Se abre en /planes/estudio-<palabra>.
 */
export type PlanEstudio = { descripcion: string; dias: { cap: string; titulo: string; pregunta: string; sermon?: string }[] };

export type EstudioReel = {
  serie: string;
  titulo: string;
  intro: string;
  bloques: BloqueEstudio[];
  zarza: { texto: string; acciones: AccionZarza[] };
  fuentes: FuenteEstudio[];
  plan?: PlanEstudio;
};

const ESTUDIOS = datos as unknown as Record<string, EstudioReel>;

/** El estudio de un reel por su palabra clave, sin mayúsculas ni tildes («MESÓN» → meson). */
export const claveEstudio = (slug: string) => slug.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function getEstudioReel(slug: string): EstudioReel | undefined {
  const clave = claveEstudio(slug);
  return Object.prototype.hasOwnProperty.call(ESTUDIOS, clave) ? ESTUDIOS[clave] : undefined;
}

export const estudiosReel = () => Object.keys(ESTUDIOS);

/** Id del plan de un estudio en «Planes» (/planes/estudio-meson). */
export const planEstudioId = (slug: string) => `estudio-${slug}`;
