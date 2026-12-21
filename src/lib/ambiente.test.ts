import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { Platform } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { APARTE, CRUCE, PISTAS, paso, playAmbiente, stopAmbiente, volumenReal } from './ambiente';

type Fake = { uri: string; isLoaded: boolean; volume: number; currentTime: number; playing: boolean; play: () => void; pause: () => void; seekTo: (s: number) => void; remove: () => void };
let fakes: Fake[] = [];
/** Qué archivos cargan; por defecto todos. */
let carga: (uri: string) => boolean = () => true;

beforeEach(() => {
  vi.useFakeTimers();
  fakes = [];
  carga = () => true;
  vi.mocked(createAudioPlayer).mockImplementation(((src: { uri: string }) => {
    const f: Fake = {
      uri: src.uri,
      isLoaded: carga(src.uri),
      volume: 1,
      currentTime: 0,
      playing: false,
      play() {
        this.playing = true;
      },
      pause() {
        this.playing = false;
      },
      seekTo(s: number) {
        this.currentTime = s;
      },
      remove: vi.fn(),
    };
    fakes.push(f);
    return f;
  }) as never);
});

afterEach(async () => {
  stopAmbiente();
  await vi.advanceTimersByTimeAsync(5000);
  vi.useRealTimers();
});

describe('paso y volumen', () => {
  it('acerca la ganancia a la meta sin pasarse', () => {
    expect(paso(0, 1, 0.5, 2)).toBeCloseTo(0.25);
    expect(paso(0.9, 1, 0.5, 2)).toBe(1);
    expect(paso(0.1, 0, 0.5, 2)).toBe(0);
  });

  it('usa una curva y se aparta si suena la lectura', () => {
    expect(volumenReal(0.5, 1, false)).toBeCloseTo(0.25);
    expect(volumenReal(0.5, 1, true)).toBeCloseTo(0.25 * APARTE);
    expect(volumenReal(1, 0, false)).toBe(0);
  });
});

describe('reproductor de ambiente', () => {
  it('entra suave, cruza las vueltas y se suelta al apagar', async () => {
    await playAmbiente('noche');
    expect(fakes).toHaveLength(2);
    expect(fakes[0].uri).toBe('/audio/ambiente/noche.mp3');
    expect(fakes[0].playing).toBe(true);
    expect(fakes[0].volume).toBe(0);

    await vi.advanceTimersByTimeAsync(3000);
    expect(fakes[0].volume).toBeCloseTo(volumenReal(0.5, 1, false));

    // Al final del bucle empieza la otra voz y se cruzan.
    fakes[0].currentTime = PISTAS.find((p) => p.id === 'noche')!.bucle;
    await vi.advanceTimersByTimeAsync(200);
    expect(fakes[1].playing).toBe(true);
    await vi.advanceTimersByTimeAsync(CRUCE * 1000 + 200);
    expect(fakes[1].volume).toBeCloseTo(volumenReal(0.5, 1, false));
    expect(fakes[0].playing).toBe(false);

    stopAmbiente();
    await vi.advanceTimersByTimeAsync(2000);
    expect(fakes.every((f) => !f.playing)).toBe(true);
    expect(fakes[0].remove).toHaveBeenCalled();
  });

  it('recuerda la última pista elegida', async () => {
    await playAmbiente('amanecer');
    stopAmbiente();
    await vi.advanceTimersByTimeAsync(2000);
    await playAmbiente();
    expect(fakes.at(-1)!.uri).toBe('/audio/ambiente/amanecer.mp3');
  });
});

describe('música del día del devocional', () => {
  it('la misma todo el día, entre las diarias, y cambia entre días', async () => {
    const { pistaDelDia, PISTAS_DIARIAS, otraAlAzar } = await import('./ambiente');
    expect(pistaDelDia('2026-12-18').id).toBe(pistaDelDia('2026-12-18').id);
    const ids = new Set(Array.from({ length: 30 }, (_, i) => pistaDelDia(`2026-12-${String(i + 1).padStart(2, '0')}`).id));
    expect(ids.size).toBeGreaterThan(4);
    for (const id of ids) expect(PISTAS_DIARIAS.some((p) => p.id === id)).toBe(true);
    expect(otraAlAzar('quietud', () => 0).id).not.toBe('quietud');
  });
});

describe('si una pista no carga, suena otra', () => {
  it('a los segundos sin cargar pasa a otra de las del día', async () => {
    const { ESPERA_CARGA, PISTAS_DIARIAS, ambienteSonando } = await import('./ambiente');
    carga = (uri) => !uri.endsWith('/lluvia.mp3');
    await playAmbiente('lluvia');
    await vi.advanceTimersByTimeAsync(ESPERA_CARGA * 1000 + 300);
    expect(fakes.length).toBe(4);
    const otra = fakes[2].uri.match(/ambiente\/(.+)\.mp3$/)![1];
    expect(otra).not.toBe('lluvia');
    expect(PISTAS_DIARIAS.some((p) => p.id === otra)).toBe(true);
    expect(fakes[2].playing).toBe(true);
    expect(fakes[0].remove).toHaveBeenCalled();
    expect(ambienteSonando()).toBe(otra);
  });

  it('una pista que carga sigue sonando', async () => {
    const { ESPERA_CARGA } = await import('./ambiente');
    await playAmbiente('noche');
    await vi.advanceTimersByTimeAsync(ESPERA_CARGA * 1000 + 300);
    expect(fakes).toHaveLength(2);
    expect(fakes[0].playing).toBe(true);
  });

  it('se queda en la misma pista vuelta tras vuelta aunque la otra voz tarde en cargar (Mike, 2026-12-19)', async () => {
    const { ESPERA_CARGA, ambienteSonando } = await import('./ambiente');
    // Como Chrome de Android: la segunda voz no carga hasta que suena, y tarda un momento.
    let n = 0;
    carga = () => n++ % 2 === 0;
    await playAmbiente('doxologia');
    const bucle = PISTAS.find((p) => p.id === 'doxologia')!.bucle;
    for (let vuelta = 0; vuelta < 4; vuelta++) {
      await vi.advanceTimersByTimeAsync(ESPERA_CARGA * 1000 + 300);
      const activa = fakes.find((f) => f.playing && f.currentTime < bucle)!;
      activa.currentTime = bucle;
      await vi.advanceTimersByTimeAsync(300);
    }
    await vi.advanceTimersByTimeAsync(ESPERA_CARGA * 1000 + 300);
    expect(fakes).toHaveLength(2);
    expect(ambienteSonando()).toBe('doxologia');
  });

  it('sin red (no carga ninguna) se rinde después de unos intentos y se apaga', async () => {
    const { ESPERA_CARGA, INTENTOS_CARGA, ambienteSonando } = await import('./ambiente');
    carga = () => false;
    await playAmbiente('arpa');
    await vi.advanceTimersByTimeAsync((ESPERA_CARGA * 1000 + 300) * (INTENTOS_CARGA + 2));
    expect(ambienteSonando()).toBeNull();
    expect(fakes.length).toBe(2 * INTENTOS_CARGA);
  });
});

describe('modo de sonido en el teléfono', () => {
  it('pide sonar aunque el teléfono esté en silencio: la espada al abrir lo deja en «respetar el silencio»', async () => {
    vi.mocked(setAudioModeAsync).mockClear();
    (Platform as { OS: string }).OS = 'android';
    try {
      await playAmbiente('quietud');
      expect(setAudioModeAsync).toHaveBeenCalledWith({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' });
      expect(fakes.some((f) => f.playing)).toBe(true);
    } finally {
      (Platform as { OS: string }).OS = 'web';
    }
  });

  it('en la web no toca el modo', async () => {
    vi.mocked(setAudioModeAsync).mockClear();
    await playAmbiente('quietud');
    expect(setAudioModeAsync).not.toHaveBeenCalled();
  });
});

describe('archivos de las pistas', () => {
  it('cada pista tiene su MP3 y los himnos entran en la música del día', async () => {
    const fs = await import('node:fs');
    const { PISTAS_DIARIAS } = await import('./ambiente');
    for (const p of PISTAS) expect(fs.existsSync(`public/audio/ambiente/${p.id}.mp3`)).toBe(true);
    // Las que eligió Mike (2026-12-18): dos himnos, dos de Freesound CC0.
    for (const id of ['gracia', 'doxologia', 'penumbra', 'orilla'])
      expect(PISTAS_DIARIAS.some((p) => p.id === id)).toBe(true);
    for (const id of ['alegria', 'rio', 'viento', 'pajaros', 'rosa', 'marron']) expect(PISTAS.some((p) => p.id === id)).toBe(false);
  });
});
