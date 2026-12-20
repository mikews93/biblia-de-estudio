// Unirse sin volver a tocar: quien abre una invitación (a un grupo o de su pareja) sin cuenta, crea la cuenta o entra y,
// al volver a la invitación, queda unido solo. Se recuerda el código unos minutos en el aparato (también en la app
// nativa, donde no hay localStorage), porque al entrar con Google en la misma pestaña la página se vuelve a cargar.
import AsyncStorage from '@react-native-async-storage/async-storage';

export type Invitacion = 'grupo' | 'pareja';

const CLAVE = 'unirse-pendiente';
const VALE_MS = 30 * 60 * 1000;

/** Quien vio la invitación sin cuenta: al volver con cuenta, se une solo. */
export async function marcarPendiente(tipo: Invitacion, codigo: string) {
  try {
    await AsyncStorage.setItem(CLAVE, JSON.stringify({ tipo, codigo: codigo.toUpperCase(), en: Date.now() }));
  } catch {
    // Sin almacenamiento: tocará «Unirme».
  }
}

/** Si esta invitación quedó pendiente hace poco (y se olvida, para no unir dos veces). */
export async function tomarPendiente(tipo: Invitacion, codigo: string): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(CLAVE);
    if (!raw) return false;
    const p = JSON.parse(raw) as { tipo?: string; codigo?: string; en?: number };
    if (p.tipo !== tipo || p.codigo !== codigo.toUpperCase()) return false;
    await AsyncStorage.removeItem(CLAVE);
    return typeof p.en === 'number' && Date.now() - p.en < VALE_MS;
  } catch {
    return false;
  }
}

/** El camino de la invitación en Quilate y en /cuidar (src/lib/usoClaves.ts EMBUDOS): `paso:grupo:…`, `paso:pareja:…`. */
export function contarInvitacion(
  clave: `paso:grupo:${'1-creo' | '2-compartio' | '3-abrio' | '4-se-unio'}` | `paso:pareja:${'1-creo' | '2-compartio' | '3-abrio' | '4-acepto'}`,
) {
  void import('./medir').then((m) => m.contar(clave)).catch(() => {});
}
