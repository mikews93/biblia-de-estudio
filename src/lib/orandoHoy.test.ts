import { describe, expect, it } from 'vitest';

import type { Oracion } from './oraciones';
import { desdeCuando, oracionDeHoy } from './orandoHoy';

const DIA = 86_400_000;
const o = (id: string, created: number, respondida = false): Oracion => ({
  id,
  titulo: id,
  created,
  versiculos: [],
  ...(respondida ? { respondida: { fecha: created + DIA, nota: '' } } : {}),
});

describe('oracionDeHoy', () => {
  it('no sale si todo está respondido o no hay nada', () => {
    expect(oracionDeHoy([])).toBeNull();
    expect(oracionDeHoy([o('a', 0, true)])).toBeNull();
  });

  it('cada día recuerda otra de las que siguen abiertas', () => {
    const lista = [o('b', 2 * DIA), o('a', DIA), o('c', 3 * DIA, true)];
    const hoy = 10 * DIA;
    const primero = oracionDeHoy(lista, hoy)!;
    const despues = oracionDeHoy(lista, hoy + DIA)!;
    expect(primero.otras).toBe(1);
    expect(primero.oracion.id).not.toBe(despues.oracion.id);
    expect(['a', 'b']).toContain(primero.oracion.id);
  });

  it('cuenta los días desde que se pidió', () => {
    expect(oracionDeHoy([o('a', DIA)], 6 * DIA + 5)!.dias).toBe(5);
    expect(desdeCuando(0)).toBe('desde hoy');
    expect(desdeCuando(1)).toBe('desde ayer');
    expect(desdeCuando(5)).toBe('hace 5 días');
  });
});
