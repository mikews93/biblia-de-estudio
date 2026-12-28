import * as Clipboard from 'expo-clipboard';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { confirm } from '@/components/comunidad/confirm';
import { Button, Card, Chips, ErrorText, Field, IconText, SectionTitle, text, useAction } from '@/components/comunidad/ui';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  DocumentIcon,
  type IconProps,
  LiveIcon,
  PlayIcon,
  SparkIcon,
} from '@/components/icons';
import BuscarPasaje from '@/components/taller/BuscarPasaje';
import DocumentoVista from '@/components/taller/DocumentoVista';
import PublicarEvento from '@/components/evento/Publicar';
import RetoDelMensaje from '@/components/reto/RetoDelMensaje';
import { DinamicaDeParte } from '@/components/taller/Dinamicas';
import TallerIA, { Modo, Paso } from '@/components/taller/TallerIA';
import { api, useAccount } from '@/lib/comunidad';
import { Book, Verse, getBooks, getChapter } from '@/lib/data';
import { documentoDe, extremosQueFaltan, faltantes, fechaLarga } from '@/lib/documento';
import { Momento, dinamica } from '@/lib/dinamicas';
import { chapterHref, verseHref } from '@/lib/routes';
import {
  Mensaje,
  PLANTILLAS,
  Seccion,
  actualizarMensaje,
  actualizarSeccion,
  anadirExtremo,
  applyTemplate,
  borrarMensaje,
  comoTexto,
  duplicarMensaje,
  duracion,
  enPasaje,
  hojaDelGrupo,
  ideaCentral,
  nuevaSeccion,
  parsePasaje,
  pasajeLabel,
  revisionPara,
  terminarMensaje,
  tipoInfo,
  tituloDe,
  useTaller,
} from '@/lib/taller';
import { guardarTallerIa, leerTallerIa } from '@/lib/tallerIa';
import { serif, useColors } from '@/lib/theme';
import { tocar } from '@/lib/toques';
import { navigate } from '@/lib/transition';

import { t as tr } from '@/lib/i18n';
type Step = 'pasaje' | 'idea' | 'bosquejo' | 'revisar' | 'documento' | 'compartir';

const STEPS: { step: Step; label: string }[] = [
  { step: 'pasaje', label: '1 Pasaje' },
  { step: 'idea', label: '2 Idea central' },
  { step: 'bosquejo', label: '3 Bosquejo' },
  { step: 'revisar', label: '4 Revisar' },
  { step: 'documento', label: '5 Documento' },
  { step: 'compartir', label: '6 Presentar' },
];

const OBSERVAR = [
  '¿Quién habla, a quién, dónde y cuándo?',
  '¿Qué pasa o qué se enseña?',
  '¿Qué palabras o ideas se repiten?',
  '¿Qué conectores aparecen: «pero», «por tanto», «para que»?',
  '¿Qué viene antes y después del pasaje?',
];

export default function MensajeScreen() {
  // `paso`: abrir en un paso («compartir» desde Mis sermones, para elegir qué ve la congregación).
  const { id, paso } = useLocalSearchParams<{ id: string; paso?: string }>();
  const colors = useColors();
  const { mensajes, ready } = useTaller();
  const [books, setBooks] = useState<Book[]>([]);
  const [step, setStep] = useState<Step>('pasaje');
  const [ia, setIa] = useState<{ modo: Modo; paso: Paso } | null>(null);
  const [restaurado, setRestaurado] = useState(false);
  const m = mensajes.find((x) => x.id === id);

  useEffect(() => {
    getBooks().then(setBooks).catch(() => {});
  }, []);

  // Vuelve al paso en que iba y al Acompañante si estaba abierto (también si la app se cerró).
  // Uno nuevo con pasaje ya elegido empieza en la idea central.
  useEffect(() => {
    if (!m || restaurado) return;
    leerTallerIa(m.id).then((e) => {
      const vista = e?.vista as { paso?: Step; ia?: { modo: Modo; paso: Paso } | null } | undefined;
      if (paso && STEPS.some((s) => s.step === paso)) setStep(paso as Step);
      else if (vista?.paso && STEPS.some((s) => s.step === vista.paso)) setStep(vista.paso);
      else if (m.pasaje && !m.tema && !m.observacion) setStep('idea');
      if (vista?.ia && m.pasaje) setIa(vista.ia);
      setRestaurado(true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m?.id]);

  // Hasta qué paso llega la gente (src/lib/toquesClaves.ts), una vez al día por teléfono.
  useEffect(() => {
    if (restaurado) tocar('taller', `paso-${step}`);
  }, [restaurado, step]);

  useEffect(() => {
    if (restaurado && m) guardarTallerIa(m.id, { vista: { paso: step, ia } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurado, step, ia]);

  if (!ready || (m && !restaurado)) return <ActivityIndicator color={colors.accent} style={{ marginTop: 60 }} />;
  if (!m) {
    return (
      <View style={styles.page}>
        <Stack.Screen options={{ title: tr('Taller') }} />
        <Text style={[text.body, { color: colors.text }]}>{tr('Este mensaje ya no existe en este dispositivo.')}</Text>
        <Button label={tr('Volver al Taller')} kind="outline" onPress={() => router.replace('/taller')} style={{ marginTop: 16 }} />
      </View>
    );
  }

  const set = (patch: Partial<Mensaje>) => actualizarMensaje(m.id, patch);
  const iaPaso: Paso = step === 'compartir' || step === 'documento' ? 'revisar' : step;
  const askAI = (modo: Modo) => {
    tocar('taller', 'ia');
    setIa({ modo, paso: iaPaso });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: tipoInfo(m.tipo).nombre }} />
      <View style={[styles.steps, { borderColor: colors.border }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stepsInner}>
          {STEPS.map((s) => {
            const on = s.step === step;
            return (
              <Pressable
                key={s.step}
                onPress={() => setStep(s.step)}
                accessibilityRole="tab"
                aria-selected={on}
                style={[styles.stepTab, on && { borderBottomColor: colors.accent }]}
              >
                <Text style={{ color: on ? colors.text : colors.muted, fontWeight: '700' }}>{s.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <Text style={[styles.kicker, { color: colors.muted }]}>
          {tipoInfo(m.tipo).nombre.toUpperCase()}
          {m.pasaje && m.titulo.trim() ? ` · ${pasajeLabel(m.pasaje, books).toUpperCase()}` : ''}
        </Text>
        <Text style={[text.title, { color: colors.text }]}>{tituloDe(m, books)}</Text>
        {m.terminado && step !== 'documento' && (
          <Pressable
            onPress={() => navigate(() => router.push(`/taller/${m.id}/documento?desde=editor`), 'forward')}
            accessibilityRole="link"
            style={({ pressed }) => [styles.terminado, { backgroundColor: colors.warmSoft }, pressed && { opacity: 0.8 }]}
          >
            <CheckIcon color={colors.warm} size={15} strokeWidth={2.4} />
            <Text style={{ color: colors.text, fontSize: 14, flex: 1 }}>
              {tr('En')} <Text style={{ fontWeight: '700' }}>{tr('Mis sermones')}</Text> desde el {fechaLarga(m.terminado)}. Lo que cambies se guarda en él.
            </Text>
            <ChevronRightIcon color={colors.warm} size={17} />
          </Pressable>
        )}

        {step === 'pasaje' && <PasajeStep m={m} books={books} set={set} />}
        {step === 'idea' && <IdeaStep m={m} set={set} onAsk={askAI} />}
        {step === 'bosquejo' && <BosquejoStep m={m} mensajes={mensajes} set={set} books={books} />}
        {step === 'revisar' && <RevisarStep m={m} set={set} onReview={() => askAI('revisar')} />}
        {step === 'documento' && <DocumentoStep m={m} set={set} books={books} />}
        {step === 'compartir' && <CompartirStep m={m} books={books} />}

        {step !== 'compartir' && (
          <View style={[styles.aiBox, { borderColor: colors.border }]}>
            <IconText icon={SparkIcon} color={colors.accent} size={13}>
              <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 12, letterSpacing: 1 }}>{tr('ACOMPAÑANTE')}</Text>
            </IconText>
            {m.pasaje ? (
              <View style={styles.aiRow}>
                <Button label={tr('Pregúntame')} kind="outline" onPress={() => askAI('preguntar')} style={{ flex: 1 }} />
                <Button
                  label={step === 'revisar' ? 'Revisa mi borrador' : 'Sugiéreme'}
                  kind="outline"
                  onPress={() => askAI(step === 'revisar' ? 'revisar' : 'sugerir')}
                  style={{ flex: 1 }}
                />
              </View>
            ) : (
              <Text style={{ color: colors.muted, marginTop: 6 }}>{tr('Elige un pasaje para que la IA te acompañe.')}</Text>
            )}
          </View>
        )}

        <View style={styles.nav}>
          {step !== 'pasaje' ? (
            <Button label={tr('Anterior')} icon={ChevronLeftIcon} kind="quiet" onPress={() => setStep(STEPS[STEPS.findIndex((s) => s.step === step) - 1].step)} />
          ) : (
            <View />
          )}
          {step !== 'compartir' && (
            <Button label={tr('Siguiente')} icon={ChevronRightIcon} iconAfter onPress={() => setStep(STEPS[STEPS.findIndex((s) => s.step === step) + 1].step)} />
          )}
        </View>
      </ScrollView>
      {ia && m.pasaje && (
        <TallerIA mensaje={m} paso={ia.paso} modo={ia.modo} title={pasajeLabel(m.pasaje, books)} onClose={() => setIa(null)} />
      )}
    </View>
  );
}

type StepProps = { m: Mensaje; set: (patch: Partial<Mensaje>) => void };

function PasajeStep({ m, books, set }: StepProps & { books: Book[] }) {
  const colors = useColors();
  const [verses, setVerses] = useState<Verse[] | null>(null);
  const [whole, setWhole] = useState(false);
  const p = m.pasaje;

  useEffect(() => {
    setVerses(null);
    if (p) getChapter(p.book, p.chapter).then((v) => setVerses(v.filter(([n]) => enPasaje(p, n)))).catch(() => {});
  }, [p?.book, p?.chapter, p?.from, p?.to]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ marginTop: 16, gap: 14 }}>
      {!!m.ia && (
        <Pressable
          onPress={() => navigate(() => router.push(`/taller/${m.id}/borrador`), 'forward')}
          accessibilityRole="link"
          style={({ pressed }) => [styles.situacion, { borderColor: colors.accent, backgroundColor: colors.accentSoft }, pressed && { opacity: 0.8 }]}
        >
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{tr('Ver el borrador completo ›')}</Text>
          <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>{tr('Para leerlo de corrido, pedir cambios hablando y escucharlo.')}</Text>
        </Pressable>
      )}
      {!!m.situacion && (
        <View style={[styles.situacion, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700', letterSpacing: 0.8 }}>{tr('LO QUE QUERÍAS TRATAR')}</Text>
          <Text style={{ color: colors.text, fontFamily: serif, fontSize: 16, lineHeight: 25, marginTop: 4 }} numberOfLines={6}>
            {m.situacion}
          </Text>
        </View>
      )}
      <BuscarPasaje books={books} pasaje={m.pasaje} onElegir={(pasaje) => set({ pasaje })} />
      {p && (
        <Card>
          {verses ? (
            <Text style={{ fontFamily: serif, fontSize: 16, lineHeight: 26, color: colors.text }} numberOfLines={whole ? undefined : 6}>
              {verses.map(([n, t]) => (
                <Text key={n}>
                  <Text style={{ color: colors.accent, fontSize: 11 }}>{n} </Text>
                  {t}{' '}
                </Text>
              ))}
            </Text>
          ) : (
            <ActivityIndicator color={colors.accent} />
          )}
          {verses && verses.length > 3 && (
            <Pressable onPress={() => setWhole(!whole)} style={{ marginTop: 6 }}>
              <Text style={{ color: colors.muted, fontWeight: '600' }}>{whole ? 'Ver menos' : 'Ver todo el pasaje'}</Text>
            </Pressable>
          )}
          <Pressable
            onPress={() => navigate(() => router.push(p.from ? verseHref(p.book, p.chapter, p.from) : chapterHref(p.book, p.chapter)), 'forward')}
            style={{ marginTop: 10 }}
          >
            <Text style={{ color: colors.accent, fontWeight: '700' }}>{tr('Estudiar en el lector: original, referencias, comentario ›')}</Text>
          </Pressable>
        </Card>
      )}
      <Field label={tr('Título (opcional)')} value={m.titulo} onChangeText={(titulo) => set({ titulo })} placeholder={tr('Cómo lo llamarás')} />
      <SectionTitle>{tr('Observar')}</SectionTitle>
      {OBSERVAR.map((q) => (
        <Text key={q} style={{ color: colors.text, fontSize: 15, lineHeight: 22 }}>
          • {q}
        </Text>
      ))}
      <Field
        multiline
        value={m.observacion}
        onChangeText={(observacion) => set({ observacion })}
        placeholder={tr('Lo que ves en el texto, palabras del original, referencias que te ayudan…')}
        style={{ minHeight: 120 }}
      />
    </View>
  );
}

function IdeaStep({ m, set, onAsk }: StepProps & { onAsk: (modo: Modo) => void }) {
  const colors = useColors();
  const idea = ideaCentral(m);
  // Del 18 al 28 de diciembre, 7 de 24 mensajes se quedaron aquí con pasaje y sin una letra: la ayuda va arriba,
  // no al final de la página (Mike, 2026-12-28).
  const vacio = !m.tema.trim() && !m.complemento.trim();
  return (
    <View style={{ marginTop: 16, gap: 14 }}>
      <Text style={[text.body, { color: colors.muted }]}>
        {tr('Un mensaje edifica cuando tiene una sola idea que sale del texto. Si no cabe en una frase, todavía no está clara.')}
      </Text>
      {vacio && m.pasaje && (
        <View style={[styles.ayudaIdea, { backgroundColor: colors.accentSoft, borderColor: colors.accent }]}>
          <IconText icon={SparkIcon} color={colors.accent} size={14}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{tr('¿No sabes por dónde empezar?')}</Text>
          </IconText>
          <Text style={{ color: colors.muted, fontSize: 13.5, lineHeight: 19, marginTop: 4 }}>
            {tr('La IA lee el pasaje contigo y te propone ideas centrales que salen del texto. Tú eliges y las dices con tus palabras.')}
          </Text>
          <View style={styles.aiRow}>
            <Button
              label={tr('Sugiéreme ideas')}
              onPress={() => {
                tocar('taller', 'idea-ayuda');
                onAsk('sugerir');
              }}
              style={{ flex: 1 }}
            />
            <Button
              label={tr('Pregúntame')}
              kind="outline"
              onPress={() => {
                tocar('taller', 'idea-ayuda');
                onAsk('preguntar');
              }}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      )}
      <Field label={tr('Tema: ¿de qué habla el pasaje?')} value={m.tema} onChangeText={(tema) => set({ tema })} placeholder={tr('Por ejemplo, el amor del Padre')} />
      <Field
        label={tr('Complemento: ¿qué dice de eso?')}
        value={m.complemento}
        onChangeText={(complemento) => set({ complemento })}
        placeholder={tr('…sale a buscarnos antes de que lleguemos')}
        multiline
        style={{ minHeight: 60 }}
      />
      {idea ? (
        <View style={[styles.idea, { backgroundColor: colors.accentSoft }]}>
          <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 }}>{tr('IDEA CENTRAL')}</Text>
          <Text style={{ color: colors.text, fontFamily: serif, fontSize: 19, lineHeight: 27, marginTop: 4 }}>{idea}</Text>
        </View>
      ) : null}
      <Field
        label={tr('La necesidad: ¿qué debilidad o necesidad humana toca?')}
        value={m.necesidad}
        onChangeText={(necesidad) => set({ necesidad })}
        multiline
        style={{ minHeight: 60 }}
        placeholder={tr('Lo que compartimos con los primeros lectores')}
      />
      <Field
        label={tr('La gracia: ¿cómo responde Dios?')}
        value={m.gracia}
        onChangeText={(gracia) => set({ gracia })}
        multiline
        style={{ minHeight: 60 }}
        placeholder={tr('Lo que Dios hace en Cristo, no solo «esfuérzate más»')}
      />
      <Field
        label={tr('Tiempo disponible (minutos)')}
        value={String(m.minutos || '')}
        onChangeText={(v) => set({ minutos: Number(v.replace(/\D/g, '')) || 0 })}
        keyboardType="number-pad"
        style={{ width: 100 }}
      />
    </View>
  );
}

const MOMENTO_DE: Record<string, Momento> = {
  Conexión: 'conectar',
  Bienvenida: 'conectar',
  'Mirar arriba': 'texto',
  Edificación: 'texto',
  'Mirar adelante': 'aplicar',
  Oración: 'aplicar',
  Evangelismo: 'aplicar',
};

/** El pasaje de apoyo que la maqueta sugirió para una parte; se abre en el lector. */
function Apoyo({ apoyo, books }: { apoyo: NonNullable<Seccion['apoyo']>; books: Book[] }) {
  const colors = useColors();
  const p = parsePasaje(apoyo.cita, books);
  return (
    <Pressable
      disabled={!p}
      onPress={() => p && navigate(() => router.push(p.from ? verseHref(p.book, p.chapter, p.from) : chapterHref(p.book, p.chapter)), 'forward')}
      accessibilityRole={p ? 'link' : undefined}
      style={({ pressed }) => [styles.apoyo, { borderColor: colors.accent, backgroundColor: colors.accentSoft }, pressed && { opacity: 0.75 }]}
    >
      <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '700', letterSpacing: 0.8 }}>{tr('PASAJE DE APOYO')}</Text>
      <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20, marginTop: 2 }}>
        <Text style={{ fontWeight: '700' }}>{apoyo.cita}</Text>
        {apoyo.porque ? ` · ${apoyo.porque}` : ''}
        {p ? <Text style={{ color: colors.accent, fontWeight: '700' }}> ›</Text> : null}
      </Text>
    </Pressable>
  );
}

function BosquejoStep({ m, mensajes, set, books }: StepProps & { mensajes: Mensaje[]; books: Book[] }) {
  const colors = useColors();
  const opciones = PLANTILLAS.filter((p) => p.tipo === m.tipo);
  const total = duracion(m);
  const encuentro = m.tipo === 'encuentro';
  // Lo que quedó del encuentro anterior, para «Mirar atrás».
  const anterior = mensajes
    .filter((x) => x.tipo === 'encuentro' && x.id !== m.id && x.seguimiento.trim() && x.creado < m.creado)
    .sort((a, b) => b.creado.localeCompare(a.creado))[0];

  const move = (i: number, dir: -1 | 1) => {
    const next = [...m.secciones];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    set({ secciones: next });
  };

  const changeTemplate = async (id: string) => {
    if (id === m.plantilla) return;
    const written = m.secciones.some((s) => s.texto.trim() || s.paraGrupo?.trim());
    if (written && !(await confirm(tr('¿Cambiar de estructura?'), tr('Lo que escribiste se mantiene, en el mismo orden de las partes.'), tr('Cambiar')))) return;
    set(applyTemplate(m, id));
  };

  return (
    <View style={{ marginTop: 16, gap: 14 }}>
      <Text style={[styles.label, { color: colors.muted }]}>{tr('ESTRUCTURA')}</Text>
      <Chips options={opciones.map((p) => ({ value: p.id, label: p.nombre }))} value={m.plantilla} onChange={changeTemplate} />
      <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>{PLANTILLAS.find((p) => p.id === m.plantilla)?.descripcion}</Text>
      {ideaCentral(m) ? (
        <Text style={{ color: colors.text, fontFamily: serif, fontSize: 16, fontStyle: 'italic' }}>Idea central: {ideaCentral(m)}</Text>
      ) : null}

      {m.secciones.map((s, i) => {
        return (
          <Card key={s.id}>
            <View style={styles.secHead}>
              <View style={{ flex: 1 }}>
                <Field
                  value={s.titulo}
                  onChangeText={(titulo) => actualizarSeccion(m.id, s.id, { titulo })}
                  style={styles.secTitle}
                  accessibilityLabel={tr('Título de la parte')}
                />
              </View>
              <View style={styles.secTools}>
                <Tool icon={ArrowUpIcon} disabled={i === 0} onPress={() => move(i, -1)} hint={tr('Subir')} />
                <Tool icon={ArrowDownIcon} disabled={i === m.secciones.length - 1} onPress={() => move(i, 1)} hint={tr('Bajar')} />
                <Tool
                  icon={CloseIcon}
                  hint={tr('Quitar')}
                  onPress={async () => {
                    const empty = !s.texto.trim() && !s.paraGrupo?.trim() && !s.claves?.trim();
                    if (empty || (await confirm(`¿Quitar «${s.titulo}»?`, tr('Se borra lo que escribiste en esta parte.'), tr('Quitar')))) {
                      set({ secciones: m.secciones.filter((x) => x.id !== s.id) });
                    }
                  }}
                />
              </View>
            </View>
            {!!s.ayuda && <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19, marginBottom: 8 }}>{tr(s.ayuda)}</Text>}
            {s.apoyo && <Apoyo apoyo={s.apoyo} books={books} />}
            {encuentro && /mirar atr/i.test(s.titulo) && anterior && (
              <View style={[styles.previous, { backgroundColor: colors.accentSoft }]}>
                <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 }}>{tr('LA VEZ ANTERIOR')}</Text>
                <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20, marginTop: 2 }}>{anterior.seguimiento.trim()}</Text>
              </View>
            )}
            {encuentro && (
              <>
                <DinamicaDeParte m={m} s={s} momento={MOMENTO_DE[s.titulo]} />
                <View style={{ height: 10 }} />
                <Field
                  label={tr('Para el grupo')}
                  multiline
                  value={s.paraGrupo ?? ''}
                  onChangeText={(paraGrupo) => actualizarSeccion(m.id, s.id, { paraGrupo })}
                  placeholder={tr('Preguntas o instrucciones que verá el grupo')}
                />
                <View style={{ height: 10 }} />
              </>
            )}
            <Field
              label={encuentro ? tr('Notas del líder') : tr('Borrador')}
              multiline
              value={s.texto}
              onChangeText={(texto) => actualizarSeccion(m.id, s.id, { texto })}
              placeholder={encuentro ? tr('Solo las ves tú') : tr('Escríbelo con tus palabras')}
              style={{ minHeight: encuentro ? 70 : 110 }}
            />
            {!encuentro && (
              <>
                <View style={{ height: 10 }} />
                <Field
                  label={tr('Puntos para hablar (uno por línea)')}
                  multiline
                  value={s.claves ?? ''}
                  onChangeText={(claves) => actualizarSeccion(m.id, s.id, { claves })}
                  placeholder={'Lo concreto que no quieres olvidar\nUna historia, un dato, una pregunta…'}
                  style={{ minHeight: 70 }}
                />
                <View style={{ height: 10 }} />
                <DinamicaDeParte m={m} s={s} momento={/conclus|aplica|para hoy/i.test(s.titulo) ? 'aplicar' : undefined} />
              </>
            )}
            <View style={styles.secFoot}>
              <Field
                label={tr('Min')}
                value={String(s.minutos || '')}
                onChangeText={(v) => actualizarSeccion(m.id, s.id, { minutos: Number(v.replace(/\D/g, '')) || 0 })}
                keyboardType="number-pad"
                style={{ width: 70, paddingVertical: 8 }}
              />
              {encuentro && (
                <View style={{ flex: 1 }}>
                  <Field
                    label={tr('Guía esta parte')}
                    value={s.responsable ?? ''}
                    onChangeText={(responsable) => actualizarSeccion(m.id, s.id, { responsable })}
                    placeholder={tr('Nombre')}
                    style={{ paddingVertical: 8 }}
                  />
                </View>
              )}
            </View>
          </Card>
        );
      })}
      <Button label={m.tipo === 'sermon' ? '+ Añadir punto' : '+ Añadir parte'} kind="outline" onPress={() => set({ secciones: [...m.secciones, nuevaSeccion(m.tipo)] })} />
      <Text style={{ color: total > m.minutos && m.minutos ? '#B3412E' : colors.muted, fontSize: 14 }}>
        {encuentro
          ? tr('Duración planeada: {total} min de {minutos} disponibles.', { total, minutos: m.minutos })
          : tr('Lo escrito se lee en unos {total} min (a unas 130 palabras por minuto) de {minutos} disponibles.', { total, minutos: m.minutos })}
      </Text>
    </View>
  );
}

function Tool({ icon: Icon, onPress, disabled, hint }: { icon: (p: IconProps) => React.ReactNode; onPress: () => void; disabled?: boolean; hint: string }) {
  const colors = useColors();
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={6} accessibilityLabel={hint} style={[styles.tool, disabled && { opacity: 0.3 }]}>
      <Icon color={colors.muted} size={17} />
    </Pressable>
  );
}

function RevisarStep({ m, set, onReview }: StepProps & { onReview: () => void }) {
  const colors = useColors();
  const items = revisionPara(m.tipo);
  const done = items.filter((r) => m.revision.includes(r.id)).length;
  const toggle = (id: string) => set({ revision: m.revision.includes(id) ? m.revision.filter((x) => x !== id) : [...m.revision, id] });
  return (
    <View style={{ marginTop: 16, gap: 10 }}>
      <Text style={[text.body, { color: colors.muted }]}>
        {tr('Repasa cada punto con honestidad ({done} de {total}). Si quieres otra mirada, pide a la IA que revise tu borrador.', { done, total: items.length })}
      </Text>
      {items.map((r) => {
        const on = m.revision.includes(r.id);
        return (
          <Pressable
            key={r.id}
            onPress={() => toggle(r.id)}
            accessibilityRole="checkbox"
            aria-checked={on}
            style={[styles.check, { borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accentSoft : colors.surface }]}
          >
            <View style={[styles.box, { borderColor: colors.accent }, on && { backgroundColor: colors.accent }]}>
              {on && <CheckIcon color={colors.surface} size={15} strokeWidth={2.6} />}
            </View>
            <Text style={{ color: colors.text, flex: 1, fontSize: 15, lineHeight: 21 }}>{tr(r.texto)}</Text>
          </Pressable>
        );
      })}
      {m.pasaje && <Button label={tr('Revisa mi borrador')} icon={SparkIcon} kind="outline" onPress={onReview} style={{ marginTop: 6 }} />}
      <SectionTitle>{tr('Después de presentarlo')}</SectionTitle>
      <Field
        multiline
        value={m.seguimiento}
        onChangeText={(seguimiento) => set({ seguimiento })}
        placeholder={
          m.tipo === 'encuentro'
            ? tr('Los «Yo voy a…» y las peticiones del grupo. Aparecerán en «Mirar atrás» del próximo encuentro.')
            : tr('Qué funcionó, qué cambiarías, qué respondió la gente')
        }
        style={{ minHeight: 100 }}
      />
    </View>
  );
}

function DocumentoStep({ m, set, books }: StepProps & { books: Book[] }) {
  const colors = useColors();
  const falta = faltantes(m);
  const extremos = extremosQueFaltan(m);
  const abrir = () => navigate(() => router.push(`/taller/${m.id}/documento?desde=editor`), 'forward');
  return (
    <View style={{ marginTop: 16, gap: 14 }}>
      <Text style={[text.body, { color: colors.muted }]}>
        {tr('El documento junta lo que escribiste: la introducción, los puntos que llevan a la idea central, lo que quieres decir en cada uno, la conclusión y los anuncios. Mientras sea borrador, se guarda solo.')}
      </Text>

      <View style={[styles.faltaCaja, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <Text style={[styles.label, { color: colors.muted }]}>{falta.length ? 'ANTES DE TERMINAR' : 'LISTO PARA TERMINAR'}</Text>
        {falta.length === 0 && (
          <IconText icon={CheckIcon} color={colors.warm} size={16} style={{ marginTop: 8 }}>
            <Text style={{ color: colors.text, fontSize: 15 }}>{tr('Tiene idea central, cada parte escrita y puntos para hablar.')}</Text>
          </IconText>
        )}
        {falta.map((f) => (
          <View key={f.id} style={styles.faltaFila}>
            <View style={[styles.faltaPunto, { borderColor: colors.muted }]} />
            <Text style={{ color: colors.text, fontSize: 15, lineHeight: 21, flex: 1 }}>{f.texto}</Text>
          </View>
        ))}
        {extremos.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            {extremos.map((e) => (
              <Button
                key={e}
                label={e === 'introduccion' ? '+ Introducción' : '+ Conclusión'}
                kind="outline"
                onPress={() => anadirExtremo(m.id, e)}
                style={{ paddingVertical: 8 }}
              />
            ))}
          </View>
        )}
      </View>

      <Field
        label={tr('Anuncios al final (uno por línea)')}
        multiline
        value={m.anuncios ?? ''}
        onChangeText={(anuncios) => set({ anuncios })}
        placeholder={'Célula el jueves a las 7 p. m.\nRetiro de jóvenes: inscripciones hasta el domingo'}
        style={{ minHeight: 90 }}
      />

      <DocumentoVista d={documentoDe(m, books)} vacio={tr('Sin escribir todavía.')} />

      <Button label={tr('Abrir el documento para imprimir o guardar')} icon={DocumentIcon} kind="outline" onPress={abrir} />
      {m.terminado ? (
        <Text style={{ color: colors.muted, fontSize: 14, textAlign: 'center' }}>Ya está en Mis sermones desde el {fechaLarga(m.terminado)}.</Text>
      ) : (
        <Button
          label={tr('Terminar y guardar en Mis sermones')}
          icon={CheckIcon}
          onPress={() => {
            terminarMensaje(m.id);
            abrir();
          }}
        />
      )}
    </View>
  );
}

async function compartirTexto(message: string) {
  try {
    await Share.share({ message });
    return false;
  } catch {
    await Clipboard.setStringAsync(message);
    return true;
  }
}

function CompartirStep({ m, books }: { m: Mensaje; books: Book[] }) {
  const colors = useColors();
  const { usuario, grupos } = useAccount();
  const [note, setNote] = useState<string | null>(null);
  const [grupo, setGrupo] = useState<string>('');
  const { busy, error, run } = useAction();
  const encuentro = m.tipo === 'encuentro';
  const hoja = hojaDelGrupo(m, books, (id) => dinamica(id)?.nombre);
  const conexion = m.secciones[0];
  const preguntaConexion = conexion?.paraGrupo?.trim() || (conexion && dinamica(conexion.dinamica)?.pasos.join(' '));

  const flash = (t: string) => {
    setNote(t);
    setTimeout(() => setNote(null), 2200);
  };

  const share = async (message: string) => {
    if (await compartirTexto(message)) flash(tr('Copiado. Pégalo en WhatsApp o donde quieras.'));
  };

  const copy = async (message: string) => {
    await Clipboard.setStringAsync(message);
    flash(tr('Copiado.'));
  };

  const send = () =>
    run(async () => {
      await api('compartirGuia', { grupo, titulo: tituloDe(m, books), pasaje: pasajeLabel(m.pasaje, books), texto: hoja });
      flash(tr('Enviado. El grupo lo verá en la pestaña «Reunión».'));
    });

  return (
    <View style={{ marginTop: 16, gap: 12 }}>
      <Button label={tr('Presentar')} icon={PlayIcon} onPress={() => navigate(() => router.push(`/taller/${m.id}/presentar`), 'forward')} />
      <Text style={{ color: colors.muted, fontSize: 13 }}>
        {tr('Pantalla completa con letra grande, una parte a la vez, temporizador y el pasaje a un toque.')}
      </Text>
      <Button
        label={tr('Guiar en vivo con el grupo')}
        icon={LiveIcon}
        kind="outline"
        onPress={() => navigate(() => router.push(`/vivo?taller=${m.id}`), 'forward')}
      />
      <Text style={{ color: colors.muted, fontSize: 13 }}>
        {tr('Cada uno lee en su teléfono solo los versículos de cada parte, en tu versión, y tú llevas cada parte con su dinámica y su reloj a la pantalla de todos.')}
      </Text>

      <PublicarEvento m={m} books={books} />

      <RetoDelMensaje m={m} />

      {encuentro && (
        <>
          <SectionTitle>{tr('Hoja para el grupo')}</SectionTitle>
          <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>{tr('Lleva las partes, las dinámicas y lo que escribiste «para el grupo». Tus notas de líder no se incluyen.')}</Text>
          <Card>
            {hoja.split('\n').map((line, i) =>
              line.startsWith('## ') ? (
                <Text key={i} style={[styles.sheetHeading, { color: colors.accent }]}>
                  {line.slice(3)}
                </Text>
              ) : line.trim() ? (
                <Text key={i} style={{ color: colors.text, fontSize: 15, lineHeight: 22, fontFamily: i === 0 ? serif : undefined, fontWeight: i === 0 ? '700' : '400' }}>
                  {line}
                </Text>
              ) : null,
            )}
          </Card>
          {usuario && grupos?.length ? (
            <>
              <Chips options={grupos.map((g) => ({ value: g.id, label: g.nombre }))} value={grupo} onChange={setGrupo} />
              <Button label={tr('Enviar a mi grupo')} onPress={send} busy={busy} disabled={!grupo} />
              <ErrorText>{error}</ErrorText>
            </>
          ) : (
            <Text style={{ color: colors.muted, fontSize: 14 }}>{tr('Crea o únete a un grupo en Comunidad para enviarle la hoja.')}</Text>
          )}
          <Button label={tr('Compartir la hoja como texto')} kind="outline" onPress={() => share(hoja.replace(/^## /gm, ''))} />
          {preguntaConexion && (
            <Button
              label={tr('Enviar antes la pregunta para conectar')}
              kind="quiet"
              onPress={() => share(tr('Para nuestro próximo encuentro, vayan pensando: {preguntaConexion}', { preguntaConexion }))}
            />
          )}
        </>
      )}

      <SectionTitle>{tr('Compartir')}</SectionTitle>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label={tr('Compartir texto')} kind="outline" onPress={() => share(comoTexto(m, books))} style={{ flex: 1 }} />
        <Button label={tr('Copiar')} kind="outline" onPress={() => copy(comoTexto(m, books))} style={{ flex: 1 }} />
      </View>
      {note && <Text style={{ color: colors.accent, fontWeight: '600' }}>{note}</Text>}

      <View style={styles.footer}>
        <Button
          label={tr('Duplicar')}
          kind="quiet"
          onPress={async () => {
            const copyId = await duplicarMensaje(m.id);
            if (copyId) navigate(() => router.replace(`/taller/${copyId}`), 'forward');
          }}
        />
        <Button
          label={tr('Borrar')}
          kind="quiet"
          onPress={async () => {
            if (await confirm(tr('¿Borrar este mensaje?'), tr('No se puede deshacer.'), tr('Borrar'))) {
              borrarMensaje(m.id);
              navigate(() => router.replace('/taller'), 'back');
            }
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ayudaIdea: { borderRadius: 14, borderWidth: 1, padding: 14 },
  apoyo: { borderLeftWidth: 3, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, marginBottom: 10 },
  situacion: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 14 },
  steps: { borderBottomWidth: StyleSheet.hairlineWidth },
  stepsInner: { paddingHorizontal: 16, gap: 20, maxWidth: 640, width: '100%', alignSelf: 'center' },
  stepTab: { paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  page: { padding: 20, paddingBottom: 80, maxWidth: 640, width: '100%', alignSelf: 'center' },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.5 },
  idea: { borderRadius: 14, padding: 16 },
  aiBox: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 28, paddingTop: 16 },
  aiRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  nav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 24 },
  secHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  secTitle: { fontFamily: serif, fontSize: 18, fontWeight: '700', borderWidth: 0, paddingHorizontal: 0, paddingVertical: 4, backgroundColor: 'transparent' },
  secTools: { flexDirection: 'row', gap: 4 },
  tool: { paddingHorizontal: 6, paddingVertical: 4 },
  secFoot: { flexDirection: 'row', gap: 10, marginTop: 10, alignItems: 'flex-end' },
  previous: { borderRadius: 10, padding: 10, marginBottom: 10 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 12, padding: 12 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  sheetHeading: { fontSize: 13, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase', marginTop: 12, marginBottom: 4 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 24 },
  terminado: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, marginTop: 12 },
  faltaCaja: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 14 },
  faltaFila: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  faltaPunto: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5 },
});
