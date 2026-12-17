// Idioma de cada versión de la Biblia que no está en español. La app (menús, IA, pódcast y audio) es en español:
// quien lee una de estas versiones la ve en el lector y al comparar, la IA cita sus palabras tal cual (y las traduce
// si ayuda), y el pódcast y el audio usan una versión en español. Las versiones libres están en
// pipeline/build_data.py VERSIONS; la NIV, en src/lib/licenciadas.ts.

/** Nombre de cada idioma en su propio idioma, en el orden en que salen en el selector de versiones. */
export const IDIOMAS: Record<string, string> = {
  es: 'Español',
  en: 'English',
  pt: 'Português',
  fr: 'Français',
  de: 'Deutsch',
  it: 'Italiano',
};

/** Nombre del idioma en español, para decírselo a la IA. */
export const IDIOMA_EN_ESPANOL: Record<string, string> = {
  en: 'inglés',
  pt: 'portugués',
  fr: 'francés',
  de: 'alemán',
  it: 'italiano',
};

export const OTRO_IDIOMA: Record<string, string> = {
  bsb: 'en',
  kjv: 'en',
  web: 'en',
  niv: 'en',
  nasb: 'en',
  amp: 'en',
  nvipt: 'pt',
  nbvp: 'pt',
  bds: 'fr',
  hfa: 'de',
  blivre: 'pt',
  lsg: 'fr',
  lut: 'de',
  riv: 'it',
};

/** El idioma de una versión (sin versión o sin dato, español). */
export const idiomaDe = (version: string | undefined): string => (version && OTRO_IDIOMA[version]) || 'es';

/** Si la versión está en otro idioma que el español. */
export const enOtroIdioma = (version: string | undefined) => idiomaDe(version) !== 'es';

/** Las versiones agrupadas por idioma, en el orden de IDIOMAS y manteniendo el orden de cada grupo. */
export function porIdioma<T extends { id: string }>(versiones: T[]): { idioma: string; versiones: T[] }[] {
  const orden = Object.keys(IDIOMAS);
  const grupos = new Map<string, T[]>();
  for (const v of versiones) {
    const idioma = idiomaDe(v.id);
    grupos.set(idioma, [...(grupos.get(idioma) ?? []), v]);
  }
  const pos = (i: string) => (orden.includes(i) ? orden.indexOf(i) : orden.length);
  return [...grupos.entries()].sort(([a], [b]) => pos(a) - pos(b)).map(([idioma, vs]) => ({ idioma, versiones: vs }));
}
