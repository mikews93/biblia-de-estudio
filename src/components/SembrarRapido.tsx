import { useEffect } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import SembrarPlay from '@/components/SembrarPlay';
import { text } from '@/components/comunidad/ui';
import { useAccount } from '@/lib/comunidad';
import { contarSembrar } from '@/lib/sembrar';
import { PAGO_PLAY, STRIPE_MENSUAL, STRIPE_UNA_VEZ, conCuenta } from '@/lib/sostener';
import { Colors } from '@/lib/theme';

import { t } from '@/lib/i18n';
/**
 * Sembrar en un toque, sin salir de donde se invita (el aviso fijado de Comunidad). En Android, Google Play con sus
 * montos; en la web, los enlaces de Stripe de cada mes con el del medio sugerido y «una vez» debajo. «Cómo se usa»
 * lleva a /sostener para quien quiera leer antes.
 */
export default function SembrarRapido({ colors, onVerMas }: { colors: Colors; onVerMas: () => void }) {
  const cuenta = useAccount();
  const usuario = cuenta.usuario?.id;
  useEffect(() => {
    contarSembrar('paso:sembrar:1-invito');
    contarSembrar('funcion:sembrar-aviso');
  }, []);
  const sugerido = STRIPE_MENSUAL.length ? STRIPE_MENSUAL[Math.floor(STRIPE_MENSUAL.length / 2)].monto : 0;

  return (
    <View style={{ gap: 10 }} testID="sembrar-rapido">
      {PAGO_PLAY ? (
        <SembrarPlay colors={colors} />
      ) : (
        <>
          <View style={styles.montos}>
            {STRIPE_MENSUAL.map(({ monto, enlace }) => {
              const lleno = monto === sugerido;
              return (
                <Pressable
                  key={monto}
                  onPress={() => {
                    contarSembrar('paso:sembrar:3-eligio');
                    Linking.openURL(conCuenta(enlace, usuario));
                  }}
                  accessibilityRole="link"
                  accessibilityLabel={t('Sembrar {monto} dólares cada mes', { monto })}
                  testID={`sembrar-rapido-${monto}`}
                  style={({ pressed }) => [
                    styles.monto,
                    lleno ? { backgroundColor: colors.accent } : { borderColor: colors.accent, borderWidth: 1 },
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  <Text style={[styles.valor, { color: lleno ? colors.background : colors.accent }]}>{monto} USD</Text>
                  <Text style={[styles.mes, { color: lleno ? colors.background : colors.muted }]}>{t('al mes')}</Text>
                </Pressable>
              );
            })}
          </View>
          {STRIPE_UNA_VEZ ? (
            <Pressable
              onPress={() => {
                contarSembrar('paso:sembrar:3-eligio');
                Linking.openURL(conCuenta(STRIPE_UNA_VEZ!, usuario));
              }}
              accessibilityRole="link"
              style={({ pressed }) => [styles.unaVez, { borderColor: colors.border }, pressed && { opacity: 0.8 }]}
            >
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>{t('Una sola vez, lo que quieras')}</Text>
            </Pressable>
          ) : null}
        </>
      )}
      <Text onPress={onVerMas} accessibilityRole="link" style={[text.small, { color: colors.accent, fontWeight: '600', textAlign: 'center' }]}>
        {t('Cómo se usa lo que siembras')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  montos: { flexDirection: 'row', gap: 8 },
  monto: { flex: 1, borderRadius: 16, paddingVertical: 10, alignItems: 'center' },
  valor: { fontSize: 16, fontWeight: '800' },
  mes: { fontSize: 12, fontWeight: '600', marginTop: 1 },
  unaVez: { minHeight: 44, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
