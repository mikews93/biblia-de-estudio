// «Iniciar sesión con Apple» nativo: solo existe en el iPhone (appleNativo.ios.ts). En la web y en Android se usa
// el viaje web de Auth.js (proveedores.ts).

export type CredencialApple = { token: string; nombre: string; codigo: string | null };

export async function appleNativoDisponible(): Promise<boolean> {
  return false;
}

/** Abre la hoja de Apple. null si la persona la cerró. */
export async function pedirCredencialApple(_hash: string): Promise<CredencialApple | null> {
  return null;
}
