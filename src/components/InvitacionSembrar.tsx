import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import Brasa from '@/components/sembrar/Brasa';
import Noche, { NOCHE } from '@/components/sembrar/Noche';
import { usePlans } from '@/lib/planes';
import { contarSembrar, responderInvitacion, useSembrar } from '@/lib/sembrar';
import { invitacionDeHoy } from '@/lib/sembrarTexto';
import { HAY_APORTES, HAY_SOSTENER, mesCubierto } from '@/lib/sostener';
import { todayKey } from '@/lib/temporadas';
import { Colors, serif, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
/**
 * La invitación a sembrar en Hoy: una vez al mes como mucho, después de un buen momento (src/lib/sembrarTexto.ts).
 * «Quiero sembrar» y «Ahora no» pesan lo mismo, y cualquiera de los dos la guarda por un mes.
 */
export default function InvitacionSembrar({ chaptersRead, colors }: { chaptersRead: number; colors: Colors }) {
  const sembrar = useSembrar();
  const plans = usePlans();
  const { settings } = useSettings();
  if (!sembrar.ready) return null;
  const inv = invitacionDeHoy({
    ...sembrar,
    hoy: todayKey(),
    abierto: HAY_SOSTENER && HAY_APORTES,
    tranquila: settings.tranquila,
    mesCubierto: mesCubierto(),
    terminados: plans.flatMap((p) => (p.finished ? [{ title: p.title, finished: p.finished }] : [])),
    chaptersRead,
  });
  return inv ? <Tarjeta titulo={inv.titulo} texto={inv.texto} colors={colors} /> : null;
}

function Tarjeta({ titulo, texto, colors }: { titulo: string; texto: string; colors: Colors }) {
  useEffect(() => {
    contarSembrar('paso:sembrar:1-invito');
    contarSembrar('funcion:sembrar-hoy');
  }, []);
  const inv = { titulo, texto };
  return (
    <Noche style={styles.card} testID="invitacion-sembrar" resplandor="izquierda">
      <View style={styles.fila}>
        <View style={styles.llama}>
          <Brasa size={44} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.kicker, { color: NOCHE.fuego }]}>{t('Sostén Zarza')}</Text>
          <Text style={[styles.title, { color: NOCHE.text }]}>{inv.titulo}</Text>
        </View>
      </View>
      <Text style={[styles.body, { color: NOCHE.muted }]}>{inv.texto}</Text>
      <View style={styles.buttons}>
        <Pressable
          onPress={() => {
            responderInvitacion();
            navigate(() => router.push('/sostener'), 'forward');
          }}
          accessibilityRole="button"
          style={({ pressed }) => [styles.button, { backgroundColor: NOCHE.text }, pressed && styles.pressed]}
        >
          <Text style={[styles.label, { color: NOCHE.background }]}>{t('Quiero sembrar')}</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            contarSembrar('funcion:sembrar-ahora-no');
            responderInvitacion();
          }}
          accessibilityRole="button"
          style={({ pressed }) => [styles.button, { borderColor: NOCHE.text, borderWidth: 1.5 }, pressed && styles.pressed]}
        >
          <Text style={[styles.label, { color: NOCHE.text }]}>{t('Ahora no')}</Text>
        </Pressable>
      </View>
    </Noche>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  llama: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -12,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1.2,
  },
  title: {
    fontFamily: serif,
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '700',
    marginTop: 2,
  },
  body: { fontSize: 15, lineHeight: 22, marginTop: 10 },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 16 },
  button: {
    flex: 1,
    borderRadius: 18,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontWeight: '700', fontSize: 15 },
  pressed: { opacity: 0.8 },
});
