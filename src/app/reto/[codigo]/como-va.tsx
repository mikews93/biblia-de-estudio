import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import Appear from '@/components/Appear';
import Qr from '@/components/Qr';
import { Button, ErrorText, text, useAction } from '@/components/comunidad/ui';
import { EyeIcon, ShareIcon } from '@/components/icons';
import { comoVaReto, cerrarReto, enlaceReto, enlaceRetoCorto, ocultarRespuestaReto } from '@/lib/retoPreguntas';
import { type ComoVa, MIN_COLECTIVO, type RetoVista, porcentajes, quedan } from '@/lib/retoTexto';
import { type Colors, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
const LETRAS = ['A', 'B', 'C', 'D'];

/**
 * «Cómo va el reto», solo para quien lo creó: cuántos lo hicieron (números colectivos, nunca quién sacó qué), la
 * pregunta que más costó, las respuestas abiertas (puede ocultar alguna), el QR para proyectar y cerrarlo antes.
 */
export default function ComoVaReto() {
  const colors = useColors();
  const { codigo } = useLocalSearchParams<{ codigo: string }>();
  const [datos, setDatos] = useState<{ reto: RetoVista; comoVa: ComoVa } | null>(null);
  const [cargando, setCargando] = useState(false);
  const { busy, error, run, setError } = useAction();

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      setDatos(await comoVaReto(String(codigo)));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setCargando(false);
    }
  }, [codigo, setError]);
  useEffect(() => {
    let vivo = true;
    comoVaReto(String(codigo))
      .then((d) => vivo && setDatos(d))
      .catch((e: Error) => vivo && setError(e.message));
    return () => {
      vivo = false;
    };
  }, [codigo, setError]);

  if (!datos)
    return (
      <View style={[styles.pagina, { backgroundColor: colors.background }]}>
        {error ? <ErrorText>{error}</ErrorText> : <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />}
      </View>
    );

  const { reto, comoVa } = datos;
  const abierto = !reto.terminado;
  const dificil = masDificil(comoVa);
  const hayNumeros = comoVa.participantes >= MIN_COLECTIVO;

  const compartir = async () => {
    const url = enlaceReto(reto.codigo);
    const message = `${reto.titulo}: un reto de ${reto.preguntas.length} preguntas. Hazlo aquí: ${url}`;
    try {
      await Share.share(Platform.OS === 'ios' ? { message, url } : { message });
    } catch {
      /* cancelado */
    }
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.pagina}
      refreshControl={<RefreshControl refreshing={cargando} onRefresh={cargar} tintColor={colors.accent} />}
    >
      <Stack.Screen options={{ title: t('Cómo va el reto') }} />
      <Appear>
        <Text style={[styles.kicker, { color: colors.warm }]}>{abierto ? quedan(reto.hasta).toUpperCase() : 'TERMINÓ'}</Text>
        <Text style={[styles.titulo, { color: colors.text }]}>{reto.titulo}</Text>
        {reto.pasaje ? <Text style={[text.small, { color: colors.muted, marginTop: 4 }]}>{reto.pasaje}</Text> : null}

        <View style={styles.grid}>
          <Cifra valor={comoVa.participantes} etiqueta="lo empezaron" colors={colors} />
          <Cifra valor={comoVa.terminaron} etiqueta="lo terminaron" colors={colors} />
          <Cifra valor={comoVa.abiertas} etiqueta="escribieron su respuesta" colors={colors} />
          <Cifra valor={comoVa.sumados} etiqueta="se sumaron a la tarea" colors={colors} />
        </View>
        <Text style={[text.small, { color: colors.muted, marginTop: 10, lineHeight: 19 }]}>
          {t('Nadie ve el resultado de otro: tú tampoco. Solo ves cómo le fue a la iglesia en conjunto.')}
        </Text>
      </Appear>

      {dificil && hayNumeros ? (
        <Appear delay={60}>
          <Seccion titulo={t('La que más costó')} colors={colors}>
            <Text style={[styles.pregunta, { color: colors.text }]}>{dificil.texto}</Text>
            {dificil.opciones.map((o, i) => {
              const p = porcentajes(dificil.votos)?.[i] ?? 0;
              const buena = i === dificil.correcta;
              return (
                <View key={i} style={{ marginTop: 10 }}>
                  <View style={styles.filaOpcion}>
                    <Text style={[text.small, { color: buena ? colors.warm : colors.text, flex: 1, fontWeight: buena ? '700' : '400' }]}>
                      {LETRAS[i]}) {o}
                      {buena ? '  ✓' : ''}
                    </Text>
                    <Text style={[text.small, { color: colors.muted }]}>{p} %</Text>
                  </View>
                  <View style={[styles.barra, { backgroundColor: colors.accentSoft }]}>
                    <View style={[styles.relleno, { width: `${p}%`, backgroundColor: buena ? colors.warm : colors.muted }]} />
                  </View>
                </View>
              );
            })}
            <Text style={[text.small, { color: colors.muted, marginTop: 12, lineHeight: 19 }]}>
              {t('Puede ser un buen punto para retomar el domingo o en el grupo.')}
            </Text>
          </Seccion>
        </Appear>
      ) : !hayNumeros ? (
        <Appear delay={60}>
          <View style={[styles.aviso, { backgroundColor: colors.warmSoft }]}>
            <Text style={[text.body, { color: colors.text }]}>
              Cuando lo hagan {MIN_COLECTIVO} personas verás qué pregunta costó más. Comparte el enlace o deja el QR en pantalla.
            </Text>
          </View>
        </Appear>
      ) : null}

      {abierto ? (
        <Appear delay={120}>
          <Seccion titulo={t('Para proyectar o compartir')} colors={colors}>
            <View style={styles.qrFila}>
              <View style={[styles.qrCaja, { borderColor: colors.border }]}>
                <Qr value={enlaceReto(reto.codigo)} size={132} />
              </View>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={[text.small, { color: colors.muted }]}>{t('Escanéalo o entra a')}</Text>
                <Text style={[styles.enlace, { color: colors.text }]}>{enlaceRetoCorto(reto.codigo)}</Text>
                <Text style={[text.small, { color: colors.muted, marginTop: 6 }]}>{t('No hace falta cuenta para responder.')}</Text>
                <Button label={t('Compartir')} icon={ShareIcon} kind="outline" onPress={compartir} style={{ marginTop: 12, alignSelf: 'flex-start' }} />
              </View>
            </View>
          </Seccion>
        </Appear>
      ) : null}

      {reto.abierta ? (
        <Appear delay={180}>
          <Seccion titulo={t('Lo que escribieron ({length})', { length: comoVa.muro.length })} colors={colors}>
            <Text style={[text.small, { color: colors.muted, marginBottom: 6 }]}>{reto.abierta}</Text>
            {comoVa.muro.length ? (
              comoVa.muro.map((r) => (
                <View key={r.id} style={[styles.respuesta, { borderColor: colors.border, opacity: r.oculta ? 0.5 : 1 }]}>
                  <Text style={[text.body, { color: colors.text }]}>{r.texto}</Text>
                  <View style={styles.filaOpcion}>
                    <Text style={[text.small, { color: colors.muted, flex: 1 }]}>{r.anonima || !r.nombre ? 'Sin nombre' : r.nombre}</Text>
                    <Pressable
                      accessibilityRole="button"
                      hitSlop={8}
                      disabled={busy}
                      onPress={() =>
                        run(async () => {
                          await ocultarRespuestaReto(reto.codigo, r.id, !r.oculta);
                          await cargar();
                        })
                      }
                      style={styles.ocultar}
                    >
                      <EyeIcon size={15} color={colors.muted} />
                      <Text style={[text.small, { color: colors.muted }]}>{r.oculta ? 'Mostrar' : 'Ocultar'}</Text>
                    </Pressable>
                  </View>
                </View>
              ))
            ) : (
              <Text style={[text.body, { color: colors.muted }]}>{t('Todavía nadie escribió.')}</Text>
            )}
          </Seccion>
        </Appear>
      ) : null}

      <ErrorText>{error}</ErrorText>
      <View style={styles.acciones}>
        <Button label={t('Verlo como los demás')} kind="outline" onPress={() => navigate(() => router.push(`/reto/${reto.codigo}` as never), 'forward')} />
        {abierto ? (
          <Button
            label={t('Cerrarlo ya')}
            kind="quiet"
            busy={busy}
            onPress={() =>
              run(async () => {
                await cerrarReto(reto.codigo);
                await cargar();
              })
            }
          />
        ) : null}
      </View>
    </ScrollView>
  );
}

/** La pregunta con menos aciertos (solo si alguien la respondió). */
function masDificil(c: ComoVa) {
  let peor: ComoVa['preguntas'][number] | null = null;
  let peorTasa = 2;
  for (const q of c.preguntas) {
    const total = q.votos?.reduce((a, b) => a + b, 0) ?? 0;
    if (!total) continue;
    const tasa = (q.votos[q.correcta] ?? 0) / total;
    if (tasa < peorTasa) {
      peorTasa = tasa;
      peor = q;
    }
  }
  return peor;
}

function Cifra({ valor, etiqueta, colors }: { valor: number; etiqueta: string; colors: Colors }) {
  return (
    <View style={[styles.cifra, { backgroundColor: colors.warmSoft }]}>
      <Text style={[styles.numero, { color: colors.text }]}>{valor}</Text>
      <Text style={[text.small, { color: colors.muted }]}>{etiqueta}</Text>
    </View>
  );
}

function Seccion({ titulo, children, colors }: { titulo: string; children: React.ReactNode; colors: Colors }) {
  return (
    <View style={[styles.seccion, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.kicker, { color: colors.muted, marginBottom: 8 }]}>{titulo.toUpperCase()}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  pagina: { padding: 20, paddingBottom: 48, width: '100%', maxWidth: 640, alignSelf: 'center' },
  kicker: { fontSize: 12, fontWeight: '700', letterSpacing: 1.2 },
  titulo: { fontFamily: serif, fontSize: 28, fontWeight: '700', marginTop: 6, lineHeight: 34 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 18 },
  cifra: { flexGrow: 1, flexBasis: '45%', borderRadius: 14, padding: 14 },
  numero: { fontFamily: serif, fontSize: 30, fontWeight: '700' },
  seccion: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 16, marginTop: 18 },
  pregunta: { fontFamily: serif, fontSize: 18, lineHeight: 25 },
  filaOpcion: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  barra: { height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 4 },
  relleno: { height: 8, borderRadius: 4 },
  aviso: { borderRadius: 14, padding: 14, marginTop: 18 },
  qrFila: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, alignItems: 'center' },
  qrCaja: { padding: 8, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, backgroundColor: '#FFFFFF' },
  enlace: { fontSize: 17, fontWeight: '700', marginTop: 2 },
  respuesta: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 12 },
  ocultar: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 22 },
});
