import { describe, expect, it } from 'vitest';

import { unir } from '../api/_moderar';

const no = { tipo: 'no' as const, motivo: 'groseria' as const, mensaje: 'x' };
const noIa = { tipo: 'no' as const, motivo: 'ia' as const, mensaje: 'y' };

describe('moderación en dos capas', () => {
  it('lo que la lista para no lo cambia la IA', () => {
    expect(unir(no, { tipo: 'ok' })).toBe(no);
  });

  it('si la IA falla o tarda, vale la lista', () => {
    expect(unir({ tipo: 'ok' }, null)).toEqual({ tipo: 'ok' });
    expect(unir({ tipo: 'riesgo' }, null)).toEqual({ tipo: 'riesgo' });
  });

  it('la IA para lo que a la lista se le escapó', () => {
    expect(unir({ tipo: 'ok' }, noIa)).toBe(noIa);
    expect(unir({ tipo: 'ok' }, { tipo: 'riesgo' })).toEqual({ tipo: 'riesgo' });
  });

  it('un riesgo o algo áspero que ve la lista no se pierde porque la IA diga ok', () => {
    expect(unir({ tipo: 'riesgo' }, { tipo: 'ok' })).toEqual({ tipo: 'riesgo' });
    expect(unir({ tipo: 'pausa' }, { tipo: 'ok' })).toEqual({ tipo: 'pausa' });
  });
});
