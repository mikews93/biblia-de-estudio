// Las claves con que Zarza cuenta su uso sin saber de quién (Mike, 2026-12-11: «saber si usan la app y demás cosas»).
// Lo comparten el teléfono (src/lib/medir.ts) y el servidor (api/_uso.ts): el servidor solo acepta estas claves, así
// nadie llena la tabla con lo que quiera.
//
// Cada clave se cuenta una sola vez por aparato y por día (o por semana o mes en las de apertura), así la suma de un
// día es «cuántas personas», no «cuántas veces», sin guardar quién es quién. Ver docs/uso-anonimo.md.

import { claveToqueValida } from './toquesClaves';
import { claveComunidadValida } from './comunidadClaves';
import { BOOK_SLUGS } from './routes';
import { catalogo } from './todo';

export const PLATAFORMAS = ['web', 'pwa', 'android', 'ios'] as const;
export type Plataforma = (typeof PLATAFORMAS)[number];

/** Días desde la primera vez que se avisa (retención al día 1, 7 y 30, sin seguir a nadie). */
export const EDADES = [1, 7, 30] as const;

/** Las pantallas que se cuentan: el primer tramo de la ruta (src/app). Lo de un libro de la Biblia es «lector». */
export const PANTALLAS = [
  'hoy', 'lector', 'acerca', 'amigo', 'apologetica', 'buscar', 'circulo', 'comparar', 'comunidades', 'concordancia',
  'conexiones', 'cuenta', 'cuidar', 'descargas', 'despertador', 'despertar', 'diario', 'diccionario', 'entrar', 'evento',
  'eventos', 'exportar', 'ficha', 'fuentes', 'genealogia', 'gracias', 'grupos', 'herejias', 'historia', 'hombres', 'i',
  'iglesia', 'instalar', 'invitar', 'jovenes', 'libros', 'mapa', 'mapa-mental', 'mi-ano', 'mis-temas', 'propositos', 'modo', 'ninos', 'para-ti',
  'notas', 'notificaciones', 'objeto', 'ocasiones', 'palabras', 'pareja', 'planes', 'podcast', 'preguntar', 'privacidad',
  'promesas', 'recibidos', 'recorrido', 'recorridos', 'recuperar', 'registro', 'repaso', 'sellos', 'semana', 'sermones',
  'sostener', 'taller', 'tarjetas', 'terminos', 'todo', 'unirse', 'video', 'vivo', 'vuelta',
] as const;

/** Lo que se hace y no es una pantalla: leer, escuchar, compartir. Las funciones de «Todo en Zarza» se suman solas. */
export const ACCIONES = [
  'leer-capitulo', 'escuchar-lectura', 'escuchar-dramatizado', 'escuchar-podcast', 'escuchar-original', 'compartir-imagen',
  // El aviso para llevarse la app desde la web (src/components/InvitarApp.tsx): cuántos lo ven, lo abren o lo cierran.
  'invitar-app-ver', 'invitar-app-abrir', 'invitar-app-cerrar',
  // El devocional guiado: cuántos lo abren y cuántos lo terminan (guardan la entrada de Mi diario).
  'devocional-abrir', 'devocional-terminar',
  // Dónde se vio cada invitación a sembrar (y «Ahora no»), para saber cuál funciona.
  'sembrar-hoy', 'sembrar-podcast', 'sembrar-aviso', 'sembrar-ahora-no',
  // Hasta qué paso llegan (src/components/Devotional.tsx): Aquiétate → Lee → Medita → Vive → Ora, y si la IA falló (o por qué no salió).
  'devocional-lee', 'devocional-medita', 'devocional-vive', 'devocional-ora', 'devocional-ia-fallo',
  // Lo que no es un fallo de la IA: sin cuenta en un pasaje sin preparar, sin conexión o el tope del día.
  'devocional-sin-cuenta', 'devocional-sin-red', 'devocional-tope',
  // El proceso entero, para la tasa de abandono de Quilate (`abandono:devocional`).
  'devocional',
  // Muros con candado (src/lib/muroTexto.ts): cuántos los ven, tocan, escriben y abren lo de los demás, por lugar.
  ...(['dev', 'cap', 'ora', 'zarza'] as const).flatMap((t) => [`muro-${t}-ver`, `muro-${t}-tocar`, `muro-${t}-escribir`, `muro-${t}-leer`] as const),
] as const;

/**
 * Embudos para Quilate (su ADR 0012, Mike 2026-12-18: «este dato del uso también tendríamos que actualizarlo en
 * Quilate»): `paso:<embudo>:<n>-<paso>`, el número da el orden. Cada aparato avisa una vez al día cada paso al que llegó.
 */
export const EMBUDOS: Record<string, readonly string[]> = {
  devocional: ['1-aquietate', '2-lee', '3-medita', '4-vive', '5-ora', '6-amen'],
  // El camino de un aporte (src/lib/sembrarTexto.ts): vio una invitación, la abrió, eligió cuánto y volvió a /gracias.
  sembrar: ['1-invito', '2-abrio', '3-eligio', '4-volvio'],
  // Invitar a un grupo o a la pareja (src/lib/unirsePendiente.ts): quien lo crea y lo comparte (en su aparato), y quien
  // abre el enlace y se une (en el suyo). Así se ve si la gente no invita o si invita y el otro no llega.
  grupo: ['1-creo', '2-compartio', '3-abrio', '4-se-unio'],
  pareja: ['1-creo', '2-compartio', '3-abrio', '4-acepto'],
};

/** Procesos que se pueden dejar a medias: `abandono:<proceso>`, junto a `funcion:<proceso>` (los que terminan). */
export const ABANDONOS = ['devocional'] as const;

/** Lo que salió mal en el teléfono (sin el detalle, que va a /cuidar → Fallos). */
export const TRABAS = ['fallo', 'pantalla-rota'] as const;

const LIBROS = new Set(Object.values(BOOK_SLUGS));
const SET_PANTALLAS = new Set<string>(PANTALLAS);
let funciones: Set<string> | null = null;
const FUNCIONES = () =>
  (funciones ??= new Set([...catalogo({ book: 'x', chapter: 1 }).flatMap((g) => g.funciones.map((f) => f.id)), ...ACCIONES]));

/** «/juan/3» → lector, «/» → hoy, «/taller/123» → taller. Lo que no está en la lista no se cuenta. */
export function pantallaDeRuta(ruta: string): string | null {
  const primero = ruta.split(/[?#]/)[0].split('/').filter(Boolean)[0];
  if (!primero) return 'hoy';
  const tramo = decodeURIComponent(primero).toLowerCase();
  if (LIBROS.has(tramo)) return 'lector';
  return SET_PANTALLAS.has(tramo) ? tramo : null;
}

const PERIODO = /^app:abierta:(dia|semana|mes):(web|pwa|android|ios)$/;
const NUEVO = /^app:nuevo:(web|pwa|android|ios)$/;
const VERSION = /^version:(?:(?:web|pwa):[0-9a-f]{7}|(?:android|ios):\d{1,3}(?:-\d{1,4}){1,3}(?::[0-9a-f]{7})?)$/;

/**
 * Con qué versión se abrió la app hoy, para el porcentaje de adopción de Quilate (su ADR 0013; Mike, 2026-12-20).
 * Nativa: la versión de la tienda (1.0.11 → «1-0-11») y el commit de lo que corre (cambia con cada actualización).
 * Web: el commit publicado. Sin nada que la distinga, no se manda.
 */
export function claveDeVersion(plataforma: Plataforma, numero: string, commit: string): string | null {
  const corto = /^[0-9a-f]{7}/i.test(commit) ? commit.slice(0, 7).toLowerCase() : '';
  const clave = plataforma === 'web' || plataforma === 'pwa'
    ? corto && `version:${plataforma}:${corto}`
    : /^\d+(\.\d+)+$/.test(numero) && `version:${plataforma}:${numero.replaceAll('.', '-')}${corto ? `:${corto}` : ''}`;
  return clave && VERSION.test(clave) ? clave : null;
}
const EDAD = new RegExp(`^app:edad:(${EDADES.join('|')}):(web|pwa|android|ios)$`);

/**
 * En qué aparato se abre la web (Mike, 2026-12-22: Zarza aún no está en la App Store, así que quien tiene iPhone la usa
 * en Safari o la pone en la pantalla de inicio). Solo el tipo de aparato, nunca el modelo ni el navegador.
 */
export const SISTEMAS = ['iphone', 'android', 'computador'] as const;
export type Sistema = (typeof SISTEMAS)[number];
const SISTEMA = /^app:sistema:(web|pwa):(iphone|android|computador)$/;

/** iPhone o iPad (también el iPad que se presenta como Mac, con pantalla táctil), Android o computador. */
export function sistemaDe(userAgent: string, toques = 0): Sistema {
  if (/iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && toques > 1)) return 'iphone';
  if (/Android/i.test(userAgent)) return 'android';
  return 'computador';
}

/** La clave del aparato de la web o la PWA; en la app nativa no hace falta (ya es android o ios). */
export function claveDeSistema(plataforma: Plataforma, userAgent: string, toques = 0): string | null {
  return plataforma === 'web' || plataforma === 'pwa' ? `app:sistema:${plataforma}:${sistemaDe(userAgent, toques)}` : null;
}

/** Si el servidor acepta la clave. */
export function claveDeUsoValida(clave: unknown): clave is string {
  if (typeof clave !== 'string' || clave.length > 60) return false;
  if (PERIODO.test(clave) || NUEVO.test(clave) || EDAD.test(clave) || VERSION.test(clave) || SISTEMA.test(clave)) return true;
  // Comunidad: qué pasa con cada clase de publicación, el embudo y cada video de Rvela (src/lib/comunidadClaves.ts).
  if (claveComunidadValida(clave)) return true;
  // Botones de adentro de cada pantalla (src/lib/toquesClaves.ts).
  if (claveToqueValida(clave)) return true;
  const [tipo, nombre, ...resto] = clave.split(':');
  if (tipo === 'paso') return resto.length === 1 && !!EMBUDOS[nombre]?.includes(resto[0]);
  if (resto.length || !nombre) return false;
  if (tipo === 'abandono') return (ABANDONOS as readonly string[]).includes(nombre);
  if (tipo === 'pantalla') return SET_PANTALLAS.has(nombre);
  if (tipo === 'funcion') return FUNCIONES().has(nombre);
  if (tipo === 'traba') return (TRABAS as readonly string[]).includes(nombre);
  return false;
}

/** Lo que el aparato recuerda de sí mismo (en el aparato, nunca se manda): cuándo avisó por última vez. */
export type Recuerdo = { primera?: string; dia?: string; semana?: string; mes?: string };

const fecha = (iso: string) => new Date(`${iso}T12:00:00Z`);
/** Lunes de la semana de la fecha (AAAA-MM-DD). */
export function lunesDe(iso: string) {
  const d = fecha(iso);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
export const diasEntre = (desde: string, hasta: string) => Math.round((fecha(hasta).getTime() - fecha(desde).getTime()) / 86_400_000);

/**
 * Las claves de apertura que tocan hoy y el recuerdo nuevo. Vacío si hoy ya avisó.
 * Así el total de `app:abierta:dia` de un día son los aparatos que la abrieron ese día, y el de `semana`, los de la semana.
 */
export function clavesDeApertura(hoy: string, plataforma: Plataforma, antes: Recuerdo, version?: string | null): { claves: string[]; recuerdo: Recuerdo } {
  if (antes.dia === hoy) return { claves: [], recuerdo: antes };
  const claves = [`app:abierta:dia:${plataforma}`];
  if (version) claves.push(version);
  const semana = lunesDe(hoy);
  const mes = hoy.slice(0, 7);
  if (antes.semana !== semana) claves.push(`app:abierta:semana:${plataforma}`);
  if (antes.mes !== mes) claves.push(`app:abierta:mes:${plataforma}`);
  if (!antes.primera) claves.push(`app:nuevo:${plataforma}`);
  else {
    const edad = diasEntre(antes.primera, hoy);
    if ((EDADES as readonly number[]).includes(edad)) claves.push(`app:edad:${edad}:${plataforma}`);
  }
  return { claves, recuerdo: { primera: antes.primera ?? hoy, dia: hoy, semana, mes } };
}

/**
 * Robots y navegadores automáticos (Googlebot, Bing, rastreadores de IA, Lighthouse…). Desde que las páginas de
 * versículos enlazan la concordancia (PR #371), los rastreadores que ejecutan la app se contaban como gente nueva
 * (2026-12-12: 182 «nuevos» en Quilate, 7 visitantes en Vercel Analytics). Ni la app ni el servidor los cuentan.
 */
const ROBOT =
  /bot\b|bot\/|crawl|spider|slurp|headless|lighthouse|pagespeed|google-inspectiontool|googleother|storebot|adsbot|mediapartners|facebookexternalhit|bingpreview|yandex|baidu|petalbot|semrush|ahrefs|mj12|dotbot|bytespider|gptbot|claudebot|claude-web|perplexity|ccbot|applebot|amazonbot|duckassist|python-requests|curl\/|wget/i;

export const esRobot = (ua: string | null | undefined) => Boolean(ua && ROBOT.test(ua));
