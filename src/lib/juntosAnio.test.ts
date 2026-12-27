import { describe, expect, it } from 'vitest';

import { avanceDelPlan, avisoRecordar, dondeVa, enlacePlan, invitadoActivo, leidasDeClaves, nombreGrupoCon, regalosPorInvitar } from './juntosAnio';

describe('La Biblia en un año acompañados', () => {
  it('cuenta los días completos y el primero que falta', () => {
    const dias = [[0, 1], [2], [3, 4]];
    expect(avanceDelPlan([0, 1, 3], dias)).toEqual({ hechos: 1, siguiente: 1 });
    expect(avanceDelPlan([0, 1, 2, 3, 4], dias)).toEqual({ hechos: 3, siguiente: null });
    expect(avanceDelPlan([], dias)).toEqual({ hechos: 0, siguiente: 0 });
  });

  it('lee las claves sincronizadas del plan y nada más', () => {
    expect(leidasDeClaves('biblia-anio-2027', ['biblia-anio-2027', 'biblia-anio-2027/d/3', 'biblia-anio-2027/d/x', 'otro/d/1', 'biblia-anio-2027/d/10'])).toEqual([3, 10]);
  });

  it('regala por invitados que ya leen una semana, hasta 3', () => {
    expect(invitadoActivo(4)).toBe(false);
    expect(invitadoActivo(5)).toBe(true);
    expect([0, 1, 3, 9].map(regalosPorInvitar)).toEqual([0, 1, 3, 3]);
  });

  it('dice dónde va quien invita, con su primer nombre', () => {
    expect(dondeVa('Ana María', 20, 20)).toBe('Ana va en el día 21 de La Biblia en un año');
    expect(dondeVa('Ana', 0, 0)).toBe('Ana empieza La Biblia en un año contigo');
    expect(dondeVa('Ana', null, 261)).toBe('Ana ya terminó La Biblia en un año');
    expect(nombreGrupoCon('Ana María')).toBe('Leyendo con Ana');
  });

  it('arma el enlace con el código y un recordatorio sin reproche', () => {
    expect(enlacePlan('https://zarzabiblia.com', 'biblia-anio', 'AB12')).toBe('https://zarzabiblia.com/planes/biblia-anio?de=AB12');
    expect(enlacePlan('https://zarzabiblia.com', 'biblia-anio', null)).toBe('https://zarzabiblia.com/planes/biblia-anio');
    const a = avisoRecordar('Beto Pérez', 'Leyendo con Ana', 'Génesis 4–7');
    expect(a.title).toBe('Beto te espera en la lectura de hoy');
    expect(a.body).toContain('Génesis 4–7');
  });
});
