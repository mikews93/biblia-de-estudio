/**
 * Fallos que no son de Zarza. Los usan la app (src/lib/errores.ts, para no mandarlos) y el servidor (api/_errores.ts,
 * para no guardarlos ni avisar con «Un fallo nuevo» aunque los mande una versión vieja de la app).
 *
 * En la web corre más código que el nuestro: billeteras cripto que inyectan window.ethereum, extensiones del navegador,
 * los navegadores dentro de Instagram, Facebook o TikTok, traductores, bloqueadores. Cuando ese código se rompe, el
 * navegador lo cuenta a la página como si fuera de ella. Zarza no puede evitar que pase (es código de la persona, no
 * nuestro) ni arreglarlo, así que solo se deja de avisar.
 *
 * Dos señales, y basta una:
 * - La pila (web): si dice de qué archivos viene y ninguno es de Zarza, no es nuestro.
 * - El mensaje: nombra algo que solo existe porque lo inyectó otro (window.ethereum, __gCrWeb, tronWeb…).
 */

/** Cosas que inyectan billeteras, navegadores dentro de apps y extensiones. Zarza no usa ninguna. */
const INYECTADO = new RegExp(
  [
    'ethereum',
    '\\bweb3\\b',
    'solana',
    'phantom',
    'tronWeb',
    'tronLink',
    'trustwallet',
    'coinbaseWallet',
    'okxwallet',
    'bitkeep',
    '__gCrWeb', // Chrome de iPhone
    '__firefox__', // Firefox de iPhone
    'webkit\\.messageHandlers', // puentes de apps con WKWebView
    '_AutofillCallbackHandler', // navegador de Facebook/Instagram
    '__AutoFillPopupClose__',
    'instantSearchSDKJSBridge', // navegador de Google
    'zaloJSV2',
    'TTWebView|ttjsb|bytedance:', // navegador de TikTok
    'Telegram\\.WebView',
    'ucbrowser|UCShellJava',
    'MyAppGetLinkHREFAtPoint|MyAppGetHTMLElementsAtPoint',
    'vid_mate_check',
    'translate\\.goog|__google_translate',
    'grammarly',
    'jQuery is not defined|\\$ is not defined', // scripts de páginas guardadas o extensiones: Zarza no usa jQuery
  ].join('|'),
  'i',
);

/** Esquemas de extensiones y código que no tiene archivo propio. */
const EXTENSION = /(chrome|moz|safari|safari-web|ms-browser)-extension:|webkit-masked-url:|user-script:|extensions::/i;

/** Un renglón de la pila que viene de los archivos de Zarza. */
const NUESTRO = /\/_expo\/static\/|\/sw\.js\b|zarzabiblia\.com|migueblanco\.com|\.vercel\.app|localhost|127\.0\.0\.1/i;

/** Un renglón de la pila que dice de qué archivo viene. */
const CON_ARCHIVO = /\b[a-z][\w+.-]*:\/\/\S+|\S+\.(js|mjs|tsx?)\b/i;

export type Fallo = { plataforma: string; mensaje: string; pila: string };

/** Los renglones de la pila que dicen de qué archivo vienen (sin el primero, que en Chrome repite el mensaje). */
function archivos(pila: string, mensaje: string) {
  const inicio = mensaje.slice(0, 20);
  return pila
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !(inicio && l.startsWith(inicio)) && CON_ARCHIVO.test(l));
}

/** true si el fallo no viene del código de Zarza. */
export function esAjeno({ plataforma, mensaje, pila }: Fallo) {
  if (EXTENSION.test(pila) && !archivos(pila, mensaje).some((l) => NUESTRO.test(l))) return true;
  if (INYECTADO.test(mensaje)) return true;
  // La pila solo se mira en la web: en el teléfono todo el código viene de un solo archivo (index.android.bundle…).
  if (plataforma !== 'web') return false;
  const lineas = archivos(pila, mensaje);
  return lineas.length > 0 && !lineas.some((l) => NUESTRO.test(l));
}
