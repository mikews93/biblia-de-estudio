// Cliente de «Cerca de ti» (arriba de Comunidad) y de la charla de un capítulo leído con amigos. Las reglas y los
// textos están en src/lib/cercaTexto.ts; el servidor, en api/comunidades.ts (acciones cerca, charla y charlar).

import { api } from './comunidad';
import type { Comentario, PersonaBreve } from './social';

export type AmigoLeyo = PersonaBreve & { libro: string; libroNombre: string; capitulos: number[] };
export type LeidoJuntos = { libro: string; libroNombre: string; capitulo: number; amigos: string[]; mensajes: number; ultimo: string };
export type NecesitaOracion = { id: string; texto: string; creado: string; grupoId: string; grupo: string; autor: string | null };
export type PorRevisar = { id: string; texto: string; creado: string; grupoId: string; grupo: string; orando: number };
export type Cerca = {
  leyeron: AmigoLeyo[];
  juntos: LeidoJuntos[];
  oracion: NecesitaOracion[];
  revisar: PorRevisar[];
  semana: { dias: number; de: number };
  amigos: number;
};

export const getCerca = () => api<Cerca>('cerca');

export type Charla = {
  libroNombre: string;
  /** Si ya leí el capítulo: solo entonces se ve lo que escribieron (primero lo tuyo, como BeReal). */
  leido: boolean;
  lectores: PersonaBreve[];
  total: number;
  mensajes: Comentario[];
};

export const getCharla = (libro: string, capitulo: number) => api<Charla>('charla', { libro, capitulo });
export const charlar = (libro: string, capitulo: number, texto: string) => api<{ id: string }>('charlar', { libro, capitulo, texto });
export const borrarCharla = (id: string) => api('borrarCharla', { id });

/** «¿Sigue vigente?»: sí (no se vuelve a preguntar) o «Dios respondió» con un testimonio opcional. */
export const seguirPidiendo = (peticion: string) => api('editarPeticion', { peticion, seguir: true });
export const diosRespondio = (peticion: string, testimonio?: string) => api('editarPeticion', { peticion, respondida: true, testimonio });
export const orarPor = (peticion: string) => api('orar', { peticion, orando: true });
