import { describe, expect, it } from 'vitest';

import { enlaceInvitacion, mensajePara, numeroInternacional } from './contactos';

describe('contactos', () => {
  it('lleva el número a formato internacional', () => {
    expect(numeroInternacional('+57 300 123 4567')).toBe('573001234567');
    expect(numeroInternacional('0057 300 123 4567')).toBe('573001234567');
    expect(numeroInternacional('300 123 4567', 'es-CO')).toBe('573001234567');
    expect(numeroInternacional('(55) 1234-5678', 'es-MX')).toBe('525512345678');
    expect(numeroInternacional('300 123 4567', 'es')).toBeNull();
    expect(numeroInternacional('12345', 'es-CO')).toBeNull();
  });

  it('saluda con el primer nombre', () => {
    expect(mensajePara('Laura Gómez', 'Lee conmigo')).toBe('Hola, Laura. Lee conmigo');
    expect(mensajePara('', 'Lee conmigo')).toBe('Lee conmigo');
  });

  it('elige WhatsApp directo, SMS o WhatsApp sin número', () => {
    expect(enlaceInvitacion({ nombre: 'Laura', telefono: '+57 300 123 4567' }, 'Hola')).toBe(
      'https://wa.me/573001234567?text=Hola%2C%20Laura.%20Hola',
    );
    expect(enlaceInvitacion({ nombre: 'Laura', telefono: '300 123 4567' }, 'Hola', 'es')).toBe(
      'sms:3001234567?body=Hola%2C%20Laura.%20Hola',
    );
    expect(enlaceInvitacion({ nombre: 'Laura', telefono: null }, 'Hola')).toBe('https://wa.me/?text=Hola%2C%20Laura.%20Hola');
  });
});
