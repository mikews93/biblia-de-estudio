// Los retos de preguntas abiertos que me tocan (el de la semana de Zarza, el del mensaje de mi iglesia, el de mi
// grupo), arriba de Comunidad y en Hoy. Presencia sin ranking: nombres de amigos y números de 3 o más.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CheckIcon, ChevronRightIcon } from '@/components/icons';
import { prepararRepasoCapitulo, retosParaMi } from '@/lib/retoPreguntas';
import { type RetoBreve, lineaPresencia, quedan } from '@/lib/retoTexto';
import { type Colors, serif } from '@/lib/theme';
import { tocar } from '@/lib/toques';
import { navigate } from '@/lib/transition';

const KICKER: Record<RetoBreve['tipo'], string> = {
  semana: 'Reto de la semana',
  mensaje: 'Reto del mensaje',
  grupo: 'Reto de tu grupo',
};

// El repaso del capítulo de la semana se pide una sola vez por aparato y sesión, aunque se monten dos tarjetas.
let preparando: Promise<unknown> | null = null;

export default function RetosCard({ colors, conCuenta, donde }: { colors: Colors; conCuenta: boolean; donde: 'hoy' | 'comunidad' }) {
  const [retos, setRetos] = useState<RetoBreve[] | null>(null);

  useEffect(() => {
    let vivo = true;
    const cargar = async (otraVez: boolean) => {
      const r = await retosParaMi();
      if (!vivo) return;
      setRetos(r.retos);
      // El reto de la semana necesita el repaso del capítulo que la IA prepara una vez para todos (con cuenta).
      if (r.pendiente && conCuenta && otraVez) {
        preparando ??= prepararRepasoCapitulo(r.pendiente.libro, r.pendiente.capitulo).catch(() => {});
        await preparando;
        if (vivo) await cargar(false);
      }
    };
    cargar(true).catch(() => {});
    return () => {
      vivo = false;
    };
  }, [conCuenta]);

  if (!retos?.length) return null;
  // Primero lo que falta por hacer; en Hoy, solo uno para no ocupar la pantalla.
  const orden = [...retos].sort((a, b) => Number(a.hecho) - Number(b.hecho));
  const lista = orden.slice(0, donde === 'hoy' ? 1 : 2);
  const tarea = retos.find((r) => r.tarea);

  const abrir = (codigo: string) => {
    if (donde === 'hoy') tocar('hoy', 'reto');
    navigate(() => router.push(`/reto/${codigo}` as never), 'forward');
  };

  return (
    <View style={{ gap: 10 }} testID={`retos-${donde}`}>
      {lista.map((r) => {
        const presencia = lineaPresencia(r.presencia);
        return (
          <Pressable
            key={r.codigo}
            accessibilityRole="button"
            onPress={() => abrir(r.codigo)}
            style={({ pressed }) => [
              styles.card,
              { backgroundColor: r.hecho ? colors.surface : colors.warmSoft, borderColor: r.hecho ? colors.border : 'transparent' },
              pressed && { opacity: 0.85 },
            ]}
          >
            <View style={[styles.sello, { backgroundColor: r.hecho ? colors.accentSoft : colors.surface }]}>
              {r.hecho ? <CheckIcon color={colors.warm} size={20} /> : <Text style={[styles.signo, { color: colors.warm }]}>?</Text>}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.kicker, { color: colors.warm }]}>
                {KICKER[r.tipo]} · {quedan(r.hasta)}
              </Text>
              <Text style={[styles.titulo, { color: colors.text }]} numberOfLines={2}>
                {r.titulo}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 13, marginTop: 3 }} numberOfLines={1}>
                {[r.pasaje === r.titulo ? null : r.pasaje, `${r.preguntas} preguntas`, r.tipo === 'semana' ? 'para toda la comunidad' : r.de].filter(Boolean).join(' · ')}
              </Text>
              {presencia ? (
                <View style={styles.vida}>
                  <View style={[styles.punto, { backgroundColor: colors.warm }]} />
                  <Text style={{ color: colors.text, fontSize: 13, flex: 1 }} numberOfLines={1}>
                    {presencia}
                  </Text>
                </View>
              ) : null}
            </View>
            {r.hecho ? (
              <Text style={{ color: colors.muted, fontSize: 13 }}>Hecho</Text>
            ) : (
              <View style={[styles.ir, { backgroundColor: colors.text }]}>
                <ChevronRightIcon color={colors.background} size={18} />
              </View>
            )}
          </Pressable>
        );
      })}
      {tarea?.tarea ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => abrir(tarea.codigo)}
          style={({ pressed }) => [styles.tarea, { backgroundColor: colors.text }, pressed && { opacity: 0.85 }]}
        >
          <Text style={[styles.kicker, { color: colors.background, opacity: 0.7 }]}>Te sumaste · esta semana</Text>
          <Text style={{ color: colors.background, fontFamily: serif, fontSize: 17, lineHeight: 23, marginTop: 4 }}>{tarea.tarea}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 20, padding: 16, borderWidth: StyleSheet.hairlineWidth },
  sello: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  signo: { fontFamily: serif, fontSize: 24, fontWeight: '700' },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  titulo: { fontFamily: serif, fontSize: 18, lineHeight: 24, marginTop: 3 },
  vida: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  punto: { width: 6, height: 6, borderRadius: 3 },
  ir: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  tarea: { borderRadius: 18, padding: 16 },
});
