// Registros hacia Quilate (ADR 0008 de Quilate): los avisos y errores que las funciones escriben en la consola también
// llegan a Quilate, que los guarda 30 días (Vercel Hobby solo guarda 1 hora). Quilate se simula con un servidor local.
import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

type Renglon = { at: string; level: string; message: string; source?: string; traceId?: string };

let servidor: Server;
const renglones: Renglon[] = [];
const llaves: string[] = [];
let quilate: typeof import('../../api/_quilate');

beforeAll(async () => {
  servidor = createServer((req, res) => {
    let cuerpo = '';
    req.on('data', (parte) => (cuerpo += parte));
    req.on('end', () => {
      if (req.url === '/v1/logs') {
        llaves.push(req.headers.authorization ?? '');
        renglones.push(...(JSON.parse(cuerpo) as { lines: Renglon[] }).lines);
      }
      res.writeHead(202).end();
    });
  });
  await new Promise<void>((listo) => servidor.listen(0, '127.0.0.1', listo));
  process.env.QUILATE_URL = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  process.env.QUILATE_KEY = 'quilate_sk_prueba';
  vi.resetModules();
  quilate = await import('../../api/_quilate');
});

afterAll(() => {
  quilate.dejarDeRegistrar();
  servidor.close();
  for (const variable of ['QUILATE_URL', 'QUILATE_KEY']) delete process.env[variable];
});

describe('los avisos y errores de las funciones llegan a Quilate', () => {
  it('console.warn y console.error y console.log van con su nivel, la fuente «api» y la llave tachada', async () => {
    const pantalla = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const salida = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    console.log('citas corregidas');
    console.warn('la voz tardó');
    console.error('Falló Claude con sk-ant-api03-abcdefghijklmnop', new Error('se cortó'));
    pantalla.mockRestore();
    salida.mockRestore();
    await quilate.quilate.flush();
    expect(new Set(llaves)).toEqual(new Set(['Bearer quilate_sk_prueba']));
    expect(renglones.map((r) => [r.level, r.message, r.source])).toEqual([
      ['info', 'citas corregidas', 'api'],
      ['warn', 'la voz tardó', 'api'],
      ['error', 'Falló Claude con [tachado] Error: se cortó', 'api'],
    ]);
  });

  it('el aviso de Node por arrancar en frío no llega: es ruido, no un error de la app', async () => {
    const pantalla = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const antes = renglones.length;
    console.error('(node:8) ExperimentalWarning: vm.USE_MAIN_CONTEXT_DEFAULT_LOADER is an experimental feature and might change at any time');
    console.error('se cayó de verdad');
    pantalla.mockRestore();
    await quilate.quilate.flush();
    expect(renglones.slice(antes).map((r) => r.message)).toEqual(['se cayó de verdad']);
  });

  it('un error dentro de una traza lleva su id, para saltar de uno a la otra', async () => {
    const pantalla = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    await quilate.quilate.span('Pregunta', { kind: 'chain', traceId: 'pregunta-1' }, () => { console.error('se cayó la búsqueda'); });
    pantalla.mockRestore();
    await quilate.quilate.flush();
    expect(renglones.at(-1)).toMatchObject({ level: 'error', message: 'se cayó la búsqueda', traceId: 'pregunta-1' });
  });
});
