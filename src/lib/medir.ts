// Medir sin rastrear (Mike, 2026-12-10). Dos cosas, sin cookies ni identificadores:
// - En la web, eventos de Vercel Web Analytics (el mismo script de public/index.html, solo en los dominios públicos):
//   qué botones de instalar y de entrar se tocan. Sin datos de la persona.
// - En la app nativa, un aviso al día «la app se abrió» (api/_uso.ts), sin cuenta ni aparato: así se sabe cuántos
//   teléfonos la usan, que Vercel no ve.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { api } from './comunidad';

type Datos = Record<string, string | number | boolean | null>;

/** Un evento de Vercel Web Analytics. En la app nativa y fuera de los dominios públicos no hace nada. */
export function evento(nombre: string, datos?: Datos) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const va = (window as unknown as { va?: (tipo: string, ev: { name: string; data?: Datos }) => void }).va;
  try {
    va?.('event', { name: nombre, ...(datos ? { data: datos } : {}) });
  } catch {
    // Medir nunca rompe la app.
  }
}

const DIA = 'uso-app-dia';
const hoy = () => new Date().toISOString().slice(0, 10);

/** La app nativa avisa una vez al día que se abrió. */
export async function avisarAppAbierta() {
  if (Platform.OS === 'web') return;
  try {
    if ((await AsyncStorage.getItem(DIA)) === hoy()) return;
    await api('usoApp', { plataforma: Platform.OS === 'ios' ? 'ios' : 'android' });
    await AsyncStorage.setItem(DIA, hoy());
  } catch {
    // Sin conexión: se intenta la próxima vez que se abra.
  }
}
