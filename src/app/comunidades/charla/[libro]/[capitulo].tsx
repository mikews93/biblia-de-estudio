import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { confirm } from '@/components/comunidad/confirm';
import { usePausa } from '@/components/comunidad/Pausa';
import { Avatar, Button, Card, ErrorText, Field, useAction } from '@/components/comunidad/ui';
import { LockIcon, OpenBookIcon } from '@/components/icons';
import { type Charla, borrarCharla, charlar, getCharla } from '@/lib/cerca';
import { MAX_CHARLA, nombresJuntos } from '@/lib/cercaTexto';
import { ago, useAccount } from '@/lib/comunidad';
import { chapterHref } from '@/lib/routes';
import { serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
/**
 * La charla de un capítulo entre quienes lo leyeron (abierta desde 2026-12-15; en el Modo Jóvenes solo amigos) (doc «Comunidad sana en Zarza», idea 2). Como en BeReal, lo que
 * escribieron se ve después de leerlo: la conversación es sobre el texto completo, no sobre un versículo suelto. Dura
 * una semana.
 */
export default function CharlaCapitulo() {
  const colors = useColors();
  const { libro, capitulo } = useLocalSearchParams<{ libro: string; capitulo: string }>();
  const cap = Number(capitulo);
  const { usuario } = useAccount();
  const [charla, setCharla] = useState<Charla | null>(null);
  const [falla, setFalla] = useState<string | null>(null);
  const [texto, setTexto] = useState('');
  const { busy, error, run } = useAction();
  const { intentar, pausa } = usePausa();

  const cargar = useCallback(() => {
    getCharla(libro, cap)
      .then(setCharla)
      .catch((e) => setFalla(e instanceof Error ? e.message : String(e)));
  }, [libro, cap]);
  useEffect(cargar, [cargar]);

  const go = (href: string) => navigate(() => router.push(href as never), 'forward');
  const titulo = charla ? `${charla.libroNombre} ${cap}` : '';

  const enviar = () =>
    intentar(texto, () =>
      run(async () => {
        await charlar(libro, cap, texto);
        setTexto('');
        cargar();
      }),
    );

  const borrar = async (id: string) => {
    if (!(await confirm(t('¿Borrar tu mensaje?'), '', t('Borrar')))) return;
    await borrarCharla(id).catch(() => {});
    cargar();
  };

  if (!charla) {
    return (
      <View style={styles.page}>
        <Stack.Screen options={{ title: t('Leer juntos') }} />
        {falla ? <ErrorText>{falla}</ErrorText> : <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />}
      </View>
    );
  }

  const lectores = charla.lectores.map((l) => l.nombre);

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: titulo }} />
      <Text style={[styles.etiqueta, { color: colors.muted }]}>{t('LEER JUNTOS')}</Text>
      <Text style={[styles.titulo, { color: colors.text }]}>{titulo}</Text>
      {lectores.length > 0 && (
        <View style={styles.lectores}>
          <View style={{ flexDirection: 'row' }}>
            {charla.lectores.slice(0, 5).map((l, i) => (
              <View key={l.id} style={{ marginLeft: i ? -10 : 0 }}>
                <Avatar name={l.nombre} foto={l.foto} size={30} />
              </View>
            ))}
          </View>
          <Text style={{ color: colors.muted, fontSize: 13, flex: 1 }}>
            {nombresJuntos(lectores)} {lectores.length === 1 ? 'lo leyó' : 'lo leyeron'} esta semana
          </Text>
        </View>
      )}

      {!charla.leido ? (
        <Card style={{ gap: 12, marginTop: 18, alignItems: 'center' }}>
          <LockIcon color={colors.accent} size={26} />
          <Text style={{ color: colors.text, fontFamily: serif, fontSize: 18, fontWeight: '700', textAlign: 'center' }}>
            {t('Primero léelo tú')}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20, textAlign: 'center' }}>
            {charla.total
              ? `Hay ${charla.total} ${charla.total === 1 ? 'mensaje' : 'mensajes'} de quienes lo leyeron. Los verás al terminar el capítulo, para conversar sobre todo el texto.`
              : t('Cuando lo termines podrás conversar con quienes lo leyeron.')}
          </Text>
          <Button label={`Leer ${titulo}`} icon={OpenBookIcon} onPress={() => go(chapterHref(libro, cap))} style={{ alignSelf: 'stretch' }} />
        </Card>
      ) : (
        <>
          <View style={{ gap: 12, marginTop: 18 }}>
            {charla.mensajes.length === 0 ? (
              <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>
                {t('Nadie ha escrito todavía. ¿Qué te llamó la atención? ¿Qué pregunta te dejó?')}
              </Text>
            ) : (
              charla.mensajes.map((m) => (
                <View key={m.id} style={[styles.mensaje, m.mio && { flexDirection: 'row-reverse' }]} testID="charla-mensaje">
                  <Avatar name={m.autor} foto={m.autorFoto} racha={m.autorRacha} servicio={m.autorServicio} camino={m.autorCamino} size={30} />
                  <View
                    style={[
                      styles.burbuja,
                      m.mio ? { backgroundColor: colors.accentSoft, borderColor: colors.accentSoft } : { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    {!m.mio && (
                      <Pressable onPress={() => go(`/comunidades/persona/${m.autorId}`)} accessibilityRole="link" testID="charla-autor">
                        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{m.autor.split(' ')[0]}</Text>
                      </Pressable>
                    )}
                    <Text style={{ color: colors.text, fontSize: 15, lineHeight: 21 }}>{m.texto}</Text>
                    <View style={{ flexDirection: 'row', gap: 12, marginTop: 3 }}>
                      <Text style={{ color: colors.muted, fontSize: 11 }}>{ago(m.creado)}</Text>
                      {m.mio && (
                        <Pressable onPress={() => borrar(m.id)} hitSlop={8}>
                          <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '600' }}>{t('Borrar')}</Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                </View>
              ))
            )}
          </View>
          {usuario && (
            <View style={{ gap: 10, marginTop: 20 }}>
              <Field
                value={texto}
                onChangeText={setTexto}
                placeholder={t('Lo que te habló de este capítulo…')}
                multiline
                maxLength={MAX_CHARLA}
                accessibilityLabel={t('Tu mensaje')}
              />
              {pausa ?? <Button label={t('Enviar')} onPress={enviar} busy={busy} disabled={!texto.trim()} />}
              <ErrorText>{error}</ErrorText>
              <Text style={{ color: colors.muted, fontSize: 12 }}>{t('Lo ven quienes leyeron este capítulo. Dura una semana.')}</Text>
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 60, maxWidth: 640, width: '100%', alignSelf: 'center' },
  etiqueta: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  titulo: { fontFamily: serif, fontSize: 30, fontWeight: '700', marginTop: 4 },
  lectores: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  mensaje: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  burbuja: { maxWidth: '80%', borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingVertical: 8, gap: 1 },
});
