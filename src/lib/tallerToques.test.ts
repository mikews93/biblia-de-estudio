import { describe, expect, it } from 'vitest';

import { SIN_TOQUES, avance, conToques, leerToques, lineaToques, partirTexto } from './tallerToques';

describe('toques del Taller', () => {
  const t = { para: ['Jóvenes'], viven: ['Ansiedad', 'Dudas'], tono: 'Cercano' };

  it('arma una línea que la IA entiende y vuelve a leerla', () => {
    const l = lineaToques(t);
    expect(l).toBe('Para quién: Jóvenes. Lo que viven: ansiedad, dudas. Tono: cercano.');
    expect(leerToques(l)).toEqual(t);
  });

  it('sin toques no agrega nada', () => {
    expect(lineaToques(SIN_TOQUES)).toBe('');
    expect(conToques('Mateo 6', SIN_TOQUES)).toBe('Mateo 6');
  });

  it('reemplaza la línea sin tocar lo escrito', () => {
    const a = conToques('Me vino Mateo 6', t);
    expect(partirTexto(a).resto).toBe('Me vino Mateo 6');
    const b = conToques(a, { ...t, tono: 'Desafiante' });
    expect(b).toBe('Para quién: Jóvenes. Lo que viven: ansiedad, dudas. Tono: desafiante.\n\nMe vino Mateo 6');
    expect(conToques(b, SIN_TOQUES)).toBe('Me vino Mateo 6');
  });

  it('el avance empieza en 1 de 5 y llega a 5 al escribir una línea', () => {
    expect(avance(SIN_TOQUES, '')).toEqual({ listos: 1, total: 5 });
    expect(avance(t, '')).toEqual({ listos: 4, total: 5 });
    expect(avance(t, 'Lo que Dios me puso')).toEqual({ listos: 5, total: 5 });
  });
});
