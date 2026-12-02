// Invitar a una persona de los contactos del teléfono sin subir la libreta (doc «Comunidad sana en Zarza»: la lista
// de contactos nunca sale del teléfono). En la web de Android (Chrome, la PWA) el selector del sistema deja elegir
// una persona y nos da solo su nombre y su número; con eso se abre WhatsApp con un mensaje para ella. Donde no hay
// selector (iPhone, computador, app nativa) se abre WhatsApp para que la persona elija allí a quién enviarlo.
import { whatsappUrl } from './invitar';

export type Contacto = { nombre: string; telefono: string | null };

type Selector = { select: (props: string[], opts?: { multiple?: boolean }) => Promise<{ name?: string[]; tel?: string[] }[]> };

const selector = (): Selector | null => {
  if (typeof navigator === 'undefined') return null;
  const c = (navigator as unknown as { contacts?: Selector }).contacts;
  return c && typeof c.select === 'function' ? c : null;
};

/** Si este navegador deja elegir un contacto (hoy, Chrome en Android). */
export const puedeElegirContacto = () => selector() !== null;

/** Abre el selector del sistema. null si la persona lo cerró sin elegir. */
export async function elegirContacto(): Promise<Contacto | null> {
  const s = selector();
  if (!s) return null;
  const [c] = await s.select(['name', 'tel'], { multiple: false });
  if (!c) return null;
  return { nombre: (c.name?.[0] ?? '').trim(), telefono: c.tel?.[0]?.trim() || null };
}

/** Indicativo según la región del idioma del teléfono (es-CO → 57). Solo Hispanoamérica, España y EE. UU. */
const INDICATIVOS: Record<string, string> = {
  CO: '57', MX: '52', AR: '54', CL: '56', PE: '51', EC: '593', VE: '58', BO: '591', PY: '595', UY: '598',
  GT: '502', SV: '503', HN: '504', NI: '505', CR: '506', PA: '507', DO: '1', PR: '1', CU: '53', ES: '34', US: '1',
};

const longitudLocal: Record<string, number> = { '57': 10, '52': 10, '1': 10, '34': 9, '51': 9, '56': 9 };

/**
 * El número en formato internacional solo con dígitos, como lo pide wa.me, o null si no se puede saber el país.
 * «+57 300 123 4567» → 573001234567; «300 123 4567» con el teléfono en es-CO → 573001234567.
 */
export function numeroInternacional(tel: string, idioma?: string): string | null {
  const limpio = tel.replace(/[^\d+]/g, '');
  if (limpio.startsWith('+')) return limpio.slice(1).replace(/\D/g, '') || null;
  if (limpio.startsWith('00')) return limpio.slice(2) || null;
  const region = idioma?.split(/[-_]/)[1]?.toUpperCase();
  const ind = region ? INDICATIVOS[region] : undefined;
  if (!ind) return null;
  const local = limpio.replace(/^0+/, '');
  if (longitudLocal[ind] && local.length !== longitudLocal[ind]) return null;
  return local.length >= 7 ? ind + local : null;
}

/** «Hola, Laura» delante del mensaje de invitación, solo con el primer nombre. */
export function mensajePara(nombre: string, mensaje: string) {
  const primero = nombre.split(/\s+/)[0];
  return primero ? `Hola, ${primero}. ${mensaje}` : mensaje;
}

/**
 * A dónde ir para invitar a ese contacto: WhatsApp directo a su número si se sabe el país; si no, un SMS (el teléfono
 * conoce el número tal como está guardado); sin número, WhatsApp para elegir a quién.
 */
export function enlaceInvitacion(c: Contacto, mensaje: string, idioma?: string): string {
  const texto = mensajePara(c.nombre, mensaje);
  if (!c.telefono) return whatsappUrl(texto);
  const intl = numeroInternacional(c.telefono, idioma);
  if (intl) return `https://wa.me/${intl}?text=${encodeURIComponent(texto)}`;
  return `sms:${c.telefono.replace(/[^\d+]/g, '')}?body=${encodeURIComponent(texto)}`;
}
