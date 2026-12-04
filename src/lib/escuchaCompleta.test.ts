import { createAudioPlayer } from 'expo-audio';
import { router } from 'expo-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// La escucha completa: capítulo → conversación → preguntas, sin que la lectura pase sola al capítulo siguiente.
let alEstado: ((s: object) => void) | null = null;
const fake = {
  currentTime: 0,
  playing: false,
  isLoaded: true,
  isBuffering: false,
  play() {
    this.playing = true;
  },
  pause() {
    this.playing = false;
  },
  replace() {},
  seekTo() {},
  setPlaybackRate() {},
  addListener(_: string, fn: (s: object) => void) {
    alEstado = fn;
  },
  setActiveForLockScreen() {},
  clearLockScreenControls() {},
};
vi.mocked(createAudioPlayer).mockImplementation((() => fake) as never);

/** Qué tiene el servidor: si el capítulo está dramatizado a pedido y qué lectura devuelve. */
let dramatizado = false;
const pedidos: string[] = [];
vi.stubGlobal(
  'fetch',
  vi.fn(async (url: string) => {
    pedidos.push(url);
    const json = (body: object) => ({ ok: true, json: async () => body });
    if (url.includes('/audio/index.json')) return json({ dramatizado: [], podcast: [], original: [] });
    if (url.includes('/api/dramatizado'))
      return json(dramatizado ? { estado: 'listo', url: 'https://zarza/drama.mp3', duracion: 200, credito: '', tiempos: [[1, 0]] } : { estado: 'ninguno' });
    if (url.includes('/api/audio?versiones')) return json({ versions: [] });
    if (url.includes('/api/audio')) return json({ version: { id: 'x', name: 'Lectura' }, tracks: [{ url: 'https://zarza/lectura.mp3', duration: 180 }], timestamps: [], credit: '' });
    return { ok: false, status: 404, json: async () => ({}) };
  }),
);

const audio = await import('./audio');
const escucha = await import('./escuchaCompleta');
const esperar = () => new Promise((r) => setTimeout(r, 0));
const acabar = () => alEstado?.({ playing: false, currentTime: 200, duration: 200, didJustFinish: true });

describe('escucha completa', () => {
  beforeEach(() => {
    dramatizado = false;
    pedidos.length = 0;
    vi.mocked(router.push).mockClear();
  });
  afterEach(() => {
    escucha.terminarEscucha();
    audio.closeAudio();
  });

  it('sin dramatizado suena la lectura y al acabar no pasa sola al siguiente capítulo', async () => {
    await escucha.empezarEscucha('jhn', 3, 'Juan 3');
    await esperar();
    expect(escucha.escuchaAhora()).toMatchObject({ paso: 'capitulo', fuente: 'lectura' });
    const antes = pedidos.length;
    acabar();
    await esperar();
    expect(escucha.escuchaAhora()?.paso).toBe('puente');
    // La lectura sola pediría Juan 4: aquí no.
    expect(pedidos.slice(antes).some((u) => u.includes('chapter=4'))).toBe(false);
  });

  it('con dramatizado hecho a pedido suena el dramatizado', async () => {
    dramatizado = true;
    await escucha.empezarEscucha('jhn', 3, 'Juan 3');
    await esperar();
    expect(escucha.escuchaAhora()?.fuente).toBe('dramatizado');
  });

  it('va a la conversación y al acabarla ofrece preguntar', async () => {
    dramatizado = true;
    await escucha.empezarEscucha('jhn', 3, 'Juan 3');
    await esperar();
    acabar();
    escucha.irAConversacion();
    expect(router.push).toHaveBeenCalledWith('/podcast/juan/3?seguir=1');
    await audio.playRecordedPodcast('jhn', 3, 'Juan 3', { remote: { url: 'https://zarza/p.mp3', duracion: 300, credito: '' } });
    expect(escucha.escuchaAhora()?.paso).toBe('conversacion');
    acabar();
    expect(escucha.escuchaAhora()?.paso).toBe('final');
  });

  it('un dramatizado escuchado suelto también ofrece seguir con la conversación', async () => {
    dramatizado = true;
    await escucha.escucharCapitulo('mrk', 1, 'Marcos 1');
    await esperar();
    expect(escucha.escuchaAhora()).toBeNull();
    acabar();
    expect(escucha.escuchaAhora()).toMatchObject({ book: 'mrk', chapter: 1, paso: 'puente', pedida: false });
  });

  it('si suena otro capítulo, la escucha completa se acaba', async () => {
    await escucha.empezarEscucha('jhn', 3, 'Juan 3');
    await esperar();
    audio.playChapter('jhn', 5, 'Juan 5');
    expect(escucha.escuchaAhora()).toBeNull();
  });
});
