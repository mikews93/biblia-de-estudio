// Planes de la comunidad desde la app: crear, compartir, publicar en Descubrir, guardar para después y reportar.
// El servidor está en api/_planes.ts (por /api/comunidades); lo común, en src/lib/planUsuario.ts.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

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

// --- Portadas (api/_planes.ts) ---

/** Si el servidor puede crear portadas con IA (tiene las claves de Cloudflare). */
export const opcionesPortada = () => api<{ ia: boolean }>('planPortadaOpciones').catch(() => ({ ia: false }));

/** Ancho de la portada subida: el de las portadas de Zarza (1280 × 853, 3:2). */
const ANCHO_PORTADA = 1280;

/**
 * Abre la galería, recorta la foto al centro en 3:2, la achica y la sube. Devuelve su dirección, o null si la persona
 * no eligió ninguna.
 */
export async function subirPortada(): Promise<string | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: Platform.OS !== 'web',
    aspect: [3, 2],
    quality: 1,
  });
  const asset = picked.assets?.[0];
  if (picked.canceled || !asset) return null;
  const { width: w, height: h } = await ImageManipulator.manipulate(asset.uri).renderAsync();
  const ancho = Math.min(w, Math.round((h * 3) / 2));
  const alto = Math.round((ancho * 2) / 3);
  const final = Math.min(ANCHO_PORTADA, ancho);
  const img = ImageManipulator.manipulate(asset.uri)
    .crop({ originX: Math.round((w - ancho) / 2), originY: Math.round((h - alto) / 2), width: ancho, height: alto })
    .resize({ width: final, height: Math.round((final * 2) / 3) });
  const saved = await (await img.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  if (!saved.base64) throw new Error('No se pudo leer la foto');
  return (await api<{ url: string }>('planPortadaSubir', { imagen: saved.base64 })).url;
}

/** Crea una portada en la acuarela de Zarza con el título, la descripción y, si la hay, la idea de la persona. */
export const crearPortadaIA = (titulo: string, descripcion: string, idea: string) =>
  api<{ url: string; quedan: number }>('planPortadaIA', { titulo, descripcion, idea });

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
