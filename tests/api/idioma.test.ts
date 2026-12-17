import { describe, expect, it } from 'vitest';

import { EN_OTRO_IDIOMA, conIdioma, idiomaDe, idiomaSystem } from '../../api/_idioma';

const pedido = (idioma?: string) => new Request('http://x/api/estudiar', { method: 'POST', headers: idioma ? { 'X-Idioma': idioma } : {} });

describe('idioma de la IA', () => {
  it('lee el idioma de la app de la cabecera; sin ella o con uno que no tiene, español', () => {
    expect(idiomaDe(pedido('en'))).toBe('en');
    expect(idiomaDe(pedido('PT'))).toBe('pt');
    expect(idiomaDe(pedido('fr'))).toBe('es');
    expect(idiomaDe(pedido())).toBe('es');
  });

  it('en español no cambia el system; en otro idioma lo pide y deja en español lo que la app lee', () => {
    expect(idiomaSystem('es')).toBe('');
    const en = idiomaSystem('en');
    expect(en).toContain(`${EN_OTRO_IDIOMA} inglés`);
    expect(en).toContain('⟪Juan 3:16⟫');
    expect(idiomaSystem('pt')).toContain('portugués');
  });

  it('lo que se guarda para todos se guarda aparte en cada idioma', () => {
    expect(conIdioma('v7:profundo:jhn:3::', 'es')).toBe('v7:profundo:jhn:3::');
    expect(conIdioma('v7:profundo:jhn:3::', 'en')).toBe('v7:profundo:jhn:3:::en');
  });
});
