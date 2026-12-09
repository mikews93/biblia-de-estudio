// «Iniciar sesión con Apple» nativo en el iPhone (appleNonce + entrarAppleNativo de /api/comunidades) contra un
// Postgres de verdad. Las llaves públicas de Apple se sirven desde un servidor local con una llave RSA de prueba.
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { beforeAll, describe, expect, it } from 'vitest';

import { client, DB_URL, ensureSchema, Post, prepareEnv, unique } from './helpers';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'prueba', alg: 'RS256', use: 'sig' };
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

function tokenApple(sub: string, nonce: string, correo?: string) {
  const ahora = Math.floor(Date.now() / 1000);
  const claims = { iss: 'https://appleid.apple.com', aud: 'com.migueblanco.zarza', iat: ahora, exp: ahora + 600, sub, nonce: sha(nonce), ...(correo ? { email: correo, email_verified: 'true' } : {}) };
  const data = `${b64({ alg: 'RS256', kid: 'prueba' })}.${b64(claims)}`;
  return `${data}.${sign('RSA-SHA256', Buffer.from(data), privateKey).toString('base64url')}`;
}

let call: ReturnType<typeof client>;
/** Lo que el servidor de Zarza le pidió a la API de Apple (simulada). */
const pedidos: { ruta: string; datos: URLSearchParams }[] = [];

beforeAll(async () => {
  const server = createServer((req, res) => {
    if (req.url === '/keys') return res.end(JSON.stringify({ keys: [jwk] }));
    let cuerpo = '';
    req.on('data', (c) => (cuerpo += c));
    req.on('end', () => {
      const datos = new URLSearchParams(cuerpo);
      pedidos.push({ ruta: req.url ?? '', datos });
      res.end(req.url === '/auth/token' ? JSON.stringify({ refresh_token: `refresh-${datos.get('code')}` }) : '');
    });
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.AUTH_APPLE_JWKS_URL = `${base}/keys`;
  process.env.AUTH_APPLE_API_URL = base;
  process.env.AUTH_APPLE_TEAM_ID = 'EQUIPO1234';
  process.env.AUTH_APPLE_KEY_ID = 'LLAVE12345';
  process.env.AUTH_APPLE_PRIVATE_KEY = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
  process.env.AUTH_SECRET = 'secreto-de-prueba';
  await prepareEnv();
  const { POST } = (await import('../../api/comunidades')) as { POST: Post };
  call = client(POST, '2026-12-09');
  if (DB_URL) await ensureSchema(POST);
});

/** Lo que hace la app en el iPhone: pide el nonce, Apple firma su SHA-256 y se manda el token. */
async function entrarConApple(sub: string, extra: { correo?: string; nombre?: string; modo?: string; llave?: string; codigo?: string } = {}) {
  const n = (await call<{ nonce: string; hash: string; hasta: number; firma: string }>('appleNonce')).json;
  expect(n.hash).toBe(sha(n.nonce));
  return call<{ usuario: { id: string; nombre: string }; llave?: string; error?: string }>(
    'entrarAppleNativo',
    { token: tokenApple(sub, n.nonce, extra.correo), codigo: extra.codigo, nombre: extra.nombre, modo: extra.modo, nonce: n.nonce, hasta: n.hasta, firma: n.firma },
    extra.llave,
  );
}

describe.skipIf(!DB_URL)('/api/comunidades: Apple nativo', () => {
  it('dice que el iPhone puede entrar con Apple aunque falte el viaje web', async () => {
    expect((await call('proveedores')).json.appleNativo).toBe(true);
  });

  it('crea la cuenta la primera vez y vuelve a la misma después', async () => {
    const sub = `apple.${unique('a').nombre}`;
    const primera = await entrarConApple(sub, { nombre: 'Ana Apple' });
    expect(primera.status).toBe(200);
    expect(primera.json.llave).toBeTruthy();
    expect(primera.json.usuario.nombre).toBe('Ana Apple');
    const otra = await entrarConApple(sub);
    expect(otra.json.usuario.id).toBe(primera.json.usuario.id);
  });

  it('entra en la cuenta que ya tiene el mismo correo comprobado por Apple', async () => {
    const { nombre, correo } = unique('correo');
    const reg = await call<{ usuario: { id: string } }>('registrarse', { nombre, correo, clave: 'clave-segura' });
    const r = await entrarConApple(`apple.${nombre}`, { correo });
    expect(r.json.usuario.id).toBe(reg.json.usuario.id);
  });

  it('conecta Apple a la cuenta abierta', async () => {
    const { nombre } = unique('conectar');
    const reg = await call<{ usuario: { id: string }; llave: string }>('registrarse', { nombre });
    const r = await entrarConApple(`apple.${nombre}`, { modo: 'conectar', llave: reg.json.llave });
    expect(r.status).toBe(200);
    expect(r.json.llave).toBeUndefined();
    expect((await entrarConApple(`apple.${nombre}`)).json.usuario.id).toBe(reg.json.usuario.id);
  });

  it('rechaza un token con nonce ajeno o un nonce inventado', async () => {
    const n = (await call<{ nonce: string; hasta: number; firma: string }>('appleNonce')).json;
    const ajeno = await call('entrarAppleNativo', { token: tokenApple('apple.x', 'otro'), nonce: n.nonce, hasta: n.hasta, firma: n.firma });
    expect(ajeno.status).toBe(401);
    const inventado = await call('entrarAppleNativo', { token: tokenApple('apple.x', 'otro'), nonce: 'otro', hasta: n.hasta, firma: n.firma });
    expect(inventado.status).toBe(410);
  });

  it('al borrar la cuenta revoca en Apple el token que dio el código', async () => {
    const sub = `apple.${unique('borrar').nombre}`;
    const r = await entrarConApple(sub, { codigo: `codigo-${sub}` });
    const cambio = pedidos.find((p) => p.ruta === '/auth/token' && p.datos.get('code') === `codigo-${sub}`);
    expect(cambio?.datos.get('client_id')).toBe('com.migueblanco.zarza');
    expect(cambio?.datos.get('client_secret')?.split('.')).toHaveLength(3);
    expect((await call('borrarCuenta', {}, r.json.llave)).status).toBe(200);
    const revocado = pedidos.find((p) => p.ruta === '/auth/revoke' && p.datos.get('token') === `refresh-codigo-${sub}`);
    expect(revocado?.datos.get('token_type_hint')).toBe('refresh_token');
  });
});
