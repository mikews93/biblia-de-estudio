import { describe, expect, it } from 'vitest';

import { LICENSED, titularCorto } from './licenciadas';

const credito = (id: string) => LICENSED.find((v) => v.id === id)!.credit;

describe('titularCorto: la píldora del final del capítulo', () => {
  it('nombra al titular de cada versión con licencia', () => {
    expect(titularCorto(credito('nbla'))).toBe('© The Lockman Foundation');
    expect(titularCorto(credito('lbla'))).toBe('© The Lockman Foundation');
    expect(titularCorto(credito('nvi'))).toBe('© Biblica, Inc.');
    expect(titularCorto(credito('ntv'))).toBe('© Tyndale House Foundation');
    expect(titularCorto(credito('niv'))).toBe('© Biblica, Inc.');
  });

  it('las libres muestran su titular o «Dominio público»', () => {
    expect(titularCorto('Reina-Valera 1909 · dominio público')).toBe('Dominio público');
    expect(titularCorto('La Biblia en Español Sencillo · AudioBiblia.org, Irma Flores · dominio público')).toBe('Dominio público');
    expect(titularCorto('Reina Valera Gómez · © 2004, 2010 Dr. Humberto Gómez Caballero · distribución libre (eBible.org)')).toBe(
      '© Dr. Humberto Gómez Caballero',
    );
    expect(titularCorto('Palabra de Dios para ti · © 2020 Asociación Bíblica Latinoamericana · CC BY 4.0')).toBe(
      '© Asociación Bíblica Latinoamericana',
    );
    expect(titularCorto('Santa Biblia libre para el mundo · dominio público')).toBe('Dominio público');
  });
});
