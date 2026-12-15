// Qué funciona en Comunidad, sin saber de quién (Mike, 2026-12-14: «muy pocas interacciones… saber qué cosas
// funcionan, qué cosas no, cómo mejorarlas»). Usa las mismas sumas anónimas de src/lib/medir.ts: cada clave se cuenta
// una vez por aparato y por día, así que cada número es «cuántas personas», nunca quién.
//
// Tres familias de claves (validadas en src/lib/usoClaves.ts):
// - `com:<evento>:<grupo>`: qué pasa con cada clase de publicación (la vieron, se quedaron mirando, la pasaron rápido,
//   la abrieron, reaccionaron, comentaron, compartieron, vieron medio video o el video entero).
// - `embudo:<paso>`: el camino desde abrir Comunidad hasta hacer algo con alguien.
// - `medio:<evento>:<id>`: cada video o carrusel de Rvela (/cuidar → Redes), para saber cuáles gustan. No van a Quilate.

import { type EventoCom, type Grupo, type PasoEmbudo, EVENTOS_MEDIO } from './comunidadClaves';
import { contar } from './medir';
import type { Publicacion } from './social';

/** El id del video o carrusel de Rvela de una publicación (null si no lo es). */
export const medioDePublicacion = (p: Pick<Publicacion, 'id' | 'datos'>) =>
  p.datos.medio ?? (p.id.startsWith('medio:') ? p.id.slice(6) : null);

/** A qué grupo pertenece una publicación: de Rvela, de Zarza (del día, del banco o el aviso) o de una persona. */
export function grupoDe(p: Pick<Publicacion, 'id' | 'tipo' | 'datos' | 'autorOficial'>): Grupo {
  if (medioDePublicacion(p)) return p.tipo === 'video' ? 'video' : 'carrusel';
  if (p.id.startsWith('semilla:')) return 'zarza-mas';
  if (p.autorOficial) return p.datos.fijado ? 'zarza-aviso' : 'zarza-dia';
  if (p.tipo === 'video') return 'video';
  if (p.tipo === 'carrusel') return 'carrusel';
  return `gente-${p.tipo}` as Grupo;
}

// Las publicaciones que ya se cargaron, para medir «me gusta» y comentarios que solo llevan el id.
const conocidas = new Map<string, { grupo: Grupo; medio: string | null }>();

/** Recuerda el grupo de cada publicación que llega del servidor. */
export function recordar(posts: Publicacion[] | null | undefined) {
  for (const p of posts ?? []) conocidas.set(p.id, { grupo: grupoDe(p), medio: medioDePublicacion(p) });
  return posts;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SET_MEDIO = new Set<string>(EVENTOS_MEDIO);
const INTERACCIONES = new Set<EventoCom>(['reaccion', 'comentar', 'compartir']);

/** Cuenta lo que pasó con una publicación (o con su id, si ya se cargó). Nunca falla. */
export function medirPublicacion(evento: EventoCom, post: Publicacion | string) {
  try {
    const info =
      typeof post === 'string' ? conocidas.get(post) : { grupo: grupoDe(post), medio: medioDePublicacion(post) };
    if (!info) return;
    contar(`com:${evento}:${info.grupo}`).catch(() => {});
    if (info.medio && SET_MEDIO.has(evento) && UUID.test(info.medio)) {
      contar(`medio:${evento}:${info.medio}`).catch(() => {});
    }
    if (INTERACCIONES.has(evento)) contar('embudo:interactuar').catch(() => {});
  } catch {
    // Medir nunca rompe la app.
  }
}

/** Un paso del camino de Comunidad. */
export function pasoEmbudo(paso: PasoEmbudo) {
  contar(`embudo:${paso}`).catch(() => {});
}

/** Cuánto se miró una publicación en Deslizar: 5 s o más es «se quedó», menos de 1,5 s es «la pasó». */
export function medirMirada(post: Publicacion, ms: number) {
  if (ms >= 5_000) medirPublicacion('mirar', post);
  else if (ms < 1_500) medirPublicacion('pasar', post);
}

/** Los hitos de Deslizar según la pantalla a la que se llegó (contando desde 1). */
export function hitoDeslizar(n: number) {
  if (n >= 30) pasoEmbudo('deslizar-30');
  if (n >= 10) pasoEmbudo('deslizar-10');
  if (n >= 3) pasoEmbudo('deslizar-3');
}
