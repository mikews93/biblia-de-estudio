import { describe, expect, it } from 'vitest';

import { canonico, citadas, descripcion, ID_COMPARTIDO, publicar, resumir, textoPlano } from './estudioCompartidoTexto';

const ESTUDIO = `## Panorama
Jesús habla con Nicodemo de noche ⟦1⟧. Es un maestro de Israel que no entiende el nuevo nacimiento.

Segundo párrafo largo que no hace falta en corto ⟦2⟧.

## Observa
⟪Juan 3:16⟫

Dios amó al mundo de tal manera ⟦3⟧.

Otro párrafo.

## Para aplicar
- Primero
- Segundo
- Tercero
- Cuarto

Sigue: ¿Qué es nacer de nuevo? | ¿Quién era Nicodemo?`;

describe('resumir', () => {
  it('deja cada parte con su primera idea, el versículo que la abre y tres puntos', () => {
    const r = resumir(ESTUDIO);
    expect(r).toContain('## Panorama');
    expect(r).toContain('Jesús habla con Nicodemo');
    expect(r).not.toContain('Segundo párrafo');
    expect(r).toContain('⟪Juan 3:16⟫\n\nDios amó');
    expect(r).not.toContain('Otro párrafo');
    expect(r).toContain('- Tercero');
    expect(r).not.toContain('- Cuarto');
    expect(r).not.toContain('Sigue:');
  });

  it('no pasa del largo máximo y no termina en un título suelto', () => {
    const largo = Array.from({ length: 20 }, (_, i) => `## Parte ${i}\n${'Texto de la parte. '.repeat(12)}`).join('\n\n');
    const r = resumir(largo);
    expect(r.length).toBeLessThan(1900);
    expect(r.trim().split('\n').at(-1)).not.toMatch(/^##/);
  });

  it('un texto sin títulos queda con su primer párrafo', () => {
    expect(resumir('Uno.\n\nDos.')).toBe('Uno.');
  });
});

describe('publicar', () => {
  it('en corto solo lleva las fuentes que se citan', () => {
    const fuentes = [1, 2, 3].map((n) => ({ n, label: `F${n}` }));
    const [p, r] = publicar([{ role: 'user', text: ' ¿Qué? ' }, { role: 'assistant', text: ESTUDIO, sources: fuentes }], 'corto');
    expect(p).toEqual({ role: 'user', text: '¿Qué?' });
    expect(r.sources?.map((f) => f.n)).toEqual([1, 3]);
    expect(r.firma).toBeUndefined();
  });

  it('completo quita solo las sugerencias', () => {
    const [r] = publicar([{ role: 'assistant', text: ESTUDIO, firma: 'x' }], 'completo');
    expect(r.text).toContain('Otro párrafo');
    expect(r.text).not.toContain('Sigue:');
    expect(r.firma).toBeUndefined();
  });
});

describe('textos', () => {
  it('canonico cambia si cambia una fuente', () => {
    expect(canonico('a', [{ n: 1, label: 'x' }])).not.toBe(canonico('a', [{ n: 1, label: 'y' }]));
    expect(canonico(' a ', [])).toBe(canonico('a', []));
  });
  it('citadas, plano y descripción', () => {
    expect(citadas('dice ⟦2⟧', [{ n: 1 }, { n: 2 }])).toEqual([{ n: 2 }]);
    expect(textoPlano('## T\n**Dios** amó ⟦1⟧ ⟪Juan 3:16⟫')).toBe('Dios amó Juan 3:16');
    const d = descripcion([{ role: 'assistant', text: ESTUDIO }]);
    expect(d.length).toBeLessThanOrEqual(181);
    expect(d.startsWith('Jesús habla con Nicodemo de noche.')).toBe(true);
  });
  it('id del enlace sin letras que se confunden', () => {
    expect(ID_COMPARTIDO.test('Ab3dEf7h')).toBe(true);
    expect(ID_COMPARTIDO.test('Ab3dEf7O')).toBe(false);
    expect(ID_COMPARTIDO.test('ab1defgh')).toBe(false);
  });
});
