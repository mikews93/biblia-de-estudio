import * as Clipboard from 'expo-clipboard';
import { Stack, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import Welcome from '@/components/comunidad/Welcome';
import { ChevronRightIcon, InviteIcon, PersonIcon } from '@/components/icons';
import { Avatar, Button, Card, ErrorText, Field, SectionTitle, text, useAction } from '@/components/comunidad/ui';
import { shareMessage } from '@/lib/compartir';
import { useAccount } from '@/lib/comunidad';
import { PersonaBreve, Red, answerFriend, askFriend, friendUrl, network, removeFriend, setShareReadings, unblock } from '@/lib/social';
import { useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
/** Tus amigos: tu código para que te agreguen, solicitudes, sugerencias (Facebook y grupos) y la lista. */
export default function Amigos() {
  const colors = useColors();
  const { ready, usuario } = useAccount();
  const [red, setRed] = useState<Red | null>(null);
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);
  const add = useAction();

  const load = useCallback(() => {
    network()
      .then(setRed)
      .catch((e) => add.setError(e.message));
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (usuario) load();
    }, [usuario?.id, load]),
  );

  const go = (id: string) => navigate(() => router.push(`/comunidades/persona/${id}`), 'forward');
  const act = (fn: () => Promise<unknown>) => fn().catch(() => {}).then(load);

  if (!ready) return <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />;
  if (!usuario) {
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <Stack.Screen options={{ title: t('Amigos') }} />
        <Welcome intro={t('Crea tu cuenta para agregar amigos y ver lo que leen.')} />
      </ScrollView>
    );
  }

  const url = red ? friendUrl(red.codigo) : '';
  const deFacebook = red?.sugerencias.filter((p) => p.origen === 'facebook') ?? [];
  const deGrupos = red?.sugerencias.filter((p) => p.origen === 'grupo' || !p.origen) ?? [];
  const deLecturas = red?.sugerencias.filter((p) => p.origen === 'lectura') ?? [];
  // Facebook está oculto en iPhone hasta tener Sign in with Apple (PR #80).
  const sinFacebook = !!red?.facebookAmigos && Platform.OS !== 'ios' && !usuario.cuentas?.some((c) => c.proveedor === 'facebook');
  const message = `Agrégame como amigo para leer la Biblia juntos: ${url}`;
  const canShare = Platform.OS !== 'web' || (typeof navigator !== 'undefined' && 'share' in navigator);

  const copy = async () => {
    await Clipboard.setStringAsync(message);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const addByCode = () =>
    add.run(async () => {
      const r = await askFriend({ codigo: code });
      setCode('');
      load();
      go(r.id);
    });

  const person = (p: PersonaBreve, right: React.ReactNode, note?: string) => (
    <View key={p.id} style={[styles.row, { borderColor: colors.border }]}>
      <Pressable onPress={() => go(p.id)} style={styles.who} accessibilityRole="link">
        <Avatar name={p.nombre} foto={p.foto} racha={p.racha} servicio={p.servicio} size={36} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontWeight: '600' }}>{p.nombre}</Text>
          {note && <Text style={{ color: colors.muted, fontSize: 12 }}>{note}</Text>}
        </View>
      </Pressable>
      {right}
    </View>
  );

  const small = (label: string, onPress: () => void, primary?: boolean) => (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={[styles.small, primary ? { backgroundColor: colors.accent } : { borderColor: colors.border, borderWidth: 1 }]}
      accessibilityRole="button"
    >
      <Text style={{ color: primary ? colors.surface : colors.text, fontWeight: '700', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: t('Amigos') }} />

      {!red ? (
        <>
          <ActivityIndicator color={colors.accent} style={{ marginTop: 20 }} />
          <ErrorText>{add.error}</ErrorText>
        </>
      ) : (
        <>
          <Card>
            <Text style={[text.body, { color: colors.text, fontWeight: '700' }]}>{t('Tu código de amistad')}</Text>
            <Text style={[text.small, { color: colors.muted, marginTop: 4 }]}>
              {t('Compártelo con quien quieras: al abrir tu enlace te puede agregar.')}
            </Text>
            <Text style={[styles.code, { color: colors.accent }]} selectable>
              {red.codigo}
            </Text>
            <View style={styles.buttons}>
              <Button label={copied ? t('Enlace copiado') : t('Copiar enlace')} kind="outline" onPress={copy} style={{ flex: 1 }} />
              {canShare && <Button label={t('Compartir')} onPress={() => shareMessage(message)} style={{ flex: 1 }} />}
            </View>
          </Card>

          <Pressable
            onPress={() => navigate(() => router.push('/invitar' as never), 'forward')}
            accessibilityRole="link"
            testID="entrada-invitar"
            style={({ pressed }) => [styles.invite, { backgroundColor: colors.warmSoft }, pressed && { opacity: 0.8 }]}
          >
            <InviteIcon color={colors.warm} size={22} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>{t('¿Aún no usan Zarza?')}</Text>
              <Text style={{ color: colors.muted, fontSize: 13, marginTop: 1 }}>{t('Invítalos con tu enlace, un mensaje listo o un código QR')}</Text>
            </View>
            <ChevronRightIcon color={colors.warm} size={18} />
          </Pressable>

          <SectionTitle>{t('Agregar con un código')}</SectionTitle>
          <View style={{ gap: 10 }}>
            <Field
              value={code}
              onChangeText={setCode}
              placeholder={t('Código de tu amigo')}
              autoCapitalize="characters"
              onSubmitEditing={addByCode}
              style={{ letterSpacing: 2 }}
            />
            <Button label={t('Agregar')} onPress={addByCode} busy={add.busy} disabled={!code.trim()} />
            <ErrorText>{add.error}</ErrorText>
          </View>

          {red.recibidas.length > 0 && (
            <>
              <SectionTitle>{t('Quieren ser tus amigos')}</SectionTitle>
              {red.recibidas.map((p) =>
                person(
                  p,
                  <View style={styles.buttons}>
                    {small(t('Ahora no'), () => act(() => answerFriend(p.id, false)))}
                    {small(t('Aceptar'), () => act(() => answerFriend(p.id, true)), true)}
                  </View>,
                ),
              )}
            </>
          )}

          {deFacebook.length > 0 && (
            <>
              <SectionTitle>{t('Tus amigos de Facebook en Zarza')}</SectionTitle>
              {deFacebook.map((p) => person(p, small(t('Agregar'), () => act(() => askFriend({ usuario: p.id })), true), t('Amigos en Facebook')))}
            </>
          )}

          {deGrupos.length > 0 && (
            <>
              <SectionTitle>{t('De tus grupos')}</SectionTitle>
              {deGrupos.map((p) => person(p, small(t('Agregar'), () => act(() => askFriend({ usuario: p.id })), true), p.grupo))}
            </>
          )}

          {deLecturas.length > 0 && (
            <>
              <SectionTitle>{t('Leen lo mismo que tú')}</SectionTitle>
              {deLecturas.map((p) => person(p, small(t('Agregar'), () => act(() => askFriend({ usuario: p.id })), true), p.grupo))}
            </>
          )}

          {sinFacebook && (
            <Pressable
              onPress={() => navigate(() => router.push('/cuenta' as never), 'forward')}
              accessibilityRole="link"
              testID="conectar-facebook"
              style={({ pressed }) => [styles.invite, { borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth }, pressed && { opacity: 0.8 }]}
            >
              <PersonIcon color={colors.accent} size={20} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>{t('Encuentra a tus amigos de Facebook')}</Text>
                <Text style={{ color: colors.muted, fontSize: 13, marginTop: 1 }}>
                  {t('Vincula tu Facebook en Tu cuenta y te mostramos quiénes ya usan Zarza. Solo vemos a quienes también lo vincularon.')}
                </Text>
              </View>
              <ChevronRightIcon color={colors.muted} size={18} />
            </Pressable>
          )}

          <SectionTitle>Tus amigos ({red.amigos.length})</SectionTitle>
          {red.amigos.length === 0 ? (
            <Text style={[text.body, { color: colors.muted }]}>
              {t('Todavía no tienes amigos aquí. Comparte tu código o agrega a alguien de tus grupos.')}
            </Text>
          ) : (
            red.amigos.map((p) => person(p, null))
          )}

          {red.enviadas.length > 0 && (
            <>
              <SectionTitle>{t('Esperando respuesta')}</SectionTitle>
              {red.enviadas.map((p) => person(p, small(t('Cancelar'), () => act(() => removeFriend(p.id)))))}
            </>
          )}

          {(red.bloqueadas?.length ?? 0) > 0 && (
            <>
              <SectionTitle>{t('Personas bloqueadas')}</SectionTitle>
              {red.bloqueadas!.map((p) => person(p, small(t('Desbloquear'), () => act(() => unblock(p.id)))))}
            </>
          )}

          <SectionTitle>{t('Privacidad')}</SectionTitle>
          <View style={[styles.row, { borderColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '600' }}>{t('Mostrar a mis amigos lo que leo')}</Text>
              <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>
                {t('Cuando terminas un capítulo, tus amigos lo ven en «Cerca de ti» y pueden conversar contigo sobre él. Nadie más.')}
              </Text>
            </View>
            <Switch
              value={red.compartirLecturas}
              onValueChange={(v) => {
                setRed({ ...red, compartirLecturas: v });
                setShareReadings(v).catch(load);
              }}
              trackColor={{ true: colors.accent, false: colors.border }}
              thumbColor={colors.surface}
            />
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 60, maxWidth: 640, width: '100%', alignSelf: 'center' },
  invite: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 14, marginTop: 12 },
  code: { fontSize: 28, fontWeight: '700', letterSpacing: 6, textAlign: 'center', marginVertical: 16, fontVariant: ['tabular-nums'] },
  buttons: { flexDirection: 'row', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  who: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  small: { borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7 },
});
