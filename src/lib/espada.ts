// Al abrir Zarza en frío (la app estaba cerrada del todo), suena una espada que sale de la vaina, por Hebreos 4:12:
// «la palabra de Dios es viva y eficaz, y más cortante que toda espada de dos filos». El sonido es
// assets/sonidos/espada.wav: el sonido original que eligió Mike (2026-12-19), solo sin el silencio del inicio (2,9 s).
//
// - Solo en frío: la marca vive en el módulo, así que volver del fondo no la borra; si el sistema cerró la app,
//   el código se carga de nuevo y vuelve a sonar.
// - Respeta el modo silencio (playsInSilentMode: false) y no corta la música de otras apps (mixWithOthers).
//   Cuando suena un capítulo, src/lib/audio.ts pone su propio modo.
// - Se apaga en los ajustes («Sonido al abrir», ajuste `sonidoAlAbrir`).
// - Solo en el teléfono: en la web el navegador no deja sonar nada sin un toque.

import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { Platform } from 'react-native';

// El archivo viene fuerte (unos -9 LUFS) y no se toca: se baja aquí.
const VOLUMEN = 0.35;

let yaSono = false;

export async function sonarEspadaAlAbrir() {
  if (yaSono || Platform.OS === 'web') return;
  yaSono = true;
  try {
    await setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' });
    const p = createAudioPlayer(require('../../assets/sonidos/espada.wav'));
    p.volume = VOLUMEN;
    const sub = p.addListener('playbackStatusUpdate', (s) => {
      if (!s.didJustFinish) return;
      sub.remove();
      p.remove();
      // El modo es de toda la app: dejarlo en «respetar el silencio» callaba después la música del devocional.
      setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    });
    p.play();
  } catch {
    // Un sonido de bienvenida que no suena no es un fallo de la app.
  }
}
