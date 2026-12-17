// Planes de la comunidad desde la app: crear, compartir, publicar en Descubrir, guardar para después y reportar.
// El servidor está en api/_planes.ts (por /api/comunidades); lo común, en src/lib/planUsuario.ts.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { ApiError, api, apiSinCuenta } from './comunidad';
import type { Borrador, PlanUsuario } from './planUsuario';
import { alFaltar, copiaDe, guardarCopia } from './planesPropios';
import { cambio, registrar } from './sincronia';
import { origenCompartir } from './sitio';

export type PlanMio = PlanUsuario & { empezaron: number; terminaron: number };

/** Lo que vio quien cuida Zarza en /cuidar → Planes. */
export type PlanCuidar = PlanUsuario & {
  oculto: boolean;
  revisionIA: { veredicto: 'bien' | 'revisar' | 'no'; motivos: string[]; resumen: string } | null;
  reportes: string[];
};

/** Un plan por su código. Con `empezado`, también uno retirado: quien lo empezó no lo pierde. */
export async function verPlan(codigo: string, empezado = false) {
  const { plan } = await api<{ plan: PlanUsuario }>('planVer', { codigo, empezado });
  guardarCopia(plan);
  return plan;
}

// Un plan empezado en otro dispositivo llega sin su copia: se pide al abrirlo.
alFaltar((codigo) => verPlan(codigo, true).catch(() => null));

export async function guardarPlan(plan: Borrador, codigo?: string) {
  const r = await api<{ plan: PlanUsuario; revision?: boolean }>('planGuardar', { plan, codigo });
  guardarCopia(r.plan);
  return r;
}

export const misPlanes = () => api<{ planes: PlanMio[] }>('planesMios').then((r) => r.planes);

export async function publicarPlan(codigo: string) {
  const { plan } = await api<{ plan: PlanUsuario }>('planPublicar', { codigo });
  guardarCopia(plan);
  return plan;
}

export async function despublicarPlan(codigo: string) {
  const { plan } = await api<{ plan: PlanUsuario }>('planDespublicar', { codigo });
  guardarCopia(plan);
  return plan;
}

export const retirarPlan = (codigo: string) => api('planRetirar', { codigo });
export const reportarPlan = (codigo: string, motivo: string) => api('planReportar', { codigo, motivo });
export const sugerirPlan = (tema: string, dias: number) => api<{ plan: Borrador }>('planSugerir', { tema, dias }).then((r) => r.plan);

export const cuidarPlanes = () => api<{ planes: PlanCuidar[] }>('cuidarPlanes').then((r) => r.planes);
export const cuidarPlan = (codigo: string, decision: 'aprobar' | 'rechazar' | 'destacar', extra: { motivo?: string; destacado?: boolean } = {}) =>
  api('cuidarPlan', { codigo, decision, ...extra });

/** El enlace para compartir: zarzabiblia.com/p/CODIGO. */
export const enlacePlan = (codigo: string) => `${origenCompartir()}/p/${codigo}`;

// ——— Descubrir: los publicados de la comunidad (sin cuenta), con caché de 10 minutos y copia para sin conexión ———

const DESCUBRIR = 'planes-descubrir';
let descubrir: { t: number; p: Promise<PlanUsuario[]> } | null = null;

export function planesDescubrir(forzar = false) {
  if (forzar || !descubrir || Date.now() - descubrir.t > 10 * 60_000) {
    descubrir = {
      t: Date.now(),
      p: apiSinCuenta<{ planes: PlanUsuario[] }>('planDescubrir', {})
        .then((r) => {
          AsyncStorage.setItem(DESCUBRIR, JSON.stringify(r.planes)).catch(() => {});
          return r.planes;
        })
        .catch(async (e) => {
          descubrir = null;
          const raw = await AsyncStorage.getItem(DESCUBRIR).catch(() => null);
          if (raw) return JSON.parse(raw) as PlanUsuario[];
          throw e instanceof ApiError ? e : new ApiError('No hay conexión para ver los planes de la comunidad.', 0);
        }),
    };
  }
  return descubrir.p;
}

export function usePlanesDescubrir() {
  const [estado, setEstado] = useState<{ planes: PlanUsuario[] | null; error: string | null }>({ planes: null, error: null });
  useEffect(() => {
    let vivo = true;
    planesDescubrir().then(
      (planes) => vivo && setEstado({ planes, error: null }),
      (e: Error) => vivo && setEstado({ planes: [], error: e.message }),
    );
    return () => {
      vivo = false;
    };
  }, []);
  return estado;
}

// ——— Guardados para después (los de Zarza y los de la comunidad), sincronizados con la cuenta ———

const GUARDADOS = 'planes-guardados';
let guardados: Record<string, string> = {};
let guardadosCargados: Promise<void> | null = null;
const oyentes = new Set<() => void>();

function cargarGuardados() {
  guardadosCargados ??= AsyncStorage.getItem(GUARDADOS)
    .then((raw) => {
      if (raw) guardados = JSON.parse(raw);
    })
    .catch(() => {})
    .then(() => oyentes.forEach((l) => l()));
  return guardadosCargados;
}

function escribirGuardados(g: Record<string, string>) {
  guardados = g;
  AsyncStorage.setItem(GUARDADOS, JSON.stringify(g)).catch(() => {});
  oyentes.forEach((l) => l());
}

registrar<Record<string, string>>({
  nombre: GUARDADOS,
  leer: () => cargarGuardados().then(() => guardados),
  escribir: escribirGuardados,
  partir: (g) => ({ ...g }),
  unir: (entradas) => Object.fromEntries(Object.entries(entradas).filter((e): e is [string, string] => typeof e[1] === 'string')),
  hora: (v) => (typeof v === 'string' ? Date.parse(v) : undefined),
});

/** Guarda o quita un plan (id del catálogo o «c-CODIGO») de «Guardados». */
export async function alternarGuardado(id: string) {
  await cargarGuardados();
  const g = { ...guardados };
  if (g[id]) delete g[id];
  else g[id] = new Date().toISOString();
  escribirGuardados(g);
  cambio();
}

export function useGuardados() {
  const [, setN] = useState(0);
  useEffect(() => {
    const l = () => setN((n) => n + 1);
    oyentes.add(l);
    cargarGuardados();
    return () => {
      oyentes.delete(l);
    };
  }, []);
  return guardados;
}

export { copiaDe };
