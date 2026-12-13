// La búsqueda por significado en la biblioteca (api/_biblioteca.ts) y sus trozos (pipeline/biblioteca/trozos.mjs), con
// un índice diminuto en una carpeta temporal: sermones, una entrada de la ISBE, una sección de comentario y vectores hechos
// a mano (sin el modelo), guardados en 4 bits como en la versión publicada.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';

import { agrupar, parrafosComentario as parrafosTuberia, partesLD } from '../../pipeline/biblioteca/trozos.mjs';
import { cuantizar4 } from '../../pipeline/biblioteca/unir.mjs';
import { cuantizar, rango } from '../../pipeline/biblioteca/vectores.mjs';
import { pedidoValido } from '../../api/_bibliotecaCliente';

const dir = mkdtempSync(path.join(tmpdir(), 'biblioteca-'));
const data = path.join(dir, 'data');
const sermones = path.join(dir, 'sermones');
const comentarios = path.join(dir, 'comentarios');

const palabras = (n: number, w = 'word') => Array.from({ length: n }, () => w).join(' ');

beforeAll(() => {
  mkdirSync(path.join(data, 'biblioteca'), { recursive: true });
  mkdirSync(path.join(data, 'isbe'), { recursive: true });
  mkdirSync(path.join(sermones, 't'), { recursive: true });
  mkdirSync(path.join(comentarios, 'mhc', 'gen'), { recursive: true });
  writeFileSync(path.join(data, 'books.json'), JSON.stringify([{ id: 'gen', name: 'Génesis', chapters: 50 }, { id: 'jhn', name: 'Juan', chapters: 21 }]));
  writeFileSync(
    path.join(comentarios, 'mhc', 'gen', '5.json.gz'),
    gzipSync(JSON.stringify([{ desde: 21, hasta: 24, titulo: '', partes: ['Enoch walked with God ⟦gen.5.24⟧.\n\nHe was not.'] }])),
  );
  // Dos sermones sobre Génesis 5 y uno sobre Juan 3; una entrada de la ISBE.
  const indice = [
    { id: 'spurgeon-1', autor: 'spurgeon', n: 1, titulo: 'Enoch', es: 'Enoc', fecha: '1870-01-01', lugar: '', libro: 'gen', cap: 5, v: 21, cap2: 5, v2: 24, palabras: 100 },
    { id: 'maclaren-2', autor: 'maclaren', n: 2, titulo: 'Long Lives', es: 'Vidas largas', fecha: '1890', lugar: '', libro: 'gen', cap: 5, v: 1, cap2: 5, v2: 32, palabras: 100 },
    { id: 'wesley-3', autor: 'wesley', n: 3, titulo: 'New Birth', es: 'El nuevo nacimiento', fecha: '1760', lugar: '', libro: 'jhn', cap: 3, v: 3, cap2: 3, v2: 7, palabras: 100 },
  ];
  writeFileSync(path.join(sermones, 'indice.json'), JSON.stringify(indice));
  for (const s of indice)
    writeFileSync(
      path.join(sermones, 't', `${s.id}.json.gz`),
      gzipSync(JSON.stringify({ cabecera: [s.titulo], bloques: [['h', 'I.'], ['p', `${s.id} uno`], ['p', `${s.id} dos`], ['p', `${s.id} tres`]] })),
    );
  writeFileSync(path.join(data, 'isbe', 'indice.json'), JSON.stringify([['Antediluvians', 0]]));
  writeFileSync(path.join(data, 'isbe', '0.json'), JSON.stringify({ Antediluvians: 'The ages before the flood.\n\nThey lived long.' }));
  // Trozos: spurgeon (párrafos 0-1 y 1-3), maclaren (0-3), wesley (0-3), isbe (0-2), comentario (0-2). Vectores en 4
  // dimensiones; con la consulta [1, 0, 0, 0] el orden es spurgeon 0, isbe, spurgeon 1, comentario, maclaren, wesley.
  const docs = [['sermon', 'spurgeon-1'], ['sermon', 'maclaren-2'], ['sermon', 'wesley-3'], ['isbe', 'Antediluvians'], ['comentario', 'mhc/gen/5/0']];
  const trozos = [[0, 0, 1], [0, 1, 3], [1, 0, 3], [2, 0, 3], [3, 0, 2], [4, 0, 2]];
  const vs = [[1, 0, 0, 0], [0.7, 0.7, 0, 0], [0.3, 0.95, 0, 0], [0, 0, 1, 0], [0.9, 0.44, 0, 0], [0.5, 0, 0, 0.87]];
  const values = new Int8Array(vs.length * 4);
  const scales = new Float32Array(vs.length);
  vs.forEach((v, i) => {
    const n = Math.hypot(...v);
    cuantizar(new Float32Array(v.map((x) => x / n)), values, scales, i);
  });
  const { codigos, media, paso } = cuantizar4(values, scales, 4);
  const meta = { model: 'm', dtype: 'q8', query: 'query: ', dim: 4, bits: 4, palabras: 220, docs, trozos };
  writeFileSync(path.join(data, 'biblioteca', 'meta.json'), JSON.stringify(meta));
  writeFileSync(path.join(data, 'biblioteca', 'vectores.u4'), Buffer.from(codigos.buffer));
  writeFileSync(path.join(data, 'biblioteca', 'cuant.f32'), Buffer.from(Float32Array.from([...media, ...paso]).buffer));
  process.env.DATA_DIR = data;
  process.env.SERMONES_DIR = sermones;
  process.env.COMENTARIOS_DIR = comentarios;
});

const req = new Request('http://localhost/api/buscar');
const q = new Float32Array([1, 0, 0, 0]);

describe('buscarBiblioteca', () => {
  it('trae los trozos más parecidos con su cita, uno por documento si no se pide más', async () => {
    const { buscarBiblioteca } = await import('../../api/_biblioteca');
    const r = (await buscarBiblioteca(req, { consulta: 'x', limite: 3 }, q))!;
    expect(r.map((h) => h.clave)).toEqual(['spurgeon-1', 'Antediluvians', 'mhc/gen/5/0']);
    expect(r[0]).toMatchObject({ fuente: 'sermon', url: '/sermones/spurgeon-1', parrafos: ['spurgeon-1 uno'], parte: [0, 1, 3] });
    expect(r[0].etiqueta).toMatch(/«Enoc» \(sermón\)$/);
    expect(r[1]).toMatchObject({ fuente: 'isbe', url: '/lectura/dic-isbe/Antediluvians', parrafos: ['The ages before the flood.', 'They lived long.'] });
    expect(r[0].parecido).toBeGreaterThan(r[2].parecido);
    // El parecido sigue siendo el coseno, aunque los vectores vayan en 4 bits.
    expect(Math.abs(r[0].parecido - 1)).toBeLessThan(0.1);
  });

  it('lee las secciones de los comentarios con su pasaje y las referencias con nombre', async () => {
    const { buscarBiblioteca } = await import('../../api/_biblioteca');
    const [c] = (await buscarBiblioteca(req, { consulta: 'x', fuentes: ['comentario'] }, q))!;
    expect(c).toMatchObject({
      fuente: 'comentario',
      etiqueta: 'Matthew Henry, Génesis 5:21-24',
      url: '/genesis/5/21',
      parrafos: ['Enoch walked with God Génesis 5:24.', 'He was not.'],
      parte: [0, 2, 2],
    });
  });

  it('con porDoc trae más de un trozo del mismo sermón, y filtra por fuente', async () => {
    const { buscarBiblioteca } = await import('../../api/_biblioteca');
    const r = (await buscarBiblioteca(req, { consulta: 'x', fuentes: ['sermon'], limite: 3, porDoc: 2 }, q))!;
    expect(r.map((h) => `${h.clave}:${h.parte[0]}`)).toEqual(['spurgeon-1:0', 'spurgeon-1:1', 'maclaren-2:0']);
  });

  it('con pasaje solo mira los sermones predicados sobre él y los comentarios de su capítulo', async () => {
    const { buscarBiblioteca } = await import('../../api/_biblioteca');
    const gen5 = (await buscarBiblioteca(req, { consulta: 'x', pasaje: { libro: 'gen', cap: 5, v: 3 }, limite: 5 }, q))!;
    expect(gen5.map((h) => h.clave)).toEqual(['mhc/gen/5/0', 'maclaren-2']);
    const soloSermones = (await buscarBiblioteca(req, { consulta: 'x', fuentes: ['sermon'], pasaje: { libro: 'gen', cap: 5, v: 3 } }, q))!;
    expect(soloSermones.map((h) => h.clave)).toEqual(['maclaren-2']);
    const jhn = (await buscarBiblioteca(req, { consulta: 'x', pasaje: { libro: 'jhn', cap: 3 } }, q))!;
    expect(jhn.map((h) => h.clave)).toEqual(['wesley-3']);
  });
});

describe('pedidoValido', () => {
  it('limpia lo que llega por la web', () => {
    expect(pedidoValido({ consulta: 'ab' })).toBeNull();
    expect(pedidoValido(null)).toBeNull();
    expect(pedidoValido({ consulta: ' long lives ', fuentes: ['sermon', 'otra'], pasaje: { libro: 'gen', cap: 5, v: 'x' }, limite: 4 })).toEqual({
      consulta: 'long lives',
      fuentes: ['sermon'],
      pasaje: { libro: 'gen', cap: 5, v: undefined },
      limite: 4,
      porDoc: undefined,
    });
    expect(pedidoValido({ consulta: 'abc', pasaje: { libro: '../x', cap: 1 } })?.pasaje).toBeUndefined();
  });
});

describe('trozos de la tubería', () => {
  it('junta párrafos hasta unas 220 palabras sin partirlos y pega los cortos', () => {
    expect(agrupar([palabras(100), palabras(100), palabras(100)])).toEqual([[0, 2], [2, 3]]);
    // Un título corto no queda solo: se une al siguiente.
    expect(agrupar(['Genesis 5.', palabras(300), palabras(50)])).toEqual([[0, 2], [2, 3]]);
    // Un final muy corto se suma al anterior.
    expect(agrupar([palabras(200), palabras(10)])).toEqual([[0, 2]]);
    expect(partesLD('a\n\n\nb\n\n ')).toEqual(['a', 'b']);
    expect(parrafosTuberia({ partes: ['a\n\nb', ' c '] })).toEqual(['a', 'b', 'c']);
  });

  it('reparte los trozos entre las máquinas sin huecos', () => {
    const partes = [0, 1, 2].map((p) => rango(10, p, 3));
    expect(partes).toEqual([[0, 3], [3, 6], [6, 10]]);
  });
});
