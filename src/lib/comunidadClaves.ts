// Las claves de Comunidad que se cuentan sin saber de quién (src/lib/medirComunidad.ts). Aparte, sin nada de React
// Native, porque también las valida el servidor (src/lib/usoClaves.ts → api/_uso.ts).

export const GRUPOS = [
  'video',
  'carrusel',
  'zarza-dia',
  'zarza-mas',
  'zarza-aviso',
  'gente-resaltado',
  'gente-imagen',
  'gente-pregunta',
  'gente-reflexion',
  'gente-lectura',
  'gente-historia',
] as const;
export type Grupo = (typeof GRUPOS)[number];

export const EVENTOS_COM = ['ver', 'mirar', 'pasar', 'abrir', 'reaccion', 'comentar', 'compartir', 'mitad', 'fin'] as const;
export type EventoCom = (typeof EVENTOS_COM)[number];

/** Lo que se cuenta de cada video o carrusel de Rvela. */
export const EVENTOS_MEDIO = ['ver', 'mirar', 'pasar', 'mitad', 'fin', 'reaccion', 'comentar', 'compartir'] as const;

export const EMBUDO = [
  // Al abrir la pestaña: con o sin cuenta, con o sin amigos.
  'sin-cuenta',
  'con-cuenta',
  'sin-amigos',
  'con-amigos',
  // El muro de abajo.
  'ver-muro',
  // Deslizar lo de hoy: la entrada, abrirlo, si había algo de los amigos y hasta dónde se llegó.
  'entrada-deslizar',
  'deslizar',
  'deslizar-sin-amigos',
  'deslizar-3',
  'deslizar-10',
  'deslizar-30',
  'al-dia',
  'fin',
  // Hacer algo con alguien: reaccionar, comentar o compartir lo que sea.
  'interactuar',
  'publicar-abrir',
  'publicar',
  'pedir-amistad',
  // Deslizar sin cuenta (Mike, 2026-12-19): cuántos deslizan sin cuenta y cuántos tocan algo que les pide crearla.
  'deslizar-sin-cuenta',
  'pedir-cuenta',
] as const;
export type PasoEmbudo = (typeof EMBUDO)[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SET_GRUPOS = new Set<string>(GRUPOS);
const SET_EVENTOS = new Set<string>(EVENTOS_COM);
const SET_MEDIO = new Set<string>(EVENTOS_MEDIO);
const SET_EMBUDO = new Set<string>(EMBUDO);

/** Si es una clave de Comunidad bien formada (la usa claveDeUsoValida). */
export function claveComunidadValida(clave: string): boolean {
  const [tipo, a, b, ...resto] = clave.split(':');
  if (resto.length) return false;
  if (tipo === 'com') return SET_EVENTOS.has(a) && SET_GRUPOS.has(b);
  if (tipo === 'medio') return SET_MEDIO.has(a) && UUID.test(b ?? '');
  if (tipo === 'embudo') return b === undefined && SET_EMBUDO.has(a);
  return false;
}
