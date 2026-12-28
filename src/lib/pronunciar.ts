// Escuchar cómo se pronuncia una palabra hebrea o griega en la ficha de la palabra (WordCard).
//
// No hay archivos nuevos: se reproduce solo el trocito de la grabación del capítulo (Shmuelof en hebreo, Phemister
// en griego) donde se lee esa palabra, con los tiempos que ya calculó la alineación (pipeline/audio_original). La
// grabación se oye tal cual, sin cortarla ni cambiarla: solo se salta a ese segundo y se para al acabar la palabra.

import { AudioPlayer, createAudioPlayer } from 'expo-audio';
import { useEffect, useSyncExternalStore } from 'react';

import { pauseAudio, recordingId } from './audio';
import type { TiemposOriginal, Tramo } from './tramoPalabra';

export * from './tramoPalabra';

const API = process.env.EXPO_PUBLIC_API_URL ?? '';

// ---------------------------------------------------------------- tiempos por capítulo (una vez cada uno)

const cache = new Map<string, Promise<TiemposOriginal | null>>();

export function tiemposOriginal(book: string, chapter: number): Promise<TiemposOriginal | null> {
  const id = recordingId(book, chapter);
  let p = cache.get(id);
  if (!p) {
    p = fetch(`${API}/audio/original/${id}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<TiemposOriginal>) : null))
      .catch(() => null);
    // Si falló (sin conexión), se vuelve a intentar la próxima vez.
    p.then((v) => v || cache.delete(id));
    cache.set(id, p);
  }
  return p;
}

// ---------------------------------------------------------------- reproductor propio, aparte del de la barra

type Estado = { sonando: string | null; cargando: string | null; error: string | null };
let estado: Estado = { sonando: null, cargando: null, error: null };
const oyentes = new Set<() => void>();
const cambiar = (e: Partial<Estado>) => {
  estado = { ...estado, ...e };
  oyentes.forEach((l) => l());
};

let player: AudioPlayer | null = null;
let srcActual: string | null = null;
let fin = 0;
let vigia: ReturnType<typeof setInterval> | null = null;
let turno = 0;

function parar() {
  if (vigia) clearInterval(vigia);
  vigia = null;
  try {
    player?.pause();
  } catch {}
  cambiar({ sonando: null, cargando: null });
}

/**
 * Suena un tramo. `clave` dice qué botón lo pidió (para que solo ese se vea sonando). Tocar otra vez el mismo botón
 * mientras suena lo para. La barra de audio se pausa para que no se oigan las dos cosas a la vez.
 */
export function sonarTramo(clave: string, tramo: Tramo) {
  if (estado.sonando === clave || estado.cargando === clave) {
    parar();
    return;
  }
  parar();
  pauseAudio();
  const mio = ++turno;
  cambiar({ cargando: clave, error: null });
  if (!player) player = createAudioPlayer(null, { updateInterval: 100 });
  const p = player;
  if (srcActual !== tramo.src) {
    p.replace({ uri: tramo.src });
    srcActual = tramo.src;
  }
  fin = tramo.hasta;
  const inicio = Date.now();
  let pedido = false;
  // Se mira cada 50 ms: cuando ya cargó, salta al comienzo y suena; luego se para al llegar al final de la palabra.
  vigia = setInterval(() => {
    if (mio !== turno) return;
    if (!p.isLoaded) {
      if (Date.now() - inicio > 15000) {
        parar();
        cambiar({ error: 'No se pudo cargar la grabación. Revisa la conexión.' });
      }
      return;
    }
    if (!pedido) {
      pedido = true;
      p.seekTo(tramo.desde)
        .catch(() => {})
        .then(() => {
          if (mio !== turno) return;
          p.play();
          cambiar({ cargando: null, sonando: clave });
        });
      return;
    }
    if (estado.sonando === clave && (p.currentTime >= fin || (!p.playing && p.currentTime > tramo.desde + 0.2))) parar();
  }, 50);
}

export function pararPronunciacion() {
  turno++;
  parar();
}

/** Qué botón suena o carga ahora, y el último error. */
export function usePronunciacion(): Estado {
  // Al cerrar la ficha, se calla.
  useEffect(() => () => pararPronunciacion(), []);
  return useSyncExternalStore(
    (l) => {
      oyentes.add(l);
      return () => {
        oyentes.delete(l);
      };
    },
    () => estado,
    () => estado,
  );
}
