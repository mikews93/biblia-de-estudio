import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import { apiSinCuenta } from '@/lib/comunidad';
import type { Colors } from '@/lib/theme';
import { tocar } from '@/lib/toques';
import { navigate } from '@/lib/transition';
import { t } from '@/lib/i18n';

/** Cada cuánto el capítulo abierto dice «sigo aquí». El servidor cuenta 3 minutos: caben dos latidos. */
const LATIDO_MS = 90_000;

/** Un número al azar por visita: nadie sabe quién lee, ni siquiera el servidor. */
const nuevoToken = () => Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 8);

export function fraseLeyendo(otros: number) {
  if (otros <= 0) return null;
  return otros === 1 ? 'Alguien más está leyendo este capítulo ahora' : `${otros} personas están leyendo este capítulo ahora`;
}

/**
 * «Leyendo contigo ahora» (Mike, 2026-12-15): saber que no lees solo, sin nombres ni perfiles. Solo late mientras la app
 * está a la vista; al salir del capítulo se borra la presencia. Toca para ir a la charla del capítulo.
 */
export default function LeyendoContigo({ libro, capitulo, colors }: { libro: string; capitulo: number; colors: Colors }) {
  const [otros, setOtros] = useState(0);
  const token = useRef(nuevoToken());

  useEffect(() => {
    let vivo = true;
    let reloj: ReturnType<typeof setInterval> | null = null;
    const latir = () =>
      apiSinCuenta<{ otros: number }>('latido', { libro, capitulo, token: token.current })
        .then((r) => vivo && setOtros(r.otros))
        .catch(() => {});
    const salir = () => apiSinCuenta('latido', { libro, capitulo, token: token.current, salir: true }).catch(() => {});
    const empezar = () => {
      if (reloj) return;
      latir();
      reloj = setInterval(latir, LATIDO_MS);
    };
    const parar = () => {
      if (reloj) clearInterval(reloj);
      reloj = null;
    };
    // Unos segundos antes del primer latido: quien solo pasa de capítulo no cuenta como lector.
    const inicio = setTimeout(empezar, 4_000);
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? empezar() : parar()));
    return () => {
      vivo = false;
      clearTimeout(inicio);
      sub.remove();
      if (reloj) salir();
      parar();
    };
  }, [libro, capitulo]);

  const frase = fraseLeyendo(otros);
  if (!frase) return null;
  return (
    <Pressable
      onPress={() => {
        tocar('capitulo', 'leyendo-contigo');
        navigate(() => router.push(`/comunidades/charla/${libro}/${capitulo}` as never), 'forward');
      }}
      style={({ pressed }) => [styles.chip, { backgroundColor: colors.warmSoft }, pressed && { opacity: 0.7 }]}
      accessibilityRole="link"
      accessibilityLabel={t('{frase}. Abrir la charla del capítulo', { frase })}
      testID="leyendo-contigo"
    >
      <View style={[styles.punto, { backgroundColor: colors.warm }]} />
      <Text style={{ color: colors.warm, fontSize: 13, fontWeight: '600' }}>{frase}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, marginTop: 10 },
  punto: { width: 7, height: 7, borderRadius: 4 },
});
