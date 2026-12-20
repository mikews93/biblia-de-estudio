import { Platform } from 'react-native';

// «Sostén Zarza»: cómo se paga la app sin anuncios ni cobros (ver /mnt/project-files/investigacion/zarza-estrategia.md).
// Lo llena Mike a mano: cuando abra el colectivo o cambie el gasto del mes, se cambia aquí y se publica.

export type Fondo = {
  /** El mes que muestra la barra, por ejemplo «octubre de 2026». */
  mes: string;
  /** El mismo mes como «2026-10»: si es el mes en curso y está cubierto, Zarza deja de invitar a sembrar. */
  clave: string;
  /** Lo que costaron la IA, las voces y los servidores ese mes, en dólares. */
  gasto: number;
  /** Lo que cubrieron los aportes ese mes, en dólares. */
  cubierto: number;
  /** En qué se gastó, factura por factura: «IA (Anthropic)», 84. */
  partidas?: { concepto: string; monto: number }[];
  /** Cuántas personas sembraron ese mes (sin nombres ni montos). */
  sembradores?: number;
  /** Lo que el aporte hizo posible ese mes, en una línea: «Se dramatizó el libro de Rut». */
  logro?: string;
};

/** La barra de la lámpara de la comunidad. Sin datos todavía, no se muestra. */
export const FONDO: Fondo | null = null;

/**
 * Enlaces de pago de Stripe (Payment Links del producto «Sostén Zarza», en la cuenta Stripe «Zarza» de MB Technology Solutions LLC).
 * Cada mes: 1, 3 o 5 dólares. Una vez: el monto que la persona quiera (desde 1 dólar, sugiere 10).
 */
export const STRIPE_MENSUAL: { monto: number; enlace: string }[] = [
  { monto: 1, enlace: 'https://buy.stripe.com/3cI00i0Cv4vi7cwfp4d7q00' },
  { monto: 3, enlace: 'https://buy.stripe.com/3cI5kCad5bXKeEY2Cid7q01' },
  { monto: 5, enlace: 'https://buy.stripe.com/aFa00i5WP7Hu68s0uad7q02' },
];
export const STRIPE_UNA_VEZ: string | null = 'https://donate.stripe.com/00weVc70Td1O0O80uad7q03';

/** Perfil de GitHub Sponsors, por ejemplo https://github.com/sponsors/mikews93, cuando GitHub lo apruebe. */
export const ENLACE_GITHUB: string | null = null;

/**
 * Dónde cambia o cancela su aporte mensual quien siembra: el enlace de inicio de sesión del portal de cliente de
 * Stripe. Mientras sea null, se cancela escribiendo a CORREO_SOSTENER.
 */
export const ENLACE_CANCELAR: string | null = 'https://billing.stripe.com/p/login/3cI00i0Cv4vi7cwfp4d7q00';
export const CORREO_SOSTENER = 'zarza@migueblanco.com';

/**
 * La carta de quien hace Zarza, arriba de /sostener (Mike eligió el 2026-12-19 que lo pida una persona, no una marca).
 * `foto`: la ruta de su foto en public/ cuando la mande; mientras tanto, la inicial.
 */
export const CARTA: { nombre: string; firma: string; foto: string | null; texto: string } = {
  nombre: 'Miguel',
  firma: 'Miguel Blanco · hago Zarza desde Envigado',
  foto: null,
  texto:
    'Soy Miguel. Hago Zarza con la ayuda de Dios y de unas pocas personas, para que cualquiera pueda estudiar la Biblia sin pagar y sin anuncios. Las voces y la IA cuestan cada día. Si Zarza te ha servido, siembra lo que te nazca; y si no, sigue leyendo: es tuya igual.',
};

/**
 * Lo que tiene quien siembra mientras su aporte vale, según el monto (los NIVELES de api/_sembrar.ts; si se cambian
 * allí, aquí también). Quien no siembra: 15 preguntas, 10 estudios, 3 pódcasts y 1 dramatizado al día.
 */
export const NIVELES = [
  { monto: 1, preguntas: 20, estudios: 12, podcast: 3, dramatizado: 1 },
  { monto: 3, preguntas: 30, estudios: 15, podcast: 5, dramatizado: 2 },
  { monto: 5, preguntas: 40, estudios: 20, podcast: 8, dramatizado: 3 },
];
const [uno, tres, cinco] = NIVELES;
export const TEXTO_BENEFICIO =
  `Mientras siembras, la IA te responde con nuestro modelo más profundo y tienes más al día según tu aporte: ` +
  `con ${uno.monto} USD, ${uno.preguntas} preguntas y ${uno.estudios} estudios nuevos; ` +
  `con ${tres.monto} USD, ${tres.preguntas} preguntas, ${tres.estudios} estudios, ${tres.podcast} pódcasts y ${tres.dramatizado} dramatizados; ` +
  `con ${cinco.monto} USD, ${cinco.preguntas} preguntas, ${cinco.estudios} estudios, ${cinco.podcast} pódcasts y ${cinco.dramatizado} dramatizados.`;

/** Un enlace de pago de Stripe con la cuenta de quien siembra, para que Stripe la avise (api/_sembrar.ts). */
export function conCuenta(enlace: string, usuarioId: string | null | undefined) {
  if (!usuarioId || !/^https:\/\/(buy|donate)\.stripe\.com\//.test(enlace)) return enlace;
  return `${enlace}${enlace.includes('?') ? '&' : '?'}client_reference_id=${encodeURIComponent(usuarioId)}`;
}

/** Hay al menos una forma de aportar abierta. */
export const HAY_APORTES = Platform.OS === 'android' || !!(STRIPE_MENSUAL.length || STRIPE_UNA_VEZ || ENLACE_GITHUB);

/** Dónde escribe una iglesia que quiere ser anfitriona o apadrinar un libro. */
export const ENLACE_IGLESIAS: string | null = null;

/**
 * En Android se siembra con la facturación de Google Play (src/lib/sembrarPlay.native.ts): Google pide su propio sistema
 * de pagos para todo aporte dentro de la app y se queda con su comisión (Mike la aceptó el 2026-12-09). Allí no se
 * enlaza a Stripe ni a GitHub. En iPhone, Apple no deja enlazar a donaciones fuera de la app salvo a organizaciones sin
 * fines de lucro aprobadas: hasta tener la cuenta de Apple, la página no aparece en iOS.
 */
export const PAGO_PLAY = Platform.OS === 'android';
export const HAY_SOSTENER = Platform.OS === 'web' || PAGO_PLAY;

/**
 * Iglesias anfitrionas y padrinos de un libro se arreglan fuera de la app (transferencia, Stripe): en Android eso
 * contaría como pagar fuera de Google Play, así que esas tarjetas solo salen en la web.
 */
export const HAY_APORTE_IGLESIAS = Platform.OS === 'web';

/**
 * Productos de Google Play Console (app com.migueblanco.zarza). Una vez: productos integrados consumibles. `monto` es el
 * aporte que llega; en Play cuestan 1,19, 3,59 y 5,99 USD para cubrir el 15 % de Google (Mike, 2026-12-09).
 */
export const PLAY_UNA_VEZ: { monto: number; sku: string }[] = [
  { monto: 1, sku: 'sembrar_1' },
  { monto: 3, sku: 'sembrar_3' },
  { monto: 5, sku: 'sembrar_5' },
];
/** Cada mes: suscripciones con un plan base «mensual» que se renueva cada mes. */
export const PLAY_MENSUAL: { monto: number; sku: string }[] = [
  { monto: 1, sku: 'sembrar_mes_1' },
  { monto: 3, sku: 'sembrar_mes_3' },
  { monto: 5, sku: 'sembrar_mes_5' },
];
export const PAQUETE_ANDROID = 'com.migueblanco.zarza';

/** Dónde se cambia o cancela un aporte mensual hecho con Google Play. */
export const enlacePlaySuscripciones = (sku?: string) =>
  `https://play.google.com/store/account/subscriptions?package=${PAQUETE_ANDROID}${sku ? `&sku=${sku}` : ''}`;

/** Qué parte del gasto del mes está cubierta, de 0 a 1. */
export const cubierta = (f: Fondo) => (f.gasto > 0 ? Math.min(1, f.cubierto / f.gasto) : 1);

/** «2026-10» para una fecha. */
export const claveMes = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

/**
 * La «regla de Éxodo 36» (Éx 36:5-7: «el pueblo trae mucho más de lo que se necesita»): con el mes en curso
 * cubierto, Zarza lo dice y deja de invitar a sembrar hasta el mes siguiente.
 */
export const mesCubierto = (f: Fondo | null = FONDO, hoy = new Date()) => !!f && f.clave === claveMes(hoy) && cubierta(f) >= 1;
