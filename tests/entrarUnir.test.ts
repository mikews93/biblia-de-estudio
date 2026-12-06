// Quién puede entrar con Google o Apple en la cuenta que ya tiene su mismo correo (api/_entrar.ts).
import { describe, expect, it } from 'vitest';

import { puedeUnirPorCorreo } from '../api/_entrar';

describe('puedeUnirPorCorreo', () => {
  it('une con Google y Apple cuando ellos comprobaron el correo', () => {
    expect(puedeUnirPorCorreo({ proveedor: 'google', correo: 'ana@gmail.com', verificado: true })).toBe(true);
    expect(puedeUnirPorCorreo({ proveedor: 'apple', correo: 'ana@icloud.com', verificado: true })).toBe(true);
  });

  it('no une sin correo comprobado ni con Facebook', () => {
    expect(puedeUnirPorCorreo({ proveedor: 'google', correo: 'ana@gmail.com', verificado: false })).toBe(false);
    expect(puedeUnirPorCorreo({ proveedor: 'google', correo: 'ana@gmail.com' })).toBe(false);
    expect(puedeUnirPorCorreo({ proveedor: 'google', correo: null, verificado: true })).toBe(false);
    expect(puedeUnirPorCorreo({ proveedor: 'facebook', correo: 'ana@gmail.com', verificado: true })).toBe(false);
  });
});
