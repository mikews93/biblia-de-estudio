// Al terminar de presentar el mensaje: el QR del reto, grande, para que la congregación lo escanee desde la silla.
import { StyleSheet, Text, View } from 'react-native';

import Qr from '@/components/Qr';
import { enlaceReto, enlaceRetoCorto } from '@/lib/retoPreguntas';
import { serif, useColors } from '@/lib/theme';

import { t } from '@/lib/i18n';
export default function RetoEnPantalla({ codigo, size }: { codigo: string; size: number }) {
  const colors = useColors();
  return (
    <View style={[styles.caja, { backgroundColor: colors.warmSoft }]}>
      <View style={styles.qr}>
        <Qr value={enlaceReto(codigo)} size={Math.round(size * 7)} />
      </View>
      <View style={{ flex: 1, minWidth: 220 }}>
        <Text style={[styles.kicker, { color: colors.warm }]}>{t('RETO DEL MENSAJE')}</Text>
        <Text style={{ color: colors.text, fontFamily: serif, fontSize: size * 1.15, lineHeight: size * 1.5, fontWeight: '700', marginTop: 4 }}>
          {t('Preguntas del mensaje y una tarea para la semana')}
        </Text>
        <Text style={{ color: colors.muted, fontSize: size * 0.8, lineHeight: size * 1.15, marginTop: 8 }}>
          {t('Escanéalo o entra a')} <Text style={{ color: colors.text, fontWeight: '700' }}>{enlaceRetoCorto(codigo)}</Text>. No hace falta cuenta, y
          nadie ve tu resultado.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  caja: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 20, borderRadius: 20, padding: 18, marginTop: 20 },
  qr: { backgroundColor: '#FFFFFF', padding: 10, borderRadius: 14 },
  kicker: { fontSize: 12, fontWeight: '700', letterSpacing: 1.2 },
});
