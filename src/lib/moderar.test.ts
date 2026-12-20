import { describe, expect, it } from 'vitest';

import { aplanar, moderar, tieneContacto, tieneGroseria } from './moderar';
import { combinarVeredicto } from './moderarIa';

describe('moderar', () => {
  it('deja pasar lo normal y lo bíblico', () => {
    expect(moderar('Me habló mucho: Dios no me suelta aunque yo falle.')).toEqual({ tipo: 'ok' });
    expect(moderar('Jesús llamó zorra a Herodes (Lucas 13:32) y aun así lo amó')).toEqual({ tipo: 'ok' });
    expect(moderar('Quiero conocer más a Dios este 2027')).toEqual({ tipo: 'ok' });
    expect(moderar('Juan 3:16, Romanos 8:28 y 1 Corintios 13:4-7 me sostienen')).toEqual({ tipo: 'ok' });
    expect(moderar('Eran 1.100.000 hombres, y Dios igual ganó')).toEqual({ tipo: 'ok' });
  });

  it('para groserías, también disfrazadas', () => {
    expect(tieneGroseria('qué hijueputa tan difícil')).toBe(true);
    expect(tieneGroseria('esto es una m13rda')).toBe(true);
    expect(tieneGroseria('PUUUTA vida')).toBe(true);
    expect(tieneGroseria('ese man es un hp')).toBe(true);
    expect(tieneGroseria('computador HPa')).toBe(false);
    expect(moderar('malparido el que lea')).toMatchObject({ tipo: 'no', motivo: 'groseria' });
  });

  it('para enlaces, correos, teléfonos y otras redes', () => {
    expect(tieneContacto('miren www.ganadinero.xyz')).toBe(true);
    expect(tieneContacto('entren a https://bit.ly/abc')).toBe(true);
    expect(tieneContacto('escríbanme a alguien@gmail.com')).toBe(true);
    expect(tieneContacto('mi número 300 123 4567')).toBe(true);
    expect(tieneContacto('sígueme @hermana.ana')).toBe(true);
    expect(tieneContacto('háblame por WhatsApp')).toBe(true);
    expect(tieneContacto('Dios.me ama')).toBe(false);
    expect(tieneContacto('llámame al (604) 444-5555')).toBe(true);
    expect(tieneContacto('+57 3001234567')).toBe(true);
    expect(tieneContacto('Publicación de prueba 1766180000000')).toBe(false);
    expect(tieneContacto('Leí Juan 3 16 17 18 19 20 y 21')).toBe(false);
    expect(moderar('mi cel 3001234567', { contacto: false })).toEqual({ tipo: 'ok' });
  });

  it('cuida a quien está en riesgo y ofrece pausa a lo áspero', () => {
    expect(moderar('ya no quiero vivir')).toEqual({ tipo: 'riesgo' });
    expect(moderar('no sabes nada, hereje')).toEqual({ tipo: 'pausa' });
  });

  it('aplanar deshace tildes y repeticiones', () => {
    expect(aplanar('Ácido PVT4 sooool')).toBe('acido pvta sol');
  });
});

describe('combinarVeredicto (lista + IA)', () => {
  it('gana lo más serio y, sin IA, manda la lista', () => {
    expect(combinarVeredicto('ok', null)).toBe('ok');
    expect(combinarVeredicto('pausa', null)).toBe('pausa');
    expect(combinarVeredicto('ok', { tipo: 'no' })).toBe('no');
    expect(combinarVeredicto('pausa', { tipo: 'riesgo' })).toBe('riesgo');
    expect(combinarVeredicto('pausa', { tipo: 'ok' })).toBe('pausa');
    expect(combinarVeredicto('ok', { tipo: 'pausa' })).toBe('pausa');
  });
});
