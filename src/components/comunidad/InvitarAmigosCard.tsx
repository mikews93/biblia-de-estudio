import { router } from 'expo-router';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { CommentIcon, PeopleIcon } from '@/components/icons';
import { inviteMessage, inviteUrl, whatsappUrl } from '@/lib/invitar';
import { pasoEmbudo } from '@/lib/medirComunidad';
import { serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
/**
 * Para quien aún no tiene amigos en Zarza (Mike, 2026-12-15): invitar a 2 o 3 por WhatsApp con su enlace, para no
 * llegar a un muro vacío. Mientras tanto ve «Toda la comunidad».
 */
export default function InvitarAmigosCard({ codigo }: { codigo: string | null }) {
  const colors = useColors();
  const mensaje = inviteMessage('sencillo', inviteUrl(codigo));
  return (
    <View style={[styles.card, { backgroundColor: colors.warmSoft, borderColor: colors.warm }]} testID="invitar-amigos-card">
      <View style={styles.fila}>
        <View style={[styles.icono, { backgroundColor: colors.surface }]}>
          <PeopleIcon color={colors.warm} size={22} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.titulo, { color: colors.text }]}>{t('Zarza es mejor con 2 o 3 amigos')}</Text>
          <Text style={{ color: colors.muted, fontSize: 13.5, lineHeight: 19, marginTop: 2 }}>
            {t('Mientras llegan, ves lo de toda la comunidad. Invita a quienes leen contigo y verán lo que compartes.')}
          </Text>
        </View>
      </View>
      <View style={styles.botones}>
        <Pressable
          onPress={() => {
            pasoEmbudo('pedir-amistad');
            Linking.openURL(whatsappUrl(mensaje)).catch(() => {});
          }}
          accessibilityRole="button"
          style={({ pressed }) => [styles.boton, { backgroundColor: colors.text }, pressed && { opacity: 0.8 }]}
          testID="invitar-whatsapp"
        >
          <CommentIcon color={colors.background} size={17} />
          <Text style={{ color: colors.background, fontWeight: '700', fontSize: 14.5 }}>{t('Invitar por WhatsApp')}</Text>
        </Pressable>
        <Pressable
          onPress={() => navigate(() => router.push('/comunidades/amigos' as never), 'forward')}
          accessibilityRole="link"
          style={({ pressed }) => [styles.boton, styles.secundario, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.8 }]}
        >
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14.5 }}>{t('Buscar amigos')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 14 },
  fila: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  icono: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontFamily: serif, fontSize: 18, fontWeight: '700' },
  botones: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  boton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 999, paddingHorizontal: 16, minHeight: 44, flexGrow: 1 },
  secundario: { borderWidth: 1, flexGrow: 0 },
});
