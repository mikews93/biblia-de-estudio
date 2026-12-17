// Retratos en acuarela de los personajes con «Lecciones de su vida» (public/retratos/<id>.webp, hechos con
// pipeline/personajes/retratos/). Mientras carga, sin conexión o si falla, se ve el icono de siempre (la inicial).
// Jesús va de espaldas, sin rostro. En el tema oscuro se les pone un velo suave para que no encandilen.
import { useState } from 'react';
import { Image, Platform, View } from 'react-native';

import { Icono } from '@/components/Icono';
import type { Tipo } from '@/lib/fichas';
import { Colors, isDark } from '@/lib/theme';
import { t } from '@/lib/i18n';

const BASE = process.env.EXPO_PUBLIC_DATA_URL?.replace(/\/data\/?$/, '') ?? (Platform.OS === 'web' ? '' : 'https://zarzabiblia.com');
export const retratoUrl = (id: string) => `${BASE}/retratos/${id}.webp`;
/** Hasta este tamaño basta la miniatura de 240 px (pipeline/personajes/retratos/miniaturas.py), aun en pantallas 3x. */
const MINI_HASTA = 80;
const miniUrl = (id: string) => `${BASE}/retratos/mini/${id}.webp`;

type Props = { id: string; tipo: Tipo; nombre: string; colors: Colors; size: number; radio?: number };

/** Cuadrado con esquinas redondeadas (radio) o círculo (radio = size / 2). En listas y árboles usa la miniatura: el retrato
 * de 640 px ocupa 1,6 MB de memoria al pintarse y con cientos la app de Android se ponía lenta. */
export default function Retrato({ id, tipo, nombre, colors, size, radio = size * 0.22 }: Props) {
  const [fallo, setFallo] = useState(false);
  const [listo, setListo] = useState(false);
  // Si falta la miniatura (p. ej., una versión vieja del sitio), el retrato grande
  const [grande, setGrande] = useState(size > MINI_HASTA);
  if (fallo) return <Icono tipo={tipo} nombre={nombre} colors={colors} size={size} />;
  return (
    <View
      style={{ width: size, height: size, borderRadius: radio, overflow: 'hidden', backgroundColor: colors.accentSoft }}
      accessibilityRole="image"
      accessibilityLabel={t('Retrato en acuarela de {nombre}', { nombre })}
    >
      {!listo && (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <Icono tipo={tipo} nombre={nombre} colors={colors} size={Math.min(size * 0.6, 64)} />
        </View>
      )}
      <Image
        source={{ uri: grande ? retratoUrl(id) : miniUrl(id) }}
        style={{ width: size, height: size }}
        resizeMode="cover"
        // Android: decodifica al tamaño en pantalla, no a los 640 px del archivo
        resizeMethod="resize"
        onLoad={() => setListo(true)}
        onError={() => (grande ? setFallo(true) : setGrande(true))}
        accessibilityIgnoresInvertColors
      />
      {isDark(colors) && <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#0b0d14', opacity: 0.14 }} />}
    </View>
  );
}

/** En listas y búsquedas: el retrato en círculo si la ficha lo tiene; si no, el icono de siempre. */
export function Cara({ id, retrato, tipo, nombre, colors, size }: { id: string; retrato?: boolean; tipo: Tipo; nombre: string; colors: Colors; size: number }) {
  return retrato ? (
    <Retrato id={id} tipo={tipo} nombre={nombre} colors={colors} size={size} radio={size / 2} />
  ) : (
    <Icono tipo={tipo} nombre={nombre} colors={colors} size={size} />
  );
}
