import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { usePausa } from '@/components/comunidad/Pausa';
import Welcome from '@/components/comunidad/Welcome';
import { Button, Chips, ErrorText, Field, SectionTitle, text, useAction } from '@/components/comunidad/ui';
import { useAccount } from '@/lib/comunidad';
import { pasoEmbudo } from '@/lib/medirComunidad';
import { Audiencia, network, publish } from '@/lib/social';
import { useColors, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
type Kind = 'pregunta' | 'reflexion';

/** Escribir una pregunta para la comunidad o algo que aprendiste. */
export default function Publicar() {
  const colors = useColors();
  const { ready, usuario } = useAccount();
  const [kind, setKind] = useState<Kind>('pregunta');
  // En el Modo Jóvenes solo se publica para los amigos: nada queda a la vista de desconocidos.
  const jovenes = useSettings().settings.modo === 'jovenes';
  // Lo cercano primero: por defecto se comparte con los amigos; «Toda la comunidad» se elige a propósito.
  const [audience, setAudience] = useState<Audiencia>('amigos');
  // Sin amigos todavía, «Mis amigos» no lo vería nadie: se propone «Toda la comunidad» (Mike, 2026-12-15).
  const [sinAmigos, setSinAmigos] = useState(false);
  useEffect(() => {
    if (!usuario || jovenes) return;
    network()
      .then((r) => {
        if (r.amigos.length) return;
        setSinAmigos(true);
        setAudience('todos');
      })
      .catch(() => {});
  }, [usuario?.id, jovenes]); // eslint-disable-line react-hooks/exhaustive-deps
  const [draft, setDraft] = useState('');
  const { busy, error, run } = useAction();
  const { intentar, pausa } = usePausa();
  // Cuántos abren «Publicar» y cuántos terminan publicando (src/lib/medirComunidad.ts), sin saber quién.
  useEffect(() => {
    if (usuario) pasoEmbudo('publicar-abrir');
  }, [usuario?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = () =>
    intentar(draft, () =>
      run(async () => {
        const { id } = await publish({ tipo: kind, audiencia: jovenes ? 'amigos' : audience, texto: draft });
        navigate(() => router.replace(`/comunidades/publicacion/${id}`), 'forward');
      }),
    );

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: t('Publicar') }} />
      {ready && !usuario ? (
        <Welcome intro={t('Crea tu cuenta para publicar en la comunidad.')} />
      ) : (
        <View style={{ gap: 14 }}>
          <Chips
            options={[
              { value: 'pregunta', label: t('Una pregunta') },
              { value: 'reflexion', label: t('Algo que aprendí') },
            ]}
            value={kind}
            onChange={setKind}
          />
          <Field
            value={draft}
            onChangeText={setDraft}
            placeholder={
              kind === 'pregunta'
                ? t('¿Qué quieres preguntar? Por ejemplo: ¿cómo entienden Juan 3:5?')
                : t('¿Qué te enseñó Dios hoy en su Palabra?')
            }
            multiline
            autoFocus
            maxLength={1000}
            style={{ minHeight: 140 }}
          />
          <SectionTitle>{t('¿Quién lo ve?')}</SectionTitle>
          {jovenes ? (
            <Text style={[text.small, { color: colors.muted }]}>{t('Solo tus amigos. En el Modo Jóvenes nada se publica para toda la comunidad.')}</Text>
          ) : (
            <Chips
              options={[
                { value: 'amigos', label: t('Mis amigos') },
                { value: 'todos', label: t('Toda la comunidad') },
              ]}
              value={audience}
              onChange={setAudience}
            />
          )}
          {!jovenes && sinAmigos && audience === 'amigos' && (
            <Text style={[text.small, { color: colors.warm }]}>{t('Aún no tienes amigos en Zarza: con «Mis amigos» solo lo verías tú.')}</Text>
          )}
          {pausa ? <View style={{ marginTop: 10 }}>{pausa}</View> : <Button label={t('Publicar')} onPress={send} busy={busy} disabled={!draft.trim()} style={{ marginTop: 10 }} />}
          <ErrorText>{error}</ErrorText>
          <Text style={[text.small, { color: colors.muted }]}>
            {t('Escribe con amor y respeto. Cualquiera puede reportar lo que no edifica.')}
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 60, maxWidth: 640, width: '100%', alignSelf: 'center' },
});
