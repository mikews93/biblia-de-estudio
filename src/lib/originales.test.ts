import { describe, expect, it } from 'vitest';

import type { Word } from './data';
import { buscarEnVersos, canon, candidatas, lugarDeRef, sinCitaRepetida, trozosOriginales, versosDe } from './originales';
import { conCitas } from './tallerTema';

const w = (greek: string, translit: string, lemma: string, strong: string): Word => [greek, translit, '', '', lemma, '', strong, ''];

describe('palabras del original en un texto', () => {
  it('une las transliteraciones escritas de distintas maneras', () => {
    expect(canon('jésed')).toBe(canon('chesed'));
    expect(canon('járis')).toBe(canon('charis'));
    expect(canon('rúaj')).toBe(canon('ruach'));
    expect(canon('agápe')).toBe(canon('agapē'));
    expect(canon('shalóm')).toBe(canon('shalom'));
    expect(canon('dianoigon')).toBe(canon('dianoigōn'));
    expect(canon('hamartía')).toBe(canon('amartia'));
  });

  it('encuentra las cursivas y el griego escrito, y deja el texto sin asteriscos', () => {
    const t = 'El griego dice «abriendo completamente» (*dianoigon*). Y λόγος, *una frase en cursiva larga*.';
    const c = candidatas(t);
    expect(c.map((x) => [x.texto, x.escritura, !!x.clave])).toEqual([
      ['dianoigon', 'latina', true],
      ['λόγος', 'griega', true],
      ['una frase en cursiva larga', 'latina', false],
    ]);
    expect(trozosOriginales(t).map((x) => x.texto).join('')).toBe(t.replace(/\*/g, ''));
  });

  it('busca la palabra en los versículos citados, también con prefijo hebreo o una letra distinta', () => {
    const cap = { '2': [w('διελέξατο', 'dielexato', 'διαλέγομαι', 'G1256')], '3': [w('διανοίγων', 'dianoigōn', 'διανοίγω', 'G1272')] };
    const versos = versosDe({ book: 'act', chapter: 17 }, cap);
    expect(buscarEnVersos(candidatas('*dianoigon*')[0], versos)?.word[6]).toBe('G1272');
    expect(buscarEnVersos(candidatas('*dianoigo*')[0], versos)?.word[6]).toBe('G1272');
    expect(buscarEnVersos(candidatas('διανοίγων')[0], versos)?.verse).toBe(3);
    expect(buscarEnVersos(candidatas('*abriendo*')[0], versos)).toBeNull();
    const gen = versosDe({ book: 'gen', chapter: 1, from: 2, to: 2 }, { '1': [w('אֱלֹהִים', "'elohim", '', 'H0430G')], '2': [w('וְר֣וּחַ', 'veruach', 'רוּחַ', 'H7307G')] });
    expect(buscarEnVersos(candidatas('*rúaj*')[0], gen)?.word[6]).toBe('H7307G');
    expect(buscarEnVersos(candidatas('*elohim*')[0], gen)).toBeNull();
  });

  it('lee las refs de las fuentes', () => {
    expect(lugarDeRef('act.17.3')).toEqual({ book: 'act', chapter: 17, from: 3, to: 3 });
    expect(lugarDeRef('jhn.3.16-jhn.3.18')).toEqual({ book: 'jhn', chapter: 3, from: 16, to: 18 });
  });
});

describe('citas repetidas del borrador', () => {
  it('quita la cita que ya estaba escrita al lado', () => {
    expect(sinCitaRepetida('¿No ardía nuestro corazón? (Lucas 24:32) Lucas 24:32. Un comentario')).toBe('¿No ardía nuestro corazón? Lucas 24:32. Un comentario');
    expect(sinCitaRepetida('Como dice Lucas 24:32 (Lucas 24:32), el corazón')).toBe('Como dice Lucas 24:32, el corazón');
    expect(sinCitaRepetida('Cristo. (Hechos 17:2; Hechos 17:3) El griego')).toBe('Cristo. (Hechos 17:2; Hechos 17:3) El griego');
  });

  it('al pasar las fuentes a texto no repite la que ya está escrita', () => {
    const fuentes = [{ n: 4, label: 'Lucas 24:32' }];
    expect(conCitas('¿No ardía?» ⟦4⟧ Lucas 24:32.', fuentes)).toBe('¿No ardía?» Lucas 24:32.');
    expect(conCitas('Como en Lucas 24:32 ⟦4⟧, así', fuentes)).toBe('Como en Lucas 24:32, así');
    expect(conCitas('Ardía el corazón ⟦4⟧.', fuentes)).toBe('Ardía el corazón (Lucas 24:32).');
  });
});
