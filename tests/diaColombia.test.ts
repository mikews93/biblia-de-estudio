// «Hoy» en /cuidar es el día de Colombia, no el de UTC (Mike, 2026-12-14: a las 7:07 p. m. salía «Activas hoy 0»).
import { describe, expect, it } from 'vitest';

import { diaColombia } from '../api/_dia';
import { diaDelLote } from '../api/_uso';
import { resumenEventos } from '../src/lib/cuidar';

describe('día de Colombia', () => {
  it('después de las 7 p. m. de Bogotá sigue siendo el mismo día', () => {
    // 7:07 p. m. del 14 de diciembre en Bogotá = 00:07 UTC del 15.
    expect(diaColombia(new Date('2026-12-15T00:07:00Z'))).toBe('2026-12-14');
    expect(diaColombia(new Date('2026-12-15T04:59:00Z'))).toBe('2026-12-14');
    expect(diaColombia(new Date('2026-12-15T05:00:00Z'))).toBe('2026-12-15');
  });

  it('un lote sin fecha válida cae en el día de Colombia', () => {
    const ahora = new Date('2026-12-15T00:07:00Z');
    expect(diaDelLote('2026-12-14', ahora)).toBe('2026-12-14');
    expect(diaDelLote('basura', ahora)).toBe('2026-12-14');
  });
});

describe('App de Android abierta en /cuidar', () => {
  it('suma la clave vieja (usoApp) y la de ahora (medir.ts)', () => {
    const filas = resumenEventos([
      { clave: 'app:android:abierta', n: 10, hoy: 0 },
      { clave: 'app:abierta:dia:android', n: 74, hoy: 3 },
      { clave: 'app:abierta:semana:android', n: 20, hoy: 1 },
    ]);
    expect(filas).toEqual([{ label: 'App de Android abierta (aparatos por día, 7 días)', valor: 84, nota: '3 hoy' }]);
  });
});
