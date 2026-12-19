// Orar en el devocional sin escribir (Mike, 2026-12-18: «orar por escrito no se siente muy bien»; solo 2 de 54
// devocionales traían la oración escrita). Cada pista se ora en su pantalla y se sigue con «Amén»; en «Pide» se tocan
// pedidos cortos, que van al diario de oración (src/lib/oraciones.ts).

/** El orden en que se ora (ACTS): primero quién es Dios, al final lo que se necesita. */
export const ORDEN_ORA = ['Adora', 'Confiesa', 'Agradece', 'Pide'] as const;

/** Pedidos para tocar en «Pide». Cortos, como títulos del diario de oración. */
export const PEDIDOS = [
  'Por mi familia',
  'Por alguien que me cuesta',
  'Por paz',
  'Por mi trabajo o estudio',
  'Por mi salud',
  'Por mi iglesia',
  'Por alguien que no conoce a Jesús',
];

export function ordenarPistas<T extends { label: string }>(pistas: T[]): T[] {
  const lugar = (l: string) => {
    const i = (ORDEN_ORA as readonly string[]).indexOf(l);
    return i < 0 ? ORDEN_ORA.length : i;
  };
  return [...pistas].sort((a, b) => lugar(a.label) - lugar(b.label));
}

const llave = (s: string) => s.trim().toLocaleLowerCase('es');

/**
 * Qué hacer con los pedidos tocados: los que ya están abiertos en el diario de oración (mismo título, sin respuesta)
 * se acompañan con el versículo; los demás se crean una sola vez.
 */
export function repartirPedidos(
  elegidos: string[],
  existentes: { id: string; titulo: string; respondida?: unknown }[],
): { acompanar: string[]; crear: string[] } {
  const acompanar: string[] = [];
  const crear: string[] = [];
  const vistos = new Set<string>();
  for (const e of elegidos) {
    const k = llave(e);
    if (!k || vistos.has(k)) continue;
    vistos.add(k);
    const abierta = existentes.find((o) => !o.respondida && llave(o.titulo) === k);
    if (abierta) acompanar.push(abierta.id);
    else crear.push(e.trim());
  }
  return { acompanar, crear };
}
