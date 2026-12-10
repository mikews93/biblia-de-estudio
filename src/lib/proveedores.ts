// Entrar (o crear la cuenta) con Google, Apple o Facebook, y conectarlos desde el perfil. El servidor usa Auth.js
// (api/_entrar.ts); la cuenta sigue siendo la de /api/comunidades.
//
// El viaje: la app pide a proveedorInicio una dirección con un pase de un solo uso y un estado que solo ella conoce;
// abre la dirección (en la web, en una ventana aparte o en la misma pestaña si el navegador la bloquea; en el
// teléfono, en el navegador seguro del sistema) y pregunta cada poco con el estado hasta que la persona termina.
// El estado se guarda en el dispositivo: si Android pausa o recarga la app mientras la persona está en el proveedor,
// al volver a la app se retoma la espera (useViajePendiente) en vez de perder la sesión.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { appleNativoDisponible, pedirCredencialApple } from './appleNativo';
import { api, startSession, updateUser, Usuario } from './comunidad';

export type Proveedor = 'google' | 'apple' | 'facebook';
export const NOMBRE: Record<Proveedor, string> = { google: 'Google', apple: 'Apple', facebook: 'Facebook' };
type Modo = 'entrar' | 'conectar';

const PENDING = 'entrar-viaje';
// El código con que el servidor deja terminar una vuelta que llegó a otro navegador del teléfono (rescate, api/comunidades.ts).
const CODIGO = 'entrar-codigo';
// La página de vuelta (api/_entrar.ts) lee esta marca para regresar a la app en la misma pestaña.
const SAME_TAB = 'entrar-misma-pestana';
const NATIVO = Platform.OS !== 'web';

type Listos = Record<Proveedor, boolean> & { appleNativo?: boolean };
let available: Promise<Listos> | null = null;
// En el iPhone, Apple se usa con su hoja nativa (appleNativo.ios.ts), no con el navegador.
const APPLE_NATIVO = Platform.OS === 'ios';

/**
 * Los proveedores que se pueden usar aquí, en el orden en que se muestran. En iPhone, Apple pide ofrecer «Iniciar
 * sesión con Apple» junto a cualquier otro inicio con terceros (regla 4.8): sin Apple, allí se entra solo con correo.
 */
export async function proveedoresDisponibles(): Promise<Proveedor[]> {
  available ??= api<Listos>('proveedores').catch(() => {
    available = null;
    return { google: false, apple: false, facebook: false };
  });
  const listos = { ...(await available) };
  if (APPLE_NATIVO) listos.apple = Boolean(listos.appleNativo) && (await appleNativoDisponible());
  if (Platform.OS === 'ios' && !listos.apple) return [];
  const orden: Proveedor[] = Platform.OS === 'ios' ? ['apple', 'google', 'facebook'] : ['google', 'apple', 'facebook'];
  return orden.filter((p) => listos[p]);
}

const session = {
  get: (k: string) => {
    try {
      return globalThis.sessionStorage?.getItem(k) ?? null;
    } catch {
      return null;
    }
  },
  set: (k: string, v: string | null) => {
    try {
      if (v === null) globalThis.sessionStorage?.removeItem(k);
      else globalThis.sessionStorage?.setItem(k, v);
    } catch {}
  },
};

type Result = { usuario: Usuario; llave?: string };

let attempt = 0;
// El estado del viaje que esta pantalla ya está esperando, para no esperarlo dos veces al volver a la app.
let waiting: string | null = null;

// Se guarda «modo:estado» (el estado es base64url, sin «:»); los viajes guardados antes eran solo el estado.
const guardar = (estado: string | null, modo: Modo = 'entrar') =>
  (estado ? AsyncStorage.setItem(PENDING, `${modo}:${estado}`) : AsyncStorage.multiRemove([PENDING, CODIGO])).catch(() => {});

/** Guarda el código que trae bibliadeestudio://vuelta?codigo=…, si lo trae. */
export async function recibirVuelta(codigo: unknown) {
  if (typeof codigo === 'string' && /^[\w-]{20,64}$/.test(codigo)) await AsyncStorage.setItem(CODIGO, codigo).catch(() => {});
}
const codigoDeUrl = (url: string) => {
  try {
    return new URL(url).searchParams.get('codigo');
  } catch {
    return null;
  }
};

async function leerPendiente(): Promise<{ estado: string; modo: Modo } | null> {
  const v = await AsyncStorage.getItem(PENDING).catch(() => null);
  if (!v) return null;
  const i = v.indexOf(':');
  if (i < 0) return { estado: v, modo: 'entrar' };
  return { estado: v.slice(i + 1), modo: v.slice(0, i) === 'conectar' ? 'conectar' : 'entrar' };
}

/**
 * Si hay un viaje a medias que nadie está esperando, la pantalla que debe retomarlo (/entrar o /cuenta). Pasa cuando
 * Android cerró la app mientras la persona estaba en Google: al volver con bibliadeestudio://vuelta la app arranca de
 * cero en esa ruta y, sin esto, la entrada se perdía.
 */
export async function pantallaViajePendiente(): Promise<'/entrar' | '/cuenta' | null> {
  const p = await leerPendiente();
  if (!p || waiting === p.estado) return null;
  return p.modo === 'conectar' ? '/cuenta' : '/entrar';
}

async function waitFor(estado: string, closed: () => boolean): Promise<Result | null> {
  const mine = ++attempt;
  waiting = estado;
  // Algunas páginas cortan el vínculo con la ventana y la dan por cerrada aunque siga abierta, y en el teléfono el
  // navegador se cierra justo al terminar: al verla cerrada se sigue preguntando un rato antes de rendirse. Ese rato
  // solo corre con la app a la vista: mientras la persona sigue en el proveedor, Android pausa la app.
  let closedAt: number | null = null;
  const deadline = Date.now() + 10 * 60_000;
  try {
    while (Date.now() < deadline && mine === attempt) {
      const codigo = NATIVO ? await AsyncStorage.getItem(CODIGO).catch(() => null) : null;
      const r = await api<Result & { pendiente?: boolean }>('proveedorResultado', codigo ? { estado, codigo } : { estado });
      if (!r.pendiente) return r;
      if (AppState.currentState !== 'active') closedAt = null;
      else if (closed()) closedAt ??= Date.now();
      if (closedAt && Date.now() - closedAt > (NATIVO ? 15_000 : 45_000)) return null;
      await new Promise((ok) => setTimeout(ok, 1200));
    }
    return null;
  } finally {
    if (waiting === estado) waiting = null;
    // Terminó (o se rindió): ya no hay nada que retomar. Si lo reemplazó otro intento, ese guarda el suyo.
    if (mine === attempt) guardar(null);
  }
}

async function apply(r: Result | null) {
  if (!r) return false;
  if (r.llave) await startSession({ usuario: r.usuario, llave: r.llave });
  else updateUser(r.usuario);
  return true;
}

/**
 * Entra con el proveedor (modo «entrar», que también crea la cuenta) o lo conecta a la cuenta abierta (modo
 * «conectar»). Resuelve true al terminar, false si la persona cerró la ventana; los fallos llegan como error.
 */
export async function entrarCon(proveedor: Proveedor, modo: Modo): Promise<boolean> {
  if (APPLE_NATIVO && proveedor === 'apple') {
    const n = await api<{ nonce: string; hash: string; hasta: number; firma: string }>('appleNonce');
    const c = await pedirCredencialApple(n.hash);
    if (!c) return false;
    return apply(await api<Result>('entrarAppleNativo', { token: c.token, nombre: c.nombre, codigo: c.codigo, modo, nonce: n.nonce, hasta: n.hasta, firma: n.firma }));
  }
  if (NATIVO) {
    const { url, estado } = await api<{ url: string; estado: string }>('proveedorInicio', { proveedor, modo, nativo: true });
    await guardar(estado, modo);
    let closed = false;
    const result = waitFor(estado, () => closed);
    WebBrowser.openAuthSessionAsync(url, 'bibliadeestudio://vuelta')
      .then((r) => (r.type === 'success' ? recibirVuelta(codigoDeUrl(r.url)) : undefined))
      .catch(() => {})
      .finally(() => (closed = true));
    const r = await result;
    // Solo iOS sabe cerrar la ventana desde la app; en Android dismissAuthSession lanza un error y la sesión ya
    // recogida se perdía. Allí la ventana se cierra sola con la redirección a bibliadeestudio://vuelta.
    if (Platform.OS === 'ios') WebBrowser.dismissAuthSession();
    return apply(r);
  }
  // La ventana se abre antes de esperar al servidor: los navegadores solo dejan abrirla al tocar.
  const popup = window.open('', 'entrar', 'popup,width=520,height=680');
  try {
    const { url, estado } = await api<{ url: string; estado: string }>('proveedorInicio', { proveedor, modo });
    await guardar(estado, modo);
    if (!popup || popup.closed) {
      session.set(SAME_TAB, '1');
      location.assign(url);
      return new Promise<boolean>(() => {});
    }
    popup.location.href = url;
    return apply(await waitFor(estado, () => popup.closed));
  } catch (e) {
    popup?.close();
    throw e;
  }
}

/**
 * Termina el viaje que quedó pendiente en este dispositivo, si lo hay: al volver del proveedor en la misma pestaña
 * (web), o cuando el teléfono pausó o recargó la app mientras la persona estaba en el proveedor.
 */
export async function retomarViaje() {
  const estado = (await leerPendiente())?.estado;
  if (!estado || waiting === estado) return false;
  session.set(SAME_TAB, null);
  return apply(await waitFor(estado, () => true));
}

/**
 * Retoma el viaje pendiente al abrir la pantalla y cada vez que la app vuelve a estar a la vista. `run` envuelve la
 * espera (para mostrar los errores) y `onDone` se llama si terminó bien.
 */
export function useViajePendiente(run: (fn: () => Promise<void>) => unknown, onDone: () => void) {
  useEffect(() => {
    const retomar = () =>
      run(async () => {
        if (await retomarViaje()) onDone();
      });
    retomar();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && retomar());
    return () => sub.remove();
  }, []);
}

export async function desconectar(proveedor: Proveedor) {
  updateUser((await api<{ usuario: Usuario }>('desconectarProveedor', { proveedor })).usuario);
}
