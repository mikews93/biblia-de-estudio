// Sembrar con Google Play solo existe en la app de Android (src/lib/sembrarPlay.native.ts). En la web se siembra con
// Stripe (src/app/sostener.tsx) y este módulo solo da la misma forma, apagada.

import type { SembrarPlay } from './sembrarPlayTipos';

export type { Frecuencia, SembrarPlay } from './sembrarPlayTipos';
export { partes } from './sembrarPlayTipos';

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
