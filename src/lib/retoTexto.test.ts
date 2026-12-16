import { describe, expect, it } from 'vitest';

import { colectivo, fraseVotos, limpiarCodigoReto, limpiarPreguntas, lineaPresencia, lunesDe, porcentajes, quedan, retoSemana, aciertaPalabra, huecoDelVersiculo, metaColectiva, preguntasDeRepaso } from './retoTexto';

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

  it('la meta de todos es el siguiente número redondo, solo desde 3', () => {
    expect(metaColectiva(null)).toBeNull();
    expect(metaColectiva(2)).toBeNull();
    expect(metaColectiva(3)).toEqual({ total: 3, meta: 10 });
    expect(metaColectiva(34)).toEqual({ total: 34, meta: 50 });
    expect(metaColectiva(50)).toEqual({ total: 50, meta: 100 });
    expect(metaColectiva(1200)).toEqual({ total: 1200, meta: 1500 });
  });

  it('el hueco del versículo es la palabra que lleva el sentido', () => {
    const h = huecoDelVersiculo('Y fueron éstos más nobles que los que estaban en Tesalónica, pues recibieron la palabra con toda solicitud');
    expect(h?.palabra).toBe('Tesalónica');
    expect(`${h?.antes}${h?.palabra}${h?.despues}`).toContain('estaban en Tesalónica, pues');
    expect(huecoDelVersiculo('Y él dijo: Sí.')).toBeNull();
  });

  it('la palabra escrita de memoria se acepta sin tildes y con una letra de diferencia', () => {
    expect(aciertaPalabra('tesalonica', 'Tesalónica')).toBe(true);
    expect(aciertaPalabra(' Solicitud ', 'solicitud')).toBe(true);
    expect(aciertaPalabra('solicitd', 'solicitud')).toBe(true);
    expect(aciertaPalabra('solicitudes', 'solicitud')).toBe(false);
    expect(aciertaPalabra('nobles', 'nobleza')).toBe(false);
    expect(aciertaPalabra('', 'palabra')).toBe(false);
  });

  it('el repaso empieza por las que se fallaron', () => {
    const r = (elegida: number) => ({ correcta: 0, elegida, solucion: null, cita: null, votos: null, mensaje: '' });
    expect(preguntasDeRepaso([r(0), r(1), r(0), r(0), r(2)])).toEqual([1, 4]);
    expect(preguntasDeRepaso([r(0), r(0), r(0), r(0)])).toEqual([2, 3]);
    expect(preguntasDeRepaso([r(0), null])).toEqual([0]);
  });
});
