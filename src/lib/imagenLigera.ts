import { PixelRatio, Platform } from 'react-native';

const API = process.env.EXPO_PUBLIC_API_URL ?? '';

/** Anchos que sirve la optimización de imágenes de Vercel (vercel.json → images.sizes). */
export const ANCHOS_IMAGEN = [360, 540, 720, 1080] as const;

/**
 * Las imágenes de los carruseles de Zarza se guardan en Vercel Blob tal cual salen de Rvela (PNG de 1080×1350, unos
 * 2–3 MB cada una). Decodificarlas enteras en un teléfono para mostrarlas a 360 px de ancho trababa el deslizar: aquí
 * se piden a la optimización de imágenes de Vercel (/_vercel/image), achicadas al ancho en pantalla y en WebP.
 * Solo en la web publicada y en las apps: en las pruebas locales no hay /_vercel/image y se usa la original.
 */
export function imagenLigera(url: string, anchoEnPantalla: number): string {
  if (!/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(url)) return url;
  let base = API;
  if (Platform.OS === 'web') {
    const host = typeof location === 'undefined' ? '' : location.hostname;
    if (!host || host === 'localhost' || host === '127.0.0.1') return url;
    base = '';
  } else if (!base) return url;
  const px = anchoEnPantalla * PixelRatio.get();
  const w = ANCHOS_IMAGEN.find((a) => a >= px) ?? ANCHOS_IMAGEN[ANCHOS_IMAGEN.length - 1];
  return `${base}/_vercel/image?url=${encodeURIComponent(url)}&w=${w}&q=75`;
}
