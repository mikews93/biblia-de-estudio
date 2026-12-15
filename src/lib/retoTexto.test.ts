import { describe, expect, it } from 'vitest';

import { colectivo, fraseVotos, limpiarCodigoReto, limpiarPreguntas, lineaPresencia, lunesDe, porcentajes, quedan, retoSemana } from './retoTexto';

describe('retos de preguntas', () => {
  it('nunca dice números de una o dos personas', () => {
    expect(colectivo(2)).toBeNull();
    expect(colectivo(3)).toBe(3);
    expect(fraseVotos([1, 1, 0], 0)).toBeNull();
    expect(fraseVotos([3, 1, 0], 0)).toMatch(/3 de cada 4/);
  });

  it('presencia: amigos con nombre y los demás como número colectivo', () => {
    expect(lineaPresencia({ total: 23, amigos: ['Ana', 'Tomás'], haceMin: 4 })).toBe('Ana, Tomás y 21 personas más ya lo hicieron');
    expect(lineaPresencia({ total: null, amigos: ['Ana'], haceMin: null })).toBe('Ana ya lo hizo');
    expect(lineaPresencia({ total: 4, amigos: ['Ana', 'Tomás'], haceMin: null })).toBe('Ana y Tomás ya lo hicieron');
    expect(lineaPresencia({ total: null, amigos: [], haceMin: 3 })).toBeNull();
  });

  it('porcentajes que suman 100', () => {
    expect(porcentajes([1, 1, 1])?.reduce((a, b) => a + b)).toBe(100);
    expect(porcentajes([0, 0])).toBeNull();
  });

  it('la semana empieza el lunes y su código es fijo', () => {
    expect(lunesDe('2026-12-20')).toBe('2026-12-14'); // domingo
    expect(lunesDe('2026-12-14')).toBe('2026-12-14');
    const a = retoSemana('2026-12-15');
    expect(retoSemana('2026-12-20').codigo).toBe(a.codigo);
    expect(retoSemana('2026-12-21').codigo).not.toBe(a.codigo);
    expect(a.codigo).toMatch(/^Z[A-Z2-9]{5}$/);
    expect(a.hasta).toBe('2026-12-20T23:59:00-05:00');
  });

  it('valida las preguntas que manda quien crea el reto', () => {
    const q = { texto: '¿Qué?', opciones: ['a', 'b'], correcta: 1, cita: null };
    expect(limpiarPreguntas([q, q])).toBeNull();
    expect(limpiarPreguntas([q, q, q])).toHaveLength(3);
    expect(limpiarPreguntas([q, q, { ...q, correcta: 5 }])).toBeNull();
  });

  it('lee el código o el enlace', () => {
    expect(limpiarCodigoReto('https://zarzabiblia.com/r/abc234')).toBe('ABC234');
    expect(limpiarCodigoReto('abc 234')).toBe('ABC234');
    expect(quedan(new Date(Date.now() + 5.5 * 86_400_000).toISOString())).toBe('Quedan 5 días');
  });
});
