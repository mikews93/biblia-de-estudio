import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { text } from '@/components/comunidad/ui';
import { HeartIcon } from '@/components/icons';
import { contarSembrar } from '@/lib/sembrar';
import { type Frecuencia, partes, useSembrarPlay } from '@/lib/sembrarPlay';
import { PAQUETE_ANDROID, PLAY_MENSUAL, PLAY_UNA_VEZ } from '@/lib/sostener';
import { Colors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
/**
 * Sembrar desde la app de Android con Google Play: cada mes o una vez, 1, 3 o 5 dólares, con el precio en la moneda de
 * la persona como lo da Play. El del medio va sugerido, como en la web. Al terminar, la pantalla de gracias.
 */
export default function SembrarPlay({ colors }: { colors: Colors }) {
  const [frecuencia, setFrecuencia] = useState<Frecuencia>('mes');
  const play = useSembrarPlay(() => navigate(() => router.push('/gracias'), 'forward'));
  const lista = frecuencia === 'mes' ? PLAY_MENSUAL : PLAY_UNA_VEZ;
  const sugerido = lista[Math.floor(lista.length / 2)].monto;
  const mensualActivo = frecuencia === 'mes' && play.activo;

  if (play.listo && play.sinTienda) {
    return (
      <View style={[styles.aviso, { backgroundColor: colors.accentSoft }]} testID="sembrar-play-sin-tienda">
        <Text style={[text.small, { color: colors.text, textAlign: 'center', lineHeight: 19 }]}>
          {t('Para sembrar desde el teléfono, Zarza tiene que estar instalada desde Google Play. Si la bajaste de la web, desinstálala e instálala desde la tienda: tus datos con cuenta se conservan.')}
        </Text>
        <Pressable
          onPress={() => Linking.openURL(`https://play.google.com/store/apps/details?id=${PAQUETE_ANDROID}`)}
          accessibilityRole="link"
          style={({ pressed }) => [styles.secundario, { borderColor: colors.accent }, pressed && styles.pressed]}
        >
          <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 14 }}>{t('Abrir Zarza en Google Play')}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }} testID="sembrar-play">
      <View style={[styles.selector, { backgroundColor: colors.background, borderColor: colors.border }]} accessibilityRole="tablist">
        {(
          [
            ['mes', t('Cada mes')],
            ['vez', t('Una vez')],
          ] as const
        ).map(([valor, etiqueta]) => {
          const activo = frecuencia === valor;
          return (
            <Pressable
              key={valor}
              onPress={() => setFrecuencia(valor)}
              accessibilityRole="tab"
              accessibilityState={{ selected: activo }}
              style={[styles.opcion, activo && { backgroundColor: colors.surface, boxShadow: '0 1px 3px rgba(0,0,0,0.12)' }]}
            >
              <Text style={{ color: activo ? colors.text : colors.muted, fontWeight: activo ? '700' : '600', fontSize: 14 }}>{etiqueta}</Text>
            </Pressable>
          );
        })}
      </View>

      {mensualActivo ? (
        <View style={[styles.activo, { backgroundColor: colors.accentSoft }]} testID="sembrar-play-activo">
          <HeartIcon color={colors.accent} size={18} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>
              Siembras {play.precios[play.activo!.sku] ?? `${play.activo!.monto} USD`} al mes
            </Text>
            <Text style={[text.small, { color: colors.muted, marginTop: 2 }]}>{t('Gracias por mantener encendida la lámpara.')}</Text>
          </View>
        </View>
      ) : (
        <View style={styles.montos}>
          {lista.map(({ monto, sku }) => {
            const lleno = monto === sugerido;
            const ocupado = play.ocupado === sku;
            const precio = play.precios[sku];
            const fg = lleno ? colors.background : colors.accent;
            return (
              <Pressable
                key={sku}
                onPress={() => {
                  contarSembrar('paso:sembrar:3-eligio');
                  play.sembrar(frecuencia, monto);
                }}
                disabled={!play.listo || !!play.ocupado}
                accessibilityRole="button"
                accessibilityLabel={`Sembrar ${precio ?? `${monto} dólares`} ${frecuencia === 'mes' ? 'cada mes' : 'una vez'}`}
                style={({ pressed }) => [
                  styles.monto,
                  lleno ? { backgroundColor: colors.accent } : { borderColor: colors.accent, borderWidth: 1 },
                  (!play.listo || (play.ocupado && !ocupado)) && { opacity: 0.5 },
                  pressed && styles.pressed,
                ]}
              >
                {ocupado ? (
                  <ActivityIndicator color={fg} style={{ height: 50 }} />
                ) : (
                  <>
                    <Text style={[styles.montoMoneda, { color: lleno ? colors.background : colors.muted }]}>
                      {partes(precio, monto).moneda}
                    </Text>
                    <Text style={[styles.montoValor, { color: fg }]} numberOfLines={1} adjustsFontSizeToFit>
                      {partes(precio, monto).cifra}
                    </Text>
                    <Text style={[styles.montoNota, { color: lleno ? colors.background : colors.muted }]}>
                      {frecuencia === 'mes' ? 'al mes' : 'una vez'}
                    </Text>
                  </>
                )}
              </Pressable>
            );
          })}
        </View>
      )}

      {play.pendiente && (
        <Text style={[text.small, { color: colors.text, textAlign: 'center' }]} testID="sembrar-play-pendiente">
          {t('Tu aporte quedó pendiente en Google Play. Cuando se complete, te lo agradecemos aquí.')}
        </Text>
      )}
      {play.error && (
        <Text style={[text.small, { color: colors.warm, textAlign: 'center' }]} accessibilityLiveRegion="polite">
          {play.error}
        </Text>
      )}

      <Text style={[text.small, { color: colors.muted, textAlign: 'center' }]}>
        {frecuencia === 'mes'
          ? t('El precio incluye la comisión de Google Play. Cancelas cuando quieras, sin explicar nada. ')
          : t('El precio incluye la comisión de Google Play. Puedes volver a sembrar cuando quieras.')}
        {frecuencia === 'mes' && (
          <Text onPress={play.gestionar} accessibilityRole="link" style={{ color: colors.accent, fontWeight: '600' }}>
            {play.activo ? t('Cambiar o cancelar') : t('Mis suscripciones')}
          </Text>
        )}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  selector: { flexDirection: 'row', borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, padding: 3, alignSelf: 'center', width: '100%', maxWidth: 320 },
  opcion: { flex: 1, borderRadius: 999, paddingVertical: 8, alignItems: 'center' },
  montos: { flexDirection: 'row', gap: 10 },
  monto: { flex: 1, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 6, alignItems: 'center', minHeight: 74, justifyContent: 'center' },
  montoMoneda: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  montoValor: { fontSize: 19, fontWeight: '800', marginTop: 1 },
  montoNota: { fontSize: 12, fontWeight: '600', marginTop: 1 },
  activo: { flexDirection: 'row', gap: 12, alignItems: 'center', borderRadius: 16, padding: 14 },
  aviso: { borderRadius: 16, padding: 14, gap: 12, alignItems: 'center' },
  secundario: { borderWidth: 1, borderRadius: 24, paddingVertical: 10, paddingHorizontal: 18 },
  pressed: { opacity: 0.8 },
});
