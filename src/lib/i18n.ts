// Idioma de la app. Al instalarla sale en el idioma del dispositivo (si la app lo tiene; si no, en español), y cada
// persona lo puede cambiar en los ajustes (Aa). La IA responde en ese idioma (api/_idioma.ts recibe la cabecera
// X-Idioma). Los textos se escriben en español en el código y se envuelven en t('…'): el texto en español es la
// clave y cada diccionario (src/i18n/en.ts, pt.ts) da su traducción. Lo que aún no está traducido sale en español.
import { idiomaDelDispositivo, type IdiomaApp } from './idiomaDispositivo';
import { useSettings, getSettings } from './theme';
import en from '../i18n/en';
import pt from '../i18n/pt';

export { idiomaDelDispositivo, type IdiomaApp };
export type AjusteIdioma = 'auto' | IdiomaApp;

/** Los idiomas que tiene la app, con su nombre en su propio idioma, en el orden del selector. */
export const IDIOMAS_APP: [IdiomaApp, string][] = [
  ['es', 'Español'],
  ['en', 'English'],
  ['pt', 'Português'],
];

const DICCIONARIOS: Record<IdiomaApp, Record<string, string> | null> = { es: null, en, pt };

export function resolverIdioma(ajuste: AjusteIdioma | undefined, etiquetas?: string[]): IdiomaApp {
  return ajuste && ajuste !== 'auto' ? ajuste : idiomaDelDispositivo(etiquetas);
}

/** El idioma de la app ahora mismo, fuera de React (para las cabeceras de la IA). */
export const idiomaActual = (): IdiomaApp => resolverIdioma(getSettings().idioma);

type Valores = Record<string, string | number | null | undefined>;

/** Traduce un texto escrito en español. {nombre} se cambia por su valor. */
export function traducir(idioma: IdiomaApp, es: string, valores?: Valores): string {
  const texto = DICCIONARIOS[idioma]?.[es] ?? es;
  return valores ? texto.replace(/\{(\w+)\}/g, (m, k: string) => (k in valores ? String(valores[k]) : m)) : texto;
}

/** Fuera de React, con el idioma de ahora. */
export const t = (es: string, valores?: Valores) => traducir(idiomaActual(), es, valores);

/** En un componente: se vuelve a pintar cuando cambia el idioma. */
export function useT() {
  const { idioma } = useSettings().settings;
  const actual = resolverIdioma(idioma);
  const tr = (es: string, valores?: Valores) => traducir(actual, es, valores);
  tr.idioma = actual;
  return tr;
}
