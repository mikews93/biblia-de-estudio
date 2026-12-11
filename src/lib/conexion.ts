import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { nativeOnline, onNativeChange } from './red';

// Si hay internet. En la web lo dice el navegador (navigator.onLine y los eventos online/offline); en el
// teléfono, expo-network (red.native.ts).

/** Error que lanzan las funciones con IA o comunidad sin conexión; las pantallas lo cambian por <NeedsConnection>. */
export const NEEDS_CONNECTION = 'Esto necesita conexión a internet.';

// En la web, navigator.onLine a veces dice «sin conexión» teniendo internet (Brave o Chrome en Mac con VPN, Docker o
// adaptadores virtuales). Por eso una respuesta reciente de las funciones del servidor (/api/) vale más que el
// navegador: si llegó una hace menos de un minuto, hay conexión. Las dos rutas que el service worker puede sacar de
// la caché (public/sw.js) no cuentan.
const CONFIRMA_MS = 60_000;
let confirmadoEn = 0;
const EVENTO = 'zarza:en-linea';

/** Hubo respuesta del servidor ahora mismo: hay conexión aunque el navegador diga lo contrario. */
export function marcarEnLinea() {
  const antes = Date.now() - confirmadoEn < CONFIRMA_MS;
  confirmadoEn = Date.now();
  if (!antes && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event(EVENTO));
  }
}

/** Si una respuesta de fetch demuestra que hay red: viene de una función del servidor que el service worker no guarda. */
export function pruebaConexion(url: string): boolean {
  try {
    const u = new URL(url, typeof location !== 'undefined' ? location.href : 'https://zarzabiblia.com');
    if (!u.pathname.startsWith('/api/')) return false;
    if (u.pathname === '/api/comentario') return false;
    if (u.pathname === '/api/biblia' && u.searchParams.has('imagen')) return false;
    return true;
  } catch {
    return false;
  }
}

const urlDe = (input: RequestInfo | URL) => (typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);

if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.fetch === 'function') {
  const original = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) =>
    original(input, init).then(
      (res) => {
        if (pruebaConexion(urlDe(input))) marcarEnLinea();
        return res;
      },
      (e: unknown) => {
        // La red falló de verdad (no una búsqueda cancelada): ya no vale la respuesta de antes.
        if (e instanceof TypeError && pruebaConexion(urlDe(input))) confirmadoEn = 0;
        throw e;
      },
    );
}

export const isOnline = () =>
  Platform.OS !== 'web'
    ? nativeOnline()
    : typeof navigator === 'undefined' || navigator.onLine !== false || Date.now() - confirmadoEn < CONFIRMA_MS;

/** Lanza NEEDS_CONNECTION sin llamar al servidor cuando el dispositivo está sin conexión. */
export function requireConnection() {
  if (!isOnline()) throw new Error(NEEDS_CONNECTION);
}

export function useOnline() {
  const [online, setOnline] = useState(isOnline);
  useEffect(() => {
    const update = () => setOnline(isOnline());
    if (Platform.OS !== 'web') {
      update();
      return onNativeChange(update);
    }
    if (typeof window === 'undefined') return;
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    window.addEventListener(EVENTO, update);
    update();
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
      window.removeEventListener(EVENTO, update);
    };
  }, []);
  return online;
}
