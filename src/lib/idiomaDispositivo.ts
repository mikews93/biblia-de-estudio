// El idioma del dispositivo, entre los que tiene la app (src/lib/i18n.ts). Aparte y sin dependencias, porque los
// ajustes (src/lib/theme.ts) lo necesitan para elegir la Biblia por defecto antes de que exista nada más.
export type IdiomaApp = 'es' | 'en' | 'pt';

/** Las etiquetas de idioma del dispositivo, de la más preferida a la menos. */
function idiomasDelDispositivo(): string[] {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  // En el servidor y en las pruebas no hay dispositivo: español (Node también tiene navigator.language).
  const navegador = typeof document !== 'undefined';
  const lista = navegador ? [...(nav?.languages ?? []), ...(nav?.language ? [nav.language] : [])] : [];
  // En el teléfono (React Native no tiene navigator.language) el idioma sale de Intl.
  if (nav?.product === 'ReactNative') {
    try {
      lista.push(Intl.DateTimeFormat().resolvedOptions().locale);
    } catch {
      // Sin Intl: español.
    }
  }
  return lista.filter((l): l is string => typeof l === 'string' && l.length > 0);
}

/** El primer idioma del dispositivo que la app tiene; si ninguno, español. */
export function idiomaDelDispositivo(etiquetas = idiomasDelDispositivo()): IdiomaApp {
  for (const etiqueta of etiquetas) {
    const base = etiqueta.toLowerCase().split(/[-_]/)[0];
    if (base === 'es' || base === 'en' || base === 'pt') return base;
  }
  return 'es';
}

/** La Biblia con la que empieza quien aún no eligió una: libre y en el idioma de la app. */
export const BIBLIA_POR_IDIOMA: Record<IdiomaApp, string> = { es: 'rv1909', en: 'bsb', pt: 'blivre' };
