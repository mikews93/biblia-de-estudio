// Portadas en acuarela de los planes de lectura (public/planes/<id>.webp, hechas con pipeline/planes/). La caja la pone
// quien la usa (tamaño, esquinas, color de fondo); dentro va la portada y, mientras carga, sin conexión, si falla o si el
// plan no tiene portada (un libro que eligió la persona, el plan de un estudio de reel), lo que se pase como hijos: el
// ícono de siempre. En el tema oscuro se le pone un velo suave para que no encandile, como a los retratos.
import { ReactNode, useState } from 'react';
import { Image, Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { Colors, isDark } from '@/lib/theme';

const BASE = process.env.EXPO_PUBLIC_DATA_URL?.replace(/\/data\/?$/, '') ?? (Platform.OS === 'web' ? '' : 'https://zarzabiblia.com');

/** Los planes con portada: los que hay en public/planes/ (pipeline/planes/portadas.json). */
export const CON_PORTADA = new Set<string>([
  'juan', 'marcos', 'salmos', 'proverbios', 'romanos', 'genesis', 'nt', 'biblia', 'cuaresma', 'semana-santa',
  'pentecostes', 'adviento', 'anio-nuevo', 'paz-ansiedad', 'alma-abatida', 'esperanza-duelo', 'nunca-solo',
  'libre-condenacion', 'no-temas', 'libres', 'predicadores', 'galeria-1', 'galeria-2', 'galeria-3', 'galeria-4',
  'galeria-5', 'galeria-6', 'galeria-7', 'galeria-8', 'galeria-9', 'galeria-10', 'galeria-11', 'galeria-12',
]);

/** Un reto de temporada guardado lleva el año («adviento-2026»); la portada es la del plan. */
export const tienePortada = (id: string) => CON_PORTADA.has(id);
export const portadaUrl = (id: string, mini = false) => `${BASE}/planes/${mini ? 'mini/' : ''}${id}.webp`;

type Props = {
  id: string;
  colors: Colors;
  style: StyleProp<ViewStyle>;
  /** Para cajas pequeñas (listas, Hoy): la miniatura de 320 px, que decodificada ocupa poco. */
  mini?: boolean;
  /** Un velo del color de fondo por encima, para escribir sobre la portada (0 a 1). */
  velo?: { color: string; opacity: number };
  children?: ReactNode;
  testID?: string;
};

export default function PortadaPlan({ id, colors, style, mini, velo, children, testID }: Props) {
  const [listo, setListo] = useState(false);
  const [fallo, setFallo] = useState(false);
  const con = tienePortada(id) && !fallo;
  return (
    <View style={[style, { overflow: 'hidden' }]} testID={testID}>
      {(!con || !listo) && children}
      {con && (
        <>
          <Image
            source={{ uri: portadaUrl(id, mini) }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            // Android: decodifica al tamaño en pantalla, no a los 1280 px del archivo
            resizeMethod="resize"
            onLoad={() => setListo(true)}
            onError={() => setFallo(true)}
            accessibilityIgnoresInvertColors
            aria-hidden
          />
          {listo && isDark(colors) && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#0b0d14', opacity: 0.16 }]} />}
          {listo && velo && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: velo.color, opacity: velo.opacity }]} />}
        </>
      )}
    </View>
  );
}
