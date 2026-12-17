import { Stack, router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Card } from '@/components/comunidad/ui';
import { LockIcon } from '@/components/icons';
import { serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t as tr } from '@/lib/i18n';
const PROMESAS = [
  ['Tus oraciones son tuyas', 'Nadie las lee para venderte nada. No las cruzamos con otros datos ni las analizamos para anuncios: Zarza no tiene anuncios.'],
  ['Tú eliges quién ve', 'Una petición va solo al grupo que eliges, y puede ir sin tu nombre. Lo que compartes llega a tus amigos, salvo que elijas a toda la comunidad.'],
  ['Sin contadores públicos', 'Solo tú ves quién reaccionó a lo tuyo y qué te dijo. Nadie compite por «me gusta».'],
  ['Sin rastreo', 'No hay SDK de publicidad ni de rastreo entre apps. Tu agenda de contactos no se sube.'],
  ['Te vas cuando quieras', 'Puedes descargar todo lo tuyo o borrar tu cuenta con todo lo que publicaste, a un toque.'],
] as const;

/** La promesa de privacidad de Comunidad, corta y a la vista (doc «Comunidad sana en Zarza», idea 12). */
export default function PromesaPrivacidad() {
  const colors = useColors();
  const go = (href: string) => navigate(() => router.push(href as never), 'forward');
  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: tr('Tu privacidad') }} />
      <View style={[styles.sello, { backgroundColor: colors.accentSoft }]}>
        <LockIcon color={colors.accent} size={28} />
      </View>
      <Text style={[styles.titulo, { color: colors.text }]}>{tr('Lo que compartes en Zarza no se vende')}</Text>
      <Card style={{ gap: 16, marginTop: 18 }}>
        {PROMESAS.map(([t, d]) => (
          <View key={t} style={{ gap: 3 }}>
            <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>{t}</Text>
            <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>{d}</Text>
          </View>
        ))}
      </Card>
      <View style={{ gap: 10, marginTop: 20 }}>
        <Button label={tr('Descargar todo lo mío')} kind="outline" onPress={() => go('/exportar')} />
        <Button label={tr('Borrar mi cuenta y lo que publiqué')} kind="quiet" onPress={() => go('/cuenta')} />
        <Button label={tr('Leer la política de privacidad completa')} kind="quiet" onPress={() => go('/privacidad')} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 60, maxWidth: 640, width: '100%', alignSelf: 'center' },
  sello: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginTop: 8 },
  titulo: { fontFamily: serif, fontSize: 24, lineHeight: 31, fontWeight: '700', textAlign: 'center', marginTop: 14 },
});
