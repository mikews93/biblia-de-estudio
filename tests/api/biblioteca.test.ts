// La búsqueda por significado en la biblioteca (api/_biblioteca.ts) y sus trozos (pipeline/biblioteca/trozos.mjs), con
// un índice diminuto en una carpeta temporal: sermones, una entrada de la ISBE y vectores hechos a mano (sin el modelo).
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';

import { agrupar, partesLD } from '../../pipeline/biblioteca/trozos.mjs';
import { cuantizar, rango } from '../../pipeline/biblioteca/vectores.mjs';
import { pedidoValido } from '../../api/_bibliotecaCliente';

const dir = mkdtempSync(path.join(tmpdir(), 'biblioteca-'));
const data = path.join(dir, 'data');
const sermones = path.join(dir, 'sermones');

const palabras = (n: number, w = 'word') => Array.from({ length: n }, () => w).join(' ');

beforeAll(() => {
  mkdirSync(path.join(data, 'biblioteca'), { recursive: true });
  mkdirSync(path.join(data, 'isbe'), { recursive: true });
  mkdirSync(path.join(sermones, 't'), { recursive: true });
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
  // Trozos: spurgeon (párrafos 0-1 y 2-3), maclaren (0-3), wesley (0-3), isbe (0-2). Vectores en 3 dimensiones.
  const docs = [['sermon', 'spurgeon-1'], ['sermon', 'maclaren-2'], ['sermon', 'wesley-3'], ['isbe', 'Antediluvians']];
  const trozos = [[0, 0, 1], [0, 1, 3], [1, 0, 3], [2, 0, 3], [3, 0, 2]];
  const vs = [[1, 0, 0], [0.9, 0.1, 0], [0.8, 0.6, 0], [0, 0, 1], [0.95, 0.3, 0]];
  const values = new Int8Array(vs.length * 3);
  const scales = new Float32Array(vs.length);
  vs.forEach((v, i) => {
    const n = Math.hypot(...v);
    cuantizar(new Float32Array(v.map((x) => x / n)), values, scales, i);
  });
  const meta = { model: 'm', dtype: 'q8', query: 'query: ', dim: 3, palabras: 220, docs, trozos };
  writeFileSync(path.join(data, 'biblioteca', 'meta.json'), JSON.stringify(meta));
  writeFileSync(path.join(data, 'biblioteca', 'vectores.i8'), Buffer.from(values.buffer));
  writeFileSync(path.join(data, 'biblioteca', 'escalas.f32'), Buffer.from(scales.buffer));
  process.env.DATA_DIR = data;
  process.env.SERMONES_DIR = sermones;
});

const req = new Request('http://localhost/api/buscar');
const q = new Float32Array([1, 0, 0]);

describe('buscarBiblioteca', () => {
  it('trae los trozos más parecidos con su cita, uno por documento si no se pide más', async () => {
    const { buscarBiblioteca } = await import('../../api/_biblioteca');
    const r = (await buscarBiblioteca(req, { consulta: 'x', limite: 3 }, q))!;
    expect(r.map((h) => h.clave)).toEqual(['spurgeon-1', 'Antediluvians', 'maclaren-2']);
    expect(r[0]).toMatchObject({ fuente: 'sermon', url: '/sermones/spurgeon-1', parrafos: ['spurgeon-1 uno'], parte: [0, 1, 3] });
    expect(r[0].etiqueta).toMatch(/«Enoc» \(sermón\)$/);
    expect(r[1]).toMatchObject({ fuente: 'isbe', url: '/lectura/dic-isbe/Antediluvians', parrafos: ['The ages before the flood.', 'They lived long.'] });
    expect(r[0].parecido).toBeGreaterThan(r[2].parecido);
  });

  it('con porDoc trae más de un trozo del mismo sermón, y filtra por fuente', async () => {
    const { buscarBiblioteca } = await import('../../api/_biblioteca');
    const r = (await buscarBiblioteca(req, { consulta: 'x', fuentes: ['sermon'], limite: 3, porDoc: 2 }, q))!;
    expect(r.map((h) => `${h.clave}:${h.parte[0]}`)).toEqual(['spurgeon-1:0', 'spurgeon-1:1', 'maclaren-2:0']);
  });

  it('con pasaje solo mira los sermones predicados sobre él', async () => {
    const { buscarBiblioteca } = await import('../../api/_biblioteca');
    const gen5 = (await buscarBiblioteca(req, { consulta: 'x', pasaje: { libro: 'gen', cap: 5, v: 3 }, limite: 5 }, q))!;
    expect(gen5.map((h) => h.clave)).toEqual(['maclaren-2']);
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
  });

  it('reparte los trozos entre las máquinas sin huecos', () => {
    const partes = [0, 1, 2].map((p) => rango(10, p, 3));
    expect(partes).toEqual([[0, 3], [3, 6], [6, 10]]);
  });
});
