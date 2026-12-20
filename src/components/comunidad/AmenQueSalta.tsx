import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { FuegoAmen } from '@/components/ds/Ceremonias';
import { useMenosMovimiento } from '@/lib/diseno';

/** Dos toques en menos de este tiempo son un doble toque (lo mismo que en Instagram o TikTok). */
export const DOBLE_TOQUE_MS = 280;


/**
 * Detecta dos toques seguidos. Devuelve la función para el onPress: al segundo toque llama a `alDoble`; un toque solo
 * no hace nada (o llama a `alUno` cuando ya no puede venir el segundo, si se le pasa).
 */
export function useDobleToque(alDoble: () => void, alUno?: () => void) {
  const ultimo = useRef(0);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (espera.current && clearTimeout(espera.current)), []);
  return () => {
    const ahora = Date.now();
    if (ahora - ultimo.current < DOBLE_TOQUE_MS) {
      if (espera.current) clearTimeout(espera.current);
      espera.current = null;
      ultimo.current = 0;
      alDoble();
      return;
    }
    ultimo.current = ahora;
    if (alUno) {
      espera.current = setTimeout(() => {
        espera.current = null;
        alUno();
      }, DOBLE_TOQUE_MS - 20);
    }
  };
}

/**
 * El Amén del doble toque: en el centro se enciende un fuego de cinco lenguas sobre una brasa, que crece, parpadea y
 * sube apagándose con la palabra «Amén» (design system, FuegoAmen). Antes saltaba la llama del logo; Mike pidió fuego
 * (2026-12-20). Se enciende otra vez cada vez que cambia `senal`. Con «reducir movimiento» no hay fuego.
 */
export default function AmenQueSalta({ senal }: { senal: number; tam?: number }) {
  const quieto = useMenosMovimiento();
  if (!senal || quieto) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.centro]} testID="amen-que-salta">
      <FuegoAmen key={senal} />
    </View>
  );
}

const styles = StyleSheet.create({
  centro: { alignItems: 'center', justifyContent: 'center' },
});
