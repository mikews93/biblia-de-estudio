import { setAudioModeAsync } from 'expo-audio';
import { Platform } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  vi.mocked(setAudioModeAsync).mockClear();
});

describe('la espada al abrir', () => {
  it('en la web no suena: el navegador no deja sonar sin un toque', async () => {
    const { sonarEspadaAlAbrir } = await import('./espada');
    await sonarEspadaAlAbrir();
    expect(setAudioModeAsync).not.toHaveBeenCalled();
  });

  it('en el teléfono respeta el silencio y no corta la música de otras apps', async () => {
    (Platform as { OS: string }).OS = 'ios';
    try {
      const { sonarEspadaAlAbrir } = await import('./espada');
      await sonarEspadaAlAbrir();
      expect(setAudioModeAsync).toHaveBeenCalledWith({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' });
    } finally {
      (Platform as { OS: string }).OS = 'web';
    }
  });

  it('suena una sola vez por arranque: volver del fondo no la repite', async () => {
    (Platform as { OS: string }).OS = 'android';
    try {
      const { sonarEspadaAlAbrir } = await import('./espada');
      await sonarEspadaAlAbrir();
      await sonarEspadaAlAbrir();
      expect(setAudioModeAsync).toHaveBeenCalledTimes(1);
    } finally {
      (Platform as { OS: string }).OS = 'web';
    }
  });
});
