// Medir sin rastrear (Mike, 2026-12-10). Dos cosas, sin cookies ni identificadores:
// - En la web, eventos de Vercel Web Analytics (el mismo script de public/index.html, solo en los dominios públicos):
//   qué botones de instalar y de entrar se tocan. Sin datos de la persona.
// - En todas partes, sumas anónimas de uso (abajo), que Vercel no ve.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { apiAnonima, esCuidador, today } from './comunidad';
import { type Plataforma, type Recuerdo, claveDeSistema, claveDeUsoValida, clavesDeApertura, esRobot, pantallaDeRuta } from './usoClaves';

type Datos = Record<string, string | number | boolean | null>;

/** Un evento de Vercel Web Analytics. En la app nativa y fuera de los dominios públicos no hace nada. */
export function evento(nombre: string, datos?: Datos) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const va = (window as unknown as { va?: (tipo: string, ev: { name: string; data?: Datos }) => void }).va;
  try {
    va?.('event', { name: nombre, ...(datos ? { data: datos } : {}) });
  } catch {
    // Medir nunca rompe la app.
  }
}

// Uso de la app sin rastrear (Mike, 2026-12-11; claves en src/lib/usoClaves.ts). En la web, la PWA y la app nativa:
// - Al abrir, una vez al día, «se abrió hoy» (y «esta semana» / «este mes» la primera vez de cada una), si es la
//   primera vez y cuántos días lleva desde entonces (1, 7 o 30): así salen activos, nuevos y cuántos vuelven.
// - Qué pantallas y funciones se usan y qué falla, cada una contada una vez por aparato y por día.
// Nada de eso lleva cuenta, aparato ni dirección: se juntan unos segundos y viajan en un lote (api/_uso.ts).

const RECUERDO = 'uso-recuerdo';
const CONTADAS = 'uso-contadas';
const ESPERA = 15_000;

/** web, pwa (instalada en la pantalla de inicio), android o ios. */
export function plataforma(): Plataforma {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android') return 'android';
  try {
    if (typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches) return 'pwa';
  } catch {}
  return 'web';
}

/** Cuenta solo en los dominios públicos y en la app nativa: ni las pruebas ni las copias de vista previa. */
function cuenta() {
  if (Platform.OS !== 'web') return true;
  if (typeof window === 'undefined') return false;
  if ((window as { __medirSiempre?: boolean }).__medirSiempre) return true;
  // Rastreadores (Googlebot ejecuta la app) y navegadores manejados por programas: no son personas.
  if (typeof navigator !== 'undefined' && (navigator.webdriver === true || esRobot(navigator.userAgent))) return false;
  return /(^|\.)(zarzabiblia\.com|migueblanco\.com)$/.test(window.location.hostname);
}

// Un robot que ejecuta la app con un navegador normal (sin «HeadlessChrome» ni webdriver) se contaba como gente: el
// 24 de diciembre salieron 57 computadores nuevos en la web cuando Vercel vio 4. Una persona toca, escribe, mueve el
// ratón o la rueda; ese robot no. En la web (no en la instalada ni en la nativa) nada se manda hasta ese primer gesto.
const GESTOS = ['pointerdown', 'pointermove', 'touchstart', 'keydown', 'wheel'] as const;
let persona: Promise<void> | null = null;

/** Se cumple con el primer gesto de verdad de una persona. Fuera de la web del navegador, enseguida. */
export function esperarPersona(): Promise<void> {
  if (persona) return persona;
  if (Platform.OS !== 'web' || typeof window === 'undefined' || plataforma() !== 'web' || (window as { __medirSiempre?: boolean }).__medirSiempre) {
    persona = Promise.resolve();
    return persona;
  }
  persona = new Promise<void>((listo) => {
    const al = (e: Event) => {
      // Un evento creado por un programa (dispatchEvent) no es un gesto.
      if (!e.isTrusted) return;
      for (const g of GESTOS) window.removeEventListener(g, al, true);
      listo();
    };
    for (const g of GESTOS) window.addEventListener(g, al, { capture: true, passive: true });
  });
  return persona;
}

let pendientes: string[] = [];
let contadas: { dia: string; claves: string[] } | null = null;
let reloj: ReturnType<typeof setTimeout> | null = null;

async function cargarContadas() {
  if (contadas?.dia === today()) return contadas;
  try {
    const raw = await AsyncStorage.getItem(CONTADAS);
    const guardado = raw ? (JSON.parse(raw) as { dia: string; claves: string[] }) : null;
    contadas = guardado?.dia === today() ? guardado : { dia: today(), claves: [] };
  } catch {
    contadas = { dia: today(), claves: [] };
  }
  return contadas;
}

function programar() {
  if (reloj) return;
  reloj = setTimeout(() => {
    reloj = null;
    enviarUso().catch(() => {});
  }, ESPERA);
}

/** Cuenta una clave una vez por día en este aparato. */
export async function contar(clave: string) {
  if (!cuenta() || !claveDeUsoValida(clave)) return;
  const hoy = await cargarContadas();
  if (hoy.claves.includes(clave) || pendientes.includes(clave)) return;
  hoy.claves.push(clave);
  pendientes.push(clave);
  AsyncStorage.setItem(CONTADAS, JSON.stringify(hoy)).catch(() => {});
  programar();
}

/** Manda lo juntado. Si no hay conexión, se queda para el próximo intento. */
export async function enviarUso() {
  if (!pendientes.length) return;
  await esperarPersona();
  if (!pendientes.length) return;
  const lote = pendientes;
  pendientes = [];
  try {
    if (await esCuidador()) return;
    await apiAnonima('usoLote', { dia: today(), claves: lote });
  } catch {
    pendientes = [...lote, ...pendientes].slice(0, 200);
  }
}

/** Al abrir o volver a la app: las claves de apertura del día (una vez por día). */
/**
 * `version` es la clave de la versión que corre (usoClaves.claveDeVersion), que arma _layout: este archivo no importa
 * version.ts para no cargar expo-constants en las pruebas que lo usan.
 */
let abriendo: Promise<void> | null = null;

export function avisarAppAbierta(version?: string | null): Promise<void> {
  // Mientras espera el primer gesto puede volver a llamarse (al volver a la app): una sola vez, para no contar doble.
  abriendo ??= abrir(version).finally(() => {
    abriendo = null;
  });
  return abriendo;
}

async function abrir(version?: string | null) {
  if (!cuenta()) return;
  try {
    // El recuerdo (primera vez, día, semana) se toca solo cuando hay una persona: un robot no gasta el «nuevo».
    await esperarPersona();
    const raw = await AsyncStorage.getItem(RECUERDO);
    const antes: Recuerdo = raw ? JSON.parse(raw) : {};
    // Quien ya tenía la app nativa antes de esto no es nuevo: avisaba con «uso-app-dia».
    if (!antes.primera && Platform.OS !== 'web' && (await AsyncStorage.getItem('uso-app-dia'))) antes.primera = '2026-12-10';
    const donde = plataforma();
    const { claves, recuerdo } = clavesDeApertura(today(), donde, antes, version);
    if (!claves.length) return;
    // En la web, también en qué aparato (iPhone, Android o computador), una vez al día como lo demás.
    const sistema = typeof navigator !== 'undefined' ? claveDeSistema(donde, navigator.userAgent ?? '', navigator.maxTouchPoints ?? 0) : null;
    if (sistema) claves.push(sistema);
    await AsyncStorage.setItem(RECUERDO, JSON.stringify(recuerdo));
    pendientes.push(...claves);
    await enviarUso();
  } catch {
    // Medir nunca rompe la app.
  }
}

/** La pantalla de una ruta, una vez al día. */
export function contarPantalla(ruta: string) {
  const p = pantallaDeRuta(ruta);
  if (p) contar(`pantalla:${p}`).catch(() => {});
}
