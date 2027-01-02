import { Stack, router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import ElegirTipo from '@/components/ElegirTipo';
import MiniBarra from '@/components/MiniBarra';
import { Aparecer, Boton, FilaEnlace, Tarjeta, TituloSeccion, espacio, tipo } from '@/components/ds';
import { StarIcon } from '@/components/icons';
import { t } from '@/lib/i18n';
import { useColors, useSettings } from '@/lib/theme';
import { infoTipo, type TipoPersona } from '@/lib/tipoPersona';
import { tocar } from '@/lib/toques';
import { navigate } from '@/lib/transition';

/**
 * «Zarza para ti» (src/lib/tipoPersona.ts): cómo usas Zarza. Al tocar una opción la app se acomoda al instante (las
 * pestañas de abajo, los accesos y Hoy) y aquí mismo se ve qué cambió. Se llega desde Hoy, Tu cuenta y Todo en Zarza.
 */
export default function ParaTi() {
  const colors = useColors();
  const { settings, update } = useSettings();
  const actual = settings.persona ?? 'todo';
  const info = infoTipo(actual);

  const elegir = (p: TipoPersona) => {
    if (p === actual) return;
    update({ persona: p });
    tocar('persona', p);
  };


  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: '' }} />
      <Aparecer style={{ gap: espacio.xs }}>
        <Text style={[tipo.titulo, { color: colors.text }]} accessibilityRole="header">
          {t('Zarza para ti')}
        </Text>
        <Text style={[tipo.cuerpo, { color: colors.muted }]}>
          {t('¿Cómo usas Zarza? La acomodamos para que lo tuyo quede a la mano. Nada se pierde: todo sigue en «Todo en Zarza».')}
        </Text>
      </Aparecer>

      <Aparecer retraso={40}>
        <ElegirTipo valor={actual} onChange={elegir} />
      </Aparecer>

      <Aparecer retraso={80}>
        <TituloSeccion>{t('Así queda')}</TituloSeccion>
        <Tarjeta style={{ gap: espacio.m }} testID="para-ti-cambia">
          <Text style={[tipo.cuerpo, { color: colors.text }]}>{t(info.cambia)}</Text>
          <View style={[styles.barra, { borderColor: colors.border }]}>
            <MiniBarra tipo={actual} />
          </View>
          <Boton label={t('Ver cómo queda Hoy')} variante="secundario" onPress={() => navigate(() => router.dismissTo('/'), 'back')} rol="link" style={{ alignSelf: 'flex-start' }} />
        </Tarjeta>
      </Aparecer>

      <Aparecer retraso={120}>
        <Tarjeta style={{ padding: 0, overflow: 'hidden' }}>
          <FilaEnlace
            icono={StarIcon}
            titulo={t('Niños y jóvenes')}
            detalle={t('¿Es para un adolescente o un niño? Tienen su propia Zarza.')}
            onPress={() => navigate(() => router.push('/modo' as never), 'forward')}
          />
        </Tarjeta>
      </Aparecer>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: espacio.l, gap: espacio.l, maxWidth: 560, width: '100%', alignSelf: 'center', paddingBottom: espacio.xxxl * 2 },
  barra: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: espacio.xs },
});
