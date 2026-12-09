// «Iniciar sesión con Apple» nativo (api/_appleNativo.ts): el token de Apple se comprueba con sus llaves públicas,
// para esta app y con el nonce que dio el servidor. Las llaves de Apple se simulan con una llave RSA local.
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { nonceAppleValido, nuevoNonceApple, TokenAppleInvalido, verificarTokenApple } from '../api/_appleNativo';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'prueba', alg: 'RS256', use: 'sig' };
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

function token(claims: Record<string, unknown>, kid = 'prueba') {
  const data = `${b64({ alg: 'RS256', kid })}.${b64(claims)}`;
  return `${data}.${sign('RSA-SHA256', Buffer.from(data), privateKey).toString('base64url')}`;
}
const ahora = Math.floor(Date.now() / 1000);
const base = { iss: 'https://appleid.apple.com', aud: 'com.migueblanco.zarza', iat: ahora, exp: ahora + 600, sub: '001234.abcd', email: 'ana@icloud.com', email_verified: 'true', nonce: sha('n1') };

beforeAll(() => {
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ keys: [jwk] })));
});
afterEach(() => vi.clearAllMocks());

describe('verificarTokenApple', () => {
  it('acepta un token de Apple para Zarza con su nonce', async () => {
    const c = await verificarTokenApple(token(base), 'n1');
    expect(c.sub).toBe('001234.abcd');
    expect(c.email).toBe('ana@icloud.com');
  });

  it('rechaza otra app, otro emisor, vencido, otro nonce o firma cambiada', async () => {
    await expect(verificarTokenApple(token({ ...base, aud: 'com.otra.app' }), 'n1')).rejects.toThrow(TokenAppleInvalido);
    await expect(verificarTokenApple(token({ ...base, iss: 'https://otro' }), 'n1')).rejects.toThrow(TokenAppleInvalido);
    await expect(verificarTokenApple(token({ ...base, exp: ahora - 3600 }), 'n1')).rejects.toThrow(TokenAppleInvalido);
    await expect(verificarTokenApple(token(base), 'n2')).rejects.toThrow(TokenAppleInvalido);
    const [h, , s] = token(base).split('.');
    await expect(verificarTokenApple(`${h}.${b64({ ...base, sub: 'otra' })}.${s}`, 'n1')).rejects.toThrow(TokenAppleInvalido);
    await expect(verificarTokenApple(token(base, 'desconocida'), 'n1')).rejects.toThrow(TokenAppleInvalido);
  });
});

describe('nonce firmado', () => {
  it('vale solo el que dio el servidor y antes de vencer', () => {
    const n = nuevoNonceApple('secreto');
    expect(n.hash).toBe(sha(n.nonce));
    expect(nonceAppleValido('secreto', n.nonce, n.hasta, n.firma)).toBe(true);
    expect(nonceAppleValido('otro', n.nonce, n.hasta, n.firma)).toBe(false);
    expect(nonceAppleValido('secreto', 'cambiado', n.hasta, n.firma)).toBe(false);
    expect(nonceAppleValido('secreto', n.nonce, n.hasta, n.firma, n.hasta + 1)).toBe(false);
  });
});
