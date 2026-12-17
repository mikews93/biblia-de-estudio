// Vuelve a abrir la app (para que todo salga en el idioma nuevo) con expo-updates, como el aviso de versión nueva.
import * as Updates from 'expo-updates';

export async function reiniciarApp() {
  await Updates.reloadAsync().catch(() => {});
}
