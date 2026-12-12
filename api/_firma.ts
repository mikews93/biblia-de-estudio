// Firma de las respuestas de la IA, para compartirlas con enlace (api/_compartidos.ts).
//
// Cada respuesta que el servidor termina de escribir (o entrega guardada) lleva en su «done» una firma de su texto y
// sus fuentes. Al compartir, el servidor comprueba la firma: así en zarzabiblia.com/e/… solo se publica lo que la IA
// de Zarza escribió de verdad, no un texto inventado con la marca de Zarza.
// El guion bajo hace que Vercel no la publique como función.

import { createHmac, timingSafeEqual } from 'node:crypto';

import { canonico, type FuenteFirmable } from '../src/lib/estudioCompartidoTexto';

const SECRETO = () => process.env.AUTH_SECRET || process.env.FIRMA_SECRETO || 'zarza-firma-local';

/** La firma de una respuesta: su texto y sus fuentes, tal como las recibe la app. */
export function firmar(texto: string, fuentes: readonly FuenteFirmable[] = []): string {
  return createHmac('sha256', SECRETO()).update(canonico(texto, fuentes)).digest('base64url').slice(0, 32);
}

export function firmaValida(texto: string, fuentes: readonly FuenteFirmable[], firma: unknown): boolean {
  if (typeof firma !== 'string' || firma.length !== 32) return false;
  const esperada = Buffer.from(firmar(texto, fuentes));
  const dada = Buffer.from(firma);
  return esperada.length === dada.length && timingSafeEqual(esperada, dada);
}
