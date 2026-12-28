import { describe, expect, it } from 'vitest';

import { dramatizadosGanados, nivelPremio, REGALO, sellosDelCamino } from './premiosBibliaAnio';
import { HITOS_HISTORIA } from './sellosBibliaAnio';

describe('premios de La Biblia en un año', () => {
  const hoy = new Date('2027-06-01T12:00:00Z');

  it('cada sello del camino dice su regalo', () => {
    for (const h of HITOS_HISTORIA) expect(REGALO[h.sello.id]).toBeTruthy();
  });

  it('el tramo más alto vigente manda, y vence al año', () => {
    expect(nivelPremio({}, hoy)).toBeNull();
    expect(nivelPremio({ 'anio-ley': '2027-03-01' }, hoy)?.preguntas).toBe(20);
    expect(nivelPremio({ 'anio-ley': '2027-03-01', 'anio-mitad': '2027-05-20' }, hoy)?.preguntas).toBe(30);
    const fin = nivelPremio({ 'anio-completa': '2027-05-30', 'anio-mitad': '2027-05-20' }, hoy);
    expect(fin?.preguntas).toBe(40);
    expect(fin?.modeloAlto).toBe(true);
    expect(nivelPremio({ 'anio-ley': '2026-03-01' }, hoy)).toBeNull();
  });

  it('cuenta dramatizados extra y sellos del camino', () => {
    const g = { 'anio-luz': 'x', 'anio-estrellas': 'x', 'anio-tierra': 'x', 'otro-sello': 'x' };
    expect(dramatizadosGanados(g)).toBe(2);
    expect(sellosDelCamino(g)).toBe(3);
  });
});
