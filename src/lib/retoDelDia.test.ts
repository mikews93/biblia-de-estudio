import { describe, expect, it } from 'vitest';

import { CRONOLOGICO } from './planCronologico';
import type { PreguntaRepaso } from './repaso';
import {
  DIAS_RETO_DIA,
  armarPreguntasDia,
  capitulosDelDia,
  codigoRetoDia,
  diaValido,
  fuentesDelDia,
  juegoDelDia,
  pasajeDelDia,
} from './retoDelDia';
import { CODIGO_RETO, retoSemana, sinRespuesta } from './retoTexto';

const q = (texto: string, extra: Partial<PreguntaRepaso> = {}): PreguntaRepaso => ({ texto, opciones: ['A', 'B', 'C'], correcta: 1, cita: null, ...extra });
const lista = (pre: string, n = 5) => Array.from({ length: n }, (_, i) => q(`${pre}${i + 1}`));
const nombre = (id: string) => ({ gen: 'Génesis', job: 'Job' })[id] ?? id;

describe('reto del día de La Biblia en un año', () => {
  it('los días cubren toda la Biblia, cada uno dentro de un libro', () => {
    const todos = Array.from({ length: DIAS_RETO_DIA }, (_, d) => capitulosDelDia(d)).flat();
    expect(todos).toEqual(CRONOLOGICO);
    for (let d = 0; d < DIAS_RETO_DIA; d++) expect(new Set(capitulosDelDia(d).map(([b]) => b)).size).toBe(1);
    expect(diaValido(0) && diaValido(DIAS_RETO_DIA - 1)).toBe(true);
    expect(diaValido(DIAS_RETO_DIA) || diaValido(-1) || diaValido(1.5)).toBe(false);
  });

  it('pide a la IA tres cosas como mucho: el repaso del primer y del último capítulo y un juego del medio', () => {
    expect(capitulosDelDia(0)).toEqual([['gen', 1], ['gen', 2], ['gen', 3], ['gen', 4], ['gen', 5]]);
    expect(fuentesDelDia(0)).toEqual([
      { libro: 'gen', capitulo: 1, herramienta: 'repaso' },
      { libro: 'gen', capitulo: 5, herramienta: 'repaso' },
      { libro: 'gen', capitulo: 3, herramienta: 'ruleta' },
    ]);
    const uno = CRONOLOGICO.length && Array.from({ length: DIAS_RETO_DIA }, (_, d) => d).find((d) => capitulosDelDia(d).length === 1)!;
    expect(fuentesDelDia(uno)).toHaveLength(2);
    // Los juegos se turnan.
    expect([0, 1, 2, 3].map(juegoDelDia)).toEqual(['ruleta', 'quien', 'mentira', 'ruleta']);
  });

  it('códigos fijos que no chocan con los de la semana ni entre sí', () => {
    const codigos = new Set<string>();
    for (const anio of [2027, 2028])
      for (let d = 0; d < DIAS_RETO_DIA; d++) {
        const c = codigoRetoDia(anio, d);
        expect(c).toMatch(CODIGO_RETO);
        expect(c.startsWith('Z')).toBe(true);
        codigos.add(c);
      }
    expect(codigos.size).toBe(DIAS_RETO_DIA * 2);
    expect(codigos.has(retoSemana('2027-01-04').codigo)).toBe(false);
    expect(codigoRetoDia(2027, 12)).toBe(codigoRetoDia(2027, 12));
  });

  it('cinco del repaso repartidas en orden y la del juego en medio, marcada', () => {
    const qs = armarPreguntasDia(1, [lista('a'), lista('b')], [q('«Hagamos al hombre»'), q('otra')], nombre);
    expect(qs.map((x) => x.texto)).toEqual(['a1', 'a2', 'a3', '«Hagamos al hombre»', 'b1', 'b2']);
    expect(qs[3].juego).toBe('quien');
    expect(sinRespuesta(qs)[3]).toEqual({ texto: '«Hagamos al hombre»', opciones: ['A', 'B', 'C'], cita: null, juego: 'quien' });
    expect(sinRespuesta(qs)[0]).not.toHaveProperty('juego');
  });

  it('«Dos verdades y una mentira» dice de qué capítulo es; si una lista es corta, la otra completa', () => {
    const qs = armarPreguntasDia(2, [lista('a', 2), lista('b')], [q('Sobre los versículos 1 al 4')], nombre);
    expect(qs).toHaveLength(6);
    expect(qs.map((x) => x.texto).slice(0, 2)).toEqual(['a1', 'a2']);
    const especial = qs.find((x) => x.juego)!;
    expect(especial.juego).toBe('mentira');
    expect(especial.texto).toMatch(/^(Génesis|Job) \d+ · Sobre los versículos 1 al 4$/);
    // Sin juego (la IA no pudo), solo el repaso.
    expect(armarPreguntasDia(0, [lista('a')], null, nombre).every((x) => !x.juego)).toBe(true);
  });

  it('la ruleta: solo preguntas con casilla, que viaja al teléfono; cambia de casilla de un día a otro', () => {
    const ruleta = [q('sin casilla'), q('texto 1', { categoria: 'texto', nivel: 1 }), q('vida 3', { categoria: 'vida', nivel: 3 })];
    const hoy = armarPreguntasDia(0, [lista('a')], ruleta, nombre).find((x) => x.juego)!;
    expect(hoy).toMatchObject({ texto: 'texto 1', juego: 'ruleta' });
    expect(sinRespuesta([hoy])[0]).toMatchObject({ juego: 'ruleta', categoria: 'texto', nivel: 1 });
    expect(armarPreguntasDia(3, [lista('a')], ruleta, nombre).find((x) => x.juego)!.texto).toBe('vida 3');
    expect(armarPreguntasDia(0, [lista('a')], [q('sin casilla')], nombre).some((x) => x.juego)).toBe(false);
  });

  it('el pasaje del día', () => {
    expect(pasajeDelDia(0, nombre)).toBe('Génesis 1–5');
  });
});
