import { describe, expect, it } from 'vitest';

import { haceCuanto, lineaVida, preguntaDelVideo } from './vidaComunidad';

const ahora = Date.parse('2026-12-15T12:00:00Z');
const hace = (min: number) => new Date(ahora - min * 60_000).toISOString();

describe('lineaVida', () => {
  it('nombra a los amigos sin números', () => {
    expect(lineaVida([{ nombre: 'Ana', reaccion: 'amen' }], null, ahora)).toBe('Ana dijo Amén');
    expect(lineaVida([{ nombre: 'Ana', reaccion: 'ore' }, { nombre: 'Tomás', reaccion: 'ore' }], null, ahora)).toBe('Ana y Tomás oraron por esto');
    expect(lineaVida([{ nombre: 'Ana', reaccion: 'amen' }, { nombre: 'Tomás', reaccion: 'ore' }], null, ahora)).toBe('Ana y Tomás reaccionaron');
    expect(lineaVida([{ nombre: 'Ana', reaccion: 'amen' }], { ultima: hace(3), varias: true, reaccion: 'amen' }, ahora)).toBe(
      'Ana dijo Amén y otras personas también',
    );
  });
  it('de los demás solo dice «alguien» o «varias personas» y hace cuánto', () => {
    expect(lineaVida([], { ultima: hace(5), varias: false, reaccion: 'ore' }, ahora)).toBe('Alguien oró por esto hace 5 min');
    expect(lineaVida([], { ultima: hace(180), varias: true, reaccion: 'amen' }, ahora)).toBe('Varias personas dijeron Amén · la última hace 3 h');
    expect(lineaVida([], { ultima: hace(60 * 24 * 5), varias: false, reaccion: 'amen' }, ahora)).toBe('Alguien dijo Amén');
    expect(lineaVida(null, null, ahora)).toBeNull();
  });
  it('haceCuanto', () => {
    expect(haceCuanto(hace(1), ahora)).toBe('ahora mismo');
    expect(haceCuanto(hace(60 * 30), ahora)).toBe('ayer');
  });
});

describe('preguntaDelVideo', () => {
  it('usa la pregunta del texto si la trae', () => {
    expect(preguntaDelVideo('Dios no se cansa. ¿Y tú, a quién perdonas hoy? Comenta.', 'a')).toBe('¿Y tú, a quién perdonas hoy?');
  });
  it('si no, una fija por video', () => {
    const p = preguntaDelVideo('Sin pregunta.', 'abc');
    expect(p.startsWith('¿')).toBe(true);
    expect(preguntaDelVideo(null, 'abc')).toBe(p);
  });
});
