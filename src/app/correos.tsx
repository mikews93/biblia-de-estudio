// /correos?u=…&f=…: la baja de los correos de Zarza desde el enlace del correo de regreso (api/_correoVuelta.ts),
// sin entrar a la cuenta. Se da de baja al abrir la página, y se puede deshacer con un toque.
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import Appear from '@/components/Appear';
import { BellIcon } from '@/components/icons';
import { apiSinCuenta } from '@/lib/comunidad';
import { isDark, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
type Estado = 'cargando' | 'fuera' | 'dentro' | 'error';

export default function Correos() {
  const colors = useColors();
  const { u, f } = useLocalSearchParams<{ u?: string; f?: string }>();
  const [estado, setEstado] = useState<Estado>(u && f ? 'cargando' : 'error');
  const [ocupado, setOcupado] = useState(false);

  const cambiar = async (volver: boolean) => {
    setOcupado(true);
    try {
      const r = await apiSinCuenta<{ sinCorreos: boolean }>('correosBaja', { u, f, volver });
      setEstado(r.sinCorreos ? 'fuera' : 'dentro');
    } catch {
      setEstado('error');
    } finally {
      setOcupado(false);
    }
  };
  // Al abrir el enlace se da de baja: es lo que pidió quien lo tocó.
  useEffect(() => {
    if (!u || !f) return;
    apiSinCuenta<{ sinCorreos: boolean }>('correosBaja', { u, f })
      .then((r) => setEstado(r.sinCorreos ? 'fuera' : 'dentro'))
      .catch(() => setEstado('error'));
  }, [u, f]);

  const titulo =
    estado === 'fuera' ? 'Listo, no te escribiremos más' : estado === 'dentro' ? 'Te seguiremos escribiendo' : estado === 'error' ? 'Este enlace no funcionó' : '';
  const cuerpo =
    estado === 'fuera'
      ? t('Ya no recibirás correos de Zarza. Tu cuenta y todo lo que guardaste siguen igual.')
      : estado === 'dentro'
        ? t('Como mucho un correo al mes, con algo de la Biblia que quizás no viste.')
        : t('Puede que el enlace esté incompleto. Escríbenos a soporte@zarzabiblia.com y te damos de baja a mano.');

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: t('Correos de Zarza') }} />
      <Appear>
        <View
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, !isDark(colors) && styles.sombra]}
          testID={`correos-${estado}`}
        >
          <View style={[styles.emblema, { backgroundColor: colors.accentSoft }]}>
            <BellIcon color={colors.accent} size={28} />
          </View>
          {estado === 'cargando' ? (
            <ActivityIndicator color={colors.accent} style={{ marginTop: 16 }} />
          ) : (
            <>
              <Text style={[styles.titulo, { color: colors.text }]}>{titulo}</Text>
              <Text style={[styles.cuerpo, { color: colors.muted }]}>{cuerpo}</Text>
              {(estado === 'fuera' || estado === 'dentro') && (
                <Pressable onPress={() => cambiar(estado === 'fuera')} disabled={ocupado} accessibilityRole="button" style={styles.enlace}>
                  <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 15 }}>
                    {estado === 'fuera' ? 'Me equivoqué, sí quiero recibirlos' : 'Mejor no, darme de baja'}
                  </Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => navigate(() => router.replace('/' as never), 'forward')}
                accessibilityRole="button"
                style={[styles.boton, { backgroundColor: colors.accent }]}
              >
                <Text style={{ color: colors.surface, fontWeight: '700', fontSize: 15 }}>{t('Abrir Zarza')}</Text>
              </Pressable>
            </>
          )}
        </View>
      </Appear>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingTop: 48, alignItems: 'center' },
  card: { width: '100%', maxWidth: 460, borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, padding: 28, alignItems: 'center' },
  sombra: { shadowColor: '#3C2814', shadowOpacity: 0.06, shadowRadius: 20, shadowOffset: { width: 0, height: 6 } },
  emblema: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontFamily: serif, fontSize: 24, fontWeight: '700', textAlign: 'center', marginTop: 18 },
  cuerpo: { fontSize: 16, lineHeight: 24, textAlign: 'center', marginTop: 10 },
  enlace: { marginTop: 16, paddingVertical: 6 },
  boton: { marginTop: 20, minHeight: 48, borderRadius: 24, paddingHorizontal: 28, alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch' },
});
