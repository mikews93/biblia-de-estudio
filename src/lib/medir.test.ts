import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Un robot con navegador normal (24-dic-2026: 57 computadores nuevos en la web, Vercel vio 4) no toca ni mueve el
// ratón: en la web no se cuenta nada hasta el primer gesto de una persona.
type Oyente = (e: Event) => void;

function ventana() {
  const oyentes = new Map<string, Set<Oyente>>();
  return {
    location: { hostname: 'zarzabiblia.com' },
    matchMedia: () => ({ matches: false }),
    addEventListener: (t: string, f: Oyente) => {
      if (!oyentes.has(t)) oyentes.set(t, new Set());
      oyentes.get(t)!.add(f);
    },
    removeEventListener: (t: string, f: Oyente) => oyentes.get(t)?.delete(f),
    gesto: (t: string, isTrusted = true) => [...(oyentes.get(t) ?? [])].forEach((f) => f({ type: t, isTrusted } as Event)),
  };
}

const esperar = () => new Promise((r) => setTimeout(r, 20));

describe('medir en la web', () => {
  let w: ReturnType<typeof ventana>;
  let lotes: string[][];

  beforeEach(async () => {
    vi.resetModules();
    w = ventana();
    vi.stubGlobal('window', w);
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', maxTouchPoints: 0 });
    lotes = [];
    vi.doMock('./comunidad', () => ({
      today: () => '2026-12-25',
      esCuidador: async () => false,
      apiAnonima: async (_accion: string, body: { claves: string[] }) => void lotes.push(body.claves),
    }));
    const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
    await AsyncStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.doUnmock('./comunidad');
  });

  it('no avisa que se abrió hasta que una persona hace un gesto, y avisa una sola vez', async () => {
    const { avisarAppAbierta } = await import('./medir');
    const a = avisarAppAbierta(null);
    const b = avisarAppAbierta(null);
    await esperar();
    expect(lotes).toEqual([]);
    // Un evento creado por un programa no cuenta.
    w.gesto('pointerdown', false);
    await esperar();
    expect(lotes).toEqual([]);
    w.gesto('wheel');
    await Promise.all([a, b]);
    expect(lotes).toHaveLength(1);
    expect(lotes[0]).toContain('app:abierta:dia:web');
    expect(lotes[0]).toContain('app:nuevo:web');
    expect(lotes[0]).toContain('app:sistema:web:computador');
  });
});
