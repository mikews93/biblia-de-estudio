import { describe, expect, it } from 'vitest';

import { MARCA_AYUDA, pideAyuda, quitarMarcaAyuda } from './ayudaCrisis';

describe('quitarMarcaAyuda', () => {
  it('quita la marca del principio y avisa', () => {
    expect(quitarMarcaAyuda(`${MARCA_AYUDA}\nNo tienes que pasarlo solo.`)).toEqual({ texto: 'No tienes que pasarlo solo.', ayuda: true });
  });

  it('la quita aunque llegue en medio del texto', () => {
    expect(quitarMarcaAyuda(`Hola.\n${MARCA_AYUDA}\nSigue`)).toEqual({ texto: 'Hola.\n\nSigue', ayuda: true });
  });

  it('no enseña un trozo de la marca mientras llega', () => {
    expect(quitarMarcaAyuda('[[AY')).toEqual({ texto: '', ayuda: false });
    expect(quitarMarcaAyuda('[')).toEqual({ texto: '', ayuda: false });
  });

  it('deja igual una respuesta normal', () => {
    expect(quitarMarcaAyuda('## En corto\nJesús es Dios.')).toEqual({ texto: '## En corto\nJesús es Dios.', ayuda: false });
    expect(quitarMarcaAyuda('')).toEqual({ texto: '', ayuda: false });
  });
});

describe('pideAyuda', () => {
  it('reconoce las palabras de riesgo, con o sin tildes', () => {
    expect(pideAyuda('A veces quiero morir y no sé qué hacer')).toBe(true);
    expect(pideAyuda('He pensado en hacerme daño')).toBe(true);
  });

  it('no salta con preguntas normales', () => {
    expect(pideAyuda('¿Por qué Jesús no sabe la hora si también es Dios?')).toBe(false);
    expect(pideAyuda(null)).toBe(false);
  });
});
