import { describe, expect, it } from 'vitest';

import { type Proposito, anoParaEncomendar, avisoHoy, comoPeticion, esTemporada, oracionDeEntrega, propositoDelDia } from './propositosDatos';

const p = (id: string, ano: number, created: number, estados: Proposito['estados'] = []): Proposito => ({ id, ano, area: 'dios', texto: id, created, estados });

describe('propósitos del año', () => {
  it('en diciembre se encomienda el año que viene; el resto del año, el que corre', () => {
    expect(anoParaEncomendar(new Date(2026, 11, 18))).toBe(2027);
    expect(anoParaEncomendar(new Date(2027, 0, 5))).toBe(2027);
    expect(anoParaEncomendar(new Date(2027, 6, 1))).toBe(2027);
  });

  it('la temporada va del 20 de diciembre al 15 de enero', () => {
    expect(esTemporada(new Date(2026, 11, 19))).toBe(false);
    expect(esTemporada(new Date(2026, 11, 20))).toBe(true);
    expect(esTemporada(new Date(2027, 0, 15))).toBe(true);
    expect(esTemporada(new Date(2027, 0, 16))).toBe(false);
  });

  it('Hoy invita a encomendar en temporada hasta que se entrega, y recuerda lo del año anterior', () => {
    const hoy = new Date(2027, 11, 22);
    const viejos = [p('a', 2027, Date.UTC(2026, 11, 21)), p('b', 2027, Date.UTC(2026, 11, 21))];
    expect(avisoHoy(viejos, [], hoy)).toEqual({ tipo: 'encomendar', ano: 2028, antes: 2 });
    expect(avisoHoy(viejos, [{ ano: 2028, entregado: 1 }], hoy)).toBeNull();
  });

  it('del 1 al 7 de cada mes pide revisar lo que sigue en pie y no revisó este mes', () => {
    const creado = new Date(2026, 11, 21).getTime();
    const lista = [p('a', 2027, creado), p('b', 2027, creado, [{ fecha: new Date(2027, 2, 2).getTime(), estado: 'bien' }]), p('c', 2027, creado, [{ fecha: creado, estado: 'suelto' }])];
    expect(avisoHoy(lista, [{ ano: 2027, entregado: creado }], new Date(2027, 2, 3))).toEqual({ tipo: 'revisar', ano: 2027, pendientes: 1, total: 3 });
    expect(avisoHoy(lista, [{ ano: 2027, entregado: creado }], new Date(2027, 2, 9))).toBeNull();
  });

  it('en el devocional, un día sí y otro no, por turnos', () => {
    const lista = [p('a', 2027, 0), p('b', 2027, 0)];
    const dias = Array.from({ length: 6 }, (_, i) => propositoDelDia(lista, new Date(2027, 1, 1 + i))?.id ?? null);
    expect(dias.filter(Boolean)).toHaveLength(3);
    expect(new Set(dias.filter(Boolean)).size).toBe(2);
    expect(propositoDelDia([p('viejo', 2025, 0)], new Date(2027, 1, 2))).toBeNull();
  });

  it('cada cuatro días cuenta como una petición de ayer para «Para ti»', () => {
    const lista = [p('a', 2027, 0)];
    const hits = Array.from({ length: 8 }, (_, i) => comoPeticion(lista, new Date(2027, 1, 1 + i))).filter(Boolean);
    expect(hits).toHaveLength(2);
    expect(hits[0]!.created).toBeLessThan(new Date(2027, 1, 8).getTime());
  });

  it('la oración de entrega nombra las áreas y dice «si tú lo permites»', () => {
    const o = oracionDeEntrega(2027, ['familia', 'dios']).join(' ');
    expect(o).toContain('gracias por 2026');
    expect(o).toContain('mi tiempo contigo y mi familia');
    expect(o).toContain('Si tú lo permites');
  });
});
