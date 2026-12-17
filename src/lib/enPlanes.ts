// Cuántas personas van en cada plan (api/comunidades.ts enPlanes): un número de toda la comunidad, no de nadie.
import { useEffect, useState } from 'react';

import { apiSinCuenta } from './comunidad';

let cache: { t: number; p: Promise<Record<string, number>> } | null = null;

function enPlanes() {
  if (!cache || Date.now() - cache.t > 10 * 60_000) {
    cache = {
      t: Date.now(),
      p: apiSinCuenta<{ planes: Record<string, number> }>('enPlanes', {}).then((r) => r.planes ?? {}, () => ({})),
    };
  }
  return cache.p;
}

/** Cuántas personas van en este plan (0 si son menos de 3 o no hay red). */
export function useEnPlan(def: string | undefined) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!def) return;
    let vivo = true;
    enPlanes().then((m) => vivo && setN(m[def] ?? 0));
    return () => {
      vivo = false;
    };
  }, [def]);
  return n;
}

export const fraseEnPlan = (n: number, reto = false) =>
  n >= 3 ? `${n} personas ${reto ? 'están en este reto' : 'están haciendo este plan'}` : null;

/** Cuántas personas van en cada plan, todos a la vez (para Descubrir). */
export function useEnPlanes() {
  const [m, setM] = useState<Record<string, number>>({});
  useEffect(() => {
    let vivo = true;
    enPlanes().then((x) => vivo && setM(x));
    return () => {
      vivo = false;
    };
  }, []);
  return m;
}
