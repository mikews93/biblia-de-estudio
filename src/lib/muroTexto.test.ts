import { describe, expect, it } from 'vitest';

import { abiertaCapitulo, limpiarEleccion, limpiarTexto, muroCapitulo, muroDevocional, muroZarza, MURO, porcentajes, tipoDe } from './muroTexto';

describe('muros con candado', () => {
  it('arma las claves de cada lugar y las valida', () => {
    expect(muroDevocional('JHN', 3)).toBe('dev:jhn-3');
    expect(muroCapitulo('1jn', 4)).toBe('cap:1jn-4');
    expect(muroZarza('A1B2-c3')).toBe('zarza:a1b2-c3');
    expect(MURO.test('ora:respondio')).toBe(true);
    expect(MURO.test('otro:x')).toBe(false);
    expect(tipoDe('dev:jhn-3')).toBe('dev');
    expect(tipoDe('nada')).toBeNull();
  });

  it('los porcentajes suman 100', () => {
    const p = porcentajes({ a: 1, b: 1, c: 1 }, ['a', 'b', 'c']);
    expect(Object.values(p).reduce((x, y) => x + y, 0)).toBe(100);
    expect(porcentajes({}, ['a'])).toEqual({ a: 0 });
  });

  it('limpia lo escrito y lo elegido', () => {
    expect(limpiarTexto('  hola  \n\n\n\nmundo ')).toBe('hola\n\nmundo');
    expect(limpiarTexto(3)).toBe('');
    expect(limpiarEleccion(5)).toBe('5');
    expect(limpiarEleccion('   ')).toBeNull();
  });

  it('la pregunta abierta sigue a lo que tocó', () => {
    expect(abiertaCapitulo('No lo entendí')).toMatch(/costó/);
    expect(abiertaCapitulo(null)).toMatch(/semana/);
  });
});
