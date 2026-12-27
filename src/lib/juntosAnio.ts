// «La Biblia en un año» acompañados (Mike, 2026-12-27): quien invita a otros a leer, o lee con su grupo, también gana;
// quien llega invitado puede empezar donde va quien lo invitó y leer en grupo con esa persona; hay grupos abiertos con
// gente que no se conoce y que hace el plan; y en un grupo se le puede recordar la lectura del día a quien le falta.
// Lo usan la app y el servidor (api/_juntosAnio.ts), así que aquí no hay nada de React Native.

/** Cuántas personas caben en un grupo abierto: lo bastante para que siempre alguien lea, lo bastante pocas para conocerse. */
export const MAX_ABIERTO = 12;

/** Días leídos del plan para que un invitado cuente como «ya está leyendo» (una semana del plan: lunes a viernes). */
export const DIAS_INVITADO_ACTIVO = 5;

/** Invitados que leen y regalan un dramatizado extra cada uno (el tope del regalo). */
export const INVITADOS_CON_REGALO = 3;

/** Los dos tipos de grupo abierto: los de Modo Jóvenes van aparte. */
export type Abierto = 'todos' | 'jovenes';

/** Días hechos y el primero que falta, a partir de las lecturas leídas (índices) y los días del plan. */
export function avanceDelPlan(leidas: Iterable<number>, dias: number[][]) {
  const hecho = new Set(leidas);
  const completo = (d: number[]) => d.length > 0 && d.every((i) => hecho.has(i));
  const hechos = dias.filter(completo).length;
  const i = dias.findIndex((d) => !completo(d));
  return { hechos, siguiente: i === -1 ? null : i };
}

/** Los índices de lecturas leídas de un plan desde las claves sincronizadas («biblia-anio-2027/d/12» → 12). */
export function leidasDeClaves(planId: string, claves: string[]) {
  const pre = `${planId}/d/`;
  return claves.flatMap((c) => {
    if (!c.startsWith(pre)) return [];
    const n = Number(c.slice(pre.length));
    return Number.isInteger(n) && n >= 0 ? [n] : [];
  });
}

/** Quien ya lee (para el regalo de invitar). */
export const invitadoActivo = (hechos: number) => hechos >= DIAS_INVITADO_ACTIVO;

/** Cuántos dramatizados extra regalan los invitados que ya leen. */
export const regalosPorInvitar = (activos: number) => Math.min(Math.max(activos, 0), INVITADOS_CON_REGALO);

const primerNombre = (nombre: string) => nombre.trim().split(/\s+/)[0] || nombre.trim() || 'tu amigo';

/** El grupo de quien invita, donde lee con quienes llegaron con su enlace. */
export const nombreGrupoCon = (nombre: string) => `Leyendo con ${primerNombre(nombre)}`;

/** El nombre de un grupo abierto («Camino abierto 7»). */
export const nombreAbierto = (n: number, abierto: Abierto) => (abierto === 'jovenes' ? `Camino abierto joven ${n}` : `Camino abierto ${n}`);

/** El aviso que recibe quien no ha leído lo del día cuando alguien del grupo se lo recuerda. Nunca un reproche. */
export function avisoRecordar(quien: string, grupo: string, lectura: string | null) {
  return {
    title: `${primerNombre(quien)} te espera en la lectura de hoy`,
    body: lectura ? `${grupo}: hoy toca ${lectura}. Cuando puedas, aquí te esperamos.` : `${grupo}: cuando puedas, aquí te esperamos.`,
  };
}

/** El aviso a quien invitó, cuando alguien empieza el plan con su enlace. */
export function avisoEmpezo(quien: string) {
  return {
    title: `${primerNombre(quien)} empezó La Biblia en un año con tu invitación`,
    body: 'Ahora leen juntos en tu grupo. Cuando ya lleve una semana, te llega un regalo.',
  };
}

/** Lo que se dice de quien te invitó antes de empezar: «Ana va en el día 21». */
export function dondeVa(nombre: string, siguiente: number | null, hechos: number) {
  const n = primerNombre(nombre);
  if (siguiente === null) return hechos > 0 ? `${n} ya terminó La Biblia en un año` : `${n} te invita a La Biblia en un año`;
  if (siguiente === 0) return `${n} empieza La Biblia en un año contigo`;
  return `${n} va en el día ${siguiente + 1} de La Biblia en un año`;
}

/** El enlace para invitar al plan con el código de amistad de quien invita. */
export const enlacePlan = (origen: string, plan: string, codigo?: string | null) =>
  codigo ? `${origen}/planes/${plan}?de=${encodeURIComponent(codigo)}` : `${origen}/planes/${plan}`;

/** El mensaje para invitar al plan. */
export const mensajeInvitarPlan = (url: string) =>
  `Estoy leyendo La Biblia en un año en Zarza, en el orden de la historia. ¿Me acompañas? Puedes empezar donde voy y leemos juntos: ${url}`;
