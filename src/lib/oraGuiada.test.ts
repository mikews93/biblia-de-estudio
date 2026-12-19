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

describe('pedidos del día', () => {
  it('pone primero los del pasaje y deja pocos generales', async () => {
    const { pedidosDelDia, PEDIDOS, PEDIDOS_SIEMPRE } = await import('./oraGuiada');
    const { pasaje, generales } = pedidosDelDia(['Por vivir libre del pecado', 'por vivir libre del pecado', 'Por mi familia']);
    expect(pasaje).toEqual(['Por vivir libre del pecado', 'Por mi familia']);
    expect(generales).toEqual(PEDIDOS_SIEMPRE.filter((p) => p !== 'Por mi familia'));
    expect(pedidosDelDia([]).generales).toEqual(PEDIDOS);
  });

  it('el devocional trae sus pedidos sin citas ni comillas', async () => {
    const { parseDevocional } = await import('./diario');
    const d = parseDevocional('## Observa\nTexto.\n\n## Ora\n- Pide: algo ⟦1⟧\n\n## Pedidos\n- «Por vivir libre del pecado».\n- **Por un corazón obediente** ⟦2⟧\n- Por fruto\n- Por otro más\n\n## Llévalo contigo\n22');
    expect(d.pedidos).toEqual(['Por vivir libre del pecado', 'Por un corazón obediente', 'Por fruto']);
    expect(d.ora).toHaveLength(1);
    expect(d.llevar).toBe(22);
  });
});

describe('un devocional por pasaje y día', () => {
  it('junta las dos entradas del mismo día sin perder lo que tenía cada una', async () => {
    const { juntarDelDia } = await import('./diario');
    const base = { book: 'rom', chapter: 6, verse: 23, reference: 'Romanos 6:23', palabra: '', oracion: '' };
    const hoy = new Date(2026, 11, 19, 9).getTime();
    const ayer = new Date(2026, 11, 18, 9).getTime();
    const out = juntarDelDia([
      { ...base, id: 'b', paso: '', pidio: ['Por mi iglesia'], created: hoy + 3600_000 },
      { ...base, id: 'a', paso: 'Nombra un regalo de Dios', created: hoy },
      { ...base, id: 'c', paso: 'Otro día', created: ayer },
    ]);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ id: 'a', paso: 'Nombra un regalo de Dios', pidio: ['Por mi iglesia'] });
    expect(out[1].id).toBe('c');
  });
});
