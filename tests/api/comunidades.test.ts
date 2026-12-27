// /api/comunidades contra un Postgres de verdad (DATABASE_URL). Ver tests/api/helpers.ts.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';
import { beforeAll, describe, expect, it } from 'vitest';

import { planById } from '../../src/lib/planesCatalogo';
import { nextSeason } from '../../src/lib/temporadas';
import { client, DATA_DIR, DB_URL, ensureSchema, HAS_DATA, Post, prepareEnv, request, unique } from './helpers';

const pad = (n: number) => String(n).padStart(2, '0');
const local = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const HOY = local(new Date());
const daysAgo = (n: number) => local(new Date(Date.now() - n * 86_400_000));

const verse = (version: string, book: string, chapter: number, n: number) =>
  (JSON.parse(readFileSync(path.join(DATA_DIR, 'text', version, book, `${chapter}.json`), 'utf8')) as [number, string][]).find(
    ([v]) => v === n,
  )![1];

let POST: Post;
let aiRequests: unknown[];
let call: ReturnType<typeof client>;

beforeAll(async () => {
  ({ requests: aiRequests } = await prepareEnv({ ai: true }));
  ({ POST } = await import('../../api/comunidades'));
  call = client(POST, HOY);
  if (DB_URL) await ensureSchema(POST);
});

/** Crea una cuenta sin correo y devuelve su llave e id. */
async function persona(name: string) {
  const { nombre } = unique(name);
  const r = await call<{ llave: string; usuario: { id: string; nombre: string } }>('registrarse', { nombre });
  expect(r.status).toBe(200);
  return { llave: r.json.llave, id: r.json.usuario.id, nombre };
}

async function amigos(a: { llave: string }, b: { id: string; llave: string }) {
  await call('pedirAmistad', { usuario: b.id }, a.llave);
  const r = await call('pedirAmistad', { usuario: (await call('yo', {}, a.llave)).json.usuario.id }, b.llave);
  expect(r.json.relacion).toBe('amigos');
}

describe('/api/comunidades: peticiones mal formadas', () => {
  it('JSON roto y acciones que no existen (tampoco las heredadas de Object)', async () => {
    expect((await POST(request('/api/comunidades', '{roto'))).status).toBe(400);
    for (const accion of ['noExiste', 'constructor', 'toString', '__proto__', 42]) {
      const res = await POST(request('/api/comunidades', { accion }));
      expect(res.status, String(accion)).toBe(400);
      expect(await res.json()).toEqual({ error: 'Acción no válida' });
    }
  });

  it.skipIf(!!DB_URL)('sin base de datos responde 503', async () => {
    const r = await call('registrarse', { nombre: 'Ana' });
    expect(r.status).toBe(503);
  });
});

describe.skipIf(!DB_URL || !HAS_DATA)('/api/comunidades con Postgres', () => {
  describe('cuentas', () => {
    it('registrarse solo con nombre da una llave que sirve para «yo»', async () => {
      const ana = await persona('Ana');
      const yo = await call('yo', {}, ana.llave);
      expect(yo.status).toBe(200);
      expect(yo.json).toEqual({
        usuario: { id: ana.id, nombre: ana.nombre, correo: null, foto: null, bio: null, iglesia: null, ciudad: null, apodo: null, conClave: false, cuentas: [], racha: 0, etapa: null, servicio: 0, camino: 0 },
        grupos: [],
        iglesia: null,
        cuidador: false,
        sembrador: null,
        cuentaPlay: expect.stringMatching(/^[0-9a-f]{64}$/),
      });
    });

    it('la racha devocional se guarda en la cuenta y caduca sola', async () => {
      const ana = await persona('Ana');
      const hoy = new Date().toISOString().slice(0, 10);
      await call('racha', { dias: 41, vence: hoy }, ana.llave);
      expect((await call('yo', {}, ana.llave)).json.usuario.racha).toBe(41);
      await call('racha', { dias: 41, vence: '2020-01-01' }, ana.llave);
      expect((await call('yo', {}, ana.llave)).json.usuario.racha).toBe(0);
      await call('racha', { dias: 'mucho', vence: 'mañana' }, ana.llave);
      expect((await call('yo', {}, ana.llave)).json.usuario.racha).toBe(0);
      expect((await call('racha', { dias: 3, vence: hoy })).status).toBe(401);
    });

    it('las veces que sirvió se guardan en la cuenta y se ven en sus publicaciones', async () => {
      const ana = await persona('Ana');
      await call('servicio', { total: 42 }, ana.llave);
      expect((await call('yo', {}, ana.llave)).json.usuario.servicio).toBe(42);
      await call('publicar', { tipo: 'reflexion', audiencia: 'todos', texto: 'Hoy guié el estudio de la célula.' }, ana.llave);
      const muro = await call('muro', { filtro: 'todos' }, ana.llave);
      expect(muro.json.publicaciones.find((p: { autorId: string }) => p.autorId === ana.id).autorServicio).toBe(42);
      await call('servicio', { total: -3 }, ana.llave);
      expect((await call('yo', {}, ana.llave)).json.usuario.servicio).toBe(0);
      expect((await call('servicio', { total: 3 })).status).toBe(401);
    });

    it('valida nombre, correo y contraseña', async () => {
      expect((await call('registrarse', { nombre: '   ' })).json.error).toBe('Escribe tu nombre');
      expect((await call('registrarse', { nombre: 'x'.repeat(41) })).json.error).toBe('Es demasiado largo (máximo 40 caracteres)');
      expect((await call('registrarse', { nombre: 'Ana', correo: 'no-es-correo', clave: '12345678' })).json.error).toBe('Escribe un correo válido');
      const corta = await call('registrarse', { nombre: 'Ana', correo: unique('ana').correo, clave: '1234567' });
      expect(corta).toEqual({ status: 400, json: { error: 'La contraseña necesita al menos 8 caracteres' } });
    });

    it('con correo y contraseña: un solo registro por correo y entrar desde otro dispositivo', async () => {
      const { nombre, correo } = unique('Beto');
      const reg = await call('registrarse', { nombre, correo, clave: 'clave-segura' });
      expect(reg.json.usuario).toMatchObject({ nombre, correo });
      expect((await call('registrarse', { nombre, correo: correo.toUpperCase(), clave: 'otra-clave' })).status).toBe(409);

      const entrar = await call('entrar', { correo: `  ${correo.toUpperCase()} `, clave: 'clave-segura' });
      expect(entrar.status).toBe(200);
      expect(entrar.json.usuario.id).toBe(reg.json.usuario.id);
      expect(entrar.json.llave).not.toBe(reg.json.llave);

      const mala = await call('entrar', { correo, clave: 'clave-incorrecta' });
      const nadie = await call('entrar', { correo: unique('nadie').correo, clave: 'clave-segura' });
      // El mismo mensaje en los dos casos: no revela qué correos tienen cuenta
      expect(mala).toEqual({ status: 401, json: { error: 'El correo o la contraseña no son correctos' } });
      expect(nadie).toEqual(mala);
    });

    it('protegerCuenta añade correo y contraseña a una cuenta que solo tenía nombre', async () => {
      const ana = await persona('Ana');
      const { correo } = unique('ana');
      const r = await call('protegerCuenta', { correo, clave: 'clave-segura' }, ana.llave);
      expect(r.json.usuario).toMatchObject({ id: ana.id, nombre: ana.nombre, correo, conClave: true });
      expect((await call('entrar', { correo, clave: 'clave-segura' })).json.usuario.id).toBe(ana.id);
      // Otra persona no puede quedarse con ese correo
      const otra = await persona('Otra');
      expect((await call('protegerCuenta', { correo, clave: 'clave-segura' }, otra.llave)).status).toBe(409);
    });

    it('sin sesión, con una llave inventada o después de salir: 401', async () => {
      expect(await call('yo')).toEqual({ status: 401, json: { error: 'Necesitas una cuenta' } });
      expect(await call('yo', {}, 'inventada')).toEqual({ status: 401, json: { error: 'Tu sesión terminó. Vuelve a entrar.' } });
      const ana = await persona('Ana');
      await call('salirCuenta', {}, ana.llave);
      expect((await call('yo', {}, ana.llave)).status).toBe(401);
    });

    it('renombrarme y una fecha «hoy» mal escrita', async () => {
      const ana = await persona('Ana');
      expect((await call('renombrarme', { nombre: '  Ana María ' }, ana.llave)).json.usuario.nombre).toBe('Ana María');
      expect((await call('yo', {}, ana.llave)).json.usuario.nombre).toBe('Ana María');
      expect((await call('yo', { hoy: '18/10/2026' }, ana.llave)).json).toEqual({ error: 'Fecha no válida' });
    });
  });

  describe('amistades', () => {
    it('pedir por código, aceptar y ver la relación desde los dos lados', async () => {
      const ana = await persona('Ana');
      const beto = await persona('Beto');
      const { codigo } = (await call('amigos', {}, ana.llave)).json;
      expect(codigo).toMatch(/^[A-Z2-9]{8}$/);
      expect((await call('amigos', {}, ana.llave)).json.codigo).toBe(codigo); // no cambia

      // El código se acepta en minúsculas y con guiones
      const escrito = `${codigo.slice(0, 4).toLowerCase()}-${codigo.slice(4)}`;
      expect((await call('verCodigoAmigo', { codigo: escrito })).json.persona).toEqual({ id: ana.id, nombre: ana.nombre, foto: null });
      expect((await call('pedirAmistad', { codigo: escrito }, beto.llave)).json).toEqual({ id: ana.id, relacion: 'enviada' });
      expect((await call('pedirAmistad', { codigo }, ana.llave)).json.error).toBe('Ese es tu propio código');

      let red = (await call('amigos', {}, ana.llave)).json;
      expect(red.recibidas).toEqual([{ id: beto.id, nombre: beto.nombre, foto: null, racha: 0, servicio: 0, camino: 0 }]);
      expect((await call('persona', { usuario: ana.id }, beto.llave)).json.persona.relacion).toBe('enviada');

      expect((await call('responderAmistad', { usuario: beto.id }, ana.llave)).json.relacion).toBe('amigos');
      red = (await call('amigos', {}, ana.llave)).json;
      expect(red).toMatchObject({ amigos: [{ id: beto.id, nombre: beto.nombre }], recibidas: [], enviadas: [] });
      expect((await call('persona', { usuario: beto.id }, ana.llave)).json.persona).toMatchObject({ relacion: 'amigos', amigos: 1 });

      await call('quitarAmigo', { usuario: ana.id }, beto.llave);
      expect((await call('amigos', {}, ana.llave)).json.amigos).toEqual([]);
    });

    it('si los dos se piden amistad, queda aceptada; rechazar borra la solicitud', async () => {
      const ana = await persona('Ana');
      const beto = await persona('Beto');
      await amigos(ana, beto);

      const carla = await persona('Carla');
      await call('pedirAmistad', { usuario: ana.id }, carla.llave);
      expect((await call('responderAmistad', { usuario: carla.id, aceptar: false }, ana.llave)).json.relacion).toBeNull();
      expect((await call('amigos', {}, carla.llave)).json.enviadas).toEqual([]);
    });

    it('el enlace de invitación a Zarza deja amigos sin solicitud y cuenta a quién invitó', async () => {
      const ana = await persona('Ana');
      const beto = await persona('Beto');
      const { codigo } = (await call('amigos', {}, ana.llave)).json;
      expect((await call('amigos', {}, ana.llave)).json.invitados).toEqual([]);

      const r = await call('aceptarInvitacion', { codigo: codigo.toLowerCase() }, beto.llave);
      expect(r.json).toEqual({ id: ana.id, nombre: ana.nombre, relacion: 'amigos' });
      const red = (await call('amigos', {}, ana.llave)).json;
      expect(red.amigos).toMatchObject([{ id: beto.id }]);
      expect(red.invitados).toEqual([{ id: beto.id, nombre: beto.nombre, foto: null }]);

      // Repetir no duplica nada; el propio enlace y sin cuenta no valen
      expect((await call('aceptarInvitacion', { codigo }, beto.llave)).json.relacion).toBe('amigos');
      expect((await call('amigos', {}, ana.llave)).json.invitados).toHaveLength(1);
      expect((await call('aceptarInvitacion', { codigo }, ana.llave)).json.error).toBe('Este es tu propio enlace');
      expect((await call('aceptarInvitacion', { codigo })).status).toBe(401);
      expect((await call('aceptarInvitacion', { codigo: 'ZZZZZZZZ' }, beto.llave)).status).toBe(404);

      // Si ya había una solicitud pendiente, la invitación la acepta; solo cuenta el primer enlace que lo trajo
      const carla = await persona('Carla');
      const dani = await persona('Dani');
      await call('pedirAmistad', { usuario: carla.id }, dani.llave);
      await call('aceptarInvitacion', { codigo: (await call('amigos', {}, carla.llave)).json.codigo }, dani.llave);
      expect((await call('amigos', {}, carla.llave)).json).toMatchObject({ amigos: [{ id: dani.id }], recibidas: [], invitados: [{ id: dani.id }] });
      await call('aceptarInvitacion', { codigo }, dani.llave);
      expect((await call('amigos', {}, ana.llave)).json.invitados).toHaveLength(1);
      expect((await call('persona', { usuario: ana.id }, dani.llave)).json.persona.relacion).toBe('amigos');
    });

    it('códigos y personas que no existen', async () => {
      const ana = await persona('Ana');
      expect((await call('verCodigoAmigo', { codigo: 'ZZZZZZZZ' })).status).toBe(404);
      expect((await call('pedirAmistad', { usuario: '00000000-0000-0000-0000-000000000000' }, ana.llave)).status).toBe(404);
      expect((await call('pedirAmistad', { usuario: 'no-es-uuid' }, ana.llave)).json.error).toBe('Identificador no válido');
    });
  });

  describe('publicaciones', () => {
    it('«amigos» solo la ven los amigos; «todos» la ve cualquiera en el muro público', async () => {
      const ana = await persona('Ana');
      const beto = await persona('Beto');
      const extra = await persona('Extraño');
      await amigos(ana, beto);

      const privada = (await call('publicar', { tipo: 'reflexion', audiencia: 'amigos', texto: 'Para mis amigos' }, ana.llave)).json.id;
      await new Promise((r) => setTimeout(r, 5)); // «antes» se compara en milisegundos: que no caigan en el mismo
      const publica = (await call('publicar', { tipo: 'pregunta', audiencia: 'todos', texto: '¿Qué significa nacer de nuevo?' }, ana.llave)).json.id;
      const ids = (r: { json: { publicaciones: { id: string }[] } }) => r.json.publicaciones.map((p) => p.id).filter((id) => [privada, publica].includes(id));

      expect(ids(await call('muro', { filtro: 'amigos' }, ana.llave))).toEqual([publica, privada]);
      expect(ids(await call('muro', { filtro: 'amigos' }, beto.llave))).toEqual([publica, privada]);
      expect(ids(await call('muro', { filtro: 'amigos' }, extra.llave))).toEqual([]);
      expect(ids(await call('muro', { filtro: 'todos' }, extra.llave))).toEqual([publica]);

      expect((await call('publicacion', { id: privada }, extra.llave)).status).toBe(404);
      expect((await call('meGusta', { id: privada }, extra.llave)).status).toBe(404);
      expect((await call('comentar', { id: privada, texto: 'hola' }, extra.llave)).status).toBe(404);
      const vista = (await call('publicacion', { id: privada }, beto.llave)).json.publicacion;
      expect(vista).toMatchObject({ autor: ana.nombre, mia: false, texto: 'Para mis amigos', audiencia: 'amigos' });

      // Paginación: «antes» de la más reciente deja fuera la pública
      const antes = (await call('publicacion', { id: publica }, ana.llave)).json.publicacion.actualizado;
      expect(ids(await call('muro', { filtro: 'amigos', antes }, beto.llave))).toEqual([privada]);

      // Solo quien publicó puede borrar
      await call('borrarPublicacion', { id: privada }, beto.llave);
      expect((await call('publicacion', { id: privada }, ana.llave)).status).toBe(200);
      await call('borrarPublicacion', { id: privada }, ana.llave);
      expect((await call('publicacion', { id: privada }, ana.llave)).status).toBe(404);
    });

    it('el texto del versículo lo pone el servidor, en la versión pedida', async () => {
      const ana = await persona('Ana');
      const id = (
        await call('publicar', { tipo: 'resaltado', libro: 'jhn', capitulo: 3, versiculo: 16, version: 'bes', datos: { color: 'neón' }, cita: 'texto falso' }, ana.llave)
      ).json.id;
      const p = (await call('publicacion', { id }, ana.llave)).json.publicacion;
      expect(p).toMatchObject({ tipo: 'resaltado', libroNombre: 'Juan', capitulo: 3, versiculo: 16, version: 'BES', texto: null, datos: { color: 'amarillo' } });
      expect(p.cita).toBe(verse('bes', 'jhn', 3, 16));

      // Versión desconocida: RV1909
      const otra = (await call('publicar', { tipo: 'imagen', libro: 'jhn', capitulo: 3, versiculo: 16, version: 'xyz', datos: { formato: 'historia' } }, ana.llave)).json.id;
      const img = (await call('publicacion', { id: otra }, ana.llave)).json.publicacion;
      expect(img).toMatchObject({ version: 'RV1909', datos: { estilo: '', formato: 'historia' } });
      expect(img.cita).toBe(verse('rv1909', 'jhn', 3, 16));
    });

    it('valida tipo, texto, libro, capítulo y versículo', async () => {
      const ana = await persona('Ana');
      const err = async (body: Record<string, unknown>) => (await call('publicar', body, ana.llave)).json.error;
      expect(await err({ tipo: 'lectura', texto: 'x' })).toBe('Tipo de publicación no válido');
      expect(await err({ tipo: 'reflexion', texto: '  ' })).toBe('Escribe lo que quieres compartir');
      expect(await err({ tipo: 'pregunta' })).toBe('Escribe tu pregunta');
      expect(await err({ tipo: 'reflexion', texto: 'x'.repeat(1001) })).toBe('Es demasiado largo (máximo 1000 caracteres)');
      expect(await err({ tipo: 'resaltado' })).toBe('Libro no válido');
      expect(await err({ tipo: 'resaltado', libro: 'jhn', capitulo: 22, versiculo: 1 })).toBe('Capítulo no válido');
      expect(await err({ tipo: 'resaltado', libro: 'jhn', capitulo: 3, versiculo: 99 })).toBe('Versículo no válido');
    });

    it('«me gusta» una sola vez por persona, y se puede quitar', async () => {
      const ana = await persona('Ana');
      const beto = await persona('Beto');
      await amigos(ana, beto);
      const id = (await call('publicar', { tipo: 'reflexion', texto: 'Gracias' }, ana.llave)).json.id;
      await call('meGusta', { id }, beto.llave);
      await call('meGusta', { id, si: true }, beto.llave);
      expect((await call('publicacion', { id }, beto.llave)).json.publicacion).toMatchObject({ meGusta: 1, yoMeGusta: true });
      expect((await call('publicacion', { id }, ana.llave)).json.publicacion).toMatchObject({ meGusta: 1, yoMeGusta: false });
      await call('meGusta', { id, si: false }, beto.llave);
      expect((await call('publicacion', { id }, ana.llave)).json.publicacion.meGusta).toBe(0);
    });

    it('comentarios: cada quien borra los suyos y quien publicó, los de su publicación', async () => {
      const ana = await persona('Ana');
      const beto = await persona('Beto');
      const carla = await persona('Carla');
      await amigos(ana, beto);
      await amigos(ana, carla);
      const id = (await call('publicar', { tipo: 'pregunta', texto: '¿Cómo oran ustedes?' }, ana.llave)).json.id;
      const c1 = (await call('comentar', { id, texto: '  En la mañana  ' }, beto.llave)).json.id;
      const c2 = (await call('comentar', { id, texto: 'Con un salmo' }, carla.llave)).json.id;
      expect((await call('comentar', { id, texto: ' ' }, beto.llave)).json.error).toBe('Escribe tu comentario');

      let r = (await call('publicacion', { id }, beto.llave)).json;
      expect(r.publicacion.comentarios).toBe(2);
      expect(r.comentarios.map((c: { texto: string; mio: boolean }) => [c.texto, c.mio])).toEqual([
        ['En la mañana', true],
        ['Con un salmo', false],
      ]);

      await call('borrarComentario', { id: c2 }, beto.llave); // no es suyo: no pasa nada
      await call('borrarComentario', { id: c1 }, beto.llave);
      expect((await call('publicacion', { id }, ana.llave)).json.comentarios.map((c: { id: string }) => c.id)).toEqual([c2]);
      await call('borrarComentario', { id: c2 }, ana.llave);
      expect((await call('publicacion', { id }, ana.llave)).json.comentarios).toEqual([]);
    });

    it('con 3 reportes una publicación pública deja de verse para los demás, no para sus amigos', async () => {
      const ana = await persona('Ana');
      const amiga = await persona('Amiga');
      await amigos(ana, amiga);
      const id = (await call('publicar', { tipo: 'reflexion', audiencia: 'todos', texto: 'Algo polémico' }, ana.llave)).json.id;
      expect((await call('reportar', { id }, ana.llave)).json.error).toBe('No puedes reportar tu propia publicación');

      const visibleFor = async (llave: string) => (await call('publicacion', { id }, llave)).status === 200;
      const [r1, r2, r3, mirón] = await Promise.all(['R1', 'R2', 'R3', 'Mirón'].map(persona));
      await call('reportar', { id }, r1.llave);
      expect(await visibleFor(r1.llave)).toBe(false); // quien reporta deja de verla al instante
      expect(await visibleFor(mirón.llave)).toBe(true);
      await call('reportar', { id }, r1.llave); // repetir no suma
      await call('reportar', { id }, r2.llave);
      expect(await visibleFor(mirón.llave)).toBe(true);
      await call('reportar', { id }, r3.llave);
      expect(await visibleFor(mirón.llave)).toBe(false);
      const muro = (await call('muro', { filtro: 'todos' }, mirón.llave)).json.publicaciones.map((p: { id: string }) => p.id);
      expect(muro).not.toContain(id);
      expect(await visibleFor(amiga.llave)).toBe(true);
      expect(await visibleFor(ana.llave)).toBe(true);
    });

    it('bloquear: dejan de verse los dos, se quita la amistad y desbloquear lo deshace', async () => {
      const ana = await persona('Ana');
      const beto = await persona('Beto');
      const carla = await persona('Carla');
      await amigos(ana, beto);
      await amigos(ana, carla);
      const deAna = (await call('publicar', { tipo: 'reflexion', audiencia: 'todos', texto: 'Hoy leí Rut' }, ana.llave)).json.id;
      const deBeto = (await call('publicar', { tipo: 'reflexion', audiencia: 'todos', texto: 'Y yo Ester' }, beto.llave)).json.id;
      await call('comentar', { id: deAna, texto: 'Qué bueno' }, beto.llave);
      await call('comentar', { id: deAna, texto: 'Amén' }, carla.llave);

      expect((await call('bloquear', { usuario: ana.id }, ana.llave)).json.error).toBe('No puedes bloquearte a ti mismo');
      expect((await call('bloquear', { usuario: beto.id }, ana.llave)).json.relacion).toBe('bloqueada');

      const ids = async (llave: string) =>
        (await call('muro', { filtro: 'todos' }, llave)).json.publicaciones.map((p: { id: string }) => p.id);
      expect(await ids(ana.llave)).not.toContain(deBeto);
      expect(await ids(beto.llave)).not.toContain(deAna);
      expect((await call('publicacion', { id: deAna }, beto.llave)).status).toBe(404);
      expect((await call('publicacion', { id: deAna }, ana.llave)).json.comentarios.map((c: { texto: string }) => c.texto)).toEqual(['Amén']);
      expect((await call('persona', { usuario: beto.id }, ana.llave)).json.persona.relacion).toBe('bloqueada');
      expect((await call('persona', { usuario: ana.id }, beto.llave)).status).toBe(404);
      expect((await call('pedirAmistad', { usuario: ana.id }, beto.llave)).status).toBe(404);
      const red = (await call('amigos', {}, ana.llave)).json;
      expect(red.amigos.map((p: { id: string }) => p.id)).toEqual([carla.id]);
      expect(red.bloqueadas.map((p: { id: string }) => p.id)).toEqual([beto.id]);

      expect((await call('desbloquear', { usuario: beto.id }, ana.llave)).json.relacion).toBe(null);
      expect(await ids(ana.llave)).toContain(deBeto);
      expect((await call('amigos', {}, ana.llave)).json.bloqueadas).toEqual([]);
    });

    it('lo que se lee hoy no va al muro: se ve en «Cerca de ti» y abre la charla del capítulo', async () => {
      const ana = await persona('Ana');
      const beto = await persona('Beto');
      await amigos(ana, beto);
      await call('leido', { libro: 'rom', capitulo: 8 }, ana.llave);
      await call('leido', { libro: 'rom', capitulo: 1 }, ana.llave);
      await call('leido', { libro: 'rom', capitulo: 8 }, ana.llave);
      expect((await call('leido', { libro: 'rom', capitulo: 17 }, ana.llave)).json.error).toBe('Capítulo no válido');
      const muro = (await call('muro', { filtro: 'amigos' }, beto.llave)).json.publicaciones;
      expect(muro.filter((p: { tipo: string }) => p.tipo === 'lectura')).toEqual([]);
      const cerca = (await call('cerca', {}, beto.llave)).json;
      expect(cerca.amigos).toBe(1);
      expect(cerca.leyeron).toEqual([expect.objectContaining({ id: ana.id, libro: 'rom', libroNombre: 'Romanos', capitulos: [1, 8] })]);
      expect(cerca.juntos).toEqual([]);

      // La charla de Romanos 8 se abre a Beto solo después de leerlo.
      expect((await call('charlar', { libro: 'rom', capitulo: 8, texto: 'Ninguna condenación hay' }, ana.llave)).status).toBe(200);
      let charla = (await call('charla', { libro: 'rom', capitulo: 8 }, beto.llave)).json;
      expect(charla).toMatchObject({ leido: false, total: 1, mensajes: [] });
      expect((await call('charlar', { libro: 'rom', capitulo: 8, texto: 'Hola' }, beto.llave)).status).toBe(403);
      await call('leido', { libro: 'rom', capitulo: 8 }, beto.llave);
      charla = (await call('charla', { libro: 'rom', capitulo: 8 }, beto.llave)).json;
      expect(charla.leido).toBe(true);
      expect(charla.mensajes.map((m: { texto: string }) => m.texto)).toEqual(['Ninguna condenación hay']);
      const juntos = (await call('cerca', {}, beto.llave)).json.juntos;
      expect(juntos).toEqual([expect.objectContaining({ libro: 'rom', capitulo: 8, amigos: ['Ana'].map((n) => expect.stringContaining(n)), mensajes: 1 })]);

      // Con «compartir lecturas» apagado, sus amigos no ven lo que lee
      await call('compartirLecturas', { si: false }, beto.llave);
      await call('leido', { libro: 'gen', capitulo: 1 }, beto.llave);
      expect((await call('cerca', {}, ana.llave)).json.leyeron).toEqual([]);
      expect((await call('amigos', {}, beto.llave)).json.compartirLecturas).toBe(false);
    });

    it('reacciones con una línea: solo quien publicó ve quién y qué le dijo', async () => {
      const ana = await persona('Ana');
      const beto = await persona('Beto');
      await amigos(ana, beto);
      const { id } = (await call('publicar', { tipo: 'reflexion', audiencia: 'amigos', texto: 'Dios es fiel' }, ana.llave)).json;
      await call('meGusta', { id, reaccion: 'ore' }, beto.llave);
      await call('meGusta', { id, reaccion: 'ore', nota: 'Oré por tu semana' }, beto.llave);
      const [mia] = (await call('muro', { filtro: 'amigos' }, ana.llave)).json.publicaciones.filter((p: { id: string }) => p.id === id);
      expect(mia.reacciones).toEqual({ ore: 1 });
      const [suya] = (await call('muro', { filtro: 'amigos' }, beto.llave)).json.publicaciones.filter((p: { id: string }) => p.id === id);
      expect(suya.reacciones).toBeNull();
      expect(suya.miReaccion).toBe('ore');
      expect((await call('reacciones', { id }, ana.llave)).json.reacciones).toEqual([
        expect.objectContaining({ id: beto.id, reaccion: 'ore', nota: 'Oré por tu semana' }),
      ]);
      expect((await call('reacciones', { id }, beto.llave)).status).toBe(403);
    });
  });

  describe('grupos', () => {
    async function grupo(llave: string, plan?: Record<string, unknown>) {
      const { nombre } = unique('Célula');
      const r = await call('crearGrupo', { nombre, tipo: 'celula', plan }, llave);
      expect(r.status).toBe(200);
      const g = (await call('grupo', { grupo: r.json.id }, llave)).json.grupo;
      return { id: r.json.id as string, codigo: g.codigo as string, nombre };
    }

    it('crear con plan, invitar con el código, ver quién leyó y la meta de la semana', async () => {
      const ana = await persona('Ana');
      const beto = await persona('Beto');
      const g = await grupo(ana.llave, { libro: 'jhn', inicio: HOY, porDia: 2 });

      expect((await call('verInvitacion', { codigo: g.codigo.toLowerCase() })).json.grupo).toEqual({ nombre: g.nombre, tipo: 'celula', foto: null, miembros: 1 });
      expect((await call('grupo', { grupo: g.id }, beto.llave))).toEqual({ status: 403, json: { error: 'No perteneces a este grupo' } });
      expect((await call('unirse', { codigo: g.codigo.toLowerCase() }, beto.llave)).json.id).toBe(g.id);
      await call('unirse', { codigo: g.codigo }, beto.llave); // dos veces no duplica

      await call('leido', { libro: 'jhn', capitulo: 1 }, beto.llave);
      await call('leido', { libro: 'jhn', capitulo: 2 }, beto.llave);
      await call('leido', { libro: 'jhn', capitulo: 1 }, ana.llave); // le falta el 2

      const visto = (await call('grupo', { grupo: g.id }, ana.llave)).json.grupo;
      expect(visto).toMatchObject({
        tipo: 'celula',
        soyAdmin: true,
        plan: { libro: 'jhn', inicio: HOY, porDia: 2 },
        lectura: { libro: 'jhn', nombre: 'Juan', capitulos: [1, 2], estado: 'activo', dia: 1, total: 11 },
        semana: { dias: 2, meta: 10 },
      });
      expect(visto.miembros.map((m: Record<string, unknown>) => [m.id, m.rol, m.leyoHoy, m.soyYo])).toEqual([
        [ana.id, 'admin', false, true],
        [beto.id, 'miembro', true, false],
      ]);
      const resumen = (await call('yo', {}, beto.llave)).json.grupos;
      expect(resumen).toEqual([{ id: g.id, nombre: g.nombre, tipo: 'celula', foto: null, abierto: null, miembros: 2, leyeronHoy: 1, lectura: visto.lectura, soyAdmin: false, avisos: true }]);
    });

    it('el plan dice «pronto» antes de empezar y «terminado» después del último día', async () => {
      const ana = await persona('Ana');
      const futuro = await grupo(ana.llave, { libro: 'jhn', inicio: local(new Date(Date.now() + 3 * 86_400_000)) });
      expect((await call('grupo', { grupo: futuro.id }, ana.llave)).json.grupo.lectura).toMatchObject({ estado: 'pronto', capitulos: [], total: 21 });
      const pasado = await grupo(ana.llave, { libro: 'jhn', inicio: daysAgo(30), porDia: 1 });
      expect((await call('grupo', { grupo: pasado.id }, ana.llave)).json.grupo.lectura).toMatchObject({ estado: 'terminado', dia: 21 });
      const dia5 = await grupo(ana.llave, { libro: 'jhn', inicio: daysAgo(4), porDia: 3 });
      expect((await call('grupo', { grupo: dia5.id }, ana.llave)).json.grupo.lectura).toMatchObject({ capitulos: [13, 14, 15], dia: 5, total: 7 });
      const fin = await grupo(ana.llave, { libro: 'jhn', inicio: daysAgo(10), porDia: 2 });
      expect((await call('grupo', { grupo: fin.id }, ana.llave)).json.grupo.lectura).toMatchObject({ capitulos: [21], dia: 11 });

      expect((await call('crearGrupo', { nombre: 'X', plan: { libro: 'jhn', inicio: 'mañana' } }, ana.llave)).json.error).toBe('Fecha no válida');
      expect((await call('crearGrupo', { nombre: 'X', plan: { libro: 'jhn', inicio: HOY, porDia: 9 } }, ana.llave)).json.error).toBe('Ritmo no válido');
      expect((await call('crearGrupo', { nombre: 'X', plan: { libro: 'xyz', inicio: HOY } }, ana.llave)).json.error).toBe('Libro no válido');
    });

    it('un grupo puede seguir un reto de temporada: la lectura de cada fecha, el descanso y el final', async () => {
      const ana = await persona('Ana');
      const beto = await persona('Beto');
      const adviento = nextSeason(planById('adviento')!)!;
      const y = adviento.year;
      const g = await grupo(ana.llave, { reto: `adviento-${y}` });
      await call('unirse', { codigo: g.codigo }, beto.llave);
      const ver = (hoy: string, llave = ana.llave) => call('grupo', { grupo: g.id, hoy }, llave).then((r) => r.json.grupo);

      expect((await ver(`${y}-11-20`)).plan).toMatchObject({ libro: null, inicio: `${y}-12-01`, reto: `adviento-${y}` });
      expect((await ver(`${y}-11-20`)).lectura).toMatchObject({ estado: 'pronto', capitulos: [], dia: 0, total: 25, libro: 'gen', siguiente: 3, reto: `adviento-${y}` });

      // Día 3: 2 Samuel 7. Beto ya lo leyó; cuenta aunque lo haya leído otro día
      await call('leido', { libro: '2sa', capitulo: 7, hoy: `${y}-12-02` }, beto.llave);
      const dia3 = await ver(`${y}-12-03`);
      expect(dia3.lectura).toEqual({ libro: '2sa', nombre: '2 Samuel', capitulos: [7], estado: 'activo', dia: 3, total: 25, reto: `adviento-${y}` });
      expect(dia3.miembros.map((m: { leyoHoy: boolean }) => m.leyoHoy)).toEqual([false, true]);
      expect((await call('yo', { hoy: `${y}-12-03` }, beto.llave)).json.grupos[0]).toMatchObject({ leyeronHoy: 1, lectura: dia3.lectura });

      expect((await ver(`${y}-12-26`)).lectura).toMatchObject({ estado: 'terminado', capitulos: [], dia: 25 });

      // En Cuaresma, el primer domingo (cuatro días después del Miércoles de Ceniza) es de descanso
      const cuaresma = nextSeason(planById('cuaresma')!)!;
      const c = await grupo(ana.llave, { reto: `cuaresma-${cuaresma.year}` });
      const domingo = local(new Date(new Date(`${cuaresma.start}T12:00:00`).getTime() + 4 * 86_400_000));
      expect(new Date(`${domingo}T12:00:00`).getDay()).toBe(0);
      expect((await call('grupo', { grupo: c.id, hoy: domingo }, ana.llave)).json.grupo.lectura).toMatchObject({
        estado: 'descanso',
        capitulos: [],
        dia: 4,
        libro: 'mat',
        siguiente: 5,
      });

      // Cambiar el reto por un libro lo quita
      await call('editarGrupo', { grupo: g.id, nombre: g.nombre, tipo: 'celula', plan: { libro: 'jhn', inicio: HOY } }, ana.llave);
      expect((await call('grupo', { grupo: g.id }, ana.llave)).json.grupo.plan).toEqual({ libro: 'jhn', inicio: HOY, porDia: 1, reto: null });

      expect((await call('crearGrupo', { nombre: 'X', plan: { reto: 'carnaval-2026' } }, ana.llave)).json.error).toBe('Reto no válido');
      expect((await call('crearGrupo', { nombre: 'X', plan: { reto: 'juan-2026' } }, ana.llave)).json.error).toBe('Reto no válido');
      expect((await call('crearGrupo', { nombre: 'X', plan: { reto: `adviento-${y + 5}` } }, ana.llave)).json.error).toBe('Reto no válido');
    });

    it('un grupo o una pareja puede leer un plan de Zarza para leer con alguien (Juan en 21 días, 40 días de amor)', async () => {
      const ana = await persona('Ana');
      const g = await grupo(ana.llave, { propio: 'ZARZAMR', inicio: daysAgo(2) });
      expect((await call('grupo', { grupo: g.id }, ana.llave)).json.grupo.lectura).toMatchObject({
        libro: 'gen',
        capitulos: [29],
        estado: 'activo',
        dia: 3,
        total: 40,
        propio: { codigo: 'ZARZAMR', titulo: '40 días de amor', dia: 'Siete años que parecieron pocos días', pregunta: expect.stringMatching(/^Reto: /) },
      });
      const juan = await grupo(ana.llave, { propio: 'ZARZAJN', inicio: local(new Date(Date.now() + 2 * 86_400_000)) });
      expect((await call('grupo', { grupo: juan.id }, ana.llave)).json.grupo.lectura).toMatchObject({ estado: 'pronto', libro: 'jhn', siguiente: 1, total: 21 });
      // Se ve como un plan de la comunidad, aunque no esté en su tabla
      expect((await call('planVer', { codigo: 'ZARZAJN' })).json.plan).toMatchObject({ codigo: 'ZARZAJN', titulo: 'Juan en 21 días', autor: { nombre: 'Zarza' } });
    });

    it('solo quien administra edita, cambia el código o quita a alguien', async () => {
      const ana = await persona('Ana');
      const beto = await persona('Beto');
      const carla = await persona('Carla');
      const g = await grupo(ana.llave);
      await call('unirse', { codigo: g.codigo }, beto.llave);
      await call('unirse', { codigo: g.codigo }, carla.llave);

      expect((await call('editarGrupo', { grupo: g.id, nombre: 'Mío' }, beto.llave)).status).toBe(403);
      expect((await call('nuevoCodigo', { grupo: g.id }, beto.llave)).status).toBe(403);
      expect((await call('salir', { grupo: g.id, usuario: carla.id }, beto.llave)).status).toBe(403);

      await call('editarGrupo', { grupo: g.id, nombre: 'Familia Pérez', tipo: 'otro' }, ana.llave);
      expect((await call('grupo', { grupo: g.id }, beto.llave)).json.grupo).toMatchObject({ nombre: 'Familia Pérez', tipo: 'amigos' });

      const { codigo } = (await call('nuevoCodigo', { grupo: g.id }, ana.llave)).json;
      expect(codigo).not.toBe(g.codigo);
      expect((await call('verInvitacion', { codigo: g.codigo })).status).toBe(404);

      await call('salir', { grupo: g.id, usuario: carla.id }, ana.llave);
      expect((await call('grupo', { grupo: g.id }, carla.llave)).status).toBe(403);

      await call('hacerAdmin', { grupo: g.id, usuario: beto.id }, ana.llave);
      expect((await call('grupo', { grupo: g.id }, beto.llave)).json.grupo.soyAdmin).toBe(true);
    });

    it('si se va el último administrador pasa a serlo quien lleva más tiempo; sin nadie, el grupo se borra', async () => {
      const ana = await persona('Ana');
      const beto = await persona('Beto');
      const carla = await persona('Carla');
      const g = await grupo(ana.llave);
      await call('unirse', { codigo: g.codigo }, beto.llave);
      await call('unirse', { codigo: g.codigo }, carla.llave);

      await call('salir', { grupo: g.id }, ana.llave);
      const visto = (await call('grupo', { grupo: g.id }, beto.llave)).json.grupo;
      expect(visto.soyAdmin).toBe(true);
      expect(visto.miembros.map((m: { id: string; rol: string }) => [m.id, m.rol])).toEqual([
        [beto.id, 'admin'],
        [carla.id, 'miembro'],
      ]);

      // Borrar la cuenta también sale de los grupos y pasa la administración
      await call('borrarCuenta', {}, beto.llave);
      expect((await call('yo', {}, beto.llave)).status).toBe(401);
      expect((await call('grupo', { grupo: g.id }, carla.llave)).json.grupo.soyAdmin).toBe(true);

      await call('salir', { grupo: g.id }, carla.llave);
      expect((await call('verInvitacion', { codigo: g.codigo })).status).toBe(404);
    });

    it('notas compartidas en un versículo', async () => {
      const ana = await persona('Ana');
      const beto = await persona('Beto');
      const extra = await persona('Extraño');
      const g = await grupo(ana.llave);
      await call('unirse', { codigo: g.codigo }, beto.llave);

      const n1 = (await call('nuevaNota', { grupo: g.id, libro: 'jhn', capitulo: 3, versiculo: 16, texto: ' Amor ' }, ana.llave)).json.id;
      const n2 = (await call('nuevaNota', { grupo: g.id, libro: 'jhn', capitulo: 3, versiculo: 3, texto: 'Nacer' }, beto.llave)).json.id;
      await call('nuevaNota', { grupo: g.id, libro: 'rom', capitulo: 8, versiculo: 28, texto: 'Bien' }, beto.llave);
      expect((await call('nuevaNota', { grupo: g.id, libro: 'jhn', capitulo: 3, versiculo: 16, texto: 'x' }, extra.llave)).status).toBe(403);
      expect((await call('nuevaNota', { grupo: g.id, libro: 'jhn', capitulo: 3, versiculo: 16, texto: '' }, ana.llave)).json.error).toBe('Escribe la nota');

      const capitulo = (await call('notas', { grupo: g.id, libro: 'jhn', capitulo: 3 }, beto.llave)).json.notas;
      expect(capitulo.map((n: { id: string }) => n.id).sort()).toEqual([n1, n2].sort());
      const versiculo = (await call('notas', { libro: 'jhn', capitulo: 3, versiculo: 16 }, beto.llave)).json.notas;
      expect(versiculo).toHaveLength(1);
      expect(versiculo[0]).toMatchObject({ texto: 'Amor', autor: ana.nombre, mia: false, grupo: g.id, grupoNombre: g.nombre });
      expect((await call('notas', {}, beto.llave)).json.notas).toHaveLength(3);
      expect((await call('notas', {}, extra.llave)).json.notas).toEqual([]);

      expect((await call('borrarNota', { nota: n1 }, beto.llave)).status).toBe(403);
      await call('borrarNota', { nota: n2 }, ana.llave); // la administradora puede
      expect((await call('notas', { grupo: g.id, libro: 'jhn', capitulo: 3 }, ana.llave)).json.notas.map((n: { id: string }) => n.id)).toEqual([n1]);
    });

    it('peticiones de oración: orar una vez, marcarla respondida y borrarla', async () => {
      const ana = await persona('Ana');
      const beto = await persona('Beto');
      const extra = await persona('Extraño');
      const g = await grupo(ana.llave);
      await call('unirse', { codigo: g.codigo }, beto.llave);

      const p1 = (await call('nuevaPeticion', { grupo: g.id, texto: 'Por mi mamá' }, beto.llave)).json.id;
      const p2 = (await call('nuevaPeticion', { grupo: g.id, texto: 'Por el trabajo' }, beto.llave)).json.id;
      await call('orar', { peticion: p1 }, ana.llave);
      await call('orar', { peticion: p1 }, ana.llave);
      expect((await call('orar', { peticion: p1 }, extra.llave)).status).toBe(403);

      let lista = (await call('peticiones', { grupo: g.id }, ana.llave)).json.peticiones;
      expect(lista.find((p: { id: string }) => p.id === p1)).toMatchObject({ orando: 1, yoOrando: true, mia: false, autor: beto.nombre });

      await call('orar', { peticion: p1, orando: false }, ana.llave);
      expect((await call('editarPeticion', { peticion: p2, respondida: true }, extra.llave)).status).toBe(403);
      await call('editarPeticion', { peticion: p2, respondida: true }, beto.llave);
      lista = (await call('peticiones', { grupo: g.id }, ana.llave)).json.peticiones;
      // Las respondidas van al final
      expect(lista.map((p: { id: string; respondida: boolean; orando: number }) => [p.id, p.respondida, p.orando])).toEqual([
        [p1, false, 0],
        [p2, true, 0],
      ]);

      await call('editarPeticion', { peticion: p1, borrar: true }, ana.llave); // la administradora puede
      expect((await call('peticiones', { grupo: g.id }, beto.llave)).json.peticiones.map((p: { id: string }) => p.id)).toEqual([p2]);
      expect((await call('orar', { peticion: p1 }, ana.llave)).status).toBe(404);
    });

    it('guías del Taller compartidas con el grupo', async () => {
      const ana = await persona('Ana');
      const beto = await persona('Beto');
      const g = await grupo(ana.llave);
      await call('unirse', { codigo: g.codigo }, beto.llave);
      const id = (await call('compartirGuia', { grupo: g.id, titulo: 'Nacer de nuevo', pasaje: 'Juan 3:1-8', texto: '## Conexión' }, ana.llave)).json.id;
      expect((await call('guias', { grupo: g.id }, beto.llave)).json.guias).toEqual([
        expect.objectContaining({ id, titulo: 'Nacer de nuevo', pasaje: 'Juan 3:1-8', texto: '## Conexión', mia: false }),
      ]);
      expect((await call('borrarGuia', { guia: id }, beto.llave)).status).toBe(403);
      await call('borrarGuia', { guia: id }, ana.llave);
      expect((await call('guias', { grupo: g.id }, beto.llave)).json.guias).toEqual([]);
    });

    it('preguntas para la reunión: la IA las sugiere una vez y quedan guardadas', async () => {
      const ana = await persona('Ana');
      const g = await grupo(ana.llave);
      const before = aiRequests.length;
      const r1 = await call('preguntas', { grupo: g.id, libro: 'jhn', capitulo: 3 }, ana.llave);
      expect(r1.json.texto).toContain('¿Qué nos enseña este pasaje sobre Dios?');
      expect(aiRequests.length).toBe(before + 1);
      // La IA recibió el texto real del capítulo
      const sent = JSON.stringify(aiRequests.at(-1));
      expect(sent).toContain('Pasaje para la reunión: Juan 3');
      expect(sent).toContain(verse('rv1909', 'jhn', 3, 16).slice(0, 30));

      expect((await call('preguntas', { grupo: g.id, libro: 'jhn', capitulo: 3 }, ana.llave)).json).toEqual(r1.json);
      expect(aiRequests.length).toBe(before + 1);
      await call('preguntas', { grupo: g.id, libro: 'jhn', capitulo: 3, nuevas: true }, ana.llave);
      expect(aiRequests.length).toBe(before + 2);
    });
  });
});

describe.skipIf(!DB_URL)('/api/comunidades: amigos de Facebook que ya usan Zarza', () => {
  it('sugiere a los amigos de Facebook en los dos sentidos, y deja de hacerlo al ser amigos', async () => {
    const sql = postgres(DB_URL!, { max: 1, onnotice: () => {} });
    try {
      const [a, b, c] = [await persona('Ana Face'), await persona('Beto Face'), await persona('Ciro Face')];
      const fb = (p: { id: string }) => `fb-${p.id.slice(0, 8)}`;
      for (const p of [a, b, c]) {
        await sql`insert into cuentas_externas (proveedor, cuenta_id, usuario_id, nombre) values ('facebook', ${fb(p)}, ${p.id}, null)`;
      }
      // Solo Ana trajo su lista de Facebook (Beto la vinculó antes de pedir user_friends): basta con uno.
      await sql`insert into amigos_externos (usuario_id, proveedor, cuenta_id) values (${a.id}, 'facebook', ${fb(b)})`;

      type Sug = { id: string; origen?: string; grupo: string };
      const sugerencias = async (p: { llave: string }) => (await call<{ sugerencias: Sug[] }>('amigos', {}, p.llave)).json.sugerencias;

      expect((await sugerencias(a)).filter((s) => s.origen === 'facebook').map((s) => s.id)).toEqual([b.id]);
      expect((await sugerencias(b)).find((s) => s.id === a.id)?.origen).toBe('facebook');
      expect((await sugerencias(c)).some((s) => s.origen === 'facebook')).toBe(false);

      await amigos(a, b);
      expect((await sugerencias(a)).some((s) => s.id === b.id)).toBe(false);
    } finally {
      await sql.end();
    }
  });
});

describe.skipIf(!DB_URL)('/api/comunidades: videos de Zarza con reacciones y comentarios', () => {
  it('cada video de /cuidar es una publicación fuera del muro, con enlace público y comentarios', async () => {
    const sql = postgres(DB_URL!, { max: 1, onnotice: () => {} });
    const texto = `Video de prueba ${unique('v').nombre}`;
    const [m] = await sql<{ id: string }[]>`
      insert into zarza_medios (tipo, urls, texto, formato) values ('video', ${sql.json(['/fotos-prueba/v.mp4'])}, ${texto}, 'historia') returning id`;
    try {
      const ana = await persona('Ana Videos');
      const mas = await call<{ publicaciones: { id: string; tipo: string; texto: string; comentarios: number; datos: { medio?: string } }[] }>(
        'descubrir', {}, ana.llave);
      expect(mas.status).toBe(200);
      const v = mas.json.publicaciones.find((p) => p.datos.medio === m.id)!;
      expect(v).toBeTruthy();
      expect(v.id).not.toMatch(/^medio:/);
      expect(v.tipo).toBe('video');

      // Se reacciona y se comenta como cualquier publicación.
      expect((await call('meGusta', { id: v.id, si: true }, ana.llave)).status).toBe(200);
      expect((await call('comentar', { id: v.id, texto: '¡Qué bueno!' }, ana.llave)).status).toBe(200);
      const otra = await call<{ publicaciones: { id: string; miReaccion: string | null; comentarios: number }[] }>('descubrir', {}, ana.llave);
      const v2 = otra.json.publicaciones.find((p) => p.id === v.id)!;
      expect(v2.miReaccion).toBe('megusta');
      expect(v2.comentarios).toBe(1);
      // Una sola publicación por video, aunque se pida muchas veces.
      const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from publicaciones where clave = ${`medio:${m.id}`}`;
      expect(n).toBe(1);

      // Sin cuenta también se desliza (Mike, 2026-12-19): el video está, sin respuestas ni nombres de nadie, y
      // reaccionar sigue pidiendo cuenta.
      type Anon = { id: string; miReaccion: string | null; respuesta: unknown; amigosReaccion: unknown; autorOficial: boolean };
      const anon = await call<{ publicaciones: Anon[] }>('descubrir', {});
      expect(anon.status).toBe(200);
      const va = anon.json.publicaciones.find((p) => p.id === v.id)!;
      expect(va).toBeTruthy();
      expect(va.miReaccion).toBeNull();
      expect(va.respuesta).toBeNull();
      expect(anon.json.publicaciones.every((p) => p.autorOficial)).toBe(true);
      expect((await call('meGusta', { id: v.id, si: true })).status).toBe(401);

      // No sale en el muro.
      const muro = await call<{ publicaciones: { id: string }[] }>('muro', { filtro: 'todos' }, ana.llave);
      expect(muro.json.publicaciones.some((p) => p.id === v.id)).toBe(false);

      // El enlace público: sin cuenta, solo el video; con cuenta, también su publicación.
      const libre = await call<{ medio: { urls: string[]; texto: string }; publicacion: unknown }>('videoZarza', { id: m.id });
      expect(libre.status).toBe(200);
      expect(libre.json.medio.texto).toBe(texto);
      expect(libre.json.publicacion).toBeNull();
      const conCuenta = await call<{ publicacion: { id: string } }>('videoZarza', { id: m.id }, ana.llave);
      expect(conCuenta.json.publicacion.id).toBe(v.id);
      expect((await call('videoZarza', { id: '00000000-0000-0000-0000-000000000000' })).status).toBe(404);
    } finally {
      await sql`delete from publicaciones where datos->>'medio' = ${m.id}`;
      await sql`delete from zarza_medios where id = ${m.id}`;
      await sql.end();
    }
  });

  it('vida sin números: amigos por nombre, presencia, respuesta destacada, Hoy y quién lee ahora', async () => {
    const ana = await persona('Ana');
    const beto = await persona('Beto');
    const caro = await persona('Caro');
    await amigos(ana, beto);
    const id = (await call('publicar', { tipo: 'pregunta', audiencia: 'todos', texto: '¿Qué te habló hoy?' }, ana.llave)).json.id;
    await call('meGusta', { id, reaccion: 'amen' }, beto.llave);
    await call('meGusta', { id, reaccion: 'ore' }, caro.llave);
    await call('comentar', { id, texto: 'Que Dios no se cansa de mí' }, caro.llave);

    // Caro no es amiga de Beto: ve que alguien reaccionó (presencia), sin nombre ni número.
    const deCaro = (await call('publicacion', { id }, caro.llave)).json.publicacion;
    expect(deCaro.amigosReaccion ?? []).toEqual([]);
    expect(deCaro.presencia).toMatchObject({ varias: false });
    expect(deCaro.respuesta).toMatchObject({ texto: 'Que Dios no se cansa de mí', amigo: false });
    // Ana (la autora) ve a su amigo Beto por nombre.
    const deAna = (await call('publicacion', { id }, ana.llave)).json.publicacion;
    expect(deAna.amigosReaccion).toEqual([{ nombre: beto.nombre.split(' ')[0], reaccion: 'amen' }]);
    expect(deAna.presencia).toMatchObject({ varias: true });

    // Hoy: Ana ayudó a dos personas esta semana; sin cuenta solo salen los números de todos.
    const hoy = (await call('comunidadHoy', {}, ana.llave)).json;
    expect(hoy.ayudaste).toBe(2);
    expect(hoy.numeros).toMatchObject({ leyeron: expect.any(Number), oraron: expect.any(Number) });
    const anonimo = await call('comunidadHoy', {});
    expect(anonimo.status).toBe(200);
    expect(anonimo.json.zarza).toBeNull();

    // Leyendo contigo: dos teléfonos en Juan 3 se ven, y al salir se dejan de ver.
    const uno = (await call('latido', { libro: 'jhn', capitulo: 3, token: 'aaaaaaaa11' })).json;
    expect(uno.otros).toBe(0);
    expect((await call('latido', { libro: 'jhn', capitulo: 3, token: 'bbbbbbbb22' })).json.otros).toBe(1);
    await call('latido', { libro: 'jhn', capitulo: 3, token: 'aaaaaaaa11', salir: true });
    expect((await call('latido', { libro: 'jhn', capitulo: 3, token: 'bbbbbbbb22' })).json.otros).toBe(0);
    expect((await call('latido', { libro: 'JHN; drop', capitulo: 3, token: 'x' })).status).toBe(400);

    // Cuántos van en cada plan: sin cuenta, solo planes con 3 o más personas.
    const planes = await call('enPlanes', {});
    expect(planes.status).toBe(200);
    expect(Object.values(planes.json.planes).every((n) => (n as number) >= 3)).toBe(true);
  });
});
