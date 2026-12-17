import { describe, expect, it } from 'vitest';

import { coincide, defDePlanUsuario, faltasParaPublicar, lecturasPorDia, limpiarBorrador, parseLecturas } from './planUsuario';

const books = [
  { id: 'jhn', name: 'Juan', abbr: 'Jn', chapters: 21 },
  { id: 'psa', name: 'Salmos', abbr: 'Sal', chapters: 150 },
  { id: 'rut', name: 'Rut', abbr: 'Rt', chapters: 4 },
  { id: '1co', name: '1 Corintios', abbr: '1 Co', chapters: 16 },
  { id: 'gen', name: 'Génesis', abbr: 'Gn', chapters: 50 },
];
const caps = Object.fromEntries(books.map((b) => [b.id, b.chapters]));

describe('añadir lecturas escribiendo', () => {
  it('un capítulo, con o sin tildes y abreviado', () => {
    expect(parseLecturas('Juan 3', books)).toEqual([['jhn', 3]]);
    expect(parseLecturas('jn 3:16', books)).toEqual([['jhn', 3]]);
    expect(parseLecturas('genesis 1', books)).toEqual([['gen', 1]]);
    expect(parseLecturas('Salmo 23', books)).toEqual([['psa', 23]]);
    expect(parseLecturas('1 co 13', books)).toEqual([['1co', 13]]);
  });
  it('varios capítulos seguidos y un libro corto entero', () => {
    expect(parseLecturas('Juan 14-16', books)).toEqual([['jhn', 14], ['jhn', 15], ['jhn', 16]]);
    expect(parseLecturas('Rut', books)).toHaveLength(4);
  });
  it('lo que no existe no se añade', () => {
    expect(parseLecturas('Juan 30', books)).toBeNull();
    expect(parseLecturas('Génesis', books)).toBeNull();
    expect(parseLecturas('Juan 1-12', books)).toBeNull();
    expect(parseLecturas('Hola', books)).toBeNull();
  });
});

describe('borrador de un plan', () => {
  it('limpia lo que llega y dice qué falta', () => {
    const { plan, faltas } = limpiarBorrador(
      { titulo: '  Paz  ', descripcion: 'x', categorias: ['ansiedad', 'otra', 'ansiedad'], dias: [{ lecturas: [['jhn', 99], ['jhn', 14]] }, {}] },
      caps,
    );
    expect(plan.categorias).toEqual(['ansiedad']);
    expect(plan.dias[0].lecturas).toEqual([['jhn', 14]]);
    expect(faltas).toContain('Cuenta en una o dos frases de qué trata.');
    expect(faltas).toContain('El día 2 no tiene lectura.');
  });
  it('para publicar pide temas y una reflexión o pregunta por día', () => {
    const { plan } = limpiarBorrador(
      { titulo: 'Paz en medio', descripcion: 'Siete días de paz.', dias: [{ lecturas: [['jhn', 14]], pregunta: '¿Qué te quita la paz?' }, { lecturas: [['psa', 23]] }] },
      caps,
    );
    expect(faltasParaPublicar(plan)).toEqual(['Elige al menos un tema para que lo encuentren.', 'El día 2 necesita una reflexión o una pregunta.']);
  });
  it('se lee como un plan de la app, con varios capítulos por día', () => {
    const def = defDePlanUsuario({
      codigo: 'ABC2345',
      titulo: 'T',
      descripcion: 'D',
      autor: { nombre: 'Ana', iglesia: null, foto: null },
      dias: [
        { titulo: 'Uno', lecturas: [['jhn', 14], ['jhn', 15]], nota: 'n', pregunta: 'p' },
        { titulo: 'Dos', lecturas: [['psa', 23]], nota: '', pregunta: '' },
      ],
    });
    expect(def.id).toBe('c-ABC2345');
    expect(def.spec).toEqual([['jhn', 14], ['jhn', 15], ['psa', 23]]);
    expect(def.porDia).toEqual([2, 1]);
  });
});

it('buscar sin tildes en todos los campos', () => {
  expect(coincide('oracion jesus', ['Aprender a orar', 'La oración de Jesús'])).toBe(true);
  expect(coincide('duelo', ['Paz'])).toBe(false);
});

it('reparte los capítulos por día', () => {
  expect(lecturasPorDia([0, 1, 2, 3], [2, 1, 1])).toEqual([[0, 1], [2], [3]]);
});
