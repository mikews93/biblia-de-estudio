// «Más de Zarza» al final de «Deslizar lo de hoy» (api/comunidades.ts `descubrir`): cuando se acaba lo de los amigos
// se sigue con videos, carruseles, versículos y reflexiones de Zarza, variados como en las redes (nunca dos de la
// misma clase seguidos) y aprendiendo, solo en este dispositivo, qué se mira más: lo que se queda mirando sube, lo
// que se pasa enseguida baja. No se manda nada de esto al servidor.

import AsyncStorage from '@react-native-async-storage/async-storage';

import { claveVista } from './deslizar';
import { api } from './comunidad';
import { recordar } from './medirComunidad';
import type { Publicacion } from './social';

export type Clase = 'video' | 'carrusel' | 'versiculo' | 'reflexion' | 'pregunta' | 'lectura';
export type Gustos = Partial<Record<Clase, number>>;

export function claseDe(p: Publicacion): Clase {
  if (p.tipo === 'video') return 'video';
  if (p.tipo === 'carrusel') return 'carrusel';
  if (p.tipo === 'reflexion') return 'reflexion';
  if (p.tipo === 'pregunta') return 'pregunta';
  if (p.tipo === 'lectura') return 'lectura';
  return 'versiculo';
}

/** Cuánto pesa una clase al elegir la siguiente: 1 al empezar, entre 0,3 y 5 según lo aprendido. */
export const pesoDe = (g: Gustos, c: Clase) => Math.min(5, Math.max(0.3, 1 + (g[c] ?? 0)));

/** Lo que se pasa en menos de 1,5 s no gustó; lo que se mira 5 s o más, sí. Lo viejo pesa cada vez menos. */
export function aprenderDe(g: Gustos, c: Clase, ms: number): Gustos {
  const senal = ms < 1_500 ? -1 : ms >= 5_000 ? 1 : 0;
  if (!senal) return g;
  const nuevo: Gustos = {};
  for (const [k, v] of Object.entries(g) as [Clase, number][]) nuevo[k] = Math.round(v * 0.9 * 100) / 100;
  nuevo[c] = Math.round(((nuevo[c] ?? 0) + senal * 0.6) * 100) / 100;
  return nuevo;
}

/**
 * El orden de «más de Zarza»: primero lo que no se ha visto, luego lo ya visto (para no quedarse sin nada), empezando
 * por lo que se vio hace más tiempo: así, aunque ya se haya visto todo, cada vez que se entra sale algo distinto y no
 * lo mismo de la última vez. En cada paso se elige una clase al azar según el gusto, sin repetir la anterior si hay otra.
 */
export function mezclar(items: Publicacion[], gustos: Gustos, vistas: ReadonlySet<string>, azar = Math.random): Publicacion[] {
  // Cuándo se vio cada cosa (las vistas se guardan de la más vieja a la más reciente: src/lib/deslizarVistas.ts).
  const cuando = new Map([...vistas].map((k, i) => [k, i]));
  const orden = (grupo: Publicacion[], previa: Clase | null, porVista = false) => {
    const porClase = new Map<Clase, Publicacion[]>();
    for (const p of grupo) porClase.set(claseDe(p), [...(porClase.get(claseDe(p)) ?? []), p]);
    // Dentro de cada clase, al azar (los videos nuevos no siempre en el mismo orden); lo ya visto, de lo que se vio
    // hace más tiempo a lo más reciente.
    for (const l of porClase.values()) {
      l.sort(() => azar() - 0.5);
      if (porVista) l.sort((a, b) => (cuando.get(claveVista(a)) ?? 0) - (cuando.get(claveVista(b)) ?? 0));
    }
    const salida: Publicacion[] = [];
    let ultima = previa;
    while (porClase.size) {
      const opciones = [...porClase.keys()].filter((c) => c !== ultima || porClase.size === 1);
      const total = opciones.reduce((s, c) => s + pesoDe(gustos, c), 0);
      let r = azar() * total;
      let elegida = opciones[opciones.length - 1];
      for (const c of opciones) {
        r -= pesoDe(gustos, c);
        if (r <= 0) {
          elegida = c;
          break;
        }
      }
      const l = porClase.get(elegida)!;
      salida.push(l.shift()!);
      if (!l.length) porClase.delete(elegida);
      ultima = elegida;
    }
    return salida;
  };
  const nuevas = orden(items.filter((p) => !vistas.has(claveVista(p))), null);
  const vistasYa = orden(items.filter((p) => vistas.has(claveVista(p))), nuevas.length ? claseDe(nuevas[nuevas.length - 1]) : null, true);
  return [...nuevas, ...vistasYa];
}

/** Quita del banco lo que Zarza ya publicó estos días (el mismo versículo no sale dos veces seguidas). */
export function sinRepetir(mas: Publicacion[], muro: Publicacion[]): Publicacion[] {
  const ya = new Set(muro.filter((p) => p.autorOficial && p.libro).map((p) => `${p.libro}.${p.capitulo}.${p.versiculo}`));
  const medios = new Set(muro.flatMap((p) => p.datos.medios ?? []));
  return mas.filter((p) => !(p.libro && ya.has(`${p.libro}.${p.capitulo}.${p.versiculo}`)) && !(p.datos.medios ?? []).some((u) => medios.has(u)));
}

export const descubrir = () => api<{ publicaciones: Publicacion[] }>('descubrir').then((r) => recordar(r.publicaciones)!);

const GUSTOS = 'deslizar-gustos';
export const leerGustos = (): Promise<Gustos> =>
  AsyncStorage.getItem(GUSTOS)
    .then((t) => (t ? (JSON.parse(t) as Gustos) : {}))
    .catch(() => ({}));
export const guardarGustos = (g: Gustos) => AsyncStorage.setItem(GUSTOS, JSON.stringify(g)).catch(() => {});
