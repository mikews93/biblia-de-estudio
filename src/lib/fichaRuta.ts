// La dirección de una ficha de persona o lugar, con el nombre: /ficha/h1732-david. Es la que se enlaza en la app y la
// que Google guarda (api/_paginas.ts la pone de canónica y lleva ahí /ficha/h1732; pipeline/seo_pages.py la repite en
// el mapa del sitio con la misma regla). Sin dependencias: la usan también las funciones de api/.

const sinAcentos = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/** «David (rey)» -> «david» */
export const slugFicha = (nombre: string) =>
  sinAcentos(nombre.split(' (')[0])
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** /ficha/h1732-david */
export function fichaHref(f: { id: string; nombre: string }) {
  const slug = slugFicha(f.nombre);
  return `/ficha/${f.id}${slug ? `-${slug}` : ''}`;
}

/** «h1732-david» -> «h1732» */
export const fichaId = (param: string) => param.split('-')[0].toLowerCase();
