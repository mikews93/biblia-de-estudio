// Cliente de los retos de preguntas (api/_retos.ts por /api/comunidades). Se hacen con o sin cuenta: sin cuenta, con
// el id del teléfono de los eventos. Las reglas y los textos están en src/lib/retoTexto.ts.

import { api } from './comunidad';
import { askStudy } from './estudio';
import { type Book } from './data';
import { type Evento, contenidoDe, participanteId, repasoDelMensaje } from './eventos';
import type { PreguntaRepaso } from './repaso';
import type { ComoVa, Momento, ResultadoPregunta, RetoBreve, RetoVista } from './retoTexto';
import { origenCompartir } from './sitio';
import { type Mensaje, tituloDe } from './taller';

const conTelefono = async (body: Record<string, unknown> = {}) => ({ participante: await participanteId(), ...body });

/** `por`: el código de quien me pasó el enlace (?por=), para decirme quién me retó y avisarle cuando lo termine. */
export const verReto = async (codigo: string, por?: string) =>
  (await api<{ reto: RetoVista }>('retoVer', await conTelefono({ codigo, ...(por && { por }) }))).reto;

export const retosParaMi = async () =>
  api<{ retos: RetoBreve[]; pendiente?: { libro: string; capitulo: number }; miCodigo?: string | null }>('retosParaMi', await conTelefono());

export const responderReto = async (codigo: string, pregunta: number, opcion: number, por?: string) =>
  (await api<{ resultado: ResultadoPregunta }>('retoResponder', await conTelefono({ codigo, pregunta, opcion, ...(por && { por }) })))
    .resultado;

export const abiertaReto = async (codigo: string, texto: string, anonima: boolean) =>
  (await api<{ reto: RetoVista }>('retoAbierta', await conTelefono({ codigo, texto, anonima }))).reto;

export const sumarseReto = async (codigo: string, sumado = true, momento?: Momento | null) =>
  api<{ sumados: number | null; sumado: boolean; momento: Momento | null }>(
    'retoSumarse',
    await conTelefono({ codigo, sumado, ...(momento !== undefined && { momento }) }),
  );

/** «Hazlo con un amigo»: le llega un aviso a ese amigo. */
export const invitarAlReto = (codigo: string, amigo: string) => api<{ invitado: boolean; yaLoHizo: boolean }>('retoInvitar', { codigo, amigo });

export const retoDeEvento = async (evento: string) =>
  (await api<{ reto: { codigo: string; titulo: string; preguntas: number } | null }>('retoDeEvento', { evento })).reto;

export const comoVaReto = (codigo: string) => api<{ reto: RetoVista; comoVa: ComoVa }>('retoComoVa', { codigo });
export const ocultarRespuestaReto = (codigo: string, id: number, oculta: boolean) => api('retoOcultar', { codigo, id, oculta });
export const cerrarReto = (codigo: string) => api('retoCerrar', { codigo });

export type DatosReto = {
  tipo: 'mensaje' | 'grupo';
  titulo?: string;
  pasaje?: string;
  libro?: string;
  capitulo?: number;
  preguntas?: PreguntaRepaso[];
  abierta?: string;
  tarea?: string | null;
  dias?: number;
  grupos?: string[];
  evento?: string;
  mensaje?: string;
  /** Para cambiar uno mío. */
  codigo?: string;
};

export const crearReto = (d: DatosReto) =>
  api<{ codigo?: string; pendiente?: { libro: string; capitulo: number } }>('retoCrear', d as Record<string, unknown>);

/** zarzabiblia.com/r/CODIGO: el enlace para compartir y el QR. */
export const enlaceReto = (codigo: string, por?: string | null) => `${origenCompartir()}/r/${codigo}${por ? `?por=${por}` : ''}`;
export const enlaceRetoCorto = (codigo: string) => enlaceReto(codigo).replace(/^https?:\/\//, '');

/** El mensaje para retar a alguien (WhatsApp, etc.). `preguntas` cuenta también la abierta. */
export function mensajeReto(r: { titulo: string; tipo: string; pasaje: string | null; preguntas: number }, url: string) {
  const que = r.tipo === 'semana' ? `el reto de la semana en Zarza${r.pasaje ? ` (${r.pasaje})` : ''}` : `este reto en Zarza: «${r.titulo}»`;
  return `Te reto a hacer ${que}. Son ${r.preguntas} preguntas y al final vemos lo que respondió todo el mundo. ¿Lo hacemos? ${url}`;
}

/** Las preguntas del reto de un mensaje del Taller: el mismo repaso que la IA prepara para un evento. */
export function preguntasDelMensaje(m: Mensaje, books: Book[], vez = 0) {
  const c = contenidoDe(m, books, true);
  // Con otra «vez», otras preguntas (repasoDelMensaje guarda cada pedido mientras la app está abierta).
  const como = { codigo: `reto-${m.id}-${vez}`, ...c } as unknown as Evento;
  return repasoDelMensaje(como, books);
}

/** El título del reto de un mensaje. */
export const tituloReto = (m: Mensaje, books: Book[]) => tituloDe(m, books);

/** El repaso de un capítulo que la IA prepara una vez para todos (lo usan el reto de la semana y los de grupo). */
export const prepararRepasoCapitulo = (libro: string, capitulo: number) =>
  askStudy({ book: libro, chapter: capitulo, herramienta: 'repaso', messages: [] }, () => {}, undefined, { compartida: true });
