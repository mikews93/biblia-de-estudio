// Historias de 24 horas (Comunidad → Deslizar, Mike 2026-12-18): una foto o un video corto que solo ven los amigos y
// que se va al día. Aquí se elige, se prepara y se sube; el servidor (api/comunidades.ts `publicarHistoria`) solo acepta
// archivos que subió esta misma persona a la carpeta de historias.
//
// La foto se achica en el teléfono y va por la función. El video va directo del teléfono a Vercel Blob con un permiso
// de un solo uso (`permisoHistoria`), porque Vercel no deja pasar más de 4,5 MB por una función; en las pruebas, sin
// Blob, también va por la función.

import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { api } from './comunidad';
import { pasoEmbudo } from './medirComunidad';

/** Lo más largo que puede durar el video de una historia. */
export const SEGUNDOS_HISTORIA = 30;
/** Lo más largo que puede ser el texto que la acompaña (igual que en el servidor). */
export const MAX_TEXTO_HISTORIA = 150;
const LADO_FOTO = 1440;
const MAX_VIDEO = 60_000_000;

export type ArchivoHistoria = {
  uri: string;
  formato: 'foto' | 'video';
  ancho: number;
  alto: number;
  /** El tipo que dice el teléfono (el servidor lo vuelve a mirar por los bytes). */
  tipo: string | null;
  bytes: number | null;
  segundos: number | null;
};

/** Abre la galería (o la cámara) para elegir una foto o un video corto. null si no eligió nada. */
export async function elegirHistoria(origen: 'galeria' | 'camara' = 'galeria'): Promise<ArchivoHistoria | null> {
  const opciones: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images', 'videos'],
    videoMaxDuration: SEGUNDOS_HISTORIA,
    quality: 0.85,
    // En iPhone, que la exportación del video ya salga más liviana.
    videoQuality: ImagePicker.UIImagePickerControllerQualityType.High,
  };
  if (origen === 'camara') {
    const permiso = await ImagePicker.requestCameraPermissionsAsync();
    if (!permiso.granted) throw new Error('Zarza necesita la cámara para tomar la foto o el video.');
  }
  const elegido = origen === 'camara' ? await ImagePicker.launchCameraAsync(opciones) : await ImagePicker.launchImageLibraryAsync(opciones);
  const a = elegido.assets?.[0];
  if (elegido.canceled || !a) return null;
  const formato = a.type === 'video' || a.mimeType?.startsWith('video/') ? 'video' : 'foto';
  const segundos = a.duration ? a.duration / 1000 : null;
  if (formato === 'video' && segundos && segundos > SEGUNDOS_HISTORIA + 1)
    throw new Error(`El video dura más de ${SEGUNDOS_HISTORIA} segundos. Elige uno más corto o recórtalo.`);
  if (formato === 'video' && a.fileSize && a.fileSize > MAX_VIDEO) throw new Error('El video es demasiado pesado. Prueba con uno más corto.');
  return { uri: a.uri, formato, ancho: a.width, alto: a.height, tipo: a.mimeType ?? null, bytes: a.fileSize ?? null, segundos };
}

/** La foto, achicada a un lado máximo de 1440 px y en JPEG: liviana para subir y para ver. */
async function fotoLista(a: ArchivoHistoria) {
  const escala = Math.min(1, LADO_FOTO / Math.max(a.ancho || LADO_FOTO, a.alto || LADO_FOTO));
  let ctx = ImageManipulator.manipulate(a.uri);
  if (escala < 1 && a.ancho && a.alto) ctx = ctx.resize({ width: Math.round(a.ancho * escala), height: Math.round(a.alto * escala) });
  const lista = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  if (!lista.base64) throw new Error('No se pudo leer la foto');
  return lista.base64;
}

/** Lee un archivo del teléfono (o del navegador) en base64. */
async function enBase64(blob: Blob): Promise<string> {
  return new Promise((ok, mal) => {
    const lector = new FileReader();
    lector.onload = () => ok(String(lector.result).replace(/^data:[^,]*,/, ''));
    lector.onerror = () => mal(new Error('No se pudo leer el video'));
    lector.readAsDataURL(blob);
  });
}

const tipoVideo = (a: ArchivoHistoria) =>
  a.tipo === 'video/quicktime' || /\.mov$/i.test(a.uri) ? 'video/quicktime' : a.tipo === 'video/webm' ? 'video/webm' : 'video/mp4';

/** Sube el archivo y devuelve su dirección. */
async function subir(a: ArchivoHistoria, alAvanzar?: (parte: number) => void): Promise<string> {
  if (a.formato === 'foto') {
    const { url } = await api<{ url: string }>('subirHistoria', { archivo: await fotoLista(a) });
    return url;
  }
  const tipo = tipoVideo(a);
  const permiso = await api<{ local?: boolean; subida?: { url: string; headers: Record<string, string> } }>('permisoHistoria', { tipo });
  const archivo = await (await fetch(a.uri)).blob();
  if (permiso.local || !permiso.subida) {
    const { url } = await api<{ url: string }>('subirHistoria', { archivo: await enBase64(archivo) });
    return url;
  }
  return putDirecto(permiso.subida, archivo, alAvanzar);
}

/** PUT a Vercel Blob con XMLHttpRequest: funciona igual en la web y en el teléfono y avisa el avance. */
function putDirecto(subida: { url: string; headers: Record<string, string> }, archivo: Blob, alAvanzar?: (parte: number) => void) {
  return new Promise<string>((resolver, fallar) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', subida.url);
    for (const [k, v] of Object.entries(subida.headers)) xhr.setRequestHeader(k, v);
    xhr.setRequestHeader('x-content-length', String(archivo.size));
    if (alAvanzar) xhr.upload.onprogress = (e) => e.lengthComputable && alAvanzar(Math.min(0.99, e.loaded / e.total));
    xhr.onload = () => {
      try {
        const r = JSON.parse(xhr.responseText) as { url?: string };
        if (xhr.status >= 200 && xhr.status < 300 && r.url) return resolver(r.url);
      } catch {}
      fallar(new Error('No se pudo subir el video'));
    };
    xhr.onerror = () => fallar(new Error('No se pudo subir el video'));
    xhr.send(archivo);
  });
}

/** Sube y comparte la historia con los amigos. Devuelve el id de la publicación. */
export async function compartirHistoria(a: ArchivoHistoria, texto: string, alAvanzar?: (parte: number) => void) {
  const url = await subir(a, alAvanzar);
  const { id } = await api<{ id: string }>('publicarHistoria', { url, tipoMedio: a.formato, texto: texto.trim() || undefined });
  pasoEmbudo('publicar');
  return id;
}

/** Cuánto le queda a una historia: «Se va en 5 h», «Se va en 20 min». */
export function quedaHistoria(creado: string, ahora = Date.now()) {
  const min = Math.max(0, Math.round((Date.parse(creado) + 86_400_000 - ahora) / 60_000));
  return min >= 60 ? `Se va en ${Math.round(min / 60)} h` : `Se va en ${Math.max(1, min)} min`;
}
