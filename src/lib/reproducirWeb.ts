import { Platform } from 'react-native';

/**
 * En la web, `play()` de un <video> o <audio> devuelve una promesa que falla cuando el navegador no deja reproducir
 * (sin un toque antes, ahorro de batería) o no puede (un formato que Safari no admite, la fuente aún sin cargar). Eso es
 * normal y el reproductor lo refleja: queda en pausa o en error, y la pantalla lo muestra (VideoPantalla: «Toca para
 * activar el sonido», «No se pudo reproducir este video»). Pero expo-video llama a `play()` sin atrapar la promesa, y el
 * navegador lo contaba como un fallo sin manejar que llegaba a /cuidar (Deslizar en Safari, 2026-12-15).
 *
 * Aquí la promesa queda atendida sin cambiarla: quien la espera (`await audio.play()`) sigue recibiendo el error.
 */
export function atenderReproduccion(proto: { play: () => Promise<void> } | undefined) {
  if (!proto || (proto.play as { zarza?: boolean }).zarza) return;
  const original = proto.play;
  const play = function (this: unknown) {
    const p = original.call(this);
    p?.catch?.(() => {});
    return p;
  };
  (play as { zarza?: boolean }).zarza = true;
  proto.play = play;
}

if (Platform.OS === 'web' && typeof HTMLMediaElement !== 'undefined') atenderReproduccion(HTMLMediaElement.prototype);
