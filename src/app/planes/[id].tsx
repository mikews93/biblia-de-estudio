import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { CheckIcon, ChevronRightIcon, PeopleIcon } from '@/components/icons';
import PlanCard, { readingsLabel, shortDate } from '@/components/PlanCard';
import PlanIcon from '@/components/PlanIcon';
import { AccionesPlan, AutorPlan, MiPlan, ReflexionDelDia } from '@/components/PlanComunidad';
import PortadaPlan, { tienePortada } from '@/components/PortadaPlan';
import { TarjetaPanorama } from '@/components/Panorama';
import Reto from '@/components/Reto';
import { confirm } from '@/components/comunidad/confirm';
import { Button, Card, Chips, SectionTitle, text } from '@/components/comunidad/ui';
import { Book, getBooks } from '@/lib/data';
import { useAllHighlights } from '@/lib/highlights';
import { useNotes } from '@/lib/notas';
import {
  DAYS_OPTIONS,
  MINUTE_OPTIONS,
  MyPlan,
  PlanDay,
  dayMinutes,
  expand,
  minutesOf,
  parseDate,
  planDays,
  planDef,
  planStatus,
  removePlan,
  splitByTime,
  startPlan,
  todayKey,
  updatePlan,
  usePlans,
  useWords,
} from '@/lib/planes';
import { libroDelPlan, panoramaDe } from '@/lib/panoramas';
import { type PlanUsuario, codigoDePlanId, lecturasPorDia } from '@/lib/planUsuario';
import { verPlan } from '@/lib/planesComunidad';
import { copiaDe, usePlanesPropios } from '@/lib/planesPropios';
import { WEEKLY_GOAL } from '@/lib/progress';
import { fraseEnPlan, useEnPlan } from '@/lib/enPlanes';
import { chapterHref } from '@/lib/routes';
import { PREDICADORES, autorDe, useMarcas } from '@/lib/sermones';
import { Colors, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import MomentoPlan from '@/components/MomentoPlan';
import { Boton, Etiqueta, Tarjeta, TituloSeccion, espacio, radio, sombras, tipo } from '@/components/ds';
import { t } from '@/lib/i18n';
export default function PlanScreen() {
  const { id, dia, revision, de } = useLocalSearchParams<{ id: string; dia?: string; revision?: string; de?: string }>();
  const colors = useColors();
  const plans = usePlans();
  usePlanesPropios();
  // Un plan que escribió alguien de la comunidad: se trae fresco del servidor (y queda la copia en el teléfono)
  const codigo = codigoDePlanId(id);
  const [comunidad, setComunidad] = useState<PlanUsuario | null>(null);
  const [cerrado, setCerrado] = useState<string | null>(null);
  const [retirado, setRetirado] = useState(false);
  const empezado = plans.some((p) => p.def === id);
  useEffect(() => {
    if (!codigo) return;
    verPlan(codigo, empezado)
      .then((p) => (setComunidad(p), setCerrado(null)))
      .catch((e: Error) => setCerrado(e.message));
    // Solo al abrir: empezar el plan no hace falta volver a pedirlo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codigo]);
  const words = useWords();
  const [books, setBooks] = useState<Book[] | null>(null);
  const [minutes, setMinutes] = useState(10);
  const [daysPerWeek, setDaysPerWeek] = useState(WEEKLY_GOAL);

  useEffect(() => {
    getBooks().then(setBooks).catch(() => setBooks([]));
  }, []);

  if (!books) return <ActivityIndicator color={colors.accent} style={{ marginTop: 48 }} />;
  if (retirado) {
    return (
      <View style={[styles.page, { flex: 1, backgroundColor: colors.background }]}>
        <Stack.Screen options={{ title: '' }} />
        <Text style={[text.title, { color: colors.text }]}>{t('Plan retirado')}</Text>
        <Text style={[text.body, { color: colors.muted, marginTop: 8 }]}>{t('Ya no se abre con su enlace. Quienes lo empezaron lo conservan.')}</Text>
        <Button label={t('Ver mis planes creados')} onPress={() => navigate(() => router.replace('/planes/mios' as never), 'back')} style={{ marginTop: 20 }} />
      </View>
    );
  }
  const def = planDef(id, books);
  if (!def) {
    if (codigo && !cerrado) return <ActivityIndicator color={colors.accent} style={{ marginTop: 48 }} />;
    return (
      <View style={[styles.page, { flex: 1, backgroundColor: colors.background }]}>
        <Stack.Screen options={{ title: '' }} />
        <Text style={{ color: colors.muted, fontSize: 16, lineHeight: 23 }}>{cerrado ?? 'No encontramos este plan.'}</Text>
        <Button label={t('Descubrir otros planes')} kind="outline" onPress={() => navigate(() => router.replace('/planes/descubrir' as never), 'forward')} style={{ marginTop: 18 }} />
      </View>
    );
  }
  const propio = comunidad ?? (codigo ? (copiaDe(codigo) ?? null) : null);

  // Los retos de temporada tienen su propia pantalla, con el calendario del año cristiano
  if (def.season) {
    return (
      <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <Stack.Screen options={{ title: '' }} />
        <Reto def={def} books={books} focus={dia ? Number(dia) - 1 : undefined} de={de} />
      </ScrollView>
    );
  }

  const mine = plans.find((p) => p.def === id);
  const libro = libroDelPlan(def.spec);
  const panorama = libro ? panoramaDe(libro) : undefined;

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: '' }} />
      <Cabecera def={def} books={books} words={words} propio={!!propio} colors={colors} />
      {propio && <AutorPlan plan={propio} colors={colors} />}
      <EnPlan def={def.id} reto={!!def.season} colors={colors} />
      {propio?.mio && comunidad ? (
        <MiPlan
          plan={comunidad}
          colors={colors}
          recienRevision={revision === '1'}
          onCambio={(p) => (p ? setComunidad(p) : setRetirado(true))}
        />
      ) : (
        !id.startsWith('estudio-') && <AccionesPlan id={def.id} titulo={def.title} codigo={codigo ?? undefined} colors={colors} />
      )}
      {/* El plan corto de un estudio de reel lleva de vuelta a su estudio. */}
      {id.startsWith('estudio-') && (
        <Pressable
          onPress={() => navigate(() => router.push(`/estudio/${id.slice(8)}` as never), 'forward')}
          accessibilityRole="link"
          style={({ pressed }) => [styles.alEstudio, pressed && { opacity: 0.7 }]}
        >
          <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 14 }}>{t('Leer el estudio completo')}</Text>
          <ChevronRightIcon color={colors.accent} size={15} />
        </Pressable>
      )}
      {/* Un plan que lee un libro entero empieza con el libro de un vistazo. */}
      {panorama && (
        <TarjetaPanorama panorama={panorama} nombre={books.find((b) => b.id === panorama.book)?.name ?? ''} colors={colors} donde="plan" />
      )}

      {mine ? (
        <Active plan={mine} books={books} colors={colors} />
      ) : def.tema || def.sermones ? (
        <SetupTema def={def} books={books} colors={colors} />
      ) : (
        <Setup
          def={def}
          books={books}
          minutes={minutes}
          setMinutes={setMinutes}
          daysPerWeek={daysPerWeek}
          setDaysPerWeek={setDaysPerWeek}
          colors={colors}
          words={words}
        />
      )}
    </ScrollView>
  );
}

function Setup({
  def,
  books,
  minutes,
  setMinutes,
  daysPerWeek,
  setDaysPerWeek,
  colors,
  words,
}: {
  def: NonNullable<ReturnType<typeof planDef>>;
  books: Book[];
  minutes: number;
  setMinutes: (n: number) => void;
  daysPerWeek: number;
  setDaysPerWeek: (n: number) => void;
  colors: Colors;
  words: ReturnType<typeof useWords>;
}) {
  const readings = expand(def, books);
  const days = splitByTime(readings, minutes, words).length;
  const weeks = days / daysPerWeek;
  const end = new Date();
  end.setDate(end.getDate() + Math.ceil(weeks * 7) - 1);

  return (
    <>
      <SectionTitle>{t('¿Cuánto tiempo tienes al día?')}</SectionTitle>
      <Chips options={MINUTE_OPTIONS.map((m) => ({ value: m, label: `${m} min` }))} value={minutes} onChange={setMinutes} />
      <SectionTitle>{t('¿Cuántos días a la semana?')}</SectionTitle>
      <Chips options={DAYS_OPTIONS.map((d) => ({ value: d, label: d === 7 ? 'Todos' : String(d) }))} value={daysPerWeek} onChange={setDaysPerWeek} />
      <Card style={{ marginTop: 20 }}>
        <Text style={[text.body, { color: colors.text }]}>
          {readings.length} capítulos en {days} {days === 1 ? 'día' : 'días'} de lectura. A este ritmo terminarías hacia el{' '}
          {end.toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' })}
          {weeks >= 1 ? t(' (unas {Math} semanas)', { Math: Math.round(weeks) }) : ''}.
        </Text>
        <Text style={[text.small, { color: colors.muted, marginTop: 8 }]}>
          {t('No hay fechas que cumplir: cada día lees lo siguiente. Puedes cambiar el tiempo cuando quieras.')}
        </Text>
        <Button label={t('Empezar el plan')} onPress={() => startPlan(def, books, { minutes, daysPerWeek })} style={{ marginTop: 16 }} />
      </Card>
    </>
  );
}

/** Un plan para un momento de la vida: siete días con su título, sin elegir ritmo. */
/**
 * La presentación de un plan: la acuarela grande y, encima de su borde, una hoja con lo que es (sobretítulo, título,
 * para qué sirve y unas pastillas con lo que pide: días, minutos, si se lee con alguien). Sin portada, el ícono.
 */
function Cabecera({
  def,
  books,
  words,
  propio,
  colors,
}: {
  def: NonNullable<ReturnType<typeof planDef>>;
  books: Book[];
  words: ReturnType<typeof useWords>;
  propio: boolean;
  colors: Colors;
}) {
  const readings = expand(def, books);
  const unoAlDia = !!(def.tema || def.sermones) && !def.porDia;
  const minutos = readings.length ? Math.max(1, Math.round(readings.reduce((s, r) => s + minutesOf(r, words), 0) / readings.length)) : 0;
  const sobre = propio
    ? t('Plan de la comunidad')
    : def.juntos
      ? t('Para leer con alguien')
      : def.sermones
        ? t('Con los predicadores')
        : def.tema
          ? t('Para un momento difícil')
          : t('Plan de lectura');
  const pastillas = unoAlDia
    ? [
        t('{n} días', { n: readings.length }),
        t('Unos {m} min al día', { m: minutos }),
        ...(def.juntos ? [def.juntos === 'ZARZAMR' ? t('En pareja o en grupo') : t('Solo o acompañado')] : []),
        ...(def.sermones ? [t('Con un sermón al día')] : []),
      ]
    : readings.length > 1
      ? [t('{n} capítulos', { n: readings.length })]
      : [];
  const hoja = (
    <>
      <Text style={[tipo.sobretitulo, { color: colors.muted }]} testID="plan-sobretitulo">
        {sobre}
      </Text>
      <Text style={[tipo.display, { color: colors.text, marginTop: espacio.xs }]} accessibilityRole="header">
        {def.title}
      </Text>
      <Text style={[tipo.cuerpo, { color: colors.muted, marginTop: espacio.xs }]}>{def.description}</Text>
      {pastillas.length > 0 && (
        <View style={styles.pastillas} testID="plan-datos">
          {pastillas.map((p) => (
            <Etiqueta key={p} tono="contorno" grande>
              {p}
            </Etiqueta>
          ))}
        </View>
      )}
    </>
  );
  if (!tienePortada(def.id)) {
    return (
      <View>
        <View style={[styles.icon, { backgroundColor: colors.accentSoft }]}>
          <PlanIcon icono={def.icono} color={colors.accent} size={30} />
        </View>
        {hoja}
      </View>
    );
  }
  return (
    <View>
      <PortadaPlan id={def.id} colors={colors} style={[styles.portada, { backgroundColor: colors.accentSoft }]} testID="plan-portada" />
      <View style={[styles.hoja, { backgroundColor: colors.surface, borderColor: colors.border }, sombras(colors).flota]}>{hoja}</View>
    </View>
  );
}

function SetupTema({ def, books, colors }: { def: NonNullable<ReturnType<typeof planDef>>; books: Book[]; colors: Colors }) {
  const [todos, setTodos] = useState(false);
  const readings = expand(def, books);
  const name = (id: string) => books.find((b) => b.id === id)?.name ?? id;
  if (def.porDia) return <SetupPropio def={def} books={books} colors={colors} />;
  const visibles = todos ? readings : readings.slice(0, VISTA_DIAS);
  const pasos = [
    def.sermones
      ? t('Cada día, un capítulo y lo que un predicador de otro siglo vio en él, ya en español.')
      : t('Cada día, un capítulo corto con su título. Se lee en unos minutos.'),
    def.juntos === 'ZARZAMR'
      ? t('Cada día trae un reto para vivir en casa y una pregunta para conversar los dos.')
      : def.juntos
        ? t('Cada día trae una pregunta para conversar. Si lo leen juntos, cada uno ve lo que respondió el otro.')
        : t('Cada día trae una pregunta para llevar a la oración.'),
    t('Si un día no puedes, el plan te espera. Aquí no se pierde nada ni se compite con nadie.'),
  ];
  return (
    <>
      <View style={styles.empezar}>
        <Boton
          label={t('Empezar el plan')}
          tamano="grande"
          ancho
          testID="plan-empezar"
          onPress={() => startPlan(def, books, { minutes: 10, daysPerWeek: 7 })}
        />
        {def.juntos && <LeerConAlguien codigo={def.juntos} />}
      </View>

      <TituloSeccion>{t('Cómo funciona')}</TituloSeccion>
      <Tarjeta>
        {pasos.map((paso, i) => (
          <View key={i} style={[styles.paso, i > 0 && { marginTop: espacio.s }]}>
            <View style={[styles.pasoN, { backgroundColor: colors.accentSoft }]}>
              <Text style={[tipo.etiqueta, { color: colors.text }]}>{i + 1}</Text>
            </View>
            <Text style={[tipo.cuerpo, { color: colors.text, flex: 1 }]}>{paso}</Text>
          </View>
        ))}
      </Tarjeta>

      {/* Una probada del primer día: el título, el capítulo y su pregunta (en los de la gente, su reflexión). */}
      {def.notas ? (
        <ReflexionDelDia n={0} titulo={def.days?.[0]} nota={def.notas[0]} pregunta={def.questions?.[0]} autor={def.autor} colors={colors} />
      ) : (
        def.days?.[0] && (
          <>
            <TituloSeccion>{t('El día 1')}</TituloSeccion>
            <Tarjeta suave testID="plan-dia-uno">
              <Text style={[tipo.titulo, { color: colors.text }]}>{def.days[0]}</Text>
              <Text style={[tipo.nota, { color: colors.muted, marginTop: espacio.xxs }]}>
                {name(readings[0][0])} {readings[0][1]}
              </Text>
              {partesDelDia(def.questions?.[0]).map(([rotulo, texto]) => (
                <View key={rotulo || texto} style={{ marginTop: espacio.s }}>
                  {!!rotulo && <Text style={[tipo.sobretitulo, { color: colors.muted, marginBottom: espacio.xxs }]}>{rotulo}</Text>}
                  <Text style={[tipo.lectura, { color: colors.text, fontStyle: 'italic' }]}>{texto}</Text>
                </View>
              ))}
            </Tarjeta>
          </>
        )
      )}

      <TituloSeccion>
        {def.sermones ? t('Un capítulo y un sermón al día') : t('Los {n} días', { n: readings.length })}
      </TituloSeccion>
      <Tarjeta testID="plan-dias">
        {visibles.map(([b, c], i) => (
          <View key={i} style={[styles.temaDia, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
            <Text style={[styles.temaN, { color: colors.accent, fontFamily: serif }]}>{i + 1}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontFamily: serif, fontSize: 16 }}>{def.days?.[i]}</Text>
              <Text style={{ color: colors.muted, fontSize: 13, marginTop: 1 }}>
                {name(b)} {c}
                {def.sermones?.[i] ? ` · con ${PREDICADORES[autorDe(def.sermones[i])]?.corto ?? ''}` : ''}
              </Text>
            </View>
          </View>
        ))}
        {readings.length > VISTA_DIAS && (
          <Boton
            label={todos ? t('Ver menos') : t('Ver los {n} días', { n: readings.length })}
            variante="quieto"
            ancho
            style={{ marginTop: espacio.xs }}
            testID="plan-ver-dias"
            onPress={() => setTodos((x) => !x)}
          />
        )}
      </Tarjeta>
    </>
  );
}

/** «Reto: … Pregunta: …» (40 días de amor) se enseña en dos partes con su rótulo; lo demás, tal cual. */
function partesDelDia(q?: string): [string, string][] {
  if (!q) return [];
  const m = q.match(/^Reto:\s*(.+?)\s*Pregunta:\s*(.+)$/s);
  return m ? [[t('Reto'), m[1]], [t('Pregunta'), m[2]]] : [['', q]];
}

/** Cuántos días se ven antes de «Ver los N días»: una semana. */
const VISTA_DIAS = 7;

/** Un plan de la comunidad antes de empezarlo: sus días, cada uno con sus capítulos. */
function SetupPropio({ def, books, colors }: { def: NonNullable<ReturnType<typeof planDef>>; books: Book[]; colors: Colors }) {
  const name = (id: string) => books.find((b) => b.id === id)?.name ?? id;
  const dias = lecturasPorDia(def.spec, def.porDia ?? []);
  return (
    <>
      <SectionTitle>{dias.length === 1 ? 'Un día' : `${dias.length} días`}</SectionTitle>
      <Card>
        {dias.map((lecturas, i) => (
          <View key={i} style={[styles.temaDia, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
            <Text style={[styles.temaN, { color: colors.accent, fontFamily: serif }]}>{i + 1}</Text>
            <View style={{ flex: 1 }}>
              {def.days?.[i] ? <Text style={{ color: colors.text, fontFamily: serif, fontSize: 16 }}>{def.days[i]}</Text> : null}
              <Text style={{ color: def.days?.[i] ? colors.muted : colors.text, fontSize: def.days?.[i] ? 13 : 15, marginTop: 1 }}>
                {lecturas.map(([b, c]) => `${name(b)} ${c}`).join(' · ')}
              </Text>
            </View>
          </View>
        ))}
        <Text style={[text.small, { color: colors.muted, marginTop: 12 }]}>
          Cada día trae lo que {def.autor ? def.autor.split(' ')[0] : 'su autor'} vio en el pasaje y una pregunta para la oración. Si un día no puedes, el
          plan te espera.
        </Text>
        <Button label={t('Empezar el plan')} onPress={() => startPlan(def, books, { minutes: 10, daysPerWeek: 7 })} style={{ marginTop: 16 }} />
        {def.juntos && <LeerConAlguien codigo={def.juntos} />}
      </Card>
      {def.notas && <ReflexionDelDia n={0} titulo={def.days?.[0]} nota={def.notas[0]} pregunta={def.questions?.[0]} autor={def.autor} colors={colors} />}
    </>
  );
}

function Active({ plan, books, colors }: { plan: MyPlan; books: Book[]; colors: Colors }) {
  const words = useWords();
  const notes = useNotes();
  const marks = useAllHighlights();
  const [all, setAll] = useState(false);
  const def = planDef(plan.def, books);
  const days = planDays(plan, def, words);
  const status = planStatus(plan, days);
  const today = todayKey();

  // Profundidad, no velocidad: días con la Palabra, notas y resaltados en los capítulos del plan
  const chapters = new Set(plan.readings.map(([b, c]) => `${b}.${c}.`));
  const inPlan = (k: string) => chapters.has(k.slice(0, k.lastIndexOf('.') + 1));
  const daysRead = new Set(Object.values(plan.done)).size;
  const noteCount = Object.keys(notes).filter(inPlan).length;
  const markCount = Object.keys(marks).filter(inPlan).length;

  const from = all ? 0 : Math.max(0, (status.next ?? days.length) - 2);
  const shown = all || days.length <= 45 ? days : days.slice(from, from + 14);
  const offset = all || days.length <= 45 ? 0 : from;

  const leave = async () => {
    if (await confirm(t('¿Dejar este plan?'), t('Se borrará tu avance en el plan. Tus notas y capítulos leídos se quedan.'), t('Dejar')))
      removePlan(plan.id);
  };

  return (
    <>
      <View style={{ marginTop: 20 }}>
        <PlanCard plan={plan} books={books} words={words} colors={colors} />
      </View>

      <View style={styles.stats}>
        <Stat value={daysRead} label={daysRead === 1 ? 'día con la Palabra' : 'días con la Palabra'} colors={colors} />
        <Stat value={noteCount} label={noteCount === 1 ? 'nota escrita' : 'notas escritas'} colors={colors} />
        <Stat value={markCount} label={markCount === 1 ? 'versículo resaltado' : 'versículos resaltados'} colors={colors} />
      </View>
      {!plan.finished && <MomentoPlan plan={plan} colors={colors} />}
      {!plan.finished && !def?.season && (
        <Text style={[text.small, { color: colors.muted, textAlign: 'center', marginTop: 10 }]}>
          A este ritmo terminas hacia el {shortDate(status.estimatedEnd)}.
        </Text>
      )}

      {def?.notas && status.next !== null && (
        <ReflexionDelDia
          n={status.next}
          titulo={def.days?.[status.next]}
          nota={def.notas[status.next]}
          pregunta={def.questions?.[status.next]}
          autor={def.autor}
          colors={colors}
        />
      )}

      <SectionTitle>{t('Lecturas')}</SectionTitle>
      {shown.map((d, i) => (
        <DayRow key={offset + i} n={offset + i} day={d} plan={plan} books={books} colors={colors} words={words} today={today} current={status.next === offset + i} />
      ))}
      {days.length > 45 && (
        <Pressable onPress={() => setAll(!all)} style={{ paddingVertical: 12, alignItems: 'center' }}>
          <Text style={{ color: colors.accent, fontWeight: '600' }}>{all ? 'Ver menos' : t('Ver los {length} días', { length: days.length })}</Text>
        </Pressable>
      )}

      {!plan.finished && !def?.season && !def?.tema && !def?.sermones && (
        <>
          <SectionTitle>{t('Tu ritmo')}</SectionTitle>
          <Chips
            options={MINUTE_OPTIONS.map((m) => ({ value: m, label: `${m} min` }))}
            value={plan.minutes}
            onChange={(m) => updatePlan(plan.id, { minutes: m })}
          />
          <Text style={[text.small, { color: colors.muted, marginTop: 14, marginBottom: 8 }]}>{t('Días por semana')}</Text>
          <Chips
            options={DAYS_OPTIONS.map((d) => ({ value: d, label: d === 7 ? 'Todos' : String(d) }))}
            value={plan.daysPerWeek}
            onChange={(d) => updatePlan(plan.id, { daysPerWeek: d })}
          />
        </>
      )}
      <Button label={plan.finished ? t('Quitar de mis planes') : t('Dejar este plan')} kind="quiet" onPress={leave} style={{ marginTop: 28 }} />
    </>
  );
}

function DayRow({
  n,
  day,
  plan,
  books,
  colors,
  words,
  today,
  current,
}: {
  n: number;
  day: PlanDay;
  plan: MyPlan;
  books: Book[];
  colors: Colors;
  words: ReturnType<typeof useWords>;
  today: string;
  current: boolean;
}) {
  const done = day.readings.every((i) => plan.done[i]);
  const target = day.readings.find((i) => !plan.done[i]) ?? day.readings[0];
  const [b, c] = plan.readings[target];
  const isToday = day.date === today;
  const sermon = planDef(plan.def, books)?.sermones?.[day.readings[0]];
  return (
    <Pressable
      onPress={() => navigate(() => router.push(chapterHref(b, c)), 'forward')}
      style={({ pressed }) => [
        styles.day,
        { borderColor: colors.border },
        current && { backgroundColor: colors.accentSoft, borderRadius: 12 },
        pressed && { opacity: 0.7 },
      ]}
    >
      <View style={[styles.check, { borderColor: done ? colors.accent : colors.border }, done && { backgroundColor: colors.accent }]}>
        {done && <CheckIcon color={colors.surface} size={14} strokeWidth={2.6} />}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700' }}>
          DÍA {n + 1}
          {day.date ? ` · ${isToday ? 'HOY' : parseDate(day.date).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase()}` : ''}
        </Text>
        {day.title && <Text style={{ color: colors.text, fontFamily: serif, fontSize: 16, marginTop: 1 }}>{day.title}</Text>}
        <Text style={{ color: day.title ? colors.muted : colors.text, fontSize: day.title ? 13 : 15, marginTop: 1 }}>
          {readingsLabel(plan, day.readings, books)} · {dayMinutes(plan, day, words)} min
        </Text>
        {sermon && <SermonDelPlan id={sermon} colors={colors} />}
      </View>
      <ChevronRightIcon color={colors.muted} size={18} />
    </Pressable>
  );
}

/** El sermón del día en «Con los predicadores»: quién lo predicó y si ya se leyó. Abre el sermón traducido. */
function SermonDelPlan({ id, colors }: { id: string; colors: Colors }) {
  const marcas = useMarcas();
  const leido = !!marcas[id]?.leido;
  const p = PREDICADORES[autorDe(id)];
  return (
    <Pressable
      onPress={() => navigate(() => router.push(`/sermones/${id}`), 'forward')}
      hitSlop={6}
      accessibilityRole="link"
      accessibilityLabel={`Sermón de ${p?.nombre ?? ''}${leido ? ', leído' : ''}`}
      style={({ pressed }) => [styles.sermon, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.7 }]}
    >
      <View style={[styles.sermonInicial, { backgroundColor: leido ? colors.accent : colors.accentSoft }]}>
        {leido ? (
          <CheckIcon color={colors.surface} size={11} strokeWidth={2.8} />
        ) : (
          <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '700', fontFamily: serif }}>{p?.corto[0]}</Text>
        )}
      </View>
      <Text style={{ color: colors.text, fontSize: 13 }} numberOfLines={1}>
        Sermón de {p?.corto}
      </Text>
    </Pressable>
  );
}

function Stat({ value, label, colors }: { value: number; label: string; colors: Colors }) {
  return (
    <View style={[styles.stat, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={{ color: colors.accent, fontSize: 24, fontFamily: serif }}>{value}</Text>
      <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center' }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 64, maxWidth: 680, width: '100%', alignSelf: 'center' },
  portada: { width: '100%', aspectRatio: 4 / 3, maxHeight: 400, borderRadius: radio.hoja },
  hoja: {
    marginTop: -40,
    marginHorizontal: espacio.s,
    padding: espacio.l,
    borderRadius: radio.tarjeta,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pastillas: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.xs, marginTop: espacio.m },
  empezar: { gap: espacio.s, marginTop: espacio.xl },
  paso: { flexDirection: 'row', alignItems: 'flex-start', gap: espacio.s },
  pasoN: { width: 30, height: 30, borderRadius: radio.redondo, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  stats: { flexDirection: 'row', gap: 10, marginTop: 14 },
  stat: { flex: 1, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 12, paddingHorizontal: 6, alignItems: 'center' },
  day: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  alEstudio: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 10, alignSelf: 'flex-start' },
  temaDia: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  temaN: { fontSize: 22, width: 22, textAlign: 'center' },
  sermon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    alignSelf: 'flex-start',
    marginTop: 7,
    paddingVertical: 4,
    paddingLeft: 4,
    paddingRight: 11,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sermonInicial: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});

/** «128 personas están haciendo este plan»: solo desde 3, sin nombres. */
function EnPlan({ def, reto, colors }: { def: string; reto: boolean; colors: Colors }) {
  const frase = fraseEnPlan(useEnPlan(def), reto);
  if (!frase) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }} testID="plan-juntos">
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.warm }} />
      <Text style={{ color: colors.warm, fontSize: 14, fontWeight: '600' }}>{frase}</Text>
    </View>
  );
}

/** Juan en 21 días, 40 días de amor: se leen con alguien. Abre un grupo (o la pareja) con este plan y su fecha. */
function LeerConAlguien({ codigo }: { codigo: string }) {
  return (
    <Boton
      label={t('Leerlo con alguien')}
      variante="contorno"
      rol="link"
      icono={PeopleIcon}
      ancho
      testID="plan-con-alguien"
      onPress={() => navigate(() => router.push(`/grupos/nuevo?plan=${codigo}` as never), 'forward')}
    />
  );
}
