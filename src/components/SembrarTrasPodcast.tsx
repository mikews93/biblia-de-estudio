import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import Appear from '@/components/Appear';
import { useAccount } from '@/lib/comunidad';
import { contarSembrar, useSembrar, vioInvitacionPodcast } from '@/lib/sembrar';
import { invitacionPodcast, queSiembra } from '@/lib/sembrarTexto';
import { HAY_APORTES, HAY_SOSTENER, PAGO_PLAY, STRIPE_MENSUAL, conCuenta, mesCubierto } from '@/lib/sostener';
import { todayKey } from '@/lib/temporadas';
import { type Colors, serif, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';

/**
 * Al terminar un pódcast (Mike eligió el 2026-12-19 pedir «cuando acaba de recibir»): una línea que dice que se grabó
 * para esta persona y que puede sembrar el próximo. Una vez al mes como mucho (src/lib/sembrarTexto.ts), con «Ahora
 * no» igual de grande, nunca en Jóvenes, Niños ni con «Lectura tranquila», a quien ya aporta ni con el mes cubierto.
 */
export default function SembrarTrasPodcast({ colors }: { colors: Colors }) {
  const sembrar = useSembrar();
  const { settings } = useSettings();
  const cuenta = useAccount();
  const [cerrada, setCerrada] = useState(false);
  const toca =
    sembrar.ready &&
    settings.modo === 'general' &&
    invitacionPodcast({ ...sembrar, hoy: todayKey(), abierto: HAY_SOSTENER && HAY_APORTES, tranquila: settings.tranquila, mesCubierto: mesCubierto() });

  // La primera vez que aparece: queda vista por un mes y se cuenta.
  useEffect(() => {
    if (!toca || sembrar.podcast === todayKey()) return;
    vioInvitacionPodcast();
    contarSembrar('paso:sembrar:1-invito');
    contarSembrar('funcion:sembrar-podcast');
  }, [toca, sembrar.podcast]);

  if (!toca || cerrada) return null;
  const uno = STRIPE_MENSUAL.find((m) => m.monto === 1) ?? STRIPE_MENSUAL[0];
  const sembrarAhora = () => {
    if (!PAGO_PLAY && uno) {
      contarSembrar('paso:sembrar:3-eligio');
      Linking.openURL(conCuenta(uno.enlace, cuenta.usuario?.id));
    } else navigate(() => router.push('/sostener'), 'forward');
  };

  return (
    <Appear>
      <View style={[styles.caja, { backgroundColor: colors.surface, borderColor: colors.border }]} testID="sembrar-podcast">
        <Text style={[styles.kicker, { color: colors.warm }]}>{t('Sembrar el próximo')}</Text>
        <Text style={[styles.titulo, { color: colors.text }]}>{t('Este pódcast se grabó para ti y quedó para todos')}</Text>
        <Text style={{ color: colors.muted, fontSize: 15, lineHeight: 22 }}>
          {t('Las voces cuestan cada vez que se graba uno. Si quieres, siembra el próximo para alguien que lo escuche después.')}
        </Text>
        <View style={styles.botones}>
          <Pressable
            onPress={sembrarAhora}
            accessibilityRole="button"
            testID="sembrar-podcast-si"
            style={({ pressed }) => [styles.boton, { backgroundColor: colors.accent }, pressed && { opacity: 0.85 }]}
          >
            <Text style={{ color: colors.background, fontWeight: '800', fontSize: 15 }}>{t(queSiembra(1))}</Text>
            {!PAGO_PLAY && uno && <Text style={{ color: colors.background, fontSize: 12, opacity: 0.8 }}>{t('{monto} USD al mes', { monto: uno.monto })}</Text>}
          </Pressable>
          <Pressable
            onPress={() => {
              contarSembrar('funcion:sembrar-ahora-no');
              setCerrada(true);
            }}
            accessibilityRole="button"
            testID="sembrar-podcast-no"
            style={({ pressed }) => [styles.boton, { borderColor: colors.border, borderWidth: 1 }, pressed && { opacity: 0.85 }]}
          >
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{t('Ahora no')}</Text>
          </Pressable>
        </View>
      </View>
    </Appear>
  );
}

const styles = StyleSheet.create({
  caja: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 18, gap: 10, marginTop: 20 },
  kicker: { fontSize: 12, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  titulo: { fontFamily: serif, fontSize: 20, lineHeight: 26, fontWeight: '700' },
  botones: { flexDirection: 'row', gap: 10, marginTop: 4 },
  boton: { flex: 1, minHeight: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
});
