// «Muros con candado» (api/_muros.ts, por /api/comunidades) contra un Postgres de verdad (DATABASE_URL).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { client, DB_URL, ensureSchema, Post, prepareEnv, unique } from './helpers';

const HOY = new Date().toISOString().slice(0, 10);
let POST: Post;
let call: ReturnType<typeof client>;

beforeAll(async () => {
  await prepareEnv();
  ({ POST } = await import('../../api/comunidades'));
  call = client(POST, HOY);
  if (DB_URL) await ensureSchema(POST);
});

afterAll(() => {});

async function persona(name: string) {
  const { nombre } = unique(name);
  const r = await call<{ llave: string; usuario: { id: string } }>('registrarse', { nombre });
  expect(r.status).toBe(200);
  return { llave: r.json.llave, id: r.json.usuario.id, nombre };
}

type Vista = {
  votos: Record<string, number> | null;
  total: number | null;
  escribieron: number | null;
  yo: { eleccion: string | null; texto: string | null; anonima: boolean } | null;
  lineas: { nombre: string | null; texto: string; mia: boolean; eleccion: string | null }[] | null;
};

describe.skipIf(!DB_URL)('muros con candado', () => {
  it('toques desde 3, candado hasta escribir, sin nombre por defecto y sin cuenta como «Alguien»', async () => {
    const muro = `cap:jhn-${Math.floor(Math.random() * 1e6)}`;
    const v = async (accion: string, body: Record<string, unknown>, llave?: string) => {
      const r = await call<{ vista: Vista }>(accion, { muro, ...body }, llave);
      expect(r.status).toBe(200);
      return r.json.vista;
    };

    // Uno o dos toques: sin números (nunca «2 personas»).
    const t1 = randomUUID();
    let vista = await v('muroTocar', { participante: t1, eleccion: 'Me consoló' });
    expect(vista.total).toBeNull();
    expect(vista.votos).toBeNull();
    expect(vista.yo?.eleccion).toBe('Me consoló');
    expect(vista.lineas).toBeNull();
    await v('muroTocar', { participante: randomUUID(), eleccion: 'Un llamado' });
    vista = await v('muroTocar', { participante: randomUUID(), eleccion: 'Me consoló' });
    expect(vista.total).toBe(3);
    expect(vista.votos).toEqual({ 'Me consoló': 2, 'Un llamado': 1 });

    // Sin cuenta escribe: sale como «Alguien», aunque pida su nombre.
    vista = await v('muroEscribir', { participante: t1, texto: 'Que no estoy solo', anonima: false });
    expect(vista.yo?.anonima).toBe(true);
    expect(vista.lineas?.map((l) => [l.nombre, l.mia, l.eleccion])).toEqual([[null, true, 'Me consoló']]);

    // Con cuenta: antes de escribir no ve nada; con su nombre, sale su primer nombre a los demás.
    const ana = await persona('Ana');
    vista = await v('muroVer', {}, ana.llave);
    expect(vista.lineas).toBeNull();
    vista = await v('muroEscribir', { texto: 'Me llama a perdonar', anonima: false }, ana.llave);
    expect(vista.lineas).toHaveLength(2);
    expect(vista.lineas![0]).toMatchObject({ mia: true, texto: 'Me llama a perdonar' });
    expect(vista.lineas![1]).toMatchObject({ mia: false, nombre: null });

    // Sin decir nada, es sin nombre.
    const beto = await persona('Beto');
    vista = await v('muroEscribir', { texto: 'Gracia' }, beto.llave);
    expect(vista.yo?.anonima).toBe(true);
    const deAna = vista.lineas!.find((l) => l.texto === 'Me llama a perdonar')!;
    expect(deAna.nombre).toBe(ana.nombre.split(' ')[0]);
    expect(vista.escribieron).toBe(3);

    // Quitar lo mío vuelve a cerrar el candado.
    vista = await v('muroQuitar', {}, beto.llave);
    expect(vista.lineas).toBeNull();
    expect(vista.escribieron).toBeNull(); // quedan 2: menos de 3, sin número
  });

  it('rechaza muros desconocidos, textos vacíos y ocultar sin ser cuidador', async () => {
    const ana = await persona('Ana');
    expect((await call('muroVer', { muro: 'otro:x' }, ana.llave)).status).toBe(404);
    expect((await call('muroEscribir', { muro: 'dev:jhn-3', texto: '   ' }, ana.llave)).status).toBe(400);
    expect((await call('muroVer', { muro: 'dev:jhn-3' })).status).toBe(400);
    expect((await call('muroOcultar', { muro: 'dev:jhn-3', id: 1 }, ana.llave)).status).toBe(403);
  });
});
