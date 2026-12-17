// En el Taller, paso «Presentar»: el reto de preguntas del mensaje. Se crea con las preguntas que la IA saca del
// bosquejo, y al terminar de presentar sale su QR para que la congregación lo haga esa semana.
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button, SectionTitle } from '@/components/comunidad/ui';
import { CheckIcon } from '@/components/icons';
import Qr from '@/components/Qr';
import { useAccount } from '@/lib/comunidad';
import { enlaceReto, enlaceRetoCorto } from '@/lib/retoPreguntas';
import type { Mensaje } from '@/lib/taller';
import { serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
const ir = (ruta: string) => navigate(() => router.push(ruta as never), 'forward');

export default function RetoDelMensaje({ m }: { m: Mensaje }) {
  const colors = useColors();
  const { usuario } = useAccount();

  return (
    <View style={{ gap: 8 }}>
      <SectionTitle>{t('Reto de preguntas')}</SectionTitle>
      {m.reto ? (
        <View style={[styles.caja, { backgroundColor: colors.warmSoft }]}>
          <View style={styles.fila}>
            <View style={styles.qr}>
              <Qr value={enlaceReto(m.reto)} size={84} />
            </View>
            <View style={{ flex: 1, minWidth: 150 }}>
              <View style={styles.listo}>
                <CheckIcon size={15} color={colors.warm} />
                <Text style={{ color: colors.warm, fontWeight: '700', fontSize: 13 }}>{t('Listo para la semana')}</Text>
              </View>
              <Text style={[styles.enlace, { color: colors.text }]}>{enlaceRetoCorto(m.reto)}</Text>
              <Text style={{ color: colors.muted, fontSize: 13, marginTop: 4, lineHeight: 18 }}>
                {t('Su QR sale solo al terminar de presentar. Nadie ve el resultado de otro.')}
              </Text>
            </View>
          </View>
          <View style={styles.botones}>
            <Button label={t('Cómo va')} kind="outline" onPress={() => ir(`/reto/${m.reto}/como-va`)} />
            <Button label={t('Cambiarlo')} kind="quiet" onPress={() => ir(`/reto/nuevo?mensaje=${m.id}`)} />
          </View>
        </View>
      ) : (
        <>
          <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>
            {t('5 preguntas del mensaje y una abierta para la semana. Cada uno ve la respuesta y el versículo al responder, y puede sumarse a lo que pides hacer. Sin puntajes públicos.')}
          </Text>
          <Button
            label={usuario ? t('Crear el reto del mensaje') : t('Entra para crear el reto')}
            kind="outline"
            onPress={() => ir(usuario ? `/reto/nuevo?mensaje=${m.id}` : '/entrar')}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  caja: { borderRadius: 16, padding: 14, gap: 12 },
  fila: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, alignItems: 'center' },
  qr: { backgroundColor: '#FFFFFF', padding: 6, borderRadius: 10 },
  listo: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  enlace: { fontFamily: serif, fontSize: 18, fontWeight: '700', marginTop: 4 },
  botones: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
