import { describe, expect, it } from 'vitest';

import {
  calcularRacha,
  EstadoRacha,
  horaDelAviso,
  horaHabitual,
  rachaDue,
  rachaMessage,
  rachaParaAvisos,
  rachasDe,
  siguienteHito,
  sumarDias,
  TIPOS_RACHA,
} from './rachaTexto';

const HOY = '2026-10-25';
/** Los últimos n días hasta `hasta` (incluido). */
const seguidos = (n: number, hasta = HOY) => Array.from({ length: n }, (_, i) => sumarDias(hasta, -i));

describe('racha devocional', () => {
  it('sin devocionales no hay racha', () => {
    expect(calcularRacha([], HOY)).toMatchObject({ actual: 0, mejor: 0, estado: 'sin', vence: null });
  });

  it('cuenta los días seguidos hasta hoy', () => {
    const r = calcularRacha(seguidos(5), HOY);
    expect(r).toMatchObject({ actual: 5, mejor: 5, hoyHecho: true, estado: 'hecha', descansoDisponible: true });
    // Hecha hoy y con el día libre disponible: mañana puede descansar, pasado mañana es el último día.
    expect(r.vence).toBe('2026-10-27');
  });

  it('hoy aún no: la racha sigue viva y hoy puede ser el día libre', () => {
    const r = calcularRacha(seguidos(4, '2026-10-24'), HOY);
    expect(r).toMatchObject({ actual: 4, hoyHecho: false, estado: 'libre', vence: '2026-10-26' });
  });

  it('un día sin devocional se perdona una vez por semana', () => {
    // 20, 21, (22 libre), 23, 24, 25
    const r = calcularRacha(['2026-10-20', '2026-10-21', '2026-10-23', '2026-10-24', HOY], HOY);
    expect(r).toMatchObject({ actual: 5, descansos: ['2026-10-22'], descansoDisponible: false, vence: '2026-10-26' });
  });

  it('el día libre usado ayer deja hoy como último día', () => {
    const r = calcularRacha(['2026-10-22', '2026-10-23'], HOY);
    expect(r).toMatchObject({ actual: 2, estado: 'riesgo', vence: HOY, descansos: ['2026-10-24'] });
  });

  it('dos días sin devocional la reinician, pero queda la mejor', () => {
    const r = calcularRacha(['2026-10-15', '2026-10-16', '2026-10-17', '2026-10-18', '2026-10-21', '2026-10-22'], '2026-10-22');
    expect(r).toMatchObject({ actual: 2, mejor: 4 });
  });

  it('dos días libres en menos de una semana rompen la racha', () => {
    // 18, (19 libre), 20, 21, (22: ya no hay día libre) → se reinicia; 23 empieza de nuevo
    const r = calcularRacha(['2026-10-18', '2026-10-20', '2026-10-21', '2026-10-23'], '2026-10-23');
    expect(r).toMatchObject({ actual: 1, mejor: 3 });
  });

  it('después de siete días vuelve el día libre', () => {
    const dias = ['2026-10-10', '2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16', '2026-10-17', '2026-10-18', '2026-10-20'];
    expect(calcularRacha(dias, '2026-10-20')).toMatchObject({ actual: 9, descansos: ['2026-10-11', '2026-10-19'] });
  });

  it('ignora repetidos, fechas futuras y basura', () => {
    expect(calcularRacha([HOY, HOY, '2026-10-24', '2026-11-30', 'x'], HOY)).toMatchObject({ actual: 2 });
  });

  it('las metas: 3, 7, 21, 40, 100, 365 y siete años', () => {
    expect([0, 3, 6, 21, 99, 365, 2555].map(siguienteHito)).toEqual([3, 7, 7, 40, 100, 2555, null]);
  });
});

describe('pausar las rachas', () => {
  it('los días en pausa no suman ni rompen', () => {
    // 18, 19, 20 hechos; 21 a 24 en pausa; 25 hecho → 4 días seguidos, sin gastar el día libre.
    const r = calcularRacha(['2026-10-18', '2026-10-19', '2026-10-20', HOY], HOY, ['2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24']);
    expect(r).toMatchObject({ actual: 4, descansos: [], descansoDisponible: true, estado: 'hecha' });
  });

  it('hoy en pausa: la racha espera y vence después de la pausa', () => {
    const r = calcularRacha(seguidos(5, '2026-10-24'), HOY, [HOY, '2026-10-26']);
    expect(r).toMatchObject({ actual: 5, hoyHecho: false, estado: 'pausa' });
    // 27 puede ser el día libre; el 28 es el último.
    expect(r.vence).toBe('2026-10-28');
    expect(rachaParaAvisos(r)).toBeUndefined();
  });

  it('un devocional hecho en un día de pausa cuenta igual', () => {
    expect(calcularRacha(seguidos(3), HOY, [HOY])).toMatchObject({ actual: 3, estado: 'hecha' });
  });
});

describe('hora habitual', () => {
  const a = (fecha: string, h: number, m = 0) => {
    const [y, mo, d] = fecha.split('-').map(Number);
    return new Date(y, mo - 1, d, h, m).getTime();
  };
  const ahora = a(HOY, 23);

  it('la mediana de la primera actividad de cada día', () => {
    const momentos = [a('2026-10-20', 6, 10), a('2026-10-20', 21), a('2026-10-21', 6, 40), a('2026-10-22', 7, 5), a('2026-10-23', 22)];
    expect(horaHabitual(momentos, ahora)).toBe(7 * 60);
  });

  it('con menos de tres días aún no se sabe', () => {
    expect(horaHabitual([a('2026-10-20', 6), a('2026-10-21', 6)], ahora)).toBeNull();
  });

  it('el aviso llega un rato después, nunca muy temprano ni a la vez que el último', () => {
    expect(horaDelAviso(6 * 60 + 45, 22 * 60)).toBe(7 * 60 + 30);
    expect(horaDelAviso(5 * 60, 22 * 60)).toBe(7 * 60);
    expect(horaDelAviso(null, 22 * 60)).toBe(20 * 60);
    expect(horaDelAviso(21 * 60 + 30, 22 * 60)).toBe(21 * 60);
    expect(horaDelAviso(20 * 60 + 30, 20 * 60 + 30)).toBe(19 * 60 + 30);
  });
});

describe('avisos para no perder la racha', () => {
  const dev: EstadoRacha = { dias: 6, vence: HOY, tipo: 'devocional' };
  const nada = { habitual: null, final: null };
  const prefs = { habitual: true, final: 22 * 60, hora: 6 * 60 + 45 };
  const a = (minutos: number) => ({ fecha: HOY, minutos });

  it('solo el último día de una racha', () => {
    expect(rachaDue([{ ...dev, vence: '2026-10-26' }], a(8 * 60), nada, prefs)).toBeNull();
    expect(rachaDue([{ ...dev, dias: 1 }], a(8 * 60), nada, prefs)).toBeNull();
  });

  it('a su hora de siempre y antes de dormir, una vez cada uno', () => {
    expect(rachaDue([dev], a(7 * 60), nada, prefs)).toBeNull();
    expect(rachaDue([dev], a(7 * 60 + 30), nada, prefs)).toBe('habitual');
    expect(rachaDue([dev], a(9 * 60), { habitual: HOY, final: null }, prefs)).toBeNull();
    // Pasadas tres horas sin poder enviarlo, ya no: queda el último.
    expect(rachaDue([dev], a(11 * 60), nada, prefs)).toBeNull();
    expect(rachaDue([dev], a(22 * 60), { habitual: HOY, final: null }, prefs)).toBe('final');
    expect(rachaDue([dev], a(23 * 60), { habitual: HOY, final: HOY }, prefs)).toBeNull();
  });

  it('se pueden apagar por separado', () => {
    expect(rachaDue([dev], a(7 * 60 + 30), nada, { ...prefs, habitual: false })).toBeNull();
    expect(rachaDue([dev], a(22 * 60 + 10), nada, { ...prefs, final: null })).toBeNull();
    expect(rachaDue([dev], a(22 * 60 + 10), nada, { ...prefs, habitual: false })).toBe('final');
  });

  it('sin hora conocida, el primero a las 8 de la noche', () => {
    expect(rachaDue([dev], a(20 * 60), nada, { habitual: true, final: 22 * 60 })).toBe('habitual');
    expect(rachaDue([dev], a(19 * 60 + 59), nada, { habitual: true, final: 22 * 60 })).toBeNull();
  });

  it('solo desde dos días de racha', () => {
    expect(rachaParaAvisos(calcularRacha([HOY], HOY))).toBeUndefined();
    expect(rachaParaAvisos(calcularRacha(seguidos(3), HOY), 'lectura')).toEqual({ dias: 3, vence: '2026-10-27', tipo: 'lectura' });
  });

  it('las apps viejas mandan solo la devocional', () => {
    expect(rachasDe({ racha: { dias: 4, vence: HOY } })).toEqual([{ dias: 4, vence: HOY, tipo: 'devocional' }]);
    expect(rachasDe(null)).toEqual([]);
  });

  it('habla de la racha más importante y dice si está cerca de una meta', () => {
    const m = rachaMessage([{ dias: 9, vence: HOY, tipo: 'visita' }, dev], 'habitual', HOY)!;
    expect(m.url).toBe('/diario?hoy=1');
    expect(m.title + m.body).toMatch(/6 días|seis/);
    expect(m.body).toContain('Te falta un día para los 7');
    expect(m.body).toContain('también cuidas tu racha de días en Zarza');
  });

  it('la de lectura lleva a lo que toca leer', () => {
    const m = rachaMessage([{ dias: 10, vence: HOY, tipo: 'lectura' }], 'final', HOY, { titulo: 'Juan 4', url: '/juan/4' })!;
    expect(m.url).toBe('/juan/4');
    expect(m.body).not.toContain('falta');
  });

  it('cambia de un día a otro, sin presionar', () => {
    const dias = Array.from({ length: 10 }, (_, i) => sumarDias(HOY, i));
    const titulos = new Set(dias.map((d) => rachaMessage([{ ...dev, vence: d }], 'final', d)!.title));
    expect(titulos.size).toBeGreaterThan(2);
    for (const d of dias) {
      for (const momento of ['habitual', 'final'] as const) {
        for (const tipo of TIPOS_RACHA) {
          const m = rachaMessage([{ dias: 12, vence: d, tipo }], momento, d)!;
          expect(m.body).not.toMatch(/perder[aá]s|no fallar|última oportunidad|!/i);
        }
      }
    }
  });

  it('nada que decir si ninguna vence hoy', () => {
    expect(rachaMessage([{ ...dev, vence: '2026-10-26' }], 'final', HOY)).toBeNull();
  });
});
