// Sembrar con Google Play solo existe en la app de Android (src/lib/sembrarPlay.native.ts). En la web se siembra con
// Stripe (src/app/sostener.tsx) y este módulo solo da la misma forma, apagada.

export type Frecuencia = 'mes' | 'vez';

export type SembrarPlay = {
  /** Ya se preguntó a Google Play qué productos hay. */
  listo: boolean;
  /** Google Play no está o esta copia no se instaló desde Play: no se puede pagar desde aquí. */
  sinTienda: boolean;
  /** Precio en la moneda de la persona, como lo da Play («COP 4.200»), por producto. */
  precios: Record<string, string>;
  /** El aporte mensual activo de esta cuenta de Google, si lo hay. */
  activo: { monto: number; sku: string } | null;
  /** El producto que se está pagando ahora. */
  ocupado: string | null;
  /** El pago quedó pendiente (efectivo, transferencia): Play avisa cuando se complete. */
  pendiente: boolean;
  error: string | null;
  sembrar: (frecuencia: Frecuencia, monto: number) => void;
  /** Abre la página de suscripciones de Google Play para cambiar o cancelar. */
  gestionar: () => void;
};

/**
 * «COP 12.500» → moneda «COP» arriba y la cifra grande, para que quepa en un botón estrecho. Sin precio de Play
 * todavía, el monto en dólares.
 */
export function partes(precio: string | undefined, monto: number): { moneda: string; cifra: string } {
  const m = precio?.trim().match(/^([^\d]*?)\s*([\d][\d.,\s\u00a0]*\d|\d)\s*([^\d]*)$/);
  if (!precio || !m) return { moneda: 'USD', cifra: String(monto) };
  return { moneda: (m[1] || m[3]).trim() || 'USD', cifra: m[2].replace(/[\s\u00a0]/g, '') };
}

const apagado: SembrarPlay = {
  listo: true,
  sinTienda: true,
  precios: {},
  activo: null,
  ocupado: null,
  pendiente: false,
  error: null,
  sembrar: () => {},
  gestionar: () => {},
};

export function useSembrarPlay(_alSembrar?: () => void): SembrarPlay {
  return apagado;
}
