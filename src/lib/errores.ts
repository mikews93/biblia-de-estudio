import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { esAjeno } from './fallosAjenos';
import { compilacion, etiqueta } from './version';

/**
 * Avisos de fallos (api/_errores.ts): cuando algo se rompe, la app manda el mensaje, el comienzo de la pila, la pantalla
 * y la versión, sin cuenta ni nada de la persona. Quienes cuidan Zarza los ven en /cuidar.
 *
 * - Una pantalla que se rompe la atrapa el ErrorBoundary de src/app/_layout.tsx.
 * - Lo que se rompe fuera de React: en la web, los eventos «error» y «unhandledrejection»; en el teléfono, el manejador
 *   global de React Native. Si el fallo cierra la app, el aviso queda guardado y se manda al abrirla otra vez.
 * - Como mucho MAX_SESION avisos por sesión, y cada fallo una sola vez.
 * - En la web, si falta código de una publicación anterior (esCodigoViejo), la app recarga sola y no avisa.
 */

export type Origen = 'pantalla' | 'global' | 'promesa';
export type Aviso = { plataforma: 'web' | 'android' | 'ios'; origen: Origen; mensaje: string; pila: string; ruta: string; version: string; fatal: boolean };

const API = process.env.EXPO_PUBLIC_API_URL ?? '';
const PENDIENTES = 'errores-pendientes';
const MAX_SESION = 8;
const MAX_PILA_LINEAS = 12;

let ruta = '/';
let instalado = false;
const enviados = new Set<string>();

/** La pantalla abierta, para decir dónde pasó un fallo que llega fuera de React (lo pone src/app/_layout.tsx). */
export function seguirRuta(r: string) {
  ruta = r;
}

/** Fallos que no dicen nada útil o que no son de Zarza (extensiones del navegador, scripts de terceros). */
export function ignorar(mensaje: string, pila: string) {
  if (!mensaje) return true;
  if (/^Script error\.?$/i.test(mensaje)) return true;
  if (/ResizeObserver loop/i.test(mensaje)) return true;
  if (/AbortError|The user aborted a request|cancelled|canceled/i.test(mensaje)) return true;
  // Una animación entre pantallas (src/lib/transition.ts) que el navegador saltó porque la pestaña se escondió o cambió
  // el tamaño de la ventana: la navegación ocurre igual, solo sin animación.
  if (/InvalidStateError/.test(mensaje) && /transition/i.test(mensaje)) return true;
  // El navegador no deja reproducir un video o audio solo (ahorro de batería, sin un toque antes, Safari que no
  // admite algo): expo-video llama a play() sin atrapar la promesa. El video queda quieto y se reproduce al tocarlo.
  if (/^(NotAllowedError|NotSupportedError)\b/.test(mensaje)) return true;
  // Sin conexión y sin el capítulo descargado: la pantalla ya lo dice; no es un fallo de Zarza (src/lib/data.ts).
  if (/^(Error: )?Sin conexión, y esto no está descargado/.test(mensaje)) return true;
  // Billeteras cripto (window.ethereum), extensiones, navegadores dentro de otras apps: src/lib/fallosAjenos.ts.
  return esAjeno({ plataforma: Platform.OS, mensaje, pila });
}

/**
 * Un trozo del código de la web que no se pudo traer. Casi siempre es una pestaña (o la app instalada) que quedó abierta
 * con la versión de antes: al publicar, los archivos viejos dejan de existir. También pasa si se corta la red justo ahí.
 */
export function esCodigoViejo(error: unknown) {
  const e = error as { name?: unknown; message?: unknown } | null;
  const texto = e && typeof e === 'object' ? `${String(e.name ?? '')} ${String(e.message ?? '')}` : String(error ?? '');
  return /AsyncRequireError|Loading module \S+ failed|did not finish registering its modules|ChunkLoadError|Failed to fetch dynamically imported module/i.test(
    texto,
  );
}

/** La dirección del trozo de código que no se pudo traer, si el mensaje la trae. */
export function urlDelCodigo(error: unknown) {
  const e = error as { message?: unknown } | null;
  const texto = e && typeof e === 'object' ? String(e.message ?? '') : String(error ?? '');
  return texto.match(/https?:\/\/\S+?\.js\b/)?.[0] ?? null;
}

/**
 * Tras recargar, si un trozo de código sigue sin llegar, se mira si existe en el servidor. Si no existe (404), la
 * página quedó con una publicación anterior; si no responde, falla la red. Ninguno de los dos es un fallo de Zarza.
 * Solo si el archivo está ahí y aun así no cargó vale la pena avisar.
 */
async function codigoExiste(url: string | null) {
  if (!url) return true;
  try {
    const res = await fetch(url, { method: 'HEAD', cache: 'no-store' });
    return res.ok;
  } catch {
    return false;
  }
}

const RECARGA = 'zarza-recarga-version';
const ESPERA_RECARGA = 60_000;

/**
 * En la web, recarga una vez para traer la versión nueva. Devuelve false si no hay conexión o si ya se recargó hace
 * menos de un minuto (así nunca queda recargando sin parar).
 */
export function recargarVersionNueva() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  try {
    if (Date.now() - Number(sessionStorage.getItem(RECARGA) ?? 0) < ESPERA_RECARGA) return false;
    sessionStorage.setItem(RECARGA, String(Date.now()));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

function recargadoHacePoco() {
  try {
    return Date.now() - Number(sessionStorage.getItem(RECARGA) ?? 0) < ESPERA_RECARGA;
  } catch {
    return false;
  }
}

export function armarAviso(error: unknown, origen: Origen, fatal = false): Aviso | null {
  const e = error instanceof Error ? error : null;
  const mensaje = (e ? `${e.name && e.name !== 'Error' ? `${e.name}: ` : ''}${e.message}` : String(error ?? '')).trim();
  const pila = (e?.stack ?? '').split('\n').slice(0, MAX_PILA_LINEAS).join('\n');
  if (ignorar(mensaje, pila)) return null;
  const c = compilacion();
  return { plataforma: c.plataforma, origen, mensaje: mensaje.slice(0, 300), pila, ruta, version: etiqueta(c), fatal };
}

async function enviar(aviso: Aviso) {
  const res = await fetch(`${API}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accion: 'errorApp', ...aviso }),
    keepalive: true,
  });
  // Un 4xx no se reintenta: el servidor no lo quiso. Sin conexión o con el servidor caído, sí.
  if (!res.ok && res.status >= 500) throw new Error(String(res.status));
}

/**
 * «Reportar un problema» (Acerca de Zarza): lo que la persona cuenta, con la pantalla de antes, la versión y la
 * plataforma. El correo va solo si quiere que le respondan. Llega a /cuidar, como los fallos.
 */
export async function reportarProblema(texto: string, contacto: string, desde?: string) {
  const c = compilacion();
  const res = await fetch(`${API}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accion: 'reportarProblema', texto, contacto, plataforma: c.plataforma, ruta: desde ?? ruta, version: etiqueta(c) }),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(json.error ?? 'No se pudo enviar. Revisa la conexión e inténtalo otra vez.');
}

async function guardarPendiente(aviso: Aviso) {
  try {
    const antes = JSON.parse((await AsyncStorage.getItem(PENDIENTES)) ?? '[]') as Aviso[];
    await AsyncStorage.setItem(PENDIENTES, JSON.stringify([...antes, aviso].slice(-MAX_SESION)));
  } catch {}
}

/** Manda el aviso de un fallo. Nunca lanza: avisar de un fallo no puede romper otra cosa. */
export async function reportarError(error: unknown, origen: Origen, fatal = false) {
  try {
    if (__DEV__) return;
    // Código viejo tras publicar: no es un fallo de Zarza. La pantalla rota recarga sola (src/components/PantallaRota.tsx);
    // solo se avisa si sigue fallando con conexión después de recargar.
    if (esCodigoViejo(error)) {
      if (origen !== 'pantalla') return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (!recargadoHacePoco()) return;
      if (!(await codigoExiste(urlDelCodigo(error)))) return;
    }
    const aviso = armarAviso(error, origen, fatal);
    if (!aviso) return;
    const clave = `${aviso.mensaje}|${aviso.pila.split('\n')[1] ?? ''}`;
    if (enviados.has(clave) || enviados.size >= MAX_SESION) return;
    enviados.add(clave);
    // Y una suma anónima de «a alguien le falló algo hoy» (src/lib/medir.ts), sin el detalle.
    void import('./medir').then((m) => m.contar(origen === 'pantalla' ? 'traba:pantalla-rota' : 'traba:fallo')).catch(() => {});
    // Si la app se va a cerrar, primero queda guardado por si el envío no alcanza a salir.
    if (fatal && Platform.OS !== 'web') await guardarPendiente(aviso);
    try {
      await enviar(aviso);
      if (fatal && Platform.OS !== 'web') await AsyncStorage.removeItem(PENDIENTES);
    } catch {
      if (!fatal || Platform.OS === 'web') await guardarPendiente(aviso);
    }
  } catch {}
}

/** Manda los avisos que quedaron guardados (la app se cerró o no había conexión). */
async function mandarPendientes() {
  try {
    const pendientes = JSON.parse((await AsyncStorage.getItem(PENDIENTES)) ?? '[]') as Aviso[];
    if (!pendientes.length) return;
    await AsyncStorage.removeItem(PENDIENTES);
    for (const a of pendientes) await enviar(a).catch(() => {});
  } catch {}
}

type ManejadorGlobal = (error: unknown, fatal?: boolean) => void;
type ErrorUtilsRN = { getGlobalHandler: () => ManejadorGlobal; setGlobalHandler: (h: ManejadorGlobal) => void };

/** Empieza a escuchar los fallos. Se llama una vez al abrir la app. */
export function instalarAvisosDeErrores() {
  if (instalado || __DEV__) return;
  instalado = true;
  setTimeout(mandarPendientes, 5000);

  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') return;
    window.addEventListener('error', (e) => {
      // Sin e.error (o con un Error sin pila) el navegador al menos dice de qué archivo vino: si no es de Zarza, no se
      // avisa (src/lib/fallosAjenos.ts). Sin archivo ni error, es código de otro sitio que el navegador no deja ver.
      const archivo = e.filename ? `at ${e.filename}:${e.lineno}:${e.colno}` : '';
      if (!e.error && !archivo) return;
      if (e.error instanceof Error && !e.error.stack && archivo) {
        try {
          e.error.stack = `${e.error.name}: ${e.error.message}\n    ${archivo}`;
        } catch {}
      }
      reportarError(e.error ?? Object.assign(new Error(String(e.message ?? '')), { stack: `Error: ${e.message}\n    ${archivo}` }), 'global');
    });
    window.addEventListener('unhandledrejection', (e) => reportarError(e.reason, 'promesa'));
    return;
  }

  const utils = (globalThis as { ErrorUtils?: ErrorUtilsRN }).ErrorUtils;
  if (!utils) return;
  const anterior = utils.getGlobalHandler();
  utils.setGlobalHandler((error, fatal) => {
    if (!fatal) {
      reportarError(error, 'global');
      anterior(error, fatal);
      return;
    }
    // Un fallo que cierra la app: se espera un momento a que el aviso quede guardado (o salga) y luego sigue el cierre.
    let hecho = false;
    const seguir = () => {
      if (hecho) return;
      hecho = true;
      anterior(error, fatal);
    };
    const espera = setTimeout(seguir, 1500);
    reportarError(error, 'global', true).finally(() => {
      clearTimeout(espera);
      seguir();
    });
  });
}
