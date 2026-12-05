// Mandar el archivo del video (no solo el enlace) para subirlo a Instagram, TikTok o un estado de WhatsApp.
// En la web: el menú de compartir del sistema si el navegador sabe compartir archivos; si no, se descarga.
// En el teléfono: compartirVideo.native.ts.

/** Baja el video (unos 3 MB) antes de que se toque «Enviar el video»: el menú de compartir debe abrirse enseguida. */
export async function prepararVideo(url: string, nombre: string): Promise<File | null> {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    return new File([await r.blob()], `${nombre}.mp4`, { type: 'video/mp4' });
  } catch {
    return null;
  }
}

export async function enviarVideo(url: string, nombre: string, texto: string, archivo?: File | null): Promise<'compartido' | 'descargado'> {
  const file = archivo ?? (await prepararVideo(url, nombre));
  if (file && typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: texto });
      return 'compartido';
    } catch (e) {
      // Cerró el menú: no es un error.
      if (e instanceof Error && e.name === 'AbortError') return 'compartido';
    }
  }
  descargar(file ? URL.createObjectURL(file) : url, `${nombre}.mp4`);
  return 'descargado';
}

function descargar(href: string, nombre: string) {
  const a = document.createElement('a');
  a.href = href;
  a.download = nombre;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (href.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(href), 10_000);
}
