// Evaluaciones desde Quilate (api/_evaluar.ts, dentro de api/estudiar.ts): Quilate pide qué variantes sabe correr Zarza
// y corre cada caso como una pregunta del buscador, con la IA simulada (e2e/support/mock-anthropic.ts). Sin cuenta: lo
// protege el secreto compartido QUILATE_EVAL_SECRET. Necesita public/data (npm run data).
import { beforeAll, describe, expect, it } from 'vitest';

import { anotarCita, conFuentes, enEvaluacion, herramientasParaElJuez, MAX_CITA_QUILATE, MAX_RESULTADO_QUILATE, resultadoParaQuilate } from '../../api/_evaluar';
import { HAS_DATA, prepareEnv } from './helpers';

type Handler = (request: Request) => Promise<Response>;
let POST: Handler;
let GET: Handler;
let aiRequests: Record<string, any>[];
const SECRETO = 'qrun_secreto-de-prueba-123';

beforeAll(async () => {
  ({ requests: aiRequests } = await prepareEnv({ ai: true }));
  process.env.QUILATE_EVAL_SECRET = SECRETO;
  ({ POST, GET } = await import('../../api/estudiar'));
});

const caso = (texto: string, extra: Record<string, unknown> = {}) => ({
  quilate: 1,
  run: { id: 'run-1', set: 'Biblioteca', version: 1, label: null },
  case: { id: 'c-001', title: 'Canon', form: 'single', kind: 'normal', turns: [{ role: 'user', content: texto }] },
  params: {},
  ...extra,
});

const pedir = (body: unknown, secreto: string | null = SECRETO) =>
  POST(
    new Request('http://localhost/api/estudiar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(secreto ? { Authorization: `Bearer ${secreto}` } : {}) },
      body: JSON.stringify(body),
    }),
  );

const describir = (secreto: string | null = SECRETO) =>
  GET(new Request('http://localhost/api/estudiar?evaluar', { headers: secreto ? { Authorization: `Bearer ${secreto}` } : {} }));

/** Los nombres de herramientas que recibió la IA en su último pedido. */
const herramientasDeLaIA = () => ((aiRequests.at(-1)?.tools ?? []) as { name: string }[]).map((t) => t.name);

describe('evaluar desde Quilate', () => {
  it('sin el secreto o con otro, no corre nada', async () => {
    expect((await describir(null)).status).toBe(401);
    expect((await describir('qrun_otro')).status).toBe(401);
    const antes = aiRequests.length;
    expect((await pedir(caso('¿Cómo se definió el canon?'), 'qrun_otro')).status).toBe(401);
    expect(aiRequests.length).toBe(antes);
  });

  it('sin QUILATE_EVAL_SECRET en la app, las evaluaciones están apagadas', async () => {
    delete process.env.QUILATE_EVAL_SECRET;
    try {
      const res = await describir();
      expect(res.status).toBe(503);
      expect((await res.json()).error).toContain('QUILATE_EVAL_SECRET');
    } finally {
      process.env.QUILATE_EVAL_SECRET = SECRETO;
    }
  });

  it('dice qué variantes sabe correr: una por herramienta, encendidas, y el nivel', async () => {
    const res = await describir();
    expect(res.status).toBe(200);
    const d = (await res.json()) as { app: string; params: { key: string; type: string; default: unknown; label: string }[] };
    expect(d.app).toBe('Zarza');
    const leer = d.params.find((p) => p.key === 'leer_pasaje');
    expect(leer).toMatchObject({ type: 'boolean', default: true, label: 'Leer pasajes' });
    expect(d.params.find((p) => p.key === 'biblioteca')).toMatchObject({ type: 'boolean', default: true, label: 'Buscar en la biblioteca' });
    expect(d.params.find((p) => p.key === 'nivel')).toMatchObject({ type: 'text', default: 'sencillo' });
  });

  it('rechaza un pedido que no puede correr', async () => {
    expect((await pedir(caso('¿Cómo se definió el canon?', { params: { inventada: false } }))).status).toBe(400);
    expect((await pedir(caso('¿Cómo se definió el canon?', { params: { leer_pasaje: 'no' } }))).status).toBe(400);
    expect((await pedir(caso('¿Cómo se definió el canon?', { params: { nivel: 'experto' } }))).status).toBe(400);
    const simulado = caso('Hola');
    simulado.case.form = 'simulated';
    expect((await pedir(simulado)).status).toBe(400);
  });

  it.skipIf(!HAS_DATA)('corre el caso como una pregunta y devuelve la respuesta y las herramientas que usó', async () => {
    const res = await pedir(caso('¿Cómo se definió el canon del Nuevo Testamento?'));
    expect(res.status).toBe(200);
    const r = (await res.json()) as { response: string; tools: { name: string; args: Record<string, unknown> }[]; traceId: unknown; error?: string };
    expect(r.error).toBeUndefined();
    expect(r.response.length).toBeGreaterThan(20);
    // Las mismas que la IA simulada pide para una pregunta del buscador, en orden y con lo que pidió en cada una.
    expect(r.tools.map((t) => t.name)).toEqual(['leer_pasaje', 'comentarios', 'temas_biblicos']);
    expect(typeof r.tools[0].args.cita).toBe('string');
    expect(herramientasDeLaIA()).toContain('leer_pasaje');
  });

  it.skipIf(!HAS_DATA)('una variante apagada quita la herramienta solo en esa respuesta', async () => {
    const res = await pedir(caso('¿Cómo se definió el canon?', { params: { comentarios: false, nivel: 'fondo' } }));
    expect(res.status).toBe(200);
    expect(((await res.json()) as { tools: { name: string }[] }).tools.map((t) => t.name)).not.toContain('comentarios');
    const pedidos = aiRequests.filter((r) => JSON.stringify(r.messages ?? []).includes('¿Cómo se definió el canon?'));
    for (const r of pedidos.slice(-2)) {
      const nombres = ((r.tools ?? []) as { name: string }[]).map((t) => t.name);
      expect(nombres).not.toContain('comentarios');
      expect(nombres).toContain('temas_biblicos');
    }
    // La siguiente respuesta, sin variantes, vuelve a tener todas.
    await (await pedir(caso('¿Qué libros forman el canon?'))).json();
    expect(herramientasDeLaIA()).toContain('comentarios');
  });

  // Corrida 5 (2026-12-14): el juez de Quilate fallaba casos por no ver lo que la IA leyó. Ahora va lo que devolvió cada
  // herramienta y la respuesta termina con su lista de fuentes, como la ve la persona.
  it.skipIf(!HAS_DATA)('cada herramienta trae lo que devolvió, para que el juez compruebe las citas', async () => {
    const r = (await (await pedir(caso('¿Cómo se definió el canon del Nuevo Testamento?'))).json()) as { tools: { name: string; result?: string }[] };
    const leer = r.tools.find((t) => t.name === 'leer_pasaje')!;
    expect(leer.result?.length).toBeGreaterThan(20);
    expect(leer.result!.length).toBeLessThanOrEqual(MAX_RESULTADO_QUILATE);
  });

  // Corrida 6 (2026-12-14): el juez fallaba casos porque la fuente citada quedaba fuera del resultado recortado. Corrida 7:
  // con lo citado bajo cada fuente, el juez lo tomó como parte de la respuesta («no aparece en los resultados»). Lo citado
  // va dentro del resultado de la herramienta que lo devolvió, que es lo que el juez usa como evidencia.
  it.skipIf(!HAS_DATA)('lo citado va en el resultado de su herramienta, y la lista de fuentes solo las nombra', async () => {
    const r = (await (await pedir(caso('¿Cómo se definió el canon del Nuevo Testamento?'))).json()) as { response: string; tools: { result?: string }[] };
    const [, fuentes = ''] = r.response.split('\n\nFuentes:\n');
    expect(fuentes).toMatch(/^⟦1⟧ /);
    expect(fuentes).not.toContain('«');
    for (const t of r.tools) expect(t.result?.length ?? 0).toBeLessThanOrEqual(MAX_RESULTADO_QUILATE + 3 * MAX_CITA_QUILATE);
  });

  // Corrida 1 de Biblioteca en Quilate (2026-12-14): la IA del buscador no usó «biblioteca» en 8 de 12 casos que la piden.
  // Las instrucciones del buscador tienen que mandarla para «Cómo lo han entendido», y no para un dato simple.
  it.skipIf(!HAS_DATA)('el buscador manda a la biblioteca para «Cómo lo han entendido»', async () => {
    await (await pedir(caso('¿Cómo lo han predicado los grandes predicadores?'))).json();
    const system = JSON.stringify(aiRequests.at(-1)?.system ?? '');
    expect(system).toContain('Antes de escribir «Cómo lo han entendido», consulta «biblioteca»');
    expect(system).toContain('Para un dato simple');
  });
});

describe('lo que ve el juez de Quilate', () => {
  it('los resultados de búsqueda van con su fuente y en texto; lo largo se recorta', () => {
    const texto = resultadoParaQuilate([
      { type: 'text', text: 'Párrafos de obras humanas.' },
      { type: 'search_result', title: 'Spurgeon, Sermón 1762', source: 's1', content: [{ type: 'text', text: 'I never reconcile friends.' }] },
    ]);
    expect(texto).toBe('Párrafos de obras humanas.\n\n«Spurgeon, Sermón 1762»\nI never reconcile friends.');
    expect(resultadoParaQuilate(undefined)).toBe('');
  });
  it('la respuesta termina con sus fuentes numeradas, como la ve la persona', () => {
    expect(conFuentes('Dice X⟦1⟧.', [{ n: 1, label: 'Hodge, Teología III' }, { n: 2, label: 'ISBE', ref: 'Fariseos' }])).toBe('Dice X⟦1⟧.\n\nFuentes:\n⟦1⟧ Hodge, Teología III\n⟦2⟧ ISBE · Fariseos');
    expect(conFuentes('Sin citas', [])).toBe('Sin citas');
  });
  it('cada resultado va corto, y lo citado de él que quedó fuera del corte se añade al final', () => {
    const lejos = 'La gracia común   detiene el mal.';
    const largo = `${'relleno '.repeat(400)}${lejos} ${'más '.repeat(400)}`;
    const [hodge, pasaje] = herramientasParaElJuez(
      [
        { name: 'teologia', args: {}, result: largo },
        { name: 'leer_pasaje', args: {}, result: 'Mateo 5:45 hace salir su sol.' },
      ],
      [{ n: 1, label: 'Hodge' }, { n: 2, label: 'Mateo 5:45' }, { n: 3, label: 'Otra' }],
      new Map([[1, ['La gracia común detiene el mal.']], [2, ['hace salir su sol.']], [3, ['no está en ningún resultado']]]),
    );
    expect(hodge.result!.startsWith(largo.slice(0, MAX_RESULTADO_QUILATE))).toBe(true);
    expect(hodge.result).toContain('Lo que citó la respuesta de aquí:\n⟦1⟧ Hodge: «La gracia común detiene el mal.»');
    expect(hodge.result!.length).toBeLessThan(MAX_RESULTADO_QUILATE + 200);
    // Lo citado que ya entra en el corte no se repite; lo que no se halla en ningún resultado no se inventa.
    expect(pasaje.result).toBe('Mateo 5:45 hace salir su sol.');
    expect(JSON.stringify([hodge, pasaje])).not.toContain('ningún resultado');
  });
  it('anota las citas solo dentro de una evaluación', async () => {
    anotarCita(1, 'fuera');
    const e = await enEvaluacion([], async (e) => {
      anotarCita(1, 'Texto citado');
      anotarCita(1, 'Texto citado');
      anotarCita(2, '  ');
      return e;
    });
    expect([...e.citas]).toEqual([[1, ['Texto citado']]]);
  });
});
