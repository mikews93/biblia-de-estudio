// /profundo/juan/15?v=1: el estudio profundo a pantalla completa, por capítulos (Mike, 2026-12-18: la opción 2 del
// lienzo, con las dos puertas desde el versículo). Cada «## » de la respuesta es un capítulo que se pasa tocando a la
// izquierda o a la derecha, como el devocional; el primero es la portada con el índice y el último, el trasfondo
// (el mundo de entonces y las familias) con las fuentes. Abajo, la caja de preguntas.
import { Stack } from 'expo-router';
import { ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import Appear from '@/components/Appear';
import { BotonCerrar, Marco, cerrarPantalla, PreguntasAbajo, Problema, abrirCita, usePasajeDeRuta, useEstudio } from '@/components/estudio/EstudioPantalla';
import Historias from '@/components/estudio/Historias';
import { ChevronRightIcon } from '@/components/icons';
import { MusicaPildora } from '@/components/MusicaDevocional';
import NoEncontrada from '@/components/NoEncontrada';
import StudyBackground from '@/components/StudyBackground';
import StudySignals from '@/components/StudySignals';
import { Markdown, SourcePeek, Sources } from '@/components/StudyText';
import { anotar } from '@/lib/actividad';
import { useAmbienteEnPantalla } from '@/lib/ambiente';
import { capitulosDe } from '@/lib/capitulosEstudio';
import { Source } from '@/lib/estudio';
import { fechaLocal } from '@/lib/rachaTexto';
import { forgetKept, studyKeep } from '@/lib/recordado';
import { chapterHref, verseHref } from '@/lib/routes';
import { huella } from '@/lib/sellos';
import { ColoresForzados, historia, serif, useColors, useSettings } from '@/lib/theme';
import { tocar } from '@/lib/toques';
import { usar } from '@/lib/usoFunciones';

import { t } from '@/lib/i18n';

// La misma noche cálida del devocional (Mike 2026-12-18: «no se ve tan bien como en el diseño»).
export default function ProfundoScreen() {
  return (
    <ColoresForzados colors={historia}>
      <Profundo />
    </ColoresForzados>
  );
}

function Profundo() {
  const colors = useColors();
  const { settings } = useSettings();
  const { book, noExiste, chapter, verse, hasta } = usePasajeDeRuta();
  const est = useEstudio(book, chapter, verse, hasta, 'profundo');
  const first = est.turns[0];
  const [actual, setActual] = useState(0);
  const [peek, setPeek] = useState<Source | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useAmbienteEnPantalla();

  useEffect(() => {
    usar('estudiar').catch(() => {});
    tocar('estudio', 'profundo');
  }, []);
  useEffect(
    () => () => {
      if (book) forgetKept(studyKeep(book.id, chapter, verse));
    },
    [book, chapter, verse],
  );

  const { entrada, capitulos } = useMemo(() => capitulosDe(first?.text ?? ''), [first?.text]);
  const listo = !!first?.text && !(est.busy && est.turns.length <= 1);
  // Portada, los capítulos que ya llegaron y, al final, el trasfondo.
  const partes = [t('Portada'), ...capitulos.map((c) => c.titulo), ...(listo ? [t('Trasfondo')] : [])];
  const passage = book ? (verse ? `${book.name} ${chapter}:${verse}${hasta ? `-${hasta}` : ''}` : `${book.name} ${chapter}`) : '';

  // En Mi diario: el estudio profundo queda anotado cuando llegó entero.
  useEffect(() => {
    if (!book || !listo || first?.cortada) return;
    const ref = `${book.id}.${chapter}${verse ? `.${verse}` : ''}`;
    anotar('profundo', ref, passage, verse ? verseHref(book.id, chapter, verse) : chapterHref(book.id, chapter));
    huella('profundo', `${fechaLocal()}|${ref}`).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo, book?.id]);

  if (noExiste) return <NoEncontrada />;
  if (!book) {
    return (
      <Marco>
        <Stack.Screen options={{ headerShown: false }} />
        <ActivityIndicator color={colors.accent} style={{ marginTop: 80 }} />
      </Marco>
    );
  }

  const ir = (i: number) => {
    setActual(Math.max(0, Math.min(partes.length - 1, i)));
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const cap = actual > 0 ? capitulos[actual - 1] : undefined;
  const esTrasfondo = listo && actual === partes.length - 1 && actual > 0;
  const escribiendo = est.busy && est.turns.length <= 1;

  return (
    <Marco>
      <Stack.Screen options={{ headerShown: false, title: t('Estudio profundo') }} />
      <Historias
        partes={partes}
        actual={actual}
        puedeSeguir={actual < partes.length - 1}
        onIr={ir}
        alTerminar={listo ? cerrarPantalla : undefined}
        colors={colors}
        scrollRef={scroll}
        izquierda={<BotonCerrar colors={colors} label={t('Cerrar el estudio')} />}
        derecha={<MusicaPildora colors={colors} />}
        kicker={
          actual === 0
            ? t('ESTUDIO PROFUNDO')
            : esTrasfondo
              ? t('TRASFONDO')
              : t('CAPÍTULO {n} DE {total}', { n: actual, total: Math.max(capitulos.length, actual) })
        }
        titulo={actual === 0 ? passage : esTrasfondo ? t('El mundo del pasaje') : cap?.titulo}
        pista={actual === 0 ? t('El contexto, el original y lo que dicen las fuentes') : undefined}
        clave={`${actual}`}
        tip={actual === 0 && capitulos.length > 0 ? t('Toca a la derecha para empezar ›') : undefined}
        abajo={
          <PreguntasAbajo
            turns={est.turns}
            busy={est.busy}
            onAsk={est.ask}
            onStop={est.stop}
            onClear={est.clearMine}
            placeholder={t('Pregunta lo que quieras')}
            disabled={!first?.text}
            colors={colors}
          />
        }
      >
        {est.turns.length <= 1 && <Problema error={est.error} retry={est.retry} colors={colors} />}

        {actual === 0 && (
          <View style={{ marginTop: 18, gap: 16 }}>
            {!!entrada && <Markdown text={entrada} colors={colors} sources={first?.sources} onCite={setPeek} onOpenRef={abrirCita} />}
            {capitulos.length > 0 && (
              <View style={[styles.indice, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                {capitulos.map((c, i) => (
                  <Appear key={c.titulo} delay={i * 40}>
                    <Pressable
                      onPress={() => ir(i + 1)}
                      accessibilityRole="button"
                      style={({ pressed }) => [styles.fila, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }, pressed && { opacity: 0.7 }]}
                    >
                      <Text style={[styles.num, { color: colors.warm }]}>{i + 1}</Text>
                      <Text style={[styles.filaTitulo, { color: colors.text }]}>{c.titulo}</Text>
                      <ChevronRightIcon color={colors.muted} size={16} />
                    </Pressable>
                  </Appear>
                ))}
              </View>
            )}
            {escribiendo && (
              <View style={styles.cargando}>
                <ActivityIndicator color={colors.accent} />
                <Text style={{ color: colors.muted }}>
                  {capitulos.length ? t('Llegan más capítulos…') : t('Preparando el estudio…')}
                </Text>
              </View>
            )}
          </View>
        )}

        {cap && !esTrasfondo && (
          <View style={{ marginTop: 18 }}>
            <Markdown
              text={cap.texto}
              colors={colors}
              escribiendo={escribiendo && actual === capitulos.length}
              sources={first?.sources}
              onCite={setPeek}
              onOpenRef={abrirCita}
            />
          </View>
        )}

        {esTrasfondo && (
          <View style={{ marginTop: 18, gap: 18 }}>
            <StudyBackground book={book.id} bookName={book.name} chapter={chapter} verse={verse} />
            {!!first?.text && <Sources sources={first.sources ?? []} text={first.text} colors={colors} onOpen={abrirCita} />}
            {!hasta && (
              <StudySignals
                pasaje={{ book: book.id, chapter, verse, enfoque: 'profundo' }}
                frecuentes={settings.modo === 'general'}
                colors={colors}
                onOpen={abrirCita}
                onCite={setPeek}
              />
            )}
            {/* El final del estudio: un botón claro para salir, además de la franja derecha. */}
            <Pressable
              onPress={cerrarPantalla}
              accessibilityRole="button"
              testID="profundo-terminar"
              style={({ pressed }) => [styles.terminar, { backgroundColor: colors.warm }, pressed && { opacity: 0.8 }]}
            >
              <Text style={[styles.terminarTexto, { color: colors.background }]}>{t('Terminar el estudio')}</Text>
            </Pressable>
          </View>
        )}
      </Historias>
      {peek && <SourcePeek source={peek} colors={colors} onOpen={abrirCita} onClose={() => setPeek(null)} version={est.aiVersion.id} />}
    </Marco>
  );
}

const styles = StyleSheet.create({
  indice: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 14 },
  num: { fontFamily: serif, fontSize: 20, fontWeight: '700', width: 22 },
  filaTitulo: { flex: 1, fontSize: 16, fontWeight: '600' },
  terminar: { alignSelf: 'center', borderRadius: 26, paddingHorizontal: 28, paddingVertical: 14, marginTop: 6 },
  terminarTexto: { fontSize: 16, fontWeight: '700' },
  cargando: { flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'center', paddingVertical: 12 },
});
