import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { pantallaViajePendiente } from '@/lib/proveedores';
import { useColors } from '@/lib/theme';

// En el teléfono, la página final de entrar con Google, Apple o Facebook vuelve a la app con bibliadeestudio://vuelta
// (src/lib/proveedores.ts). Esa dirección solo cierra el navegador: si además llega aquí, se vuelve a donde estaba.
// Si Android cerró la app mientras la persona estaba en el proveedor, la app arranca aquí sin historial y nadie está
// esperando el viaje: se abre /entrar (o /cuenta al conectar), que lo retoma, entra y enseña el error si lo hubo.
export default function Vuelta() {
  const colors = useColors();
  useEffect(() => {
    let vivo = true;
    pantallaViajePendiente()
      .catch(() => null)
      .then((pantalla) => {
        if (!vivo) return;
        if (pantalla) router.replace(pantalla);
        else if (router.canGoBack()) router.back();
        else router.replace('/');
      });
    return () => {
      vivo = false;
    };
  }, []);
  return <View style={{ flex: 1, backgroundColor: colors.background }} />;
}
