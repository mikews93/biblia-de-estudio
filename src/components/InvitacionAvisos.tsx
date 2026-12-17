// Invitación a activar los avisos con un solo toque, en el mejor momento: al terminar de leer un capítulo
// (src/components/ChapterEnd.tsx, como la sugerencia del final). Enseña cómo se ve el aviso de mañana, con el dato del
// día de verdad (src/lib/datoDelDia.ts), y lo activa a la hora en que la persona está leyendo ahora.
// «Ahora no» la esconde dos semanas; la segunda vez, para siempre (src/lib/avisos.ts tocaInvitarLeer).
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { BellIcon, CloseIcon } from '@/components/icons';
import { activarAHora, cerrarInvitacionLeer, horaDeAhora } from '@/lib/avisos';
import { horaLabel } from '@/lib/avisosTexto';
import { datoDelDia } from '@/lib/datoDelDia';
import { addDays, dateKey, todayKey } from '@/lib/temporadas';
import { Colors, serif } from '@/lib/theme';
import { tocar } from '@/lib/toques';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
type Estado = { paso: 'pregunta' } | { paso: 'activando' } | { paso: 'listo'; hora: number } | { paso: 'error'; mensaje: string };

export default function InvitacionAvisos({ colors }: { colors: Colors }) {
  const [estado, setEstado] = useState<Estado>({ paso: 'pregunta' });
  const ahora = new Date();
  const hora = horaDeAhora(ahora);
  // Si ahora es muy tarde o muy temprano, la hora propuesta es otra (las 7 de la mañana): no se dice «a esta hora».
  const aEstaHora = Math.abs(ahora.getHours() * 60 + ahora.getMinutes() - hora) <= 15;
  const { hora: h, parte } = horaLabel(hora);
  const manana = dateKey(addDays(new Date(), 1));
  // El aviso de mañana: un día el dato, otro la lectura; aquí siempre el dato, que es lo que más invita.
  const dato = datoDelDia(manana);

  const activar = async () => {
    tocar('capitulo', 'avisos-si');
    setEstado({ paso: 'activando' });
    try {
      await activarAHora(hora);
      setEstado({ paso: 'listo', hora });
    } catch (e) {
      setEstado({ paso: 'error', mensaje: e instanceof Error ? e.message : t('No se pudieron activar. Inténtalo en un momento.') });
    }
  };
  const ahoraNo = () => {
    tocar('capitulo', 'avisos-no');
    void cerrarInvitacionLeer(todayKey());
  };
  const ajustes = () => navigate(() => router.push('/notificaciones' as never), 'forward');

  if (estado.paso === 'listo') {
    const l = horaLabel(estado.hora);
    return (
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]} testID="invitacion-avisos-listo">
        <View style={styles.cabeza}>
          <View style={[styles.icono, { backgroundColor: colors.warmSoft }]}>
            <BellIcon color={colors.warm} size={18} />
          </View>
          <Text style={[styles.titulo, { color: colors.text, flex: 1 }]}>{t('Listo. Nos vemos mañana')}</Text>
        </View>
        <Text style={[styles.texto, { color: colors.muted }]}>
          Te llega a las {l.hora} {l.parte}. Un aviso al día, nada más.
        </Text>
        <Pressable onPress={ajustes} accessibilityRole="link" style={styles.enlace}>
          <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 14 }}>{t('Cambiar la hora o qué me avisa ›')}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]} testID="invitacion-avisos-capitulo">
      <View style={styles.cabeza}>
        <View style={[styles.icono, { backgroundColor: colors.warmSoft }]}>
          <BellIcon color={colors.warm} size={18} />
        </View>
        <Text style={[styles.over, { color: colors.warm, flex: 1 }]}>{t('MAÑANA')}</Text>
        <Pressable onPress={ahoraNo} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Ahora no')}>
          <CloseIcon color={colors.muted} size={16} />
        </Pressable>
      </View>

      <Text style={[styles.titulo, { color: colors.text, marginTop: 10 }]}>{aEstaHora ? '¿Te aviso mañana a esta hora?' : '¿Te aviso mañana?'}</Text>
      <Text style={[styles.texto, { color: colors.muted }]}>
        A las {h} {parte}, con algo que casi nadie nota o con tu siguiente lectura. Uno al día, y lo apagas cuando quieras.
      </Text>

      {/* Cómo se ve el aviso: el de mañana, tal cual. */}
      <View style={[styles.muestra, { backgroundColor: colors.background, borderColor: colors.border }]} accessibilityLabel={t('Ejemplo de aviso: {titulo}', { titulo: dato.titulo })}>
        <View style={styles.muestraCabeza}>
          <View style={[styles.punto, { backgroundColor: colors.warm }]} />
          <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700', letterSpacing: 0.4 }}>ZARZA · {h}</Text>
        </View>
        <Text style={{ color: colors.text, fontSize: 14, fontWeight: '700', marginTop: 4 }} numberOfLines={2}>
          {dato.titulo}
        </Text>
        <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 18, marginTop: 2 }} numberOfLines={2}>
          {dato.intro}
        </Text>
      </View>

      {estado.paso === 'error' && (
        <Text style={[styles.texto, { color: colors.warm }]} accessibilityRole="alert">
          {estado.mensaje}
        </Text>
      )}

      <View style={styles.botones}>
        <Pressable
          onPress={activar}
          disabled={estado.paso === 'activando'}
          accessibilityRole="button"
          testID="avisos-si"
          style={({ pressed }) => [styles.boton, { backgroundColor: colors.accent, opacity: pressed ? 0.85 : 1 }]}
        >
          {estado.paso === 'activando' ? (
            <ActivityIndicator color={colors.surface} />
          ) : (
            <Text style={{ color: colors.surface, fontWeight: '700', fontSize: 15 }}>{t('Sí, avísame')}</Text>
          )}
        </Pressable>
        <Pressable onPress={estado.paso === 'error' ? ajustes : ahoraNo} accessibilityRole="button" style={styles.secundario}>
          <Text style={{ color: colors.muted, fontWeight: '600', fontSize: 14 }}>{estado.paso === 'error' ? 'Ver ajustes' : 'Ahora no'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 16 },
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icono: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  over: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  titulo: { fontFamily: serif, fontSize: 19, fontWeight: '600', lineHeight: 25 },
  texto: { fontSize: 14, lineHeight: 20, marginTop: 6 },
  muestra: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 12, marginTop: 14 },
  muestraCabeza: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  punto: { width: 8, height: 8, borderRadius: 4 },
  botones: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  boton: { flex: 1, minHeight: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  secundario: { minHeight: 46, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  enlace: { marginTop: 10 },
});
