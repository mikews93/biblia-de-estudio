import { describe, expect, it } from 'vitest';

import { ordenarPistas, PEDIDOS, repartirPedidos } from './oraGuiada';

describe('orar sin escribir (Mike, 2026-12-18: «orar por escrito no se siente muy bien»)', () => {
  it('ordena las pistas como se ora: adora, confiesa, agradece y pide; lo desconocido va al final', () => {
    const pistas = [
      { label: 'Pide', text: 'p' },
      { label: 'Otra', text: 'o' },
      { label: 'Adora', text: 'a' },
      { label: 'Agradece', text: 'g' },
      { label: 'Confiesa', text: 'c' },
    ];
    expect(ordenarPistas(pistas).map((p) => p.label)).toEqual(['Adora', 'Confiesa', 'Agradece', 'Pide', 'Otra']);
  });

  it('ofrece pedidos cortos para tocar, sin repetir', () => {
    expect(PEDIDOS.length).toBeGreaterThanOrEqual(4);
    expect(new Set(PEDIDOS).size).toBe(PEDIDOS.length);
  });

  it('un pedido que ya está abierto en el diario de oración se acompaña; uno nuevo se crea', () => {
    const existentes = [
      { id: 'a', titulo: 'Por mi familia' },
      { id: 'b', titulo: 'Por paz', respondida: { fecha: 1, nota: 'ya' } },
    ];
    expect(repartirPedidos(['por mi familia ', 'Por paz', 'Por mi iglesia'], existentes)).toEqual({
      acompanar: ['a'],
      crear: ['Por paz', 'Por mi iglesia'],
    });
  });

  it('no crea dos veces el mismo pedido tocado dos veces', () => {
    expect(repartirPedidos(['Por paz', 'Por paz'], [])).toEqual({ acompanar: [], crear: ['Por paz'] });
  });
});
