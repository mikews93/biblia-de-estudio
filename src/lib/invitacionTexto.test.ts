import { describe, expect, it } from 'vitest';

import type { Lectura } from './comunidad';
import { cuandoEmpieza, mensajeInvitacion, mensajePareja } from './invitacionTexto';

const url = 'https://zarzabiblia.com/unirse/AB12CD34';
const lectura = (l: Partial<Lectura>): Lectura => ({ libro: 'JHN', nombre: 'Juan', capitulos: [3], estado: 'activo', dia: 3, total: 21, ...l });

describe('mensaje para invitar a un grupo', () => {
  it('con plan en curso dice qué leen hoy y en qué día van', () => {
    const m = mensajeInvitacion({ nombre: 'Célula Norte', lectura: lectura({}), url, hoy: '2026-12-20' });
    expect(m).toContain('«Célula Norte»');
    expect(m).toContain('Hoy leemos Juan 3 (día 3 de 21)');
    expect(m.endsWith(url)).toBe(true);
  });

  it('varios capítulos en un día van como tramo', () => {
    expect(mensajeInvitacion({ nombre: 'G', lectura: lectura({ capitulos: [1, 2] }), url, hoy: '2026-12-20' })).toContain('Juan 1–2');
  });

  it('un plan propio usa el título del día', () => {
    const l = lectura({ propio: { codigo: 'X', titulo: 'Fe', dia: 'Abraham sale de Ur', pregunta: '?' } });
    expect(mensajeInvitacion({ nombre: 'G', lectura: l, url, hoy: '2026-12-20' })).toContain('Hoy leemos Abraham sale de Ur');
  });

  it('si aún no empieza, dice cuándo', () => {
    const l = lectura({ estado: 'pronto', siguiente: 1 });
    expect(mensajeInvitacion({ nombre: 'G', lectura: l, inicio: '2026-12-21', url, hoy: '2026-12-20' })).toContain('Empezamos mañana con Juan 1');
    expect(mensajeInvitacion({ nombre: 'G', lectura: l, inicio: '2027-01-04', url, hoy: '2026-12-20' })).toContain('Empezamos el lunes 4 de enero');
  });

  it('sin plan explica para qué es el grupo', () => {
    const m = mensajeInvitacion({ nombre: 'Familia', lectura: null, url, hoy: '2026-12-20' });
    expect(m).toContain('oramos unos por otros');
    expect(m.split(url)).toHaveLength(2);
  });

  it('cuándo empieza', () => {
    expect(cuandoEmpieza('2026-12-19', '2026-12-20')).toBe('hoy');
    expect(cuandoEmpieza('2026-12-31', '2026-12-30')).toBe('mañana');
    expect(cuandoEmpieza('2027-01-01', '2026-12-20')).toBe('el viernes 1 de enero');
  });
});

describe('mensaje para invitar a la pareja', () => {
  it('lleva el primer nombre, el plan y que es solo de los dos', () => {
    const m = mensajePareja({ nombre: 'Ana María Gómez', plan: 'Cordón de tres hilos', url });
    expect(m.startsWith('Ana quiere hacer contigo «Cordón de tres hilos»')).toBe(true);
    expect(m).toContain('solo lo vemos los dos');
    expect(m.endsWith(url)).toBe(true);
  });

  it('sin nombre ni plan también se lee bien', () => {
    expect(mensajePareja({ url }).startsWith('Hagamos juntos unos devocionales en pareja')).toBe(true);
  });
});
