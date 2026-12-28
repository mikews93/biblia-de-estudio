// La app de «La Biblia en un año» acompañados (servidor en api/_juntosAnio.ts, reglas en src/lib/juntosAnio.ts).
import AsyncStorage from '@react-native-async-storage/async-storage';

import { api, refreshGroups } from './comunidad';
import { cleanCode, savePending } from './invitar';
import { todayKey } from './temporadas';

export type AmigoEnPlan = { nombre: string; foto: string | null; hechos: number; siguiente: number | null; enPlan: boolean; soyYo?: boolean };
export type Invitado = { id: string; nombre: string; foto: string | null; hechos: number };
export type Compania = { codigo: string; invitados: Invitado[]; activos: number; regalos: number };

/** Dónde va quien te invitó (sin cuenta también). */
export const planDeAmigo = (codigo: string, plan: string) =>
  api<{ amigo: AmigoEnPlan }>('planDeAmigo', { codigo: cleanCode(codigo), plan }).then((r) => r.amigo);

/** Empezar con quien te invitó: quedan amigos y entras a su grupo del plan. Devuelve el id del grupo. */
export async function leerCon(codigo: string, plan: string) {
  const r = await api<{ grupo: string }>('leerCon', { codigo: cleanCode(codigo), plan });
  await AsyncStorage.removeItem(PENDIENTE).catch(() => {});
  refreshGroups().catch(() => {});
  return r.grupo;
}

/** Entrar a un grupo abierto del plan (o abrir uno). En Modo Jóvenes, api() lo dice y el servidor usa los de jóvenes. */
export async function grupoAbierto(plan: string) {
  const r = await api<{ grupo: string; nuevo: boolean }>('grupoAbierto', { plan });
  refreshGroups().catch(() => {});
  return r;
}

/** Recordar la lectura de hoy a quienes del grupo aún no la leen. Devuelve a cuántos se avisó. */
export const recordarGrupo = (grupo: string) =>
  api<{ avisados: number }>('recordarGrupo', { grupo, hoy: todayKey() }).then((r) => r.avisados);

export const compania = (plan: string) => api<Compania>('compania', { plan });

// Si quien llega invitado empieza el plan sin cuenta, la invitación espera aquí: al aparecer la cuenta se completa
// (src/components/InvitacionSync.tsx), y queda también la amistad de siempre.
const PENDIENTE = 'leer-con';

export async function guardarLeerCon(codigo: string, plan: string) {
  await savePending(codigo);
  await AsyncStorage.setItem(PENDIENTE, JSON.stringify({ codigo: cleanCode(codigo), plan })).catch(() => {});
}

/** Completa la invitación al plan que quedó esperando cuenta. */
export async function completarLeerCon() {
  const raw = await AsyncStorage.getItem(PENDIENTE).catch(() => null);
  if (!raw) return null;
  try {
    const { codigo, plan } = JSON.parse(raw) as { codigo: string; plan: string };
    return await leerCon(codigo, plan);
  } catch (e) {
    // Un enlace que ya no sirve (o el propio) no se reintenta para siempre
    if (e instanceof Error && !/red|conexión|network/i.test(e.message)) await AsyncStorage.removeItem(PENDIENTE).catch(() => {});
    return null;
  }
}
