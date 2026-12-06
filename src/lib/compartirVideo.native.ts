import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** En el teléfono no hace falta bajarlo antes: el menú de compartir espera a que esté listo. */
export async function prepararVideo(_url: string, _nombre: string): Promise<null> {
  return null;
}

/** El video se baja a la caché y se abre el menú de compartir (Instagram, TikTok, WhatsApp, Guardar…). */
export async function enviarVideo(url: string, nombre: string, texto: string, _archivo?: unknown): Promise<'compartido' | 'descargado'> {
  const destino = new File(Paths.cache, `${nombre}.mp4`);
  if (!destino.exists) await File.downloadFileAsync(url, destino);
  await Sharing.shareAsync(destino.uri, { mimeType: 'video/mp4', dialogTitle: texto, UTI: 'public.mpeg-4' });
  return 'compartido';
}
