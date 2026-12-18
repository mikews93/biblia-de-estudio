import { describe, expect, it } from 'vitest';

import { secciones, sinUso } from './funcionesUso';
import { claveToqueValida } from './toquesClaves';
import { claveDeUsoValida } from './usoClaves';

describe('claves de toques', () => {
  it('acepta solo zonas y botones de la lista', () => {
    expect(claveToqueValida('toque:versiculo:referencias')).toBe(true);
    expect(claveDeUsoValida('toque:hoy:devocional')).toBe(true);
    expect(claveDeUsoValida('funcion:devocional-terminar')).toBe(true);
    expect(claveDeUsoValida('funcion:devocional-medita')).toBe(true);
    expect(claveDeUsoValida('funcion:devocional-ia-fallo')).toBe(true);
    expect(claveDeUsoValida('toque:versiculo:inventado')).toBe(false);
    expect(claveDeUsoValida('toque:otra:estudiar')).toBe(false);
    expect(claveDeUsoValida('toque:hoy:devocional:extra')).toBe(false);
  });
});

describe('secciones de uso', () => {
  const data = {
    dias: 30,
    desde: '2026-12-11',
    filas: [
      { clave: 'funcion:libros', n: 55, antes: 0 },
      { clave: 'funcion:planes', n: 26, antes: 10 },
      { clave: 'toque:versiculo:copiar', n: 4, antes: 0 },
      { clave: 'pantalla:hoy', n: 138, antes: 0 },
    ],
  };
  it('lista todo, aunque nadie lo haya usado, de más a menos', () => {
    const secs = secciones(data);
    const funciones = secs.find((s) => s.id === 'funciones')!;
    expect(funciones.filas[0]).toMatchObject({ clave: 'funcion:libros', n: 55 });
    expect(funciones.filas.some((f) => f.clave === 'funcion:herejias' && f.n === 0)).toBe(true);
    expect(secs.find((s) => s.id === 'toque-versiculo')!.filas[0].label).toBe('Copiar');
    expect(secs.find((s) => s.id === 'pantallas')!.filas.some((f) => f.clave === 'pantalla:cuidar')).toBe(false);
  });
  it('solo marca «sin uso» en secciones que ya cuentan', () => {
    const nadie = sinUso(secciones(data)).flatMap((g) => g.filas);
    expect(nadie.some((f) => f.clave === 'toque:versiculo:orar')).toBe(true);
    expect(nadie.some((f) => f.clave.startsWith('toque:hoy:'))).toBe(false);
    expect(nadie.some((f) => f.clave.startsWith('pantalla:'))).toBe(false);
    expect(nadie.some((f) => f.clave === 'funcion:libros')).toBe(false);
  });
});
