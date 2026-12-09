// La revisión de traducciones devuelve solo los fragmentos que cambian (api/_correcciones.ts).
import { describe, expect, it } from 'vitest';
import { aplicarCorrecciones, leerCorrecciones } from '../../api/_correcciones';

const traduccion = 'El Señor es mi pastor ⟦1⟧. Nada me faltara.\n\nEn lugares de delicados pastos me hará yacer.';

describe('correcciones de la revisión', () => {
  it('SIN CAMBIOS no cambia nada', () => {
    expect(leerCorrecciones('SIN CAMBIOS')).toEqual([]);
  });

  it('lee y aplica varias correcciones', () => {
    const respuesta = '<<<\nNada me faltara.\n===\nNada me faltará.\n>>>\n<<<\nme hará yacer\n===\nme hará descansar\n>>>';
    const c = leerCorrecciones(respuesta)!;
    expect(c).toHaveLength(2);
    expect(aplicarCorrecciones(traduccion, c)).toEqual({
      texto: 'El Señor es mi pastor ⟦1⟧. Nada me faltará.\n\nEn lugares de delicados pastos me hará descansar.',
      aplicadas: 2,
    });
  });

  it('salta un fragmento que no está o que aparece más de una vez', () => {
    const c = [
      { antes: 'no existe', despues: 'x' },
      { antes: 'me ', despues: 'te ' },
    ];
    expect(aplicarCorrecciones(traduccion, c)).toEqual({ texto: traduccion, aplicadas: 0 });
  });

  it('una respuesta sin formato no se aplica', () => {
    expect(leerCorrecciones('Aquí está la traducción corregida completa...')).toBeNull();
  });
});
