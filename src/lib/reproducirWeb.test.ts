import { describe, expect, it, vi } from 'vitest';

import { atenderReproduccion } from './reproducirWeb';

describe('play() en la web', () => {
  it('un play() que falla y nadie espera no queda como fallo sin manejar, y quien lo espera sí recibe el error', async () => {
    const error = new Error('NotSupportedError');
    const proto = { play: () => Promise.reject(error) };
    atenderReproduccion(proto);
    const sinManejar = vi.fn();
    process.on('unhandledRejection', sinManejar);
    proto.play();
    await expect(proto.play()).rejects.toBe(error);
    await new Promise((r) => setTimeout(r, 10));
    process.off('unhandledRejection', sinManejar);
    expect(sinManejar).not.toHaveBeenCalled();
  });

  it('no se envuelve dos veces', () => {
    const proto = { play: () => Promise.resolve() };
    atenderReproduccion(proto);
    const una = proto.play;
    atenderReproduccion(proto);
    expect(proto.play).toBe(una);
  });
});
