// Cliente de /api/comunidades: la cuenta de la persona, sus grupos y lo que comparte en ellos.
// La llave de sesión se guarda en el dispositivo. La app se lee sin cuenta; la cuenta solo hace falta
// para la comunidad y para las funciones con IA (que mandan la misma llave, ver aiHeaders).

import { CABECERA_PROTOCOLO, PROTOCOLO } from './protocolo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import type { Etapa } from './circulo';
import { requireConnection } from './conexion';
import { pedirPermisoIa } from './permisoIa';
import { chapterHref as routeToChapter, verseHref } from './routes';
import { origenCompartir } from './sitio';
import { getSettings } from './theme';
import { idiomaActual } from './i18n';

// En web la función vive en el mismo dominio; en el teléfono, en la web publicada.
const API = process.env.EXPO_PUBLIC_API_URL ?? '';
const KEY = 'cuenta';

export type Usuario = {
  id: string;
  nombre: string;
  correo: string | null;
  foto?: string | null;
  bio?: string | null;
  iglesia?: string | null;
  ciudad?: string | null;
  /** Cómo quiere que la app la salude en Hoy; si falta, su primer nombre. */
  apodo?: string | null;
  /** Si tiene contraseña: una cuenta creada con Google, Apple o Facebook puede tener correo y no contraseña. */
  conClave?: boolean;
  /** Las cuentas de Google, Apple o Facebook con las que entra, con su nombre en cada una. */
  cuentas?: { proveedor: 'google' | 'apple' | 'facebook'; nombre: string | null }[];
  /** La etapa del perfil (src/lib/circulo.ts): solo la ve el círculo de solteros de la persona. */
  etapa?: Etapa | null;
};
export type TipoGrupo = 'iglesia' | 'celula' | 'familia' | 'amigos';
export type Lectura = {
  libro: string;
  nombre: string;
  capitulos: number[];
  /** «descanso»: un día sin lectura dentro de un reto (los domingos de Cuaresma). */
  estado: 'pronto' | 'activo' | 'descanso' | 'terminado';
  dia: number;
  total: number;
  /** Si el grupo sigue un reto de temporada, su id con el año («adviento-2026»). */
  reto?: string | null;
  /** En un reto que aún no empieza o en un día de descanso: el capítulo que sigue. */
  siguiente?: number;
  /** Si el grupo sigue un plan que escribió alguien (src/lib/planUsuario.ts): su título y el del día, y la pregunta. */
  propio?: { codigo: string; titulo: string; dia: string; pregunta: string };
};
export type ResumenGrupo = {
  id: string;
  nombre: string;
  tipo: TipoGrupo;
  /** La foto del grupo, si quien lo administra puso una. */
  foto?: string | null;
  /** Un grupo abierto de La Biblia en un año (api/_juntosAnio.ts): 'todos' o 'jovenes'. */
  abierto?: string | null;
  miembros: number;
  leyeronHoy: number;
  lectura: Lectura | null;
  /** Si administras el grupo (servidores viejos no lo envían). */
  soyAdmin?: boolean;
  /** Si te llegan sus avisos: notas, peticiones, guías y lo que empieza en vivo. */
  avisos?: boolean;
};
export type Plan = { libro: string | null; inicio: string | null; porDia: number; reto?: string | null; propio?: string | null };
export type Miembro = { id: string; nombre: string; foto: string | null; racha?: number; servicio?: number; camino?: number; rol: 'admin' | 'miembro'; leyoHoy: boolean; soyYo: boolean };
export type Grupo = {
  id: string;
  nombre: string;
  tipo: TipoGrupo;
  foto?: string | null;
  abierto?: string | null;
  codigo: string;
  plan: Plan;
  lectura: Lectura | null;
  soyAdmin: boolean;
  avisos?: boolean;
  semana: { dias: number; meta: number };
  miembros: Miembro[];
};
export type Nota = {
  id: string;
  grupo: string;
  grupoNombre: string;
  libro: string;
  capitulo: number;
  versiculo: number;
  texto: string;
  creado: string;
  autor: string;
  mia: boolean;
};
export type Peticion = {
  id: string;
  texto: string;
  respondida: boolean;
  creado: string;
  /** null cuando se compartió sin nombre y no es mía. */
  autor: string | null;
  anonima: boolean;
  mia: boolean;
  orando: number;
  yoOrando: boolean;
  /** Cuántos ánimos recibió: solo en las mías. */
  animos: number | null;
  yoAnime: boolean;
  /** Abierta hace más de 30 días: ya no la ve el grupo (solo yo, para renovarla). */
  vencida: boolean;
  /** Lo que contó quien pidió al cerrarla con «Dios respondió». */
  testimonio?: string | null;
  /** Mía, abierta hace una semana y sin confirmar: «¿Sigue vigente?». */
  revisar?: boolean;
};
export type Animo = { autor: string; texto: string; creado: string };

export type Guia = {
  id: string;
  titulo: string;
  pasaje: string | null;
  texto: string;
  creado: string;
  autor: string;
  mia: boolean;
};

export const TIPOS: { tipo: TipoGrupo; label: string }[] = [
  { tipo: 'iglesia', label: 'Iglesia' },
  { tipo: 'celula', label: 'Célula' },
  { tipo: 'familia', label: 'Familia' },
  { tipo: 'amigos', label: 'Amigos' },
];

export const tipoLabel = (t: TipoGrupo) => TIPOS.find((x) => x.tipo === t)?.label ?? 'Grupo';

/** Enlace a un capítulo o versículo del lector, con las rutas en español. */
export const chapterHref = (book: string, chapter: number, verse?: number) =>
  verse ? verseHref(book, chapter, verse) : routeToChapter(book, chapter);

/** Enlace de invitación que se comparte fuera de la app. */
export function inviteUrl(codigo: string) {
  const origin = origenCompartir();
  return `${origin}/unirse/${codigo}`;
}

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** La iglesia anfitriona de la persona («Zarza para Iglesias», api/_iglesias.ts). */
export type IglesiaAnfitriona = { nombre: string; codigo: string; lampara: number };

// Estado de la cuenta compartido por todas las pantallas, como el progreso de lectura.
type Account = {
  llave: string | null;
  usuario: Usuario | null;
  grupos: ResumenGrupo[] | null;
  iglesia?: IglesiaAnfitriona | null;
  /** Si la persona cuida Zarza (/cuidar): lo decide el servidor con CUIDADORES. */
  cuidador?: boolean;
  /** Hasta cuándo vale su aporte (api/_sembrar.ts), o null si no siembra. */
  sembrador?: { hasta: string } | null;
  /** El id ofuscado que va en las compras de Google Play para unirlas a la cuenta. */
  cuentaPlay?: string | null;
};
let account: Account = { llave: null, usuario: null, grupos: null };
let loaded: Promise<void> | null = null;
let isLoaded = false;
const listeners = new Set<() => void>();

function set(patch: Partial<Account>) {
  account = { ...account, ...patch };
  listeners.forEach((l) => l());
}

function load() {
  loaded ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      if (raw) {
        const saved = JSON.parse(raw) as Pick<Account, 'llave' | 'usuario'>;
        set({ llave: saved.llave, usuario: saved.usuario });
      }
    })
    .catch(() => {})
    .then(() => {
      isLoaded = true;
      listeners.forEach((l) => l());
    });
  return loaded;
}

function save() {
  AsyncStorage.setItem(KEY, JSON.stringify({ llave: account.llave, usuario: account.usuario })).catch(() => {});
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function api<T = Record<string, unknown>>(accion: string, body: Record<string, unknown> = {}): Promise<T> {
  await load();
  let res: Response;
  try {
    res = await fetch(`${API}/api/comunidades`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Idioma': idiomaActual(),
        ...(account.llave ? { Authorization: `Bearer ${account.llave}` } : {}),
      },
      // «jovenes»: en el Modo Jóvenes el servidor esconde los comentarios de desconocidos en las publicaciones de Zarza.
      body: JSON.stringify({ accion, hoy: today(), ...(getSettings().modo === 'jovenes' ? { jovenes: true } : {}), ...body }),
    });
  } catch {
    throw new ApiError('No hay conexión. Las comunidades necesitan internet.', 0);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    // La sesión ya no vale (se cerró o se borró la cuenta): se olvida en este dispositivo.
    if (res.status === 401 && account.llave) {
      set({ llave: null, usuario: null, grupos: null, iglesia: null, cuidador: false, sembrador: null, cuentaPlay: null });
      save();
    }
    throw new ApiError(json.error ?? `Algo falló (${res.status})`, res.status);
  }
  return json as T;
}

/** Manda sumas de uso sin la llave de la cuenta: el servidor no sabe ni puede saber de quién son (src/lib/medir.ts). */
export async function apiAnonima(accion: string, body: Record<string, unknown>) {
  const res = await fetch(`${API}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accion, ...body }),
    keepalive: true,
  });
  if (!res.ok) throw new ApiError(`Algo falló (${res.status})`, res.status);
}

/** Un pedido sin la llave de la cuenta que sí devuelve respuesta («Leyendo contigo ahora»: nadie sabe quién lee). */
export async function apiSinCuenta<T>(accion: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${API}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accion, ...body }),
  });
  if (!res.ok) throw new ApiError(`Algo falló (${res.status})`, res.status);
  return (await res.json()) as T;
}

/** Quien cuida Zarza no se cuenta en el uso (lo dice el servidor al cargar la cuenta). */
export async function esCuidador() {
  await load();
  return !!account.cuidador;
}

/** Guarda en el dispositivo la cuenta que devolvió el servidor tras un cambio del perfil. */
export function updateUser(usuario: Usuario) {
  set({ usuario });
  save();
}

export async function startSession(r: { usuario: Usuario; llave: string }) {
  set({ llave: r.llave, usuario: r.usuario, grupos: null, iglesia: null, cuidador: false, sembrador: null, cuentaPlay: null });
  save();
  await refreshGroups();
}

export const signUp = async (nombre: string, correo?: string, clave?: string) =>
  startSession(await api('registrarse', { nombre, correo: correo?.trim() || undefined, clave }));
export const signIn = async (correo: string, clave: string) => startSession(await api('entrar', { correo, clave }));

// «¿Olvidaste tu contraseña?» (api/_recuperar.ts): el enlace llega por correo y abre /recuperar/<enlace>.
export const forgotPassword = (correo: string) => api('olvideClave', { correo: correo.trim() });
export const resetLinkEmail = (enlace: string) => api<{ correo: string }>('enlaceClave', { enlace });
export const resetPassword = async (enlace: string, clave: string) =>
  startSession(await api('cambiarClave', { enlace, clave }));

export async function signOut() {
  await api('salirCuenta').catch(() => {});
  set({ llave: null, usuario: null, grupos: null, iglesia: null, cuidador: false, sembrador: null, cuentaPlay: null });
  save();
}

export async function deleteAccount() {
  await api('borrarCuenta');
  set({ llave: null, usuario: null, grupos: null, iglesia: null, cuidador: false, sembrador: null, cuentaPlay: null });
  save();
}

export async function protectAccount(correo: string, clave: string) {
  const r = await api<{ usuario: Usuario }>('protegerCuenta', { correo, clave });
  set({ usuario: r.usuario });
  save();
}

export async function rename(nombre: string) {
  const r = await api<{ usuario: Usuario }>('renombrarme', { nombre });
  set({ usuario: r.usuario });
  save();
}

export async function refreshGroups() {
  await load();
  if (!account.llave) return;
  const r = await api<{
    usuario: Usuario;
    grupos: ResumenGrupo[];
    iglesia?: IglesiaAnfitriona | null;
    cuidador?: boolean;
    sembrador?: { hasta: string } | null;
    cuentaPlay?: string;
  }>('yo');
  set({
    usuario: r.usuario,
    grupos: r.grupos,
    iglesia: r.iglesia ?? null,
    cuidador: !!r.cuidador,
    sembrador: r.sembrador ?? null,
    cuentaPlay: r.cuentaPlay ?? null,
  });
  save();
  // El sello del Círculo de sembradores (import tardío: sellos ya depende de este módulo).
  if (r.sembrador) void import('./sellos').then((m) => m.huella('sembrar', 'aporte')).catch(() => {});
}

/** Sale de un grupo (darse de baja) y pone al día la lista de grupos. */
export async function leaveGroup(grupo: string) {
  await api('salir', { grupo });
  set({ grupos: account.grupos?.filter((g) => g.id !== grupo) ?? null });
  save();
  refreshGroups().catch(() => {});
}

/** Silencia o enciende los avisos de un grupo, sin salir de él. */
export async function setGroupAlerts(grupo: string, si: boolean) {
  const r = await api<{ avisos: boolean }>('avisosGrupo', { grupo, si });
  set({ grupos: account.grupos?.map((g) => (g.id === grupo ? { ...g, avisos: r.avisos } : g)) ?? null });
  save();
  return r.avisos;
}

/** Error que muestran las funciones con IA cuando hace falta entrar; las pantallas lo cambian por <Welcome>. */
export const NEEDS_ACCOUNT = 'Para usar la IA necesitas una cuenta gratuita.';

/**
 * Cabeceras para /api/estudiar y /api/buscar. Sin conexión lanza NEEDS_CONNECTION y sin cuenta NEEDS_ACCOUNT,
 * sin llamar al servidor.
 */
export async function aiHeaders(): Promise<Record<string, string>> {
  requireConnection();
  await load();
  if (!account.llave) throw new Error(NEEDS_ACCOUNT);
  await pedirPermisoIa();
  // El idioma de la app: la IA responde en él (api/_idioma.ts).
  // Lo que esta versión de la app sabe recibir: el servidor no le manda nada más nuevo (src/lib/protocolo.ts).
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${account.llave}`,
    'X-Idioma': idiomaActual(),
    [CABECERA_PROTOCOLO]: String(PROTOCOLO),
  };
}

/** La llave de sesión, o null sin cuenta (para /api/notificaciones, que también funciona sin cuenta). */
export async function sessionKey() {
  await load();
  return account.llave;
}

/** Respuesta 401 de una función con IA: la sesión ya no vale y se olvida en este dispositivo. */
export function aiDenied(): never {
  set({ llave: null, usuario: null, grupos: null, iglesia: null, cuidador: false, sembrador: null, cuentaPlay: null });
  save();
  throw new Error(NEEDS_ACCOUNT);
}

/** Avisa a los grupos que se leyó un capítulo. Sin cuenta o sin red no hace nada. */
export async function reportReading(book: string, chapter: number) {
  await load();
  if (!account.llave) return;
  await api('leido', { libro: book, capitulo: chapter }).catch(() => {});
  refreshGroups().catch(() => {});
}

let rachaEnviada = '';

/** Pone al día la racha devocional en la cuenta (el aro de luz de la foto en la comunidad). Solo si cambió. */
export async function reportarRacha(dias: number, vence: string | null) {
  const clave = `${dias}|${vence}`;
  if (clave === rachaEnviada || !(await sessionKey())) return;
  rachaEnviada = clave;
  await api('racha', { dias, vence }).catch(() => {
    rachaEnviada = '';
  });
}

let servicioEnviado = -1;
/** Pone al día en la cuenta cuántas veces se ha servido, para la corona de estrellas de la foto (src/lib/servicio.ts). */
export async function reportarServicio(total: number) {
  if (total === servicioEnviado || !(await sessionKey())) return;
  servicioEnviado = total;
  await api('servicio', { total }).catch(() => {
    servicioEnviado = -1;
  });
}

let caminoEnviado = -1;
/**
 * Pone al día el aro del camino de La Biblia en un año en la foto. El servidor cuenta los sellos que ya llegaron con la
 * sincronización, así que se espera un rato a que suban; si todavía cuenta menos, se vuelve a pedir la próxima vez.
 */
export async function reportarCamino(sellos: number) {
  if (sellos === caminoEnviado || !(await sessionKey())) return;
  caminoEnviado = sellos;
  await new Promise((r) => setTimeout(r, 20_000));
  const res = (await api('camino', {}).catch(() => null)) as { camino?: number } | null;
  if ((res?.camino ?? -1) < sellos) caminoEnviado = -1;
}

export function useAccount() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((t) => t + 1);
    listeners.add(l);
    load().then(() => {
      if (account.llave && !account.grupos) refreshGroups().catch(() => {});
    });
    return () => {
      listeners.delete(l);
    };
  }, []);
  return { ...account, ready: isLoaded };
}

/** Texto corto de cuánto hace que se escribió algo. */
export function ago(iso: string) {
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (mins < 1) return 'ahora';
  if (mins < 60) return `hace ${mins} min`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 7) return days === 1 ? 'ayer' : `hace ${days} días`;
  return new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short' });
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
