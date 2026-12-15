import type { Boton, Zona } from './toquesClaves';

/** Cuenta un toque (una vez al día por teléfono, sin saber quién). Nunca falla ni espera. */
export function tocar<Z extends Zona>(zona: Z, boton: Boton<Z>) {
  void import('./medir').then((m) => m.contar(`toque:${zona}:${boton}`)).catch(() => {});
}
