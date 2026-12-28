// Los sellos de «La Biblia en un año, juntos» (Mike, 2026-12-27: «a los hitos se les puede dar más cariño» y sellos
// para quien va haciendo el plan y para quien lo termina). Como el plan va en el orden de la historia, cada sello marca
// una etapa de esa historia: la luz del primer día, las estrellas de Abraham, el mar abierto, las tablas, la tierra,
// el arpa de David, la mitad, el Sol de justicia, la tumba vacía, el barco de Pablo y el Alfa y la Omega al final.
//
// Se ganan por días leídos del plan (cualquier día, en el orden que sea: lo atrasado también cuenta), con una huella
// «anio-dia:<plan>.<día>» por día completo. Las deja useHuellasGuardadas (src/components/Celebracion.tsx).
import { definirSellos, huellasDe, type Dibujo, type Sello, useSellos } from './sellos';

export const PLAN_BIBLIA_ANIO = 'biblia-anio';
export const FAMILIA_BIBLIA_ANIO = 'biblia-anio';

/** Un hito del camino: el sello y en qué punto de la historia queda. */
export type HitoHistoria = {
  /** Días del plan leídos para ganarlo. */
  dia: number;
  /** Dónde va la historia ese día («Génesis 50»). */
  lugar: string;
  sello: Sello;
};

const v = (ref: string, book: string, chapter: number, verse: number, texto: string) => ({ ref, book, chapter, verse, texto });
const ir = { label: 'Seguir con La Biblia en un año', href: `/planes/${PLAN_BIBLIA_ANIO}` };

const hito = (
  dia: number,
  lugar: string,
  id: string,
  titulo: string,
  logro: string,
  dibujo: Dibujo,
  versiculo: Sello['versiculo'],
): HitoHistoria => ({
  dia,
  lugar,
  sello: {
    id: `anio-${id}`,
    familia: FAMILIA_BIBLIA_ANIO,
    titulo,
    como: dia === 1 ? 'Lee el primer día de La Biblia en un año.' : `Lee ${dia} días de La Biblia en un año.`,
    logro,
    tipo: 'anio-dia',
    meta: dia,
    dibujo,
    versiculo,
    ir,
    publico: 'todos',
  },
});

// Los días salen de src/lib/planCronologico.ts (261 días): Job empieza el 3, Génesis 12 el 9, Éxodo el 19, Levítico el
// 29, Josué el 55, Rut el 67, Salmos el 90, Isaías el 131, Malaquías el 195, Mateo el 196, Hechos el 223 y
// Apocalipsis el 258. Versículos en la RV1909 (dominio público).
export const HITOS_HISTORIA: HitoHistoria[] = [
  hito(1, 'Génesis 1–5', 'luz', 'Sea la luz', 'Empezaste La Biblia en un año por el principio.', 'luz',
    v('Génesis 1:3', 'gen', 1, 3, 'Y dijo Dios: Sea la luz: y fué la luz.')),
  hito(5, 'Job', 'semana', 'Lámpara a mis pies', 'Leíste tu primera semana de La Biblia en un año.', 'lampara',
    v('Salmos 119:105', 'psa', 119, 105, 'Lámpara es á mis pies tu palabra, y lumbrera á mi camino.')),
  hito(18, 'Génesis 50', 'estrellas', 'Como las estrellas', 'Acompañaste a Abraham, Isaac, Jacob y José.', 'estrellas',
    v('Génesis 15:5', 'gen', 15, 5, 'Mira ahora á los cielos, y cuenta las estrellas, si las puedes contar. Y le dijo: Así será tu simiente.')),
  hito(28, 'Éxodo 40', 'mar', 'Por en medio del mar', 'Saliste de Egipto con Israel.', 'mar',
    v('Éxodo 14:22', 'exo', 14, 22, 'Los hijos de Israel entraron por medio de la mar en seco, teniendo las aguas como muro á su diestra y á su siniestra.')),
  hito(54, 'Deuteronomio 34', 'ley', 'La Ley entera', 'Leíste los cinco libros de Moisés.', 'tablas',
    v('Deuteronomio 6:6', 'deu', 6, 6, 'Y estas palabras que yo te mando hoy, estarán sobre tu corazón.')),
  hito(66, 'Jueces 21', 'tierra', 'Todo se cumplió', 'Entraste con Israel a la tierra prometida.', 'racimo',
    v('Josué 21:45', 'jos', 21, 45, 'No faltó palabra de todas las buenas que habló Jehová á la casa de Israel; todo se cumplió.')),
  hito(95, 'Salmos', 'david', 'Conforme a su corazón', 'Caminaste con David, de los pastos al trono.', 'arpa',
    v('1 Samuel 16:7', '1sa', 16, 7, 'Porque Jehová mira no lo que el hombre mira; pues que el hombre mira lo que está delante de sus ojos, mas Jehová mira el corazón.')),
  hito(131, 'Isaías 1–5', 'mitad', 'Mitad del camino', 'Llegaste a la mitad de La Biblia en un año.', 'camino',
    v('Filipenses 1:6', 'php', 1, 6, 'El que comenzó en vosotros la buena obra, la perfeccionará hasta el día de Jesucristo.')),
  hito(195, 'Malaquías 4', 'antiguo', 'El Sol de justicia', 'Leíste todo el Antiguo Testamento.', 'sol',
    v('Malaquías 4:2', 'mal', 4, 2, 'Mas á vosotros los que teméis mi nombre, nacerá el Sol de justicia, y en sus alas traerá salud.')),
  hito(222, 'Juan 21', 'evangelios', 'Ha resucitado', 'Leíste los cuatro evangelios.', 'tumba',
    v('Lucas 24:6', 'luk', 24, 6, 'No está aquí, mas ha resucitado.')),
  hito(249, '1 Pedro 5', 'iglesia', 'Hasta lo último de la tierra', 'Seguiste a la iglesia de Jerusalén a Roma.', 'barco',
    v('Hechos 1:8', 'act', 1, 8, 'Y me seréis testigos en Jerusalem, y en toda Judea, y Samaria, y hasta lo último de la tierra.')),
  hito(261, 'Apocalipsis 22', 'completa', 'Del principio al fin', 'Leíste toda la Biblia, de Génesis a Apocalipsis.', 'alfaomega',
    v('Apocalipsis 22:13', 'rev', 22, 13, 'Yo soy Alpha y Omega, principio y fin, el primero y el último.')),
];

definirSellos(
  HITOS_HISTORIA.map((h) => h.sello),
  [{ id: FAMILIA_BIBLIA_ANIO, titulo: 'La Biblia en un año', subtitulo: 'Toda la historia, de la luz del principio al Alfa y la Omega' }],
);

/** El hito que se acaba de alcanzar con `hechos` días leídos (para celebrarlo en la pantalla del plan). */
export const hitoAlcanzado = (hechos: number) => HITOS_HISTORIA.find((h) => h.dia === hechos) ?? null;

/** Los días completos de un plan, como huellas: un día cuenta cuando se leyeron todos sus capítulos. */
export function diasCompletos(done: Record<number, string>, dias: number[][]) {
  return dias.flatMap((caps, i) => (caps.length && caps.every((c) => !!done[c]) ? [i] : []));
}

export function huellasBibliaAnio(plan: { id: string; done: Record<number, string> }, dias: number[][]) {
  return huellasDe(
    'anio-dia',
    diasCompletos(plan.done, dias).map((i) => `${plan.id}.${i}`),
  );
}

/** Cuántos sellos del camino lleva quien usa la app (0 a 12): el aro de su foto. */
export function useCaminoPropio() {
  const s = useSellos();
  return Object.keys(s.ganados).filter((id) => id.startsWith('anio-')).length;
}
