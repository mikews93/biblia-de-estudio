import { describe, expect, it } from 'vitest';

import { esAjeno } from './fallosAjenos';

const web = (mensaje: string, pila = '') => esAjeno({ plataforma: 'web', mensaje, pila });

describe('fallos que no son de Zarza', () => {
  it('billeteras cripto y navegadores dentro de otras apps', () => {
    expect(web("TypeError: undefined is not an object (evaluating 'window.ethereum.selectedAddress')")).toBe(true);
    expect(web('ReferenceError: web3 is not defined')).toBe(true);
    expect(web("TypeError: Cannot read properties of undefined (reading 'tronWeb')")).toBe(true);
    expect(web("TypeError: undefined is not an object (evaluating 'window.__gCrWeb.instantSearch')")).toBe(true);
    expect(web("TypeError: undefined is not an object (evaluating 'window.webkit.messageHandlers')")).toBe(true);
    expect(web("ReferenceError: Can't find variable: _AutofillCallbackHandler")).toBe(true);
    expect(esAjeno({ plataforma: 'android', mensaje: 'window.ethereum is undefined', pila: '' })).toBe(true);
  });

  it('pilas que no pasan por los archivos de Zarza', () => {
    expect(web('TypeError: x is null', 'TypeError: x is null\n    at a (chrome-extension://abc/inject.js:1:2)')).toBe(true);
    expect(web('TypeError: x is null', 'a@safari-web-extension://ABC/content.js:3:4')).toBe(true);
    expect(web('TypeError: x is null', 'at f (https://www.googletagmanager.com/gtag/js:1:2)\n    at g (https://cdn.otro.com/a.js:3:4)')).toBe(true);
    expect(web('TypeError: x is null', 'at https://otro.com/a.js:1:2')).toBe(true);
  });

  it('sigue avisando de lo que sí es de Zarza', () => {
    const nuestra = 'TypeError: x is null\n    at f (https://zarzabiblia.com/_expo/static/js/web/entry-9de7.js:1:2)';
    expect(web('TypeError: x is null', nuestra)).toBe(false);
    expect(web('TypeError: x is null', `${nuestra}\n    at g (chrome-extension://abc/a.js:1:2)`)).toBe(false);
    expect(web('TypeError: x is null', 'f@https://biblia.migueblanco.com/_expo/static/js/web/index.js:1:2')).toBe(false);
    // Sin pila no se puede saber de dónde vino: se avisa.
    expect(web('TypeError: Load failed')).toBe(false);
    expect(esAjeno({ plataforma: 'android', mensaje: 'TypeError: x is null', pila: 'at f (address at index.android.bundle:1:2)' })).toBe(false);
    expect(web('TypeError: No se pudo leer el capítulo de Etiopía')).toBe(false);
  });
});
