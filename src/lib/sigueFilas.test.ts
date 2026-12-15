import { describe, expect, it } from 'vitest';

import { filasVisibles } from './sigueFilas';

describe('filasVisibles', () => {
  it('muestra todas cuando caben o sobra una sola', () => {
    expect(filasVisibles(1, false)).toEqual({ visibles: 1, escondidas: 0 });
    expect(filasVisibles(4, false)).toEqual({ visibles: 4, escondidas: 0 });
    expect(filasVisibles(5, false)).toEqual({ visibles: 5, escondidas: 0 });
  });
  it('esconde el resto detrás de «Ver más» desde la sexta', () => {
    expect(filasVisibles(6, false)).toEqual({ visibles: 4, escondidas: 2 });
    expect(filasVisibles(9, false)).toEqual({ visibles: 4, escondidas: 5 });
  });
  it('abierta, las muestra todas', () => {
    expect(filasVisibles(9, true)).toEqual({ visibles: 9, escondidas: 0 });
  });
});
