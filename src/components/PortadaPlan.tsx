// Portadas en acuarela de los planes de lectura (public/planes/<id>.webp, hechas con pipeline/planes/). La caja la pone
// quien la usa (tamaño, esquinas, color de fondo); dentro va la portada y, mientras carga, sin conexión, si falla o si el
// plan no tiene portada (un libro que eligió la persona, el plan de un estudio de reel), lo que se pase como hijos: el
// ícono de siempre. En el tema oscuro se le pone un velo suave para que no encandile, como a los retratos.
import { ReactNode, useState } from 'react';
import { Image, Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { codigoDePlanId } from '@/lib/planUsuario';
import { copiaDe } from '@/lib/planesPropios';
import { Colors, isDark } from '@/lib/theme';

const BASE = process.env.EXPO_PUBLIC_DATA_URL?.replace(/\/data\/?$/, '') ?? (Platform.OS === 'web' ? '' : 'https://zarzabiblia.com');

/** Los planes con portada: los que hay en public/planes/ (pipeline/planes/portadas.json). */
export const CON_PORTADA = new Set<string>([
  'juan', 'marcos', 'salmos', 'proverbios', 'romanos', 'genesis', 'nt', 'biblia', 'cuaresma', 'semana-santa',
  'pentecostes', 'adviento', 'anio-nuevo', 'propositos', 'paz-ansiedad', 'alma-abatida', 'esperanza-duelo', 'nunca-solo',
  'libre-condenacion', 'no-temas', 'libres', 'predicadores', 'galeria-1', 'galeria-2', 'galeria-3', 'galeria-4',
  'galeria-5', 'galeria-6', 'galeria-7', 'galeria-8', 'galeria-9', 'galeria-10', 'galeria-11', 'galeria-12',
  'juan-21', 'amor-40', 'biblia-anio',
]);

/** Un reto de temporada guardado lleva el año («adviento-2026»); la portada es la del plan. */
const deCatalogo = (id: string) => CON_PORTADA.has(id);
/** También los planes de la comunidad («c-CODIGO») que están en el teléfono, con la portada que les puso su autor. */
export const tienePortada = (id: string) => !!fuentePortada(id);
export const portadaUrl = (id: string, mini = false) => `${BASE}/planes/${mini ? 'mini/' : ''}${id}.webp`;

/**
 * La portada de un plan que escribió alguien (src/lib/planUsuario.ts): «zarza:<id>» es una de estas acuarelas y lo
 * demás, la dirección de una foto que subió o creó con IA. Devuelve la imagen a pedir, o null si no tiene.
 */
export function fuentePortada(id: string, portada?: string | null, mini = false): string | null {
  if (portada === undefined) {
    const codigo = codigoDePlanId(id);
    if (codigo) portada = copiaDe(codigo)?.portada ?? null;
  }
  if (portada?.startsWith('zarza:')) {
    const z = portada.slice(6);
    return deCatalogo(z) ? portadaUrl(z, mini) : null;
  }
  if (portada) return portada.startsWith('/') ? `${BASE}${portada}` : portada;
  return deCatalogo(id) ? portadaUrl(id, mini) : null;
}

/** Si el plan (del catálogo o de la comunidad) tiene portada que enseñar. */
export const conPortada = (id: string, portada?: string | null) => !!fuentePortada(id, portada);

type Props = {
  id: string;
  colors: Colors;
  style: StyleProp<ViewStyle>;
  /** Para cajas pequeñas (listas, Hoy): la miniatura de 320 px, que decodificada ocupa poco. */
  mini?: boolean;
  /** La portada de un plan de la comunidad («zarza:<id>» o una dirección); sin ella se busca la del catálogo por id. */
  portada?: string | null;
  /** Un velo del color de fondo por encima, para escribir sobre la portada (0 a 1). */
  velo?: { color: string; opacity: number };
  children?: ReactNode;
  testID?: string;
};

export default function PortadaPlan({ id, colors, style, mini, portada, velo, children, testID }: Props) {
  // Se recuerda qué imagen cargó o falló: si cambia la portada (al elegir otra), vuelve a esperar a la nueva
  const [cargada, setCargada] = useState<string | null>(null);
  const [fallida, setFallida] = useState<string | null>(null);
  const uri = fuentePortada(id, portada, mini);
  const listo = !!uri && cargada === uri;
  const con = !!uri && fallida !== uri;
  return (
    <View style={[style, { overflow: 'hidden' }]} testID={testID}>
      {(!con || !listo) && children}
      {con && (
        <>
          <Image
            source={{ uri: uri! }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            // Android: decodifica al tamaño en pantalla, no a los 1280 px del archivo
            resizeMethod="resize"
            onLoad={() => setCargada(uri)}
            onError={() => setFallida(uri)}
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
