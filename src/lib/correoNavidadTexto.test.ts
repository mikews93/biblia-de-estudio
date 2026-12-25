import { describe, expect, it } from 'vitest';

import { correoNavidad } from './correoNavidadTexto';

describe('correoNavidad', () => {
  it('saluda por el primer nombre y lleva la baja', () => {
    const c = correoNavidad({ nombre: 'Ana María', baja: 'https://zarzabiblia.com/correos?u=1&f=x' });
    expect(c.subject).toBe('Feliz Navidad, Ana ✦');
    expect(c.html).toContain('Lucas 2:11'.toUpperCase());
    expect(c.html).toContain('https://zarzabiblia.com/lucas/2?de=correo-navidad');
    expect(c.html).toContain('correos?u=1&amp;f=x');
    expect(c.text).toContain('Para no recibir más: https://zarzabiblia.com/correos?u=1&f=x');
  });

  it('sin nombre, el saludo queda solo', () => {
    expect(correoNavidad({ nombre: '', baja: 'x' }).subject).toBe('Feliz Navidad ✦');
  });
});
