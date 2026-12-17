import { describe, expect, it } from 'vitest';

import { idiomaDelDispositivo, resolverIdioma, traducir } from './i18n';
import en from '../i18n/en';
import pt from '../i18n/pt';

describe('idioma de la app', () => {
  it('toma el primer idioma del dispositivo que la app tiene', () => {
    expect(idiomaDelDispositivo(['en-US', 'es'])).toBe('en');
    expect(idiomaDelDispositivo(['pt-BR'])).toBe('pt');
    expect(idiomaDelDispositivo(['fr-FR', 'pt_PT'])).toBe('pt');
    expect(idiomaDelDispositivo(['es-CO'])).toBe('es');
  });

  it('sin un idioma que la app tenga, español', () => {
    expect(idiomaDelDispositivo(['fr-FR', 'de'])).toBe('es');
    expect(idiomaDelDispositivo([])).toBe('es');
  });

  it('lo elegido en los ajustes gana al del dispositivo', () => {
    expect(resolverIdioma('pt', ['en-US'])).toBe('pt');
    expect(resolverIdioma('auto', ['en-US'])).toBe('en');
    expect(resolverIdioma(undefined, ['es'])).toBe('es');
  });

  it('traduce y cambia los valores; lo que falta sale en español', () => {
    expect(traducir('es', 'Tema')).toBe('Tema');
    expect(traducir('en', 'Tema')).toBe(en['Tema'] ?? 'Tema');
    expect(traducir('en', 'Un texto que no existe en el diccionario')).toBe('Un texto que no existe en el diccionario');
    expect(traducir('es', 'Hola, {nombre}', { nombre: 'Ana' })).toBe('Hola, Ana');
  });

  it('cada traducción conserva los mismos {valores} que el texto en español', () => {
    for (const dic of [en, pt]) {
      for (const [es, tr] of Object.entries(dic)) {
        const llaves = (x: string) => [...x.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
        expect(llaves(tr), es).toEqual(llaves(es));
        expect(tr.trim(), es).not.toBe('');
      }
    }
  });
});
