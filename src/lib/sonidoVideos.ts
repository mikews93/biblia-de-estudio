// Sonido de los videos a pantalla completa (Comunidad → Deslizar y /video/<id>), como en TikTok o Reels: si la
// persona silencia un video, los siguientes también llegan en silencio hasta que vuelva a activar el sonido (lo que
// dure la sesión). Y los videos se pausan solos cuando la app o la pestaña quedan en segundo plano.

import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

let conSonido = true;
const oyentes = new Set<(si: boolean) => void>();

export const sonidoActivo = () => conSonido;

export function ponerSonido(si: boolean) {
  conSonido = si;
  oyentes.forEach((f) => f(si));
}

/** El sonido elegido para los videos y cómo cambiarlo. */
export function useSonidoVideos(): [boolean, (si: boolean) => void] {
  const [si, setSi] = useState(conSonido);
  useEffect(() => {
    oyentes.add(setSi);
    return () => void oyentes.delete(setSi);
  }, []);
  return [si, ponerSonido];
}

/**
 * Los navegadores solo dejan arrancar un video con sonido si la persona ya tocó algo en la página (al llegar desde
 * Comunidad sí; al abrir un enlace compartido, todavía no). En las apps no hay esa regla.
 */
export function puedeSonarSolo(): boolean {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return true;
  const activacion = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  // Safari viejo no lo dice: se intenta y, si el navegador lo frena, el video sigue en silencio.
  return activacion ? activacion.hasBeenActive : true;
}

/** Si la app (o la pestaña, en la web) está a la vista. */
export function usePrimerPlano(): boolean {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof document === 'undefined') return;
      const cambio = () => setVisible(document.visibilityState !== 'hidden');
      document.addEventListener('visibilitychange', cambio);
      return () => document.removeEventListener('visibilitychange', cambio);
    }
    const sub = AppState.addEventListener('change', (s) => setVisible(s === 'active'));
    return () => sub.remove();
  }, []);
  return visible;
}
