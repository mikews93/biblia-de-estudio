// «¿Te diste cuenta?»: al final de un capítulo con un hallazgo de toda la Biblia (src/lib/patrones.ts), una sola línea
// (al final del capítulo ya hay mucho, Mike 2026-12-13). Al tocarla se pregunta a fondo; con la × no vuelve.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { HallazgoFila } from '@/components/Hallazgo';
import { hallazgosDe } from '@/lib/patrones';
import type { Colors } from '@/lib/theme';

const KEY = 'descubrir-cerrados';

export default function TeDisteCuenta({ libro, capitulo, colors }: { libro: string; capitulo: number; colors: Colors }) {
  const [cerrados, setCerrados] = useState<string[] | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => setCerrados(raw ? JSON.parse(raw) : []))
      .catch(() => setCerrados([]));
  }, []);
  const h = cerrados ? hallazgosDe(libro, capitulo).find((x) => !cerrados.includes(x.id)) : undefined;
  if (!h) return null;
  const cerrar = () => {
    const nuevos = [...(cerrados ?? []), h.id];
    setCerrados(nuevos);
    AsyncStorage.setItem(KEY, JSON.stringify(nuevos)).catch(() => {});
  };
  return (
    <View style={{ marginTop: 14, alignSelf: 'stretch' }}>
      <HallazgoFila h={h} colors={colors} onCerrar={cerrar} />
    </View>
  );
}
