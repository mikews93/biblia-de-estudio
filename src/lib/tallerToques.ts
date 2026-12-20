// Empezar el Taller tocando (hilo de la psicología de los retos, boceto D, 2026-12-19): 17 de 38 personas entraron a
// «Preparar» y se fueron sin escribir. Ahora las primeras decisiones son toques (para quién, qué viven, en qué tono) y
// la barra ya marca avance antes de la primera palabra. Los toques se guardan como una primera línea del texto
// («Para quién: …»), así viajan a la IA y se recuerdan al volver, sin otro campo que guardar.

export const PARA_QUIEN = ['Jóvenes', 'Adultos', 'Familias', 'Mujeres', 'Hombres', 'Niños', 'Toda la iglesia', 'Personas nuevas'] as const;
export const VIVEN = [
  'Ansiedad',
  'Duelo',
  'Dudas',
  'Gratitud',
  'Un pecado que se repite',
  'Relaciones rotas',
  'Trabajo y dinero',
  'Fe que se enfría',
  'Esperanza',
] as const;
export const TONOS = ['Cercano', 'Consolador', 'Desafiante', 'Enseñanza'] as const;

export type Toques = { para: string[]; viven: string[]; tono: string | null };
export const SIN_TOQUES: Toques = { para: [], viven: [], tono: null };

const MARCA = 'Para quién:';

/** La línea que resume los toques, o '' si no hay ninguno. */
export function lineaToques(t: Toques) {
  if (!t.para.length && !t.viven.length && !t.tono) return '';
  const partes = [
    `${MARCA} ${t.para.length ? t.para.join(', ') : 'sin decir'}.`,
    t.viven.length ? `Lo que viven: ${t.viven.join(', ').toLowerCase()}.` : '',
    t.tono ? `Tono: ${t.tono.toLowerCase()}.` : '',
  ];
  return partes.filter(Boolean).join(' ');
}

/** Separa la línea de los toques (si la hay) de lo que la persona escribió. */
export function partirTexto(texto: string): { linea: string; resto: string } {
  const [primera, ...resto] = texto.split('\n');
  if (!primera.startsWith(MARCA)) return { linea: '', resto: texto };
  return { linea: primera, resto: resto.join('\n').replace(/^\n+/, '') };
}

/** El texto con la línea de los toques arriba (o sin ella si no hay toques). */
export function conToques(texto: string, t: Toques) {
  const { resto } = partirTexto(texto);
  const linea = lineaToques(t);
  return linea ? (resto ? `${linea}\n\n${resto}` : linea) : resto;
}

/** Los toques guardados en el texto, para que se vean marcados al volver. */
export function leerToques(texto: string): Toques {
  const { linea } = partirTexto(texto);
  if (!linea) return SIN_TOQUES;
  const parte = (re: RegExp) => re.exec(linea)?.[1]?.trim() ?? '';
  const lista = (s: string, opciones: readonly string[]) =>
    s
      .split(',')
      .map((x) => x.trim())
      .map((x) => opciones.find((o) => o.toLowerCase() === x.toLowerCase()))
      .filter((x): x is (typeof opciones)[number] => !!x);
  const tono = parte(/Tono: ([^.]+)\./);
  return {
    para: lista(parte(/Para quién: ([^.]+)\./), PARA_QUIEN),
    viven: lista(parte(/Lo que viven: ([^.]+)\./), VIVEN),
    tono: TONOS.find((o) => o.toLowerCase() === tono.toLowerCase()) ?? null,
  };
}

/** Cuánto va listo de los 5 pasos antes del borrador (qué preparar ya cuenta: el impulso de arranque). */
export function avance(t: Toques, escrito: string): { listos: number; total: number } {
  const listos = 1 + (t.para.length ? 1 : 0) + (t.viven.length ? 1 : 0) + (t.tono ? 1 : 0) + (escrito.trim().length >= 10 ? 1 : 0);
  return { listos, total: 5 };
}
