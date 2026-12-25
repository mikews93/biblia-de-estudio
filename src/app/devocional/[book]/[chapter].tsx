// /devocional/juan/15?v=1: el devocional guiado a pantalla completa, como historias (Mike, 2026-12-18, opción B del
// lienzo). Antes era una ventana encima (src/components/StudyPanel.tsx); ahora es una pantalla propia con la luz de la
// hora, los pasos se pasan tocando a la izquierda o a la derecha, la música entra sola y abajo queda la caja de
// preguntas. Al terminar: «Ir más hondo» (el estudio profundo por capítulos) y los sermones del pasaje.
import { Stack, router } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import Devotional from '@/components/Devotional';
import { BotonCerrar, Marco, PreguntasAbajo, Problema, abrirCita, usePasajeDeRuta, useEstudio } from '@/components/estudio/EstudioPantalla';
import VocesIglesia from '@/components/estudio/VocesIglesia';
import { ChevronRightIcon, SparkIcon } from '@/components/icons';
import { MusicaPildora } from '@/components/MusicaDevocional';
import NoEncontrada from '@/components/NoEncontrada';
import { ParaTiDevocional } from '@/components/ParaTi';
import { empezarDevocional, useAmbienteEnPantalla } from '@/lib/ambiente';
import { questionOfTheDay } from '@/lib/daily';
import { fechaLocal } from '@/lib/rachaTexto';
import { forgetKept, studyKeep } from '@/lib/recordado';
import { profundoHref } from '@/lib/routes';
import { ColoresForzados, historia, serif, useColors } from '@/lib/theme';
import { tocar } from '@/lib/toques';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';

// Siempre de noche cálida, como el diseño B (Mike 2026-12-18: «no se ve tan bien como en el diseño»).
export default function DevocionalScreen() {
  return (
    <ColoresForzados colors={historia}>
      <Devocional />
    </ColoresForzados>
  );
}

function Devocional() {
  const colors = useColors();
  const { book, noExiste, chapter, verse, hasta, pensar, paraTi } = usePasajeDeRuta();
  const est = useEstudio(book, chapter, verse, hasta, 'devocional');
  const first = est.turns[0];

  // Cuántos abren el devocional (una vez al día por teléfono, sin saber quién).
  useEffect(() => {
    void import('@/lib/medir').then((m) => m.contar('funcion:devocional-abrir')).catch(() => {});
    tocar('estudio', 'devocional');
  }, []);
  // La música entra sola y despacio (si la persona no lo apagó) y se apaga al salir.
  useEffect(() => {
    empezarDevocional(fechaLocal()).catch(() => {});
  }, []);
  useAmbienteEnPantalla();
  // Lo recordado del devocional se olvida al salir de la pantalla.
  useEffect(
    () => () => {
      if (book) forgetKept(studyKeep(book.id, chapter, verse));
    },
    [book, chapter, verse],
  );

  if (noExiste) return <NoEncontrada />;
  if (!book) {
    return (
      <Marco>
        <Stack.Screen options={{ headerShown: false }} />
        <ActivityIndicator color={colors.accent} style={{ marginTop: 80 }} />
      </Marco>
    );
  }

  const passage = verse ? `${book.name} ${chapter}:${verse}${hasta ? `-${hasta}` : ''}` : `${book.name} ${chapter}`;
  const hondo = () => navigate(() => router.push(profundoHref(book.id, chapter, verse, hasta) as never), 'forward');

  return (
    <Marco>
      <Stack.Screen options={{ headerShown: false, title: t('Devocional') }} />
      <Devotional
        book={book}
        chapter={chapter}
        verse={verse}
        hasta={hasta}
        text={first?.text ?? ''}
        sources={first?.sources ?? []}
        version={est.aiVersion}
        busy={est.busy && est.turns.length <= 1}
        // Solo con un error de verdad: un elemento vacío contaba como fallo y escondía «Preparando las preguntas…».
        error={est.turns.length <= 1 ? est.error : null}
        problem={est.turns.length <= 1 && est.error ? <Problema error={est.error} retry={est.retry} colors={colors} devocional /> : null}
        onOpen={abrirCita}
        after={
          <View style={{ gap: 12 }}>
            {pensar && (
              <View style={[styles.pensar, { borderColor: colors.border }]} testID="devocional-pensar">
                <Text style={[styles.kicker, { color: colors.muted }]}>{t('PARA PENSAR HOY')}</Text>
                <Text style={[styles.pensarText, { color: colors.text }]}>{questionOfTheDay()}</Text>
              </View>
            )}
            {/* Las puertas como filas de un índice, sin cajas (Mike, 2026-12-18: la caja de «Ir más hondo» no le gustaba). */}
            <View style={[styles.puertas, { borderColor: colors.border }]}>
              <Pressable
                onPress={hondo}
                accessibilityRole="button"
                accessibilityLabel={t('Ir más hondo: estudio profundo de {pasaje}', { pasaje: passage })}
                style={({ pressed }) => [styles.puerta, pressed && { opacity: 0.7 }]}
                testID="devocional-hondo"
              >
                <View style={[styles.hondoIcon, { backgroundColor: colors.accent }]}>
                  <SparkIcon color={colors.background} size={18} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.puertaTitulo, { color: colors.text }]}>{t('Ir más hondo')}</Text>
                  <Text style={[styles.puertaDetalle, { color: colors.muted }]} numberOfLines={1}>
                    {t('Contexto, original y preguntas')}
                  </Text>
                </View>
                <ChevronRightIcon color={colors.accent} size={18} />
              </Pressable>
              <VocesIglesia book={book} chapter={chapter} verse={verse} colors={colors} compacta />
            </View>
          </View>
        }
        pantalla={{
          izquierda: <MusicaPildora colors={colors} />,
          inicio: paraTi ? <ParaTiDevocional tema={paraTi} colors={colors} /> : undefined,
          derecha: <BotonCerrar colors={colors} label={t('Cerrar el devocional')} />,
          abajo: (
            <PreguntasAbajo
              turns={est.turns}
              busy={est.busy}
              onAsk={est.ask}
              onStop={est.stop}
              onClear={est.clearMine}
              placeholder={t('¿Qué no entiendes?')}
              disabled={!first?.text}
              colors={colors}
            />
          ),
        }}
      />
    </Marco>
  );
}

const styles = StyleSheet.create({
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  pensar: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16 },
  pensarText: { fontSize: 17, lineHeight: 25, marginTop: 6, fontFamily: serif, fontStyle: 'italic' },
  hondo: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 16 },
  hondoIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  puertas: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 4 },
  puerta: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  puertaTitulo: { fontFamily: serif, fontSize: 19, lineHeight: 24 },
  puertaDetalle: { fontSize: 13, marginTop: 2 },
  hondoTitle: { fontFamily: serif, fontSize: 18, lineHeight: 24, marginTop: 2 },
});
