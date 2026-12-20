import { describe, expect, it } from 'vitest';

import { claveCerrada, elegirSugerencia } from './finCapitulo';

describe('elegirSugerencia', () => {
  it('sigue el orden: reto, hallazgo, sermones, mapa, leer juntos', () => {
    expect(elegirSugerencia({ reto: true, sermones: true, juntos: true }, 'gen', 5, [])).toBe('reto');
    expect(elegirSugerencia({ hallazgo: true, sermones: true, juntos: true }, 'gen', 5, [])).toBe('hallazgo');
    expect(elegirSugerencia({ sermones: true, mapa: true, juntos: true }, 'gen', 5, [])).toBe('sermones');
    expect(elegirSugerencia({ mapa: true, juntos: true }, 'gen', 5, [])).toBe('mapa');
    expect(elegirSugerencia({ juntos: true }, 'gen', 5, [])).toBe('juntos');
  });

  it('la pregunta del capítulo va después de los avisos y antes del hallazgo, y se cierra', () => {
    expect(elegirSugerencia({ avisos: true, pregunta: true, hallazgo: true }, 'jhn', 3, [])).toBe('avisos');
    expect(elegirSugerencia({ pregunta: true, hallazgo: true }, 'jhn', 3, [])).toBe('pregunta');
    expect(elegirSugerencia({ pregunta: true, hallazgo: true }, 'jhn', 3, [claveCerrada('pregunta', 'jhn', 3)])).toBe('hallazgo');
  });

  it('lo que casi nadie nota va después del hallazgo y antes de los sermones', () => {
    expect(elegirSugerencia({ hallazgo: true, rara: true, sermones: true }, 'jhn', 21, [])).toBe('hallazgo');
    expect(elegirSugerencia({ rara: true, sermones: true, juntos: true }, 'jhn', 21, [])).toBe('rara');
    expect(elegirSugerencia({ rara: true, sermones: true }, 'jhn', 21, [claveCerrada('rara', 'jhn', 21)])).toBe('sermones');
  });

  it('en la web, instalar la app va después del reto y antes de los avisos', () => {
    expect(elegirSugerencia({ reto: true, app: true, avisos: true }, 'jhn', 3, [])).toBe('reto');
    expect(elegirSugerencia({ app: true, avisos: true, juntos: true }, 'jhn', 3, [])).toBe('app');
    expect(elegirSugerencia({ app: true, avisos: true }, 'jhn', 3, [claveCerrada('app', 'jhn', 3)])).toBe('avisos');
  });

  it('lo cerrado en este capítulo deja su lugar a la siguiente, pero no en otro capítulo', () => {
    const cerradas = [claveCerrada('sermones', 'gen', 5)];
    expect(elegirSugerencia({ sermones: true, mapa: true }, 'gen', 5, cerradas)).toBe('mapa');
    expect(elegirSugerencia({ sermones: true, mapa: true }, 'gen', 6, cerradas)).toBe('sermones');
  });

  it('el reto no se cierra y, si se cerró todo lo demás, no queda nada', () => {
    expect(elegirSugerencia({ reto: true }, 'gen', 5, [claveCerrada('reto', 'gen', 5)])).toBe('reto');
    expect(elegirSugerencia({ juntos: true }, 'gen', 5, [claveCerrada('juntos', 'gen', 5)])).toBeNull();
  });
});
