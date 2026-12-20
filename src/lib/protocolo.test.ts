import { describe, expect, it } from 'vitest';

import { PASOS_DESDE, PROTOCOLO, pasoPara, protocoloDe, type TipoPaso } from './protocolo';

const cabeceras = (h: Record<string, string>) => new Headers(h);

describe('protocolo de la app', () => {
  it('una app que no dice su protocolo es de antes: 1', () => {
    expect(protocoloDe(cabeceras({}))).toBe(1);
    expect(protocoloDe(cabeceras({ 'X-Zarza-Protocolo': 'x' }))).toBe(1);
    expect(protocoloDe(cabeceras({ 'X-Zarza-Protocolo': '2' }))).toBe(2);
  });

  it('a una app vieja nunca le llega un paso que no conoce (el fallo del Taller del 2026-12-20)', () => {
    for (const tipo of Object.keys(PASOS_DESDE) as TipoPaso[]) {
      const viejo = pasoPara({ tipo, texto: 't' }, 1);
      expect(PASOS_DESDE[viejo.tipo].desde).toBe(1);
      expect(viejo.texto).toBe('t');
    }
    expect(pasoPara({ tipo: 'biblioteca', texto: 'gracia' }, 1)).toEqual({ tipo: 'teologia', texto: 'gracia' });
  });

  it('la app de ahora recibe todos los pasos tal cual', () => {
    for (const tipo of Object.keys(PASOS_DESDE) as TipoPaso[]) {
      expect(PASOS_DESDE[tipo].desde).toBeLessThanOrEqual(PROTOCOLO);
      expect(pasoPara({ tipo, texto: '' }, PROTOCOLO).tipo).toBe(tipo);
    }
  });
});
