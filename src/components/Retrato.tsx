// Retratos en acuarela de los personajes con «Lecciones de su vida» (public/retratos/<id>.webp, hechos con
// pipeline/personajes/retratos/). Mientras carga, sin conexión o si falla, se ve el icono de siempre (la inicial).
// Jesús no lleva rostro. En el tema oscuro se les pone un velo suave para que no encandilen.
import { useState } from 'react';
import { Image, Platform, View } from 'react-native';

import { Icono } from '@/components/FichaChips';
import type { Tipo } from '@/lib/fichas';
import { Colors, isDark } from '@/lib/theme';

const BASE = process.env.EXPO_PUBLIC_DATA_URL?.replace(/\/data\/?$/, '') ?? (Platform.OS === 'web' ? '' : 'https://zarzabiblia.com');
export const retratoUrl = (id: string) => `${BASE}/retratos/${id}.webp`;

type Props = { id: string; tipo: Tipo; nombre: string; colors: Colors; size: number; radio?: number };

/** Cuadrado con esquinas redondeadas (radio) o círculo (radio = size / 2). */
export default function Retrato({ id, tipo, nombre, colors, size, radio = size * 0.22 }: Props) {
  const [fallo, setFallo] = useState(false);
  const [listo, setListo] = useState(false);
  if (fallo) return <Icono tipo={tipo} nombre={nombre} colors={colors} size={size} />;
  return (
    <View
      style={{ width: size, height: size, borderRadius: radio, overflow: 'hidden', backgroundColor: colors.accentSoft }}
      accessibilityRole="image"
      accessibilityLabel={`Retrato en acuarela de ${nombre}`}
    >
      {!listo && (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <Icono tipo={tipo} nombre={nombre} colors={colors} size={Math.min(size * 0.6, 64)} />
        </View>
      )}
      <Image
        source={{ uri: retratoUrl(id) }}
        style={{ width: size, height: size }}
        resizeMode="cover"
        onLoad={() => setListo(true)}
        onError={() => setFallo(true)}
        accessibilityIgnoresInvertColors
      />
      {isDark(colors) && <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#0b0d14', opacity: 0.14 }} />}
    </View>
  );
}
