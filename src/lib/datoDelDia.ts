// «El dato del día» de los avisos: uno de los estudios cortos de los reels (src/lib/estudiosReel.json), con su título
// y su entrada, que abre /estudio/<clave>. Es el mismo para todos el mismo día y cambia cada día, en orden.
// Sin dependencias del lado del teléfono: lo usan el servidor (api/notificaciones.ts) y la vista previa de avisos.
import datos from './estudiosReel.json';

export type Dato = { clave: string; titulo: string; intro: string; url: string; serie: string };

/**
 * Los que no van en un aviso: temas de dolor o íntimos que no deben aparecer de sorpresa en la pantalla bloqueada.
 * Siguen en la app y en su enlace; solo no se ofrecen por aviso.
 */
export const NO_EN_AVISO = new Set(['suicidio', 'bebes', 'depresion', 'sexo', 'divorcio', 'morir']);

const DATOS: Dato[] = Object.entries(datos as Record<string, { titulo: string; intro: string; serie: string }>)
  .filter(([clave]) => !NO_EN_AVISO.has(clave))
  .map(([clave, e]) => ({ clave, titulo: e.titulo, intro: e.intro, url: `/estudio/${clave}`, serie: e.serie }));

/** Número de día de una fecha «AAAA-MM-DD» (días desde 1970), para rotar sin depender de la zona del servidor. */
export const numeroDia = (fecha: string) => Math.floor(Date.parse(`${fecha}T12:00:00Z`) / 86_400_000);

/** El dato que toca ese día; `salto` da otro del mismo día (para no repetir el del aviso de ayer al volver). */
export function datoDelDia(fecha: string, salto = 0): Dato {
  const n = numeroDia(fecha) + salto;
  return DATOS[((n % DATOS.length) + DATOS.length) % DATOS.length];
}

export const cuantosDatos = () => DATOS.length;

export type PalabraDia = { clave: string; titulo: string; palabra: string; translit: string; significa: string; url: string };

type ConBloques = { titulo: string; bloques: { tipo: string; palabra?: string; translit?: string; significa?: string }[] };

/** Los estudios que traen una palabra en griego o hebreo, para el aviso «Una palabra». */
const PALABRAS: PalabraDia[] = Object.entries(datos as unknown as Record<string, ConBloques>).flatMap(([clave, e]) => {
  const b = NO_EN_AVISO.has(clave) ? undefined : e.bloques.find((x) => x.tipo === 'palabra' && x.palabra && x.significa);
  return b ? [{ clave, titulo: e.titulo, palabra: b.palabra!, translit: b.translit ?? '', significa: b.significa!, url: `/estudio/${clave}` }] : [];
});

/** La palabra original del día: la misma para todos y cambia cada día. */
export function palabraDelDia(fecha: string): PalabraDia {
  const n = numeroDia(fecha);
  return PALABRAS[((n % PALABRAS.length) + PALABRAS.length) % PALABRAS.length];
}
