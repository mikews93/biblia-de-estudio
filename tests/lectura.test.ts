// La sección exacta de una obra que la IA citó (/lectura en la app): api/_lectura.ts con las obras de teología del
// repositorio (pipeline/teologia/) y un diccionario de prueba.
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';

const data = mkdtempSync(path.join(tmpdir(), 'lectura-'));
const dicc = mkdtempSync(path.join(tmpdir(), 'diccionario-'));
const teologia = mkdtempSync(path.join(tmpdir(), 'teologia-'));
cpSync(path.resolve(import.meta.dirname, '../pipeline/teologia'), teologia, { recursive: true });
mkdirSync(path.join(teologia, 'es/morison'), { recursive: true });
writeFileSync(path.join(teologia, 'es/morison/1.json.gz'), gzipSync(JSON.stringify({ 21: 'La parte veintiuna.' })));
process.env.TEOLOGIA_DIR = teologia;
process.env.DATA_DIR = data;
process.env.DICCIONARIO_DIR = dicc;

const largo = Array.from({ length: 5 }, (_, i) => `Párrafo ${i} ${'palabra '.repeat(300)}`).join('\n\n');
mkdirSync(path.join(data, 'isbe'));
writeFileSync(path.join(data, 'isbe/indice.json'), JSON.stringify([['ATONEMENT', 0], ['GETHSEMANE', 0]]));
writeFileSync(path.join(data, 'isbe/0.json'), JSON.stringify({ ATONEMENT: largo, GETHSEMANE: 'A garden.' }));
mkdirSync(path.join(dicc, 'd'));
writeFileSync(path.join(dicc, 'd/g.json.gz'), gzipSync(JSON.stringify({ GETHSEMANE: ['Easton text.\n\nMore.', 'Smith text.', []] })));

const req = new Request('http://localhost/api/comentario');
let lectura: typeof import('../api/_lectura');
let fuente: typeof import('../src/lib/destinoFuente');

beforeAll(async () => {
  lectura = await import('../api/_lectura');
  fuente = await import('../src/lib/destinoFuente');
});

describe('leerLectura', () => {
  it('una sección de teología: una parte, la llave de apologética y las secciones de al lado', async () => {
    const l = await lectura.leerLectura(req, 'hodge', '3');
    expect(l).toMatchObject({ obra: 'hodge', corto: 'Hodge, Teología sistemática', claves: ['apo:hodge:3'], anterior: '2', siguiente: '4', apologetica: false });
    expect(l!.partes).toHaveLength(1);
    expect(l!.partes[0].length).toBeGreaterThan(100);
    expect((await lectura.leerLectura(req, 'hodge', '0'))!.anterior).toBeUndefined();
    expect((await lectura.leerLectura(req, 'morison', '0'))!.apologetica).toBe(true);
  });

  it('una entrada de diccionario, partida en partes de unas 900 palabras', async () => {
    const l = await lectura.leerLectura(req, 'dic-isbe', 'ATONEMENT');
    // Cinco párrafos de unas 300 palabras: 2 + 2 + 1
    expect(l!.partes.map((p) => p.split('\n\n').length)).toEqual([2, 2, 1]);
    expect(l!.claves).toEqual(['dic:isbe:ATONEMENT:0', 'dic:isbe:ATONEMENT:1', 'dic:isbe:ATONEMENT:2']);
    expect((await lectura.leerLectura(req, 'dic-easton', 'GETHSEMANE'))!.partes).toEqual(['Easton text.\n\nMore.']);
    expect((await lectura.leerLectura(req, 'dic-smith', 'GETHSEMANE'))!.partes).toEqual(['Smith text.']);
  });

  it('lo que no existe es null y lo que no es válido falla', async () => {
    expect(await lectura.leerLectura(req, 'hodge', '999999')).toBeNull();
    expect(await lectura.leerLectura(req, 'dic-isbe', 'NADA')).toBeNull();
    await expect(lectura.leerLectura(req, '../x', '1')).rejects.toThrow('Dirección no válida');
    await expect(lectura.leerLectura(req, 'hodge', '-1')).rejects.toThrow('Dirección no válida');
  });

  it('la dirección que lleva la fuente abre esa misma sección', async () => {
    const { buscarTeologia } = await import('../api/_teologia');
    const [h] = (await buscarTeologia(req, 'trinity persons godhead', 'sistematicas', 1))!;
    const href = fuente.lecturaHref(h.obra.id, h.parte);
    const [, , obra, clave] = href.split('/');
    const l = await lectura.leerLectura(req, obra, clave);
    expect(l!.corto).toBe(h.obra.corto);
    expect(l!.partes[0]).toContain(h.parrafos[0].slice(0, 80));
  });
});

describe('enPartes', () => {
  it('no parte párrafos y agrupa hasta el máximo', () => {
    expect(lectura.enPartes(['a b', 'c d', 'e f'], 4)).toEqual(['a b\n\nc d', 'e f']);
    expect(lectura.enPartes(['uno dos tres cuatro cinco'], 2)).toEqual(['uno dos tres cuatro cinco']);
  });
});

describe('traducidaDeAntemano', () => {
  it('da la parte traducida en el repositorio y null si falta', async () => {
    const { traducidaDeAntemano } = await import('../api/_teologia');
    expect(await traducidaDeAntemano(req, 'morison', 21)).toBe('La parte veintiuna.');
    expect(await traducidaDeAntemano(req, 'morison', 22)).toBeNull();
    expect(await traducidaDeAntemano(req, 'morison', 0)).toBeNull();
  });
});
