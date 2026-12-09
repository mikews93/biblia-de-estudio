// «Iniciar sesión con Apple» nativo en el iPhone (expo-apple-authentication): la hoja de Apple con Face ID, sin
// abrir el navegador. Apple lo espera así en iOS (regla 4.8 de la App Store y su guía de diseño). El servidor
// comprueba el token en entrarAppleNativo (api/_appleNativo.ts).

import * as AppleAuthentication from 'expo-apple-authentication';

export type CredencialApple = { token: string; nombre: string; codigo: string | null };

export async function appleNativoDisponible(): Promise<boolean> {
  return AppleAuthentication.isAvailableAsync().catch(() => false);
}

/** Abre la hoja de Apple con el SHA-256 del nonce que dio el servidor. null si la persona la cerró. */
export async function pedirCredencialApple(hash: string): Promise<CredencialApple | null> {
  try {
    const c = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hash,
    });
    if (!c.identityToken) throw new Error('Apple no respondió. Inténtalo de nuevo.');
    // Apple da el nombre solo la primera vez que la persona entra a Zarza.
    const nombre = c.fullName ? AppleAuthentication.formatFullName(c.fullName).trim() : '';
    return { token: c.identityToken, nombre, codigo: c.authorizationCode ?? null };
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return null;
    throw e;
  }
}
