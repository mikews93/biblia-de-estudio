import { describe, expect, it } from 'vitest';

import { claseDeFuente, destinoDeFuente, hrefDeCita, lecturaHref, limpiarTitulo } from './destinoFuente';

describe('destinoDeFuente', () => {
  it('un pasaje abre el versículo', () => {
    expect(destinoDeFuente({ label: 'Juan 3:16', ref: 'jhn.3.16' })).toMatchObject({ tipo: 'pasaje', ref: 'jhn.3.16', href: '/juan/3/16?llegada=1' });
  });

  it('un comentario abre esa obra en su sección, también en respuestas guardadas', () => {
    const d = destinoDeFuente({ label: 'Matthew Henry, Juan 3:14-18', ref: 'jhn.3.14', nota: 'Comentario de toda la Biblia · Matthew Henry · 1706' });
    expect(d).toEqual({ tipo: 'app', href: '/juan/3/14?comentario=mhc', accion: 'Leer el comentario' });
    expect(destinoDeFuente({ label: 'Padres, Romanos 5:1', ref: 'rom.5.1', nota: 'x' })).toMatchObject({ href: '/romanos/5/1?comentario=padres' });
    // La introducción del capítulo (desde 0) llega como versículo 1
    expect(destinoDeFuente({ label: 'Tyndale, Génesis 1', ref: 'gen.1.1', nota: 'x' })).toMatchObject({ href: '/genesis/1/1?comentario=tosn' });
  });

  it('las direcciones nuevas de la app se abren dentro', () => {
    expect(destinoDeFuente({ label: 'Diccionario bíblico Tyndale, «Getsemaní»', url: '/diccionario/635420' })).toMatchObject({ tipo: 'app', href: '/diccionario/635420' });
    expect(destinoDeFuente({ label: 'Hodge, Teología sistemática, I, The Trinity', url: lecturaHref('hodge', 120) })).toEqual({
      tipo: 'app',
      href: `/lectura/hodge/120?t=${encodeURIComponent('Hodge, Teología sistemática, I, The Trinity')}`,
      accion: 'Leer esta parte',
    });
    expect(destinoDeFuente({ label: 'Léxico UBS, ἀγάπη', url: '/concordancia/G0026' })).toMatchObject({ href: '/concordancia/G0026' });
  });

  it('zarzabiblia.com y la web vieja no salen al navegador', () => {
    expect(destinoDeFuente({ label: 'Ficha de Belén (STEPBible)', url: 'https://zarzabiblia.com/ficha/h1035g-belen' })).toMatchObject({ tipo: 'app', href: '/ficha/h1035g-belen' });
    expect(destinoDeFuente({ label: 'Spurgeon, «x» (sermón)', url: 'https://zarzabiblia.com/sermones/spurgeon-547' })).toMatchObject({ href: '/sermones/spurgeon-547' });
    expect(destinoDeFuente({ label: 'Línea de tiempo', url: 'https://biblia.migueblanco.com/historia' })).toMatchObject({ href: '/historia' });
  });

  it('nunca a GitHub ni a CrossWire en respuestas guardadas antes', () => {
    expect(destinoDeFuente({ label: 'Diccionario bíblico Tyndale, «Getsemaní»', url: 'https://github.com/BibleAquifer/AquiferOpenBibleDictionary' })).toMatchObject({
      tipo: 'app',
      href: `/diccionario?q=${encodeURIComponent('Getsemaní')}&abrir=1`,
    });
    expect(destinoDeFuente({ label: 'Léxico UBS, ἀγάπη', url: 'https://github.com/ubsicap/ubs-open-license' })).toMatchObject({ tipo: 'app', href: '/fuentes' });
    expect(destinoDeFuente({ label: 'Enciclopedia bíblica ISBE, «x»', url: 'https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=ISBE' })).toMatchObject({ tipo: 'app', href: '/fuentes' });
  });

  it('un video sí sale de la app', () => {
    expect(destinoDeFuente({ label: 'Video', url: 'https://www.youtube.com/watch?v=abc' })).toMatchObject({ tipo: 'web' });
  });

  it('sin cita ni dirección no lleva a ningún lado', () => {
    expect(destinoDeFuente({ label: 'Medidas y objetos de Juan 2 (la app)' })).toBeNull();
  });
});

describe('hrefDeCita', () => {
  it('acepta una cita o una dirección', () => {
    expect(hrefDeCita('jhn.3.16')).toBe('/juan/3/16?llegada=1');
    expect(hrefDeCita('/juan/3/16?comentario=mhc')).toBe('/juan/3/16?comentario=mhc');
  });
});

describe('limpiarTitulo', () => {
  it('quita el nombre de la obra', () => {
    expect(limpiarTitulo('Diccionario bíblico de Easton, «Getsemaní»', 'Diccionario bíblico de Easton')).toBe('Getsemaní');
    expect(limpiarTitulo('Hodge, Teología sistemática, I, The Trinity', 'Hodge, Teología sistemática')).toBe('I, The Trinity');
    expect(limpiarTitulo('', 'Hodge')).toBe('');
  });
});

describe('claseDeFuente', () => {
  it('nombra la clase de obra, no todo es «comentario»', () => {
    expect(claseDeFuente({ label: 'Juan 3:16', ref: 'jhn.3.16' })).toBeNull();
    expect(claseDeFuente({ label: 'JFB, Juan 3:16', ref: 'jhn.3.16', nota: 'x' })).toBe('comentario');
    expect(claseDeFuente({ label: 'Diccionario bíblico Tyndale, «Amor»', url: '/diccionario/1' })).toBe('diccionario');
    expect(claseDeFuente({ label: 'Enciclopedia bíblica ISBE, «Amor»', url: '/lectura/dic-isbe/LOVE' })).toBe('diccionario');
    expect(claseDeFuente({ label: 'Hodge', url: '/lectura/hodge/3' })).toBe('obra');
    expect(claseDeFuente({ label: 'Léxico UBS, ἀγάπη', url: '/concordancia/G0026' })).toBe('léxico');
    expect(claseDeFuente({ label: 'Spurgeon (sermón)', url: '/sermones/spurgeon-1' })).toBe('sermón');
  });
});
