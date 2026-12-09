// «Iniciar sesión con Apple» nativo en el iPhone (expo-apple-authentication). La app muestra la hoja de Apple y
// manda aquí el identityToken que Apple le entrega: un JWT firmado por Apple (RS256) con la persona en `sub`.
// Se comprueba con las llaves públicas de Apple, sin dependencias, y que fue emitido para esta app (aud = el bundle id).
//
// El `sub` de Apple es el mismo para todas las apps y Services ID del mismo equipo de Apple Developer: quien entró
// con Apple en la web (Auth.js, Services ID com.migueblanco.zarza.web) cae en la misma cuenta de Zarza en el iPhone.
//
// No necesita variables: el bundle id de la app es AUTH_APPLE_BUNDLE_ID o com.migueblanco.zarza.

import { createHash, createHmac, createPublicKey, randomBytes, timingSafeEqual, verify } from 'node:crypto';

export const APPLE_ISS = 'https://appleid.apple.com';
const JWKS_URL = env('AUTH_APPLE_JWKS_URL') ?? 'https://appleid.apple.com/auth/keys';
/** Los bundle id (y Services ID) que pueden entrar con el token. */
export const APPLE_AUDIENCIAS = (env('AUTH_APPLE_BUNDLE_ID') ?? 'com.migueblanco.zarza').split(',').map((s) => s.trim()).filter(Boolean);

function env(k: string) {
  return process.env[k] || undefined;
}

type Jwk = { kid: string; kty: string; alg?: string; n: string; e: string };
let llaves: { at: number; keys: Jwk[] } | null = null;

async function llavesApple(forzar = false): Promise<Jwk[]> {
  if (!forzar && llaves && Date.now() - llaves.at < 6 * 3600_000) return llaves.keys;
  const res = await fetch(JWKS_URL, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Apple JWKS ${res.status}`);
  const { keys } = (await res.json()) as { keys: Jwk[] };
  llaves = { at: Date.now(), keys };
  return keys;
}

export type ClaimsApple = {
  iss: string;
  aud: string;
  exp: number;
  iat: number;
  sub: string;
  email?: string;
  email_verified?: boolean | string;
  is_private_email?: boolean | string;
  nonce?: string;
};

export class TokenAppleInvalido extends Error {}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/**
 * Comprueba el identityToken de Apple y devuelve sus datos. `nonce` es el que la app generó: a Apple se le pasó su
 * SHA-256 y el token lo trae en el claim nonce, así que un token robado de otra entrada no sirve. Lanza
 * TokenAppleInvalido si algo no cuadra.
 */
export async function verificarTokenApple(token: string, nonce: string | null, ahora = Date.now()): Promise<ClaimsApple> {
  const partes = token.split('.');
  if (partes.length !== 3) throw new TokenAppleInvalido('formato');
  const [h, p, s] = partes;
  let header: { alg?: string; kid?: string };
  let claims: ClaimsApple;
  try {
    header = JSON.parse(Buffer.from(h, 'base64url').toString());
    claims = JSON.parse(Buffer.from(p, 'base64url').toString());
  } catch {
    throw new TokenAppleInvalido('formato');
  }
  if (header.alg !== 'RS256' || !header.kid) throw new TokenAppleInvalido('algoritmo');
  let jwk = (await llavesApple()).find((k) => k.kid === header.kid);
  // Apple rota sus llaves: si no está, se piden otra vez.
  if (!jwk) jwk = (await llavesApple(true)).find((k) => k.kid === header.kid);
  if (!jwk) throw new TokenAppleInvalido('llave');
  const llave = createPublicKey({ key: { kty: jwk.kty, n: jwk.n, e: jwk.e }, format: 'jwk' });
  if (!verify('RSA-SHA256', Buffer.from(`${h}.${p}`), llave, Buffer.from(s, 'base64url'))) throw new TokenAppleInvalido('firma');
  if (claims.iss !== APPLE_ISS) throw new TokenAppleInvalido('emisor');
  if (!APPLE_AUDIENCIAS.includes(claims.aud)) throw new TokenAppleInvalido('audiencia');
  const seg = Math.floor(ahora / 1000);
  if (typeof claims.exp !== 'number' || claims.exp < seg - 60) throw new TokenAppleInvalido('vencido');
  if (!claims.sub) throw new TokenAppleInvalido('persona');
  if (nonce !== null && claims.nonce !== sha256(nonce)) throw new TokenAppleInvalido('nonce');
  return claims;
}

// El nonce lo da el servidor, firmado y con 10 minutos de vida: la app pasa a Apple su SHA-256 (la app no tiene
// con qué calcularlo sin sumar un módulo nativo) y luego devuelve el nonce, la hora y la firma junto al token.
const NONCE_MIN = 10;

export function nuevoNonceApple(secreto: string, ahora = Date.now()) {
  const nonce = randomBytes(24).toString('base64url');
  const hasta = ahora + NONCE_MIN * 60_000;
  return { nonce, hash: sha256(nonce), hasta, firma: firmarNonce(secreto, nonce, hasta) };
}

function firmarNonce(secreto: string, nonce: string, hasta: number) {
  return createHmac('sha256', secreto).update(`apple-nonce:${nonce}:${hasta}`).digest('base64url');
}

/** Si el nonce lo dio este servidor y no ha vencido. */
export function nonceAppleValido(secreto: string, nonce: unknown, hasta: unknown, firma: unknown, ahora = Date.now()) {
  if (typeof nonce !== 'string' || typeof firma !== 'string' || typeof hasta !== 'number') return false;
  if (hasta < ahora || hasta > ahora + NONCE_MIN * 60_000 + 60_000) return false;
  const esperada = Buffer.from(firmarNonce(secreto, nonce, hasta));
  const dada = Buffer.from(firma);
  return esperada.length === dada.length && timingSafeEqual(esperada, dada);
}

const APPLE_API = env('AUTH_APPLE_API_URL') ?? 'https://appleid.apple.com';

/**
 * Cambia el authorizationCode que da la hoja de Apple por un refresh token, para poder revocarlo si la persona borra
 * su cuenta. Sin llave de Apple en el servidor, o si Apple no responde, devuelve null: entrar no depende de esto.
 */
export async function tokenDeCodigoApple(codigo: string, cliente: string, secreto: string): Promise<string | null> {
  try {
    const res = await fetch(`${APPLE_API}/auth/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: cliente, client_secret: secreto, code: codigo, grant_type: 'authorization_code' }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Apple token ${res.status}`);
    return ((await res.json()) as { refresh_token?: string }).refresh_token ?? null;
  } catch (err) {
    console.error('entrar: código de Apple', err instanceof Error ? err.message : err);
    return null;
  }
}

/** Revoca en Apple el acceso de Zarza a la cuenta de la persona (al borrar su cuenta). Nunca lanza. */
export async function revocarApple(token: string, cliente: string, secreto: string) {
  try {
    const res = await fetch(`${APPLE_API}/auth/revoke`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: cliente, client_secret: secreto, token, token_type_hint: 'refresh_token' }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Apple revoke ${res.status}`);
    return true;
  } catch (err) {
    console.error('borrar cuenta: revocar Apple', err instanceof Error ? err.message : err);
    return false;
  }
}
