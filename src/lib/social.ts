// Cliente de la pestaña Comunidad: amigos, el muro de publicaciones, «me gusta» y comentarios.
// Usa la misma cuenta y la misma función que los grupos (src/lib/comunidad.ts).

import type { AmigoReaccion, Presencia, Respuesta } from './vidaComunidad';
import { HighlightColor } from './highlights';
import type { DatosImagen } from './compartir';
import { api, type TipoGrupo } from './comunidad';
import { medirPublicacion, pasoEmbudo, recordar } from './medirComunidad';
import { origenCompartir } from './sitio';

/** «video» y «carrusel» solo los publica Zarza (api/_zarza.ts), con lo que sube a sus redes. «historia»: una foto o
 * un video corto de una persona para sus amigos, que se va a las 24 horas (src/lib/historias.ts). */
export type TipoPublicacion = 'lectura' | 'resaltado' | 'imagen' | 'pregunta' | 'reflexion' | 'video' | 'carrusel' | 'historia';
export type FormaMedio = 'historia' | 'vertical' | 'cuadrado';
export type Audiencia = 'amigos' | 'todos';
export type Relacion = 'yo' | 'amigos' | 'enviada' | 'recibida' | 'bloqueada' | null;

export type Publicacion = {
  id: string;
  tipo: TipoPublicacion;
  audiencia: Audiencia;
  libro: string | null;
  libroNombre: string | null;
  capitulo: number | null;
  versiculo: number | null;
  version: string | null;
  cita: string | null;
  texto: string | null;
  datos: {
    capitulos?: number[];
    color?: HighlightColor;
    /** Solo en las de Zarza: «Versículo del día», «Adviento · 1.er domingo», «Video de Zarza»… */
    etiqueta?: string;
    /** Video o imágenes (en orden) de un video, historia o carrusel de Zarza. */
    medios?: string[];
    /** Proporción de esos medios: historia 9:16, vertical 4:5 o cuadrado. */
    forma?: FormaMedio;
    /** En una historia: si es una foto o un video. */
    tipoMedio?: 'foto' | 'video';
    /** El id del video o carrusel de /cuidar → Redes (zarza_medios): da el enlace zarzabiblia.com/video/<id>. */
    medio?: string;
    /** «Más de Zarza» (src/lib/descubrir.ts): no es del muro. Los versículos del banco («semilla:») no llevan reacciones. */
    descubrir?: boolean;
    /** El aviso de Zarza que va arriba del muro unos días (AVISO_SEMBRAR en src/lib/zarzaOficial.ts). */
    fijado?: boolean;
    /** Un botón del aviso: a dónde lleva y qué dice («Sembrar en Zarza» → /sostener). */
    enlace?: string;
    enlaceTexto?: string;
  } & DatosImagen;
  creado: string;
  actualizado: string;
  autorId: string;
  autor: string;
  autorFoto: string | null;
  /** La cuenta oficial de Zarza (src/lib/zarzaOficial.ts): se muestra con su insignia, nunca como una persona. */
  autorOficial?: boolean;
  /** Racha devocional viva del autor: su foto brilla (components/comunidad/ui.tsx). */
  autorRacha?: number;
  autorServicio?: number;
  autorCamino?: number;
  mia: boolean;
  meGusta: number;
  yoMeGusta: boolean;
  /** Cómo reaccioné yo (null si no reaccioné). */
  miReaccion?: Reaccion | 'megusta' | null;
  /** Cuántos reaccionaron de cada forma; solo llega en mis publicaciones. */
  reacciones?: Partial<Record<Reaccion | 'megusta', number>> | null;
  comentarios: number;
  /** Qué amigos reaccionaron (nombre de pila), los últimos 3: «Ana y Tomás dijeron Amén» (src/lib/vidaComunidad.ts). */
  amigosReaccion?: AmigoReaccion[] | null;
  /** De todos los demás, sin número: si hubo varias reacciones, la más común y cuándo fue la última. */
  presencia?: Presencia | null;
  /** Una respuesta a la vista bajo la publicación (la última de un amigo, si no la última). */
  respuesta?: Respuesta | null;
};

/** Reacciones con sentido del deslizar: en vez de un «me gusta» vacío. */
export type Reaccion = 'amen' | 'ore' | 'mehablo';
export const REACCIONES: { valor: Reaccion; nombre: string; corto: string; hecho: string }[] = [
  { valor: 'amen', nombre: 'Amén', corto: 'Amén', hecho: 'Dijiste Amén' },
  { valor: 'ore', nombre: 'Oré por esto', corto: 'Oré', hecho: 'Oraste por esto' },
  { valor: 'mehablo', nombre: 'Me habló', corto: 'Me habló', hecho: 'Te habló' },
];

/** «3 Amén · 1 Oré · 2 Me habló»: lo que ve quien publicó (nadie más ve números). */
export function resumenReacciones(r: Publicacion['reacciones']) {
  if (!r) return '';
  const partes = REACCIONES.filter((x) => r[x.valor]).map((x) => `${r[x.valor]} ${x.corto}`);
  if (r.megusta) partes.push(`${r.megusta} me gusta`);
  return partes.join(' · ');
}

export type Comentario = {
  id: string;
  texto: string;
  creado: string;
  autorId: string;
  autor: string;
  autorFoto: string | null;
  /** Racha devocional viva del autor: su foto brilla (components/comunidad/ui.tsx). */
  autorRacha?: number;
  autorServicio?: number;
  autorCamino?: number;
  /** Lo escribió la cuenta oficial Zarza (una respuesta de quien cuida la app). */
  autorOficial?: boolean;
  mio: boolean;
};
export type PersonaBreve = { id: string; nombre: string; foto: string | null; racha?: number; servicio?: number; camino?: number };
export type Red = {
  codigo: string;
  compartirLecturas: boolean;
  amigos: PersonaBreve[];
  recibidas: PersonaBreve[];
  enviadas: PersonaBreve[];
  /** Primero tus amigos de Facebook que ya usan Zarza (origen 'facebook'), luego gente de tus grupos y quienes leen lo mismo. */
  sugerencias: (PersonaBreve & { grupo: string; origen?: 'facebook' | 'grupo' | 'lectura' })[];
  /** Las personas que bloqueaste (servidores viejos no la envían). */
  bloqueadas?: PersonaBreve[];
  /** Versículos que te enviaron y aún no abriste. */
  versiculosNuevos?: number;
  /** Quienes se unieron a Zarza con tu enlace de invitación (src/lib/invitar.ts). */
  invitados?: PersonaBreve[];
  /** Si Zarza ya puede leer la lista de amigos de Facebook (FACEBOOK_AMIGOS, tras la revisión de Meta). */
  facebookAmigos?: boolean;
};
export type Persona = PersonaBreve & {
  bio: string | null;
  iglesia: string | null;
  ciudad: string | null;
  amigos: number;
  relacion: Relacion;
  /** Los grupos que compartes con esta persona (en tu propio perfil, todos los tuyos). */
  grupos?: { id: string; nombre: string; tipo: TipoGrupo; foto?: string | null; miembros: number }[];
};

export type NuevaPublicacion = {
  tipo: Exclude<TipoPublicacion, 'lectura'>;
  audiencia: Audiencia;
  texto?: string;
  libro?: string;
  capitulo?: number;
  versiculo?: number;
  version?: string;
  datos?: Publicacion['datos'];
};

export const wall = (filtro: Audiencia, antes?: string, desde?: string) =>
  api<{ publicaciones: Publicacion[] }>('muro', { filtro, antes, desde }).then((r) => recordar(r.publicaciones)!);
// Abrir una publicación (su página o los comentarios de un video) cuenta como «abrir» en lo que se mide de Comunidad.
export const getPost = (id: string) =>
  api<{ publicacion: Publicacion; comentarios: Comentario[] }>('publicacion', { id }).then((r) => {
    recordar([r.publicacion]);
    medirPublicacion('abrir', r.publicacion);
    return r;
  });
export const publish = (p: NuevaPublicacion) => api<{ id: string }>('publicar', p).then((r) => (pasoEmbudo('publicar'), r));
export const deletePost = (id: string) => api('borrarPublicacion', { id });
export const like = (id: string, si: boolean, reaccion?: Reaccion, nota?: string) =>
  api('meGusta', { id, si, reaccion, nota }).then((r) => (si && medirPublicacion('reaccion', id), r));
/** Quién reaccionó a una publicación mía, con su línea si la dejó (solo quien publicó lo ve). */
export type ReaccionRecibida = { id: string; nombre: string; foto: string | null; reaccion: Reaccion | 'megusta'; nota: string | null; creado: string };
export const reactionsOf = (id: string) => api<{ reacciones: ReaccionRecibida[] }>('reacciones', { id }).then((r) => r.reacciones);
/** «comoZarza»: quien cuida la app responde a nombre de la cuenta oficial (solo en publicaciones de Zarza). */
export const comment = (id: string, texto: string, comoZarza = false) =>
  api<{ id: string }>('comentar', comoZarza ? { id, texto, comoZarza } : { id, texto }).then((r) => (medirPublicacion('comentar', id), r));
export const deleteComment = (id: string) => api('borrarComentario', { id });
export const report = (id: string) => api('reportar', { id });
/** Las historias de 24 horas de mis amigos (y las mías), para empezar Deslizar. */
export const historias = () => api<{ publicaciones: Publicacion[] }>('historias').then((r) => recordar(r.publicaciones)!);
/** Un video de Zarza por su enlace público (/video/<id>); con cuenta, también su publicación para reaccionar y comentar. */
export type VideoZarza = { medio: { id: string; tipo: string; urls: string[]; texto: string | null; forma: FormaMedio }; publicacion: Publicacion | null };
export const videoZarza = (id: string) => api<VideoZarza>('videoZarza', { id }).then((r) => (recordar(r.publicacion ? [r.publicacion] : []), r));

export const network = () => api<Red>('amigos');
export const personByCode = (codigo: string) =>
  api<{ persona: PersonaBreve }>('verCodigoAmigo', { codigo }).then((r) => r.persona);
export const askFriend = (to: { usuario: string } | { codigo: string }) =>
  api<{ id: string; relacion: Relacion }>('pedirAmistad', to).then((r) => (pasoEmbudo('pedir-amistad'), r));
export const answerFriend = (usuario: string, aceptar: boolean) => api('responderAmistad', { usuario, aceptar });
export const removeFriend = (usuario: string) => api('quitarAmigo', { usuario });
export const block = (usuario: string) => api<{ relacion: Relacion }>('bloquear', { usuario });
export const unblock = (usuario: string) => api<{ relacion: Relacion }>('desbloquear', { usuario });
export const setShareReadings = (si: boolean) => api('compartirLecturas', { si });
export const getPerson = (usuario: string) =>
  api<{ persona: Persona; publicaciones: Publicacion[] }>('persona', { usuario });

/** Enlace para que alguien te agregue como amigo. */
export function friendUrl(codigo: string) {
  const origin = origenCompartir();
  return `${origin}/amigo/${codigo}`;
}

/** «Juan 3:16» o «Juan 3» de una publicación. */
export function postReference(p: Publicacion) {
  if (!p.libroNombre || !p.capitulo) return null;
  return `${p.libroNombre} ${p.capitulo}${p.versiculo ? `:${p.versiculo}` : ''}`;
}

/** «Juan 3, 4 y 5»: los capítulos que alguien leyó hoy. */
export function chaptersLabel(p: Publicacion) {
  const caps = p.datos.capitulos ?? [];
  const list = caps.length > 1 ? `${caps.slice(0, -1).join(', ')} y ${caps[caps.length - 1]}` : String(caps[0] ?? '');
  return `${p.libroNombre ?? ''} ${list}`.trim();
}

// «Te envié un versículo»: la imagen de un versículo directo a un amigo, que responde «Amén» o «Gracias».

export type RespuestaVersiculo = 'amen' | 'gracias';
type VersiculoBase = {
  id: string;
  libro: string;
  capitulo: number;
  versiculo: number;
  version: string;
  cita: string;
  datos: DatosImagen;
  respuesta: RespuestaVersiculo | null;
  creado: string;
};
export type VersiculoRecibido = VersiculoBase & { visto: boolean; deId: string; deNombre: string; deFoto: string | null };
export type VersiculoEnviado = VersiculoBase & { paraId: string; paraNombre: string; paraFoto: string | null };

export type EnvioVersiculo = { para: string; libro: string; capitulo: number; versiculo: number; version?: string; datos: DatosImagen };

export const sendVerse = (e: EnvioVersiculo) => api<{ id: string; para: string }>('enviarVersiculo', e);
export const receivedVerses = () => api<{ recibidos: VersiculoRecibido[]; enviados: VersiculoEnviado[] }>('versiculosRecibidos');
export const answerVerse = (id: string, respuesta: RespuestaVersiculo) => api<{ respuesta: RespuestaVersiculo }>('responderVersiculo', { id, respuesta });
