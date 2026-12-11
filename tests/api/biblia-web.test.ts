// Los capítulos de las versiones que no van dentro de la función se piden a la web. Si fallan, el registro dice por qué
// (el código o que no hubo respuesta), y una falla pasajera se reintenta una vez antes de dejar la herramienta sin pasaje.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { prepareEnv } from './helpers';

let inv: typeof import('../../api/_investigar');
beforeAll(async () => {
  prepareEnv();
  inv = await import('../../api/_investigar');
});
afterEach(() => vi.unstubAllGlobals());

const lejana = { id: 'lejana', abbr: 'LEJ', name: 'Versión de prueba que no está en disco' };
const biblia = () => new inv.Biblia(new Request('https://zarzabiblia.com/api/estudiar'), lejana, []);
const versos = [[1, 'En el principio']];

describe('leer un capítulo de la web', () => {
  it('una falla pasajera se reintenta una vez y el capítulo llega', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response('', { status: 503 })).mockResolvedValueOnce(Response.json(versos));
    vi.stubGlobal('fetch', fetch);
    expect(await biblia().chapter('col', 2)).toEqual(versos);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('si vuelve a fallar, el error dice el código', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response('', { status: 503 })));
    await expect(biblia().chapter('col', 2)).rejects.toThrow('No se pudo leer lejana/col/2 (503)');
  });

  it('sin respuesta, dice que no la hubo y por qué', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('The operation was aborted due to timeout', 'TimeoutError')));
    await expect(biblia().chapter('mat', 6)).rejects.toThrow('No se pudo leer lejana/mat/6 (sin respuesta: TimeoutError)');
  });

  it('un 404 no se reintenta: el capítulo no existe', async () => {
    const fetch = vi.fn().mockImplementation(async () => new Response('', { status: 404 }));
    vi.stubGlobal('fetch', fetch);
    await expect(biblia().chapter('col', 9)).rejects.toThrow('(404)');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
