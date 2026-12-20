// Los planes de Zarza «para leer con alguien» (Juan en 21 días, 40 días de amor) se eligen en un grupo como un plan de
// la comunidad: con un código fijo de 7 letras (PlanDef.juntos) y la fecha de inicio que quiera el grupo. Aquí se
// convierten en la misma forma que un plan propio (src/lib/planUsuario.ts), para el servidor y para la app.
import { PLANS, type PlanDef } from './planesCatalogo';
import type { PlanUsuario } from './planUsuario';

/** El plan de Zarza con ese código, si lo hay. */
export const planJuntos = (codigo: string): PlanDef | undefined => PLANS.find((p) => p.juntos === codigo);

/** Los códigos fijos empiezan por ZARZA: los planes de la gente nunca los toman (api/_planes.ts). */
export const esCodigoZarza = (codigo: string) => codigo.startsWith('ZARZA');

/** El plan de Zarza como un plan de la comunidad: un capítulo por día, con su título y su pregunta. */
export function comoPlanUsuario(def: PlanDef): PlanUsuario {
  return {
    codigo: def.juntos!,
    titulo: def.title,
    descripcion: def.description,
    categorias: def.id === 'amor-40' ? ['familia'] : ['jesus', 'empezar'],
    dias: def.spec.map(([libro, capitulo], i) => ({
      titulo: def.days?.[i] ?? '',
      lecturas: [[libro, capitulo ?? 1]],
      nota: '',
      pregunta: def.questions?.[i] ?? '',
    })),
    portada: null,
    autor: { nombre: 'Zarza', iglesia: null, foto: null },
    estado: 'publicado',
  };
}
