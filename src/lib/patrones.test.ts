import { describe, expect, it } from 'vitest';

import {
  HALLAZGOS,
  type Numero,
  RECORRIDOS,
  cifrasDelTramo,
  hallazgoDelDia,
  hallazgosDe,
  leerMarca,
  marca,
  porLibro,
  soloMarcasDadas,
  leerImagen,
  terminaciones,
} from '@/lib/patrones';

// Las 28 edades de Génesis 5 en la RV1909, como las saca pipeline/descubrir.py.
const GN5 = [130, 800, 930, 105, 807, 912, 90, 815, 905, 70, 840, 910, 65, 830, 895, 162, 800, 962, 65, 300, 365, 187, 782, 969, 182, 595, 777, 500];

describe('marcas de gráfica', () => {
  it('ida y vuelta de cada tipo', () => {
    for (const g of [
      { tipo: 'edades', grupos: ['antes', 'despues'], medida: 'vida' },
      { tipo: 'contar', palabras: 'gracia' },
      { tipo: 'numero', valor: 40 },
      { tipo: 'terminaciones', desde: 'gen.5', hasta: 'gen.11' },
      { tipo: 'recorrido', tema: 'El cordero', paradas: [{ ref: 'gen.22.8', nota: 'Dios proveerá' }, { ref: 'rev.5.6', nota: 'En el trono' }] },
    ] as const) {
      expect(leerMarca(marca(g as never))).toEqual(g);
    }
  });

  it('rechaza marcas mal formadas', () => {
    expect(leerMarca('⦅edades:nadie|vida⦆')).toBeNull();
    expect(leerMarca('⦅numero:1⦆')).toBeNull();
    expect(leerMarca('⦅recorrido:Solo una|gen.1.1~x⦆')).toBeNull();
    expect(leerMarca('texto ⦅numero:40⦆')).toBeNull();
  });

  it('quita las marcas que no dio una herramienta', () => {
    const dada = '⦅numero:40⦆';
    const texto = `Antes\n\n${dada}\n\n⦅numero:666⦆\n\nDespués`;
    expect(soloMarcasDadas(texto, new Set([dada]), '')).toBe(`Antes\n\n${dada}\n\nDespués`);
    expect(soloMarcasDadas(texto, new Set(), 'ya salió ⦅numero:666⦆')).toBe('Antes\n\n⦅numero:666⦆\n\nDespués');
  });
});

describe('cifras', () => {
  it('Génesis 5 solo termina en 0, 2, 5, 7 y 9', () => {
    const filas: Numero[] = GN5.map((v, i) => [`gen.5.${i + 3}`, v, 'años']);
    const t = terminaciones(cifrasDelTramo([...filas, ['gen.6.3', 120, 'años']], 'gen.5', 'gen.5'));
    expect(t).toEqual([11, 0, 5, 0, 0, 8, 0, 3, 0, 1]);
  });

  it('cuenta por libro en orden canónico', () => {
    expect(porLibro(['mat.4.2', 'gen.7.4', 'gen.7.12'], ['gen', 'exo', 'mat'])).toEqual([
      { libro: 'gen', n: 2, primera: 'gen.7.4' },
      { libro: 'mat', n: 1, primera: 'mat.4.2' },
    ]);
  });
});

describe('hallazgos y recorridos', () => {
  it('cada hallazgo tiene una gráfica válida y se ofrece en sus capítulos', () => {
    for (const h of HALLAZGOS) {
      if (h.grafica) expect(leerMarca(marca(h.grafica))).not.toBeNull();
      expect(h.citas.length).toBeGreaterThan(0);
      for (const c of h.capitulos) {
        const [libro, cap] = c.split('.');
        expect(hallazgosDe(libro, Number(cap)).map((x) => x.id)).toContain(h.id);
      }
    }
    expect(hallazgosDe('gen', 5).length).toBeGreaterThan(0);
  });

  it('los hallazgos de un mismo capítulo se turnan por día', () => {
    const ids = hallazgosDe('jhn', 19).map((h) => h.id);
    expect(ids).toEqual(expect.arrayContaining(['costado', 'hora-sexta']));
    const vistos = new Set([0, 1, 2, 3].map((d) => hallazgoDelDia('jhn', 19, new Date(2026, 11, 21 + d))?.id));
    expect(vistos.size).toBe(ids.length);
    expect(hallazgoDelDia('gen', 50, new Date(2026, 11, 21))?.id).toBe('jose-vendido');
    expect(hallazgoDelDia('rut', 1)).toBeUndefined();
  });

  it('los recorridos van de Génesis a Apocalipsis', () => {
    for (const r of RECORRIDOS) expect(r.paradas.length).toBeGreaterThanOrEqual(3);
  });
});

describe('imágenes como cita', () => {
  it('lee la marca de una acuarela', () => {
    expect(leerImagen('⦅imagen:realia-11.6.2.5⦆')).toBe('realia-11.6.2.5');
    expect(leerImagen(' ⦅imagen:retrato.h1732-david⦆ ')).toBe('retrato.h1732-david');
    expect(leerImagen('⦅imagen:Denario⦆')).toBeNull();
    expect(leerImagen('⦅numero:40⦆')).toBeNull();
  });

  it('deja solo las acuarelas que existen, sin repetir y como mucho tres', () => {
    const hay = new Set(['a-1', 'a-2', 'a-3', 'a-4']);
    const texto = ['Uno', '⦅imagen:a-1⦆', 'Dos', '⦅imagen:inventada⦆', '⦅imagen:a-1⦆', '⦅imagen:a-2⦆', '⦅imagen:a-3⦆', '⦅imagen:a-4⦆'].join('\n\n');
    expect(soloMarcasDadas(texto, new Set(), '', hay)).toBe(['Uno', '⦅imagen:a-1⦆', 'Dos', '⦅imagen:a-2⦆', '⦅imagen:a-3⦆'].join('\n\n'));
  });
});
