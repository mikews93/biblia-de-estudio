// Los planes que crea la gente, guardados en el dispositivo (src/lib/planUsuario.ts). Sin dependencias pesadas para
// que src/lib/planes.ts pueda leerlos al momento (planDef es síncrono): quien empieza un plan de otro se queda con una
// copia, para leerlo sin conexión y para no perderlo si su autor lo retira.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { type PlanUsuario, codigoDePlanId, defDePlanUsuario } from './planUsuario';
import type { PlanDef } from './planesCatalogo';

const KEY = 'planes-propios';

let planes: Record<string, PlanUsuario> = {};
let cargado: Promise<void> | null = null;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((l) => l());

function cargar() {
  cargado ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      if (raw) planes = { ...JSON.parse(raw), ...planes };
    })
    .catch(() => {})
    .then(avisar);
  return cargado;
}
cargar();

/** Guarda (o actualiza) la copia de un plan en el dispositivo. */
export function guardarCopia(p: PlanUsuario) {
  planes = { ...planes, [p.codigo]: p };
  AsyncStorage.setItem(KEY, JSON.stringify(planes)).catch(() => {});
  avisar();
}

export const copiaDe = (codigo: string): PlanUsuario | undefined => planes[codigo];

/** Quien sabe traer del servidor un plan que falta (lo pone src/lib/planesComunidad.ts, que sí habla con el servidor). */
let traer: ((codigo: string) => Promise<PlanUsuario | null>) | null = null;
const pedidos = new Set<string>();
export function alFaltar(fn: (codigo: string) => Promise<PlanUsuario | null>) {
  traer = fn;
}

/** El plan de un id «c-CODIGO» como plan de la app; si no está en el dispositivo, se pide y avisa al llegar. */
export function defPropio(id: string): PlanDef | undefined {
  const codigo = codigoDePlanId(id);
  if (!codigo) return undefined;
  const p = planes[codigo];
  if (p) return defDePlanUsuario(p);
  if (traer && !pedidos.has(codigo)) {
    pedidos.add(codigo);
    cargar()
      .then(() => (planes[codigo] ? null : traer!(codigo)))
      .then((x) => x && guardarCopia(x))
      .catch(() => {});
  }
  return undefined;
}

/** Vuelve a pintar cuando llega o cambia la copia de un plan propio. */
export function usePlanesPropios() {
  const [, setN] = useState(0);
  useEffect(() => {
    const l = () => setN((n) => n + 1);
    oyentes.add(l);
    return () => {
      oyentes.delete(l);
    };
  }, []);
  return planes;
}
