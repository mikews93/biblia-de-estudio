import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
vi.mock('./red', () => ({ nativeOnline: () => true, onNativeChange: () => () => {} }));

// El navegador dice «sin conexión» (navigator.onLine false) pero el servidor responde: Brave en Mac lo hacía.
describe('conexión en la web cuando el navegador se equivoca', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('navigator', { onLine: false });
    vi.stubGlobal('location', { href: 'https://zarzabiblia.com/buscar' });
    vi.stubGlobal('window', { fetch: vi.fn(async function (this: unknown) {
      if ((globalThis.window as unknown as { __falla?: boolean }).__falla) throw new TypeError('Failed to fetch');
      return new Response('{}');
    }), dispatchEvent: vi.fn(), addEventListener() {}, removeEventListener() {} });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sin respuestas del servidor, cree al navegador', async () => {
    const { isOnline } = await import('./conexion');
    expect(isOnline()).toBe(false);
  });

  it('una respuesta de /api/ confirma que hay conexión', async () => {
    const { isOnline } = await import('./conexion');
    await window.fetch('/api/buscar');
    expect(isOnline()).toBe(true);
  });

  it('lo que el service worker puede sacar de la caché no cuenta', async () => {
    const { isOnline, pruebaConexion } = await import('./conexion');
    await window.fetch('/api/comentario?x=1');
    await window.fetch('/data/rv1909/jhn/10.json');
    expect(isOnline()).toBe(false);
    expect(pruebaConexion('/api/biblia?imagen=a.jpg')).toBe(false);
    expect(pruebaConexion('/api/biblia?v=nbla&book=jhn&chapter=10')).toBe(true);
  });

  it('si una llamada al servidor falla por red, se vuelve a creer al navegador', async () => {
    const { isOnline } = await import('./conexion');
    await window.fetch('/api/buscar');
    expect(isOnline()).toBe(true);
    (globalThis.window as unknown as { __falla: boolean }).__falla = true;
    await window.fetch('/api/buscar').catch(() => {});
    expect(isOnline()).toBe(false);
  });
});
