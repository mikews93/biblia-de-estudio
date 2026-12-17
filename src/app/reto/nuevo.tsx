import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import Appear from '@/components/Appear';
import { Button, ErrorText, Field, text, useAction } from '@/components/comunidad/ui';
import { CheckIcon, RefreshIcon, SparkIcon, TrashIcon } from '@/components/icons';
import { useAccount } from '@/lib/comunidad';
import { type Book, getBooks } from '@/lib/data';
import type { PreguntaRepaso } from '@/lib/repaso';
import { comoVaReto, crearReto, preguntasDelMensaje, prepararRepasoCapitulo } from '@/lib/retoPreguntas';
import { MAX_ABIERTA, MAX_PREGUNTAS_RETO, MAX_TAREA, MIN_PREGUNTAS_RETO, abiertaDe, tareaDe } from '@/lib/retoTexto';
import { actualizarMensaje, parsePasaje, pasajeLabel, tituloDe, useTaller } from '@/lib/taller';
import { type Colors, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t as tr } from '@/lib/i18n';
const LETRAS = ['A', 'B', 'C', 'D'];
const DIAS = [
  { value: 3, label: '3 días' },
  { value: 7, label: 'Una semana' },
  { value: 14, label: 'Dos semanas' },
];

/**
 * Crear un reto de preguntas. Con ?mensaje=<id>, el del mensaje del Taller: la IA saca las preguntas del bosquejo y de
 * sus citas, y quien predica las cambia, escribe la tarea de la semana y elige a qué grupos avisar. Con ?grupo=<id>,
 * el de un grupo sobre un capítulo, con el repaso que la IA prepara una vez para todos.
 */
export default function NuevoReto() {
  const colors = useColors();
  const params = useLocalSearchParams<{ mensaje?: string; grupo?: string }>();
  const { usuario, grupos } = useAccount();
  const { mensajes, ready } = useTaller();
  const [books, setBooks] = useState<Book[]>([]);
  useEffect(() => {
    getBooks().then(setBooks).catch(() => {});
  }, []);

  if (!usuario)
    return (
      <View style={[styles.pagina, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ title: tr('Nuevo reto') }} />
        <Text style={[text.body, { color: colors.text }]}>{tr('Para crear un reto necesitas una cuenta. Para hacerlo, no.')}</Text>
        <Button label={tr('Entrar')} onPress={() => router.push('/entrar' as never)} style={{ marginTop: 16 }} />
      </View>
    );

  if (params.grupo) return <RetoDeGrupo grupo={params.grupo} nombre={grupos?.find((g) => g.id === params.grupo)?.nombre} books={books} colors={colors} />;

  const m = mensajes.find((x) => x.id === params.mensaje);
  if (!ready || !books.length) return <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />;
  if (!m)
    return (
      <View style={[styles.pagina, { backgroundColor: colors.background }]}>
        <Text style={[text.body, { color: colors.text }]}>{tr('No encontramos ese mensaje en este teléfono.')}</Text>
      </View>
    );
  return <RetoDelMensaje m={m} books={books} colors={colors} />;
}

function RetoDelMensaje({ m, books, colors }: { m: NonNullable<ReturnType<typeof useTaller>['mensajes'][number]>; books: Book[]; colors: Colors }) {
  const { grupos } = useAccount();
  const pasaje = pasajeLabel(m.pasaje, books);
  const [titulo, setTitulo] = useState(tituloDe(m, books));
  const [preguntas, setPreguntas] = useState<PreguntaRepaso[] | null>(null);
  const [vez, setVez] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [errorIA, setErrorIA] = useState<string | null>(null);
  const [abierta, setAbierta] = useState('¿Qué vas a hacer esta semana con este mensaje?');
  const [tarea, setTarea] = useState('');
  const [dias, setDias] = useState(7);
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [editando, setEditando] = useState<number | null>(null);
  const { busy, error, run } = useAction();

  const otras = () => {
    setCargando(true);
    setErrorIA(null);
    setVez((v) => v + 1);
  };
  // Al cambiar un reto ya publicado se parte de lo que tiene; «Otras preguntas» (vez > 0) pide preguntas nuevas.
  const existente = m.reto && vez === 0 ? m.reto : null;
  useEffect(() => {
    let vivo = true;
    const pedir = existente
      ? comoVaReto(existente).then(({ comoVa: { original } }) => {
          if (!vivo) return original.preguntas;
          if (original.abierta) setAbierta(original.abierta);
          if (original.tarea) setTarea(original.tarea);
          return original.preguntas;
        })
      : preguntasDelMensaje(m, books, vez);
    pedir
      .then((qs) => vivo && setPreguntas(qs.slice(0, MAX_PREGUNTAS_RETO)))
      .catch((e: Error) => vivo && setErrorIA(e.message))
      .finally(() => vivo && setCargando(false));
    return () => {
      vivo = false;
    };
  }, [m.id, existente, books, vez]); // eslint-disable-line react-hooks/exhaustive-deps

  const cambiar = (i: number, patch: Partial<PreguntaRepaso>) => setPreguntas((qs) => qs && qs.map((q, n) => (n === i ? { ...q, ...patch } : q)));
  const publicar = () =>
    run(async () => {
      const r = await crearReto({
        tipo: 'mensaje',
        titulo,
        pasaje,
        preguntas: preguntas ?? [],
        abierta,
        tarea: tarea.trim() || null,
        dias,
        grupos: elegidos,
        evento: m.evento?.codigo,
        mensaje: m.id,
        ...(m.reto && { codigo: m.reto }),
      });
      if (!r.codigo) throw new Error('No se pudo crear el reto.');
      actualizarMensaje(m.id, { reto: r.codigo });
      navigate(() => router.replace(`/reto/${r.codigo}/como-va` as never), 'forward');
    });
  const pocas = (preguntas?.length ?? 0) < MIN_PREGUNTAS_RETO;

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.pagina} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: m.reto ? tr('Cambiar el reto') : tr('Reto del mensaje') }} />
      <Text style={[styles.kicker, { color: colors.warm }]}>Taller · {tituloDe(m, books)}</Text>
      <Text style={{ color: colors.muted, fontSize: 15, lineHeight: 22 }}>
        {tr('Zarza arma las preguntas con tu bosquejo y las citas que usaste. Cámbialas si quieres. Tu iglesia las responde en su teléfono, sin cuenta, y al final se suma a la tarea de la semana.')}
      </Text>
      <Field label={tr('Título')} value={titulo} onChangeText={setTitulo} maxLength={90} />

      <View style={[styles.tarjeta, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.entre}>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>{preguntas ? `${preguntas.length} preguntas` : 'Preguntas'}</Text>
          <Pressable onPress={otras} disabled={cargando} accessibilityRole="button" hitSlop={8} style={styles.fila}>
            <RefreshIcon color={colors.warm} size={16} />
            <Text style={{ color: colors.warm, fontWeight: '700', fontSize: 14 }}>{tr('Otras preguntas')}</Text>
          </Pressable>
        </View>
        {cargando ? (
          <View style={[styles.fila, { paddingVertical: 18 }]}>
            <ActivityIndicator color={colors.warm} />
            <Text style={{ color: colors.muted, fontSize: 14, flex: 1 }}>{tr('Zarza lee tu bosquejo y sus citas para armar las preguntas…')}</Text>
          </View>
        ) : errorIA ? (
          <View style={{ gap: 10, paddingVertical: 10 }}>
            <Text style={{ color: colors.text, fontSize: 14 }}>{errorIA}</Text>
            <Button label={tr('Intentar otra vez')} kind="outline" onPress={otras} />
          </View>
        ) : (
          preguntas?.map((q, i) =>
            editando === i ? (
              <Appear key={i} style={[styles.pregunta, { borderColor: colors.border, gap: 10 }]}>
                <Field value={q.texto} onChangeText={(t) => cambiar(i, { texto: t })} multiline label={`Pregunta ${i + 1}`} maxLength={300} />
                {q.opciones.map((o, n) => (
                  <View key={n} style={styles.fila}>
                    <Pressable
                      onPress={() => cambiar(i, { correcta: n })}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: q.correcta === n }}
                      accessibilityLabel={tr('La correcta es la {n}', { n: LETRAS[n] })}
                      style={[styles.letra, { borderColor: q.correcta === n ? colors.warm : colors.border, backgroundColor: q.correcta === n ? colors.warm : 'transparent' }]}
                    >
                      {q.correcta === n ? <CheckIcon color={colors.background} size={15} strokeWidth={3} /> : <Text style={{ color: colors.text, fontWeight: '700' }}>{LETRAS[n]}</Text>}
                    </Pressable>
                    <View style={{ flex: 1 }}>
                      <Field value={o} onChangeText={(t) => cambiar(i, { opciones: q.opciones.map((x, k) => (k === n ? t : x)) })} maxLength={160} />
                    </View>
                  </View>
                ))}
                <Text style={{ color: colors.muted, fontSize: 12 }}>{tr('Toca la letra de la respuesta correcta.')}</Text>
                <View style={styles.entre}>
                  <Pressable onPress={() => (setPreguntas((qs) => qs && qs.filter((_, n) => n !== i)), setEditando(null))} accessibilityRole="button" hitSlop={8} style={styles.fila}>
                    <TrashIcon color={colors.muted} size={16} />
                    <Text style={{ color: colors.muted, fontSize: 14 }}>{tr('Quitar')}</Text>
                  </Pressable>
                  <Button label={tr('Listo')} kind="outline" onPress={() => setEditando(null)} />
                </View>
              </Appear>
            ) : (
              <Pressable key={i} onPress={() => setEditando(i)} accessibilityRole="button" accessibilityHint={tr('Cambiar la pregunta')} style={[styles.pregunta, { borderColor: colors.border }]}>
                <Text style={{ color: colors.text, fontSize: 15, lineHeight: 21, fontWeight: '600' }}>{q.texto}</Text>
                <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>
                  Correcta: <Text style={{ color: colors.warm, fontWeight: '700' }}>{q.opciones[q.correcta]}</Text>
                  {q.cita ? ` · ${q.cita}` : ''}
                </Text>
              </Pressable>
            ),
          )
        )}
      </View>

      <Field label={tr('La pregunta para cada uno (al final)')} value={abierta} onChangeText={setAbierta} multiline maxLength={MAX_ABIERTA} />
      <Field
        label={tr('La tarea de la semana (opcional)')}
        value={tarea}
        onChangeText={setTarea}
        multiline
        maxLength={MAX_TAREA}
        placeholder={`Lee ${pasaje || 'el pasaje'} cada día hasta el domingo y anota una cosa que comprobaste`}
      />
      <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: -6 }}>{tr('Quien se sume con «Me sumo» la recibe a mitad de semana como recordatorio.')}</Text>

      <View style={[styles.tarjeta, { backgroundColor: colors.surface, borderColor: colors.border, paddingVertical: 6 }]}>
        <Text style={[styles.subtitulo, { color: colors.text }]}>{tr('Abierto durante')}</Text>
        <View style={[styles.fila, { flexWrap: 'wrap', paddingBottom: 10 }]}>
          {DIAS.map((d) => (
            <Pressable
              key={d.value}
              onPress={() => setDias(d.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: dias === d.value }}
              style={[styles.chip, { backgroundColor: dias === d.value ? colors.accent : colors.accentSoft }]}
            >
              <Text style={{ color: dias === d.value ? colors.background : colors.text, fontWeight: '600' }}>{d.label}</Text>
            </Pressable>
          ))}
        </View>
        {(grupos ?? []).map((g) => (
          <View key={g.id} style={[styles.entre, styles.renglon, { borderColor: colors.border }]}>
            <Text style={{ color: colors.text, fontSize: 15, flex: 1 }}>Avisar a {g.nombre}</Text>
            <Switch
              value={elegidos.includes(g.id)}
              onValueChange={(v) => setElegidos((xs) => (v ? [...xs, g.id] : xs.filter((x) => x !== g.id)))}
              trackColor={{ true: colors.warm, false: colors.border }}
              accessibilityLabel={`Avisar a ${g.nombre}`}
            />
          </View>
        ))}
      </View>

      {pocas && !cargando && <Text style={{ color: colors.muted, fontSize: 14 }}>El reto necesita al menos {MIN_PREGUNTAS_RETO} preguntas.</Text>}
      <ErrorText>{error}</ErrorText>
      <Button label={m.reto ? tr('Guardar los cambios') : tr('Publicar el reto')} onPress={publicar} busy={busy} disabled={cargando || pocas || !titulo.trim()} />
      <Text style={{ color: colors.muted, fontSize: 13, textAlign: 'center' }}>{tr('Al terminar de presentar aparece el QR del reto.')}</Text>
    </ScrollView>
  );
}

function RetoDeGrupo({ grupo, nombre, books, colors }: { grupo: string; nombre?: string; books: Book[]; colors: Colors }) {
  const [cita, setCita] = useState('');
  const [tarea, setTarea] = useState('');
  const [dias, setDias] = useState(7);
  const [preparando, setPreparando] = useState(false);
  const { busy, error, run, setError } = useAction();
  const p = parsePasaje(cita, books);
  const label = p ? pasajeLabel({ book: p.book, chapter: p.chapter }, books) : '';

  const crear = () =>
    run(async () => {
      if (!p) throw new Error('Escribe un capítulo, por ejemplo «Juan 3».');
      const datos = { tipo: 'grupo' as const, grupos: [grupo], libro: p.book, capitulo: p.chapter, pasaje: label, titulo: label, tarea: tarea.trim() || tareaDe(label), dias };
      let r = await crearReto(datos);
      if (r.pendiente) {
        // El repaso del capítulo aún no existe: se prepara una vez para todos y se vuelve a pedir.
        setPreparando(true);
        try {
          await prepararRepasoCapitulo(p.book, p.chapter);
        } finally {
          setPreparando(false);
        }
        r = await crearReto(datos);
      }
      if (!r.codigo) throw new Error('No se pudieron preparar las preguntas. Inténtalo otra vez.');
      navigate(() => router.replace(`/reto/${r.codigo}/como-va` as never), 'forward');
    });

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.pagina} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: tr('Reto para el grupo') }} />
      <Text style={[styles.kicker, { color: colors.warm }]}>{nombre ?? 'Tu grupo'}</Text>
      <Text style={[styles.titulo, { color: colors.text }]}>{tr('Un reto sobre un capítulo')}</Text>
      <Text style={{ color: colors.muted, fontSize: 15, lineHeight: 22 }}>
        {tr('Zarza prepara 4 a 6 preguntas del capítulo, y una para que cada uno diga qué se lleva. Le avisamos al grupo.')}
      </Text>
      <Field label={tr('Capítulo')} value={cita} onChangeText={(t) => (setCita(t), setError(null))} placeholder={tr('Juan 3')} autoCapitalize="words" />
      {label ? <Text style={{ color: colors.warm, fontWeight: '700', marginTop: -6 }}>{label}</Text> : null}
      <Field label={tr('La tarea de la semana (opcional)')} value={tarea} onChangeText={setTarea} multiline maxLength={MAX_TAREA} placeholder={label ? tareaDe(label) : tr('Lee el capítulo otra vez esta semana')} />
      <View style={[styles.fila, { flexWrap: 'wrap' }]}>
        {DIAS.map((d) => (
          <Pressable
            key={d.value}
            onPress={() => setDias(d.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: dias === d.value }}
            style={[styles.chip, { backgroundColor: dias === d.value ? colors.accent : colors.accentSoft }]}
          >
            <Text style={{ color: dias === d.value ? colors.background : colors.text, fontWeight: '600' }}>{d.label}</Text>
          </Pressable>
        ))}
      </View>
      {label ? <Text style={{ color: colors.muted, fontSize: 13 }}>Al final cada uno responde: «{abiertaDe(label)}»</Text> : null}
      <ErrorText>{error}</ErrorText>
      <Button label={preparando ? tr('Zarza prepara las preguntas…') : tr('Crear el reto')} icon={SparkIcon} onPress={crear} busy={busy} disabled={!p} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pagina: { padding: 18, gap: 14, width: '100%', maxWidth: 640, alignSelf: 'center' },
  kicker: { fontSize: 13, fontWeight: '700' },
  titulo: { fontFamily: serif, fontSize: 26, lineHeight: 31, fontWeight: '700' },
  tarjeta: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8 },
  entre: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 8 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pregunta: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 12, gap: 4 },
  letra: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  subtitulo: { fontSize: 15, fontWeight: '700', paddingVertical: 10 },
  chip: { borderRadius: 22, paddingHorizontal: 16, minHeight: 44, justifyContent: 'center' },
  renglon: { borderTopWidth: StyleSheet.hairlineWidth, minHeight: 52 },
});
