import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { ReactNode, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import Appear from '@/components/Appear';
import { CheckIcon, ChevronRightIcon, MoonIcon, PeopleIcon, StarIcon, WavesIcon } from '@/components/icons';
import { readingsLabel, shortDate } from '@/components/PlanCard';
import PlanIcon from '@/components/PlanIcon';
import PortadaPlan, { tienePortada } from '@/components/PortadaPlan';
import { confirm } from '@/components/comunidad/confirm';
import { Button, Field, IconText, SectionTitle, text } from '@/components/comunidad/ui';
import { shareMessage } from '@/lib/compartir';
import { useAccount } from '@/lib/comunidad';
import { Book } from '@/lib/data';
import { useAllHighlights } from '@/lib/highlights';
import {
  MyPlan,
  PlanDef,
  dayMinutes,
  parseDate,
  planDays,
  removePlan,
  saveReflection,
  seguirDesde,
  startPlan,
  todayKey,
  usePlans,
  useWords,
} from '@/lib/planes';
import { CELEBRATIONS, CalendarCell, Tint, calendarWeeks, focusDay, retoProgress, seasonTint } from '@/lib/retos';
import { chapterHref } from '@/lib/routes';
import { origenCompartir } from '@/lib/sitio';
import { PLAN_RETO_DIA } from '@/lib/retoDelDia';
import { diasDeReto, nextSeason, parseRetoId, seasonRun } from '@/lib/temporadas';
import { Colors, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';
import { tocar } from '@/lib/toques';

import MomentoPlan from '@/components/MomentoPlan';
import RetoDelDia from '@/components/reto/RetoDelDia';
import HitosCamino, { type Hito } from '@/components/reto/HitosCamino';
import { PremiosDelPlan } from '@/components/reto/PremiosDelPlan';
import Acompanados from '@/components/reto/Acompanados';
import InvitadoAlPlan from '@/components/reto/InvitadoAlPlan';
import { REGALO } from '@/lib/premiosBibliaAnio';
import { useSellos, type Dibujo } from '@/lib/sellos';
import { HITOS_HISTORIA, PLAN_BIBLIA_ANIO, hitoAlcanzado } from '@/lib/sellosBibliaAnio';
import { Boton, FilaBotones } from '@/components/ds';
import { t } from '@/lib/i18n';
/** Un reto terminado de ese año sigue a la vista hasta el fin de enero del año siguiente. */
const reciente = (año: number, hoy: string) => Number(hoy.slice(0, 4)) - año <= (hoy.slice(5, 7) === '01' ? 1 : 0);

/** El dibujo de cada hito de los retos de temporada. */
const DIBUJO_HITO: Record<string, Dibujo> = {
  'Primer paso': 'chispa',
  'Una semana en camino': 'pisadas',
  'Mitad del camino': 'camino',
  'Reto completo': 'corona',
};

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

const monthShort = (d: string) => parseDate(d).toLocaleDateString('es', { month: 'short' }).replace('.', '');
const longDay = (d: string) => parseDate(d).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
const range = (from: string, to: string) => {
  const a = parseDate(from);
  const b = parseDate(to);
  const month = (d: Date) => d.toLocaleDateString('es', { month: 'short' }).replace('.', '');
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()}–${b.getDate()} ${month(b)}`
    : `${a.getDate()} ${month(a)} – ${b.getDate()} ${month(b)}`;
};

/** Pantalla de un reto de temporada: el calendario del año cristiano, la pregunta de cada día, los hitos y la compañía. */
export default function Reto({ def, books, focus, de }: { def: PlanDef; books: Book[]; focus?: number; de?: string }) {
  const colors = useColors();
  const tint = seasonTint(def.season!, colors);
  const plans = usePlans();
  const upcoming = nextSeason(def)!;
  const today = todayKey();
  // El reto al que ya se unió la persona (aunque sea de una edición anterior sin terminar), o la próxima edición
  const mine =
    plans.find((p) => p.def === def.id && !p.finished && parseRetoId(p.id)?.year === upcoming.year) ??
    plans.find((p) => p.def === def.id && !p.finished) ??
    plans.find((p) => p.id === `${def.id}-${upcoming.year}`) ??
    // Quien lo terminó sigue viendo su camino completo ese año y hasta el fin de enero del siguiente
    plans.find((p) => p.def === def.id && p.finished && reciente(parseRetoId(p.id)?.year ?? 0, today));
  const run = mine ? seasonRun(def, parseRetoId(mine.id)!.year) : upcoming;

  return (
    <>
      {/* Llegó con el enlace de alguien (src/lib/juntosAnio.ts): empezar donde va esa persona y leer en su grupo */}
      {de && def.id === PLAN_BIBLIA_ANIO && (
        <InvitadoAlPlan def={def} books={books} de={de} planId={mine?.id ?? `${def.id}-${run.year}`} unido={!!mine} tint={tint} colors={colors} />
      )}
      <Hero def={def} tint={tint} colors={colors} run={run} plan={mine} today={today} books={books} />
      {/* Al inicio del plan se cuenta lo que regala el camino (src/lib/premiosBibliaAnio.ts); después lo dice cada etapa */}
      {def.id === PLAN_BIBLIA_ANIO && (!mine || Object.keys(mine.done).length === 0) && (
        <View style={{ marginTop: 16 }}>
          <PremiosDelPlan tint={tint} colors={colors} titulo={mine ? 'Lo que ganas en el camino' : 'Léela entera y gana en el camino'} />
        </View>
      )}
      {mine ? (
        <Joined def={def} plan={mine} books={books} tint={tint} colors={colors} dates={run.dates} focus={focus} />
      ) : (
        <Invitation def={def} books={books} tint={tint} colors={colors} dates={run.dates} running={run.running} />
      )}
    </>
  );
}

function Hero({
  def,
  tint,
  colors,
  run,
  plan,
  today,
  books,
}: {
  def: PlanDef;
  tint: Tint;
  colors: Colors;
  run: ReturnType<typeof seasonRun>;
  plan?: MyPlan;
  today: string;
  books: Book[];
}) {
  const index = run.dates.indexOf(today);
  // Quien ya está en el reto ve arriba cuánto lleva y lo de hoy a un toque, antes de bajar al calendario.
  // En «La Biblia en un año» cada día trae varios capítulos: el día cuenta cuando están todos.
  const dias = diasDeReto(def);
  const enCurso = !!plan && !plan.finished && index >= 0 && index < dias.length;
  const llevas = plan ? dias.filter((d) => d.every((i) => plan.done[i] !== undefined)).length : 0;
  const lecturasHoy = enCurso ? dias[index] : [];
  const leidoHoy = enCurso && lecturasHoy.every((i) => plan.done[i] !== undefined);
  const lecturaHoy = enCurso ? readingsLabel(plan, lecturasHoy, books) : '';
  const status = plan?.finished
    ? t('Terminado el {shortDate}', { shortDate: shortDate(plan.finished) })
    : run.end < today
      ? t('Terminó el {shortDate}', { shortDate: shortDate(run.end) })
      : run.start > today
        ? run.daysToStart === 1
          ? t('Empieza mañana')
          : t('Empieza en {daysToStart} días', { daysToStart: run.daysToStart })
        : index >= 0
          ? t('Hoy es el día {index} de {length}', { index: index + 1, length: run.dates.length })
          : t('Hoy es día de descanso');
  return (
    <Appear>
      <View style={[styles.hero, { backgroundColor: tint.soft }]}>
        {tienePortada(def.id) ? (
          <PortadaPlan id={def.id} colors={colors} style={[styles.heroPortada, { backgroundColor: tint.accent + '22' }]} testID="plan-portada" />
        ) : (
          <View style={styles.heroGlyph} aria-hidden>
            <PlanIcon icono={def.icono} color={tint.accent} size={200} strokeWidth={1.1} />
          </View>
        )}
        {!tienePortada(def.id) && (
          <View style={[styles.badge, { backgroundColor: tint.accent }]}>
            <PlanIcon icono={def.icono} color={tint.soft} size={26} />
          </View>
        )}
        <Text style={[styles.kicker, { color: tint.accent, marginTop: 16 }]}>
          Reto de temporada · {tint.name} {run.year}
        </Text>
        <Text style={[styles.heroTitle, { color: colors.text }]}>{def.title}</Text>
        <Text style={[text.body, { color: colors.text, marginTop: 8, opacity: 0.85 }]}>{def.description}</Text>
        <View style={styles.facts}>
          <Fact label={range(run.start, run.end)} tint={tint} colors={colors} />
          <Fact label={def.porDia ? `${run.dates.length} días de lectura` : `${run.dates.length} lecturas`} tint={tint} colors={colors} />
          <Fact label={def.porDia ? t('~18 min al día') : t('~5 min al día')} tint={tint} colors={colors} />
        </View>
        <Text style={[styles.status, { color: tint.accent }]}>{status}</Text>
        {enCurso && (
          <View testID="reto-hoy">
            <Text style={{ color: colors.text, fontSize: 15, marginTop: 4 }}>
              {llevas === 1 ? t('Llevas 1 lectura de {n}', { n: run.dates.length }) : t('Llevas {llevas} lecturas de {n}', { llevas, n: run.dates.length })}
            </Text>
            <Boton
              label={leidoHoy ? t('Hoy ya leíste {x}', { x: lecturaHoy }) : t('Leer lo de hoy: {x}', { x: lecturaHoy })}
              hecho={leidoHoy}
              variante={leidoHoy ? 'contorno' : 'primario'}
              rol="link"
              style={{ alignSelf: 'flex-start', marginTop: 12 }}
              testID="reto-leer-hoy"
              onPress={() => {
                const [b, c] = plan.readings[lecturasHoy.find((i) => plan.done[i] === undefined) ?? lecturasHoy[0]];
                navigate(() => router.push(chapterHref(b, c)), 'forward');
              }}
            />
          </View>
        )}
        <Text style={[styles.meaning, { color: colors.muted }]}>{tint.meaning}</Text>
      </View>
    </Appear>
  );
}

function Fact({ label, tint, colors }: { label: string; tint: Tint; colors: Colors }) {
  return (
    <View style={[styles.fact, { backgroundColor: colors.surface, borderColor: tint.accent + '33' }]}>
      <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

function Invitation({
  def,
  books,
  tint,
  colors,
  dates,
  running,
}: {
  def: PlanDef;
  books: Book[];
  tint: Tint;
  colors: Colors;
  dates: string[];
  running: boolean;
}) {
  const largo = !!def.porDia;
  const steps = [
    largo
      ? ['1', t('De lunes a viernes, unos 18 minutos, con la misma fecha para todos los que se unen. El fin de semana es para ponerse al día.')]
      : ['1', t('Un capítulo al día, unos cinco minutos, con la misma fecha para todos los que se unen.')],
    largo
      ? ['2', t('En el orden en que pasó la historia: Job junto a los patriarcas, los salmos con David y los profetas con sus reyes.')]
      : ['2', t('Una pregunta para pensar cada día. Lo que respondas se queda solo en tu dispositivo.')],
    ['3', t('Si un día no puedes, la lectura te espera. Aquí no se pierde nada ni se compite con nadie.')],
  ];
  return (
    <Appear delay={40}>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, marginTop: 16 }]}>
        <Text style={[styles.kicker, { color: tint.accent }]}>{t('Cómo funciona')}</Text>
        {steps.map(([n, t]) => (
          <View key={n} style={styles.step}>
            <View style={[styles.stepN, { backgroundColor: tint.soft }]}>
              <Text style={{ color: tint.accent, fontWeight: '700' }}>{n}</Text>
            </View>
            <Text style={[text.body, { color: colors.text, flex: 1 }]}>{t}</Text>
          </View>
        ))}
        {running && (
          <Text style={[text.small, { color: colors.muted, marginTop: 12 }]}>
            {t('Ya empezó, pero puedes unirte hoy y leer a tu paso: las lecturas anteriores te esperan.')}
          </Text>
        )}
        <Pressable
          onPress={() => startPlan(def, books, { minutes: 5, daysPerWeek: 7 })}
          style={({ pressed }) => [styles.primary, { backgroundColor: tint.accent }, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={{ color: tint.soft, fontWeight: '700', fontSize: 16 }}>{t('Unirme al reto')}</Text>
        </Pressable>
        <Pressable
          onPress={() => navigate(() => router.push(`/grupos/nuevo?reto=${def.id}` as never), 'forward')}
          style={({ pressed }) => [styles.secondary, { borderColor: tint.accent }, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={{ color: tint.accent, fontWeight: '700', fontSize: 15 }}>{t('Hacerlo con mi grupo')}</Text>
        </Pressable>
      </View>

      <SectionTitle>{t('El camino')}</SectionTitle>
      <Calendar dates={dates} tint={tint} colors={colors} />
      <View style={{ marginTop: 8 }}>
        {primerosDias(def, books).map(({ title, label }, i) => (
          <Text key={i} style={[text.small, { color: colors.muted, marginTop: 4 }]}>
            Día {i + 1} ·{' '}
            {title ? (
              <>
                <Text style={{ color: colors.text, fontFamily: serif, fontSize: 15 }}>{title}</Text> ·{' '}
              </>
            ) : null}
            {label}
          </Text>
        ))}
        <Text style={[text.small, { color: colors.muted, marginTop: 4 }]}>y {dates.length - 3} días más.</Text>
      </View>
    </Appear>
  );
}

function Joined({
  def,
  plan,
  books,
  tint,
  colors,
  dates,
  focus,
}: {
  def: PlanDef;
  plan: MyPlan;
  books: Book[];
  tint: Tint;
  colors: Colors;
  dates: string[];
  focus?: number;
}) {
  const words = useWords();
  const marks = useAllHighlights();
  const { grupos } = useAccount();
  const dias = diasDeReto(def);
  const progress = retoProgress(plan, { dates }, undefined, dias);
  const [selected, setSelected] = useState(() => (focus !== undefined && focus < dates.length ? focus : focusDay(progress)));
  const days = planDays(plan, def, words);
  const chapters = new Set(plan.readings.map(([b, c]) => `${b}.${c}.`));
  const markCount = Object.keys(marks).filter((k) => chapters.has(k.slice(0, k.lastIndexOf('.') + 1))).length;
  const daysRead = new Set(Object.values(plan.done)).size;
  const together = (grupos ?? []).filter((g) => g.lectura?.reto === plan.id);
  const sellos = useSellos();
  // En La Biblia en un año cada hito es una etapa de la historia con su sello; en los demás, los hitos de siempre.
  const esBibliaAnio = def.id === PLAN_BIBLIA_ANIO;
  const fechasHechas = esBibliaAnio
    ? dias
        .map((caps) => (caps.every((c) => plan.done[c]) ? caps.map((c) => plan.done[c]).sort().at(-1)! : null))
        .filter((f): f is string => !!f)
        .sort()
    : [];
  const hitos: Hito[] = esBibliaAnio
    ? HITOS_HISTORIA.map(({ dia, lugar, sello }) => ({
        at: dia,
        lugar,
        titulo: sello.titulo,
        dibujo: sello.dibujo,
        logro: sello.logro,
        versiculo: sello.versiculo,
        // El día en que se completó ese día del plan; si no se sabe, el día en que se ganó el sello
        fecha: fechasHechas[dia - 1] ?? sellos.ganados[sello.id]?.fecha,
        regalo: REGALO[sello.id],
      }))
    : progress.marks.map((m) => ({
        at: m.at,
        titulo: m.label,
        lugar: m.at === 1 ? '1 lectura' : `${m.at} lecturas`,
        dibujo: DIBUJO_HITO[m.label] ?? 'chispa',
        logro: CELEBRATIONS[m.label]?.text.split('.')[0],
        versiculo: CELEBRATIONS[m.label] && { ref: CELEBRATIONS[m.label].ref, texto: CELEBRATIONS[m.label].verse, book: '', chapter: 0, verse: 0 },
      }));
  const hitoHoy = esBibliaAnio ? hitoAlcanzado(progress.done) : null;
  const celebrate = esBibliaAnio ? (hitoHoy?.sello.titulo ?? null) : progress.celebrate;
  const celebration = hitoHoy
    ? { text: hitoHoy.sello.logro, verse: hitoHoy.sello.versiculo.texto, ref: hitoHoy.sello.versiculo.ref }
    : progress.celebrate
      ? CELEBRATIONS[progress.celebrate]
      : null;

  const leave = async () => {
    if (await confirm(t('¿Dejar este reto?'), t('Se borrará tu avance y tus respuestas del reto. Tus notas y capítulos leídos se quedan.'), t('Dejar')))
      removePlan(plan.id);
  };

  return (
    <>
      {celebration && (
        <Appear delay={20}>
          <View style={[styles.celebrate, { backgroundColor: tint.accent }]}>
            <IconText icon={StarIcon} color={tint.soft} size={13}>
              <Text style={[styles.kicker, { color: tint.soft }]}>{celebrate}</Text>
            </IconText>
            <Text style={{ color: tint.soft, fontSize: 16, lineHeight: 23, marginTop: 6 }}>{celebration.text}</Text>
            <Text style={{ color: tint.soft, fontFamily: serif, fontSize: 17, lineHeight: 25, marginTop: 10, fontStyle: 'italic' }}>
              «{celebration.verse}»
            </Text>
            <Text style={{ color: tint.soft, fontSize: 13, fontWeight: '600', marginTop: 4, opacity: 0.85 }}>{celebration.ref}</Text>
          </View>
        </Appear>
      )}

      <Appear delay={40}>
        <View style={styles.sectionHead}>
          <SectionTitle>{t('Tu camino')}</SectionTitle>
          <Text style={{ color: colors.muted, fontSize: 13, marginTop: 18 }}>
            {progress.done} de {progress.total}
          </Text>
        </View>
        <Calendar dates={dates} plan={plan} progress={progress} selected={selected} onSelect={setSelected} tint={tint} colors={colors} />
        {!plan.finished && <MomentoPlan plan={plan} colors={colors} acento={tint.accent} />}
        {!plan.finished && (
          <Atrasado
            plan={plan}
            behind={progress.behind}
            desde={progress.desde}
            todayIndex={progress.todayIndex}
            colors={colors}
            onLeerAntes={() => progress.next !== null && setSelected(progress.next)}
          />
        )}
      </Appear>

      <Appear delay={60}>
        <DayCard
          key={selected}
          index={selected}
          def={def}
          plan={plan}
          books={books}
          tint={tint}
          colors={colors}
          date={dates[selected]}
          lecturas={dias[selected] ?? [selected]}
          minutes={dayMinutes(plan, days[selected], words)}
          state={progress.state(selected)}
        />
      </Appear>

      <SectionTitle>{esBibliaAnio ? t('El camino de la historia') : t('Hitos')}</SectionTitle>
      <HitosCamino
        hitos={hitos}
        hechos={progress.done}
        unidad={esBibliaAnio ? 'día' : 'lectura'}
        tint={tint}
        colors={colors}
        conSellos={esBibliaAnio}
        alTerminar={
          esBibliaAnio ? (
            <Boton
              label="Ver mi certificado"
              rol="link"
              tamano="grande"
              onPress={() => router.push('/certificado' as never)}
              style={{ marginTop: 8 }}
              testID="ver-certificado"
            />
          ) : undefined
        }
      />

      <View style={styles.stats}>
        <Stat value={daysRead} label={daysRead === 1 ? 'día con la Palabra' : 'días con la Palabra'} tint={tint} colors={colors} />
        <Stat value={progress.reflections} label={progress.reflections === 1 ? 'respuesta escrita' : 'respuestas escritas'} tint={tint} colors={colors} />
        <Stat value={markCount} label={markCount === 1 ? 'versículo resaltado' : 'versículos resaltados'} tint={tint} colors={colors} />
      </View>

      <SectionTitle>{def.id === PLAN_BIBLIA_ANIO ? t('Léela acompañado') : t('En compañía')}</SectionTitle>
      {def.id === PLAN_BIBLIA_ANIO ? (
        <Acompanados plan={plan} defId={def.id} tint={tint} colors={colors} />
      ) : (
        <Company def={def} plan={plan} together={together} tint={tint} colors={colors} />
      )}

      <Button label={plan.finished ? t('Quitar de mis planes') : t('Dejar este reto')} kind="quiet" onPress={leave} style={{ marginTop: 28 }} />
    </>
  );
}

function Calendar({
  dates,
  plan,
  progress,
  selected,
  onSelect,
  tint,
  colors,
}: {
  dates: string[];
  plan?: MyPlan;
  progress?: ReturnType<typeof retoProgress>;
  selected?: number;
  onSelect?: (i: number) => void;
  tint: Tint;
  colors: Colors;
}) {
  const weeks = semanasVisibles(calendarWeeks(dates), dates, selected);
  const today = todayKey();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, paddingHorizontal: 10 }]}>
      <View style={styles.weekRow}>
        {WEEKDAYS.map((d) => (
          <Text key={d} style={[styles.weekday, { color: colors.muted }]}>
            {d}
          </Text>
        ))}
      </View>
      {weeks.map((week, w) => (
        <View key={w} style={styles.weekRow}>
          {week.map((cell) => (
            <Cell
              key={cell.date}
              cell={cell}
              state={cell.index !== null && progress ? progress.state(cell.index) : cell.date === today ? 'hoy' : 'futuro'}
              selected={cell.index !== null && cell.index === selected}
              onPress={cell.index !== null && onSelect ? () => onSelect(cell.index!) : undefined}
              tint={tint}
              colors={colors}
              plan={plan}
            />
          ))}
        </View>
      ))}
      <View style={styles.legend}>
        <Legend swatch={<View style={[styles.legendDot, { backgroundColor: tint.accent }]} />} label={t('Leído')} colors={colors} />
        <Legend swatch={<View style={[styles.legendDot, { borderWidth: 2, borderColor: tint.accent }]} />} label={t('Hoy')} colors={colors} />
        <Legend
          swatch={<View style={[styles.legendDot, { borderWidth: 1.5, borderColor: colors.muted, borderStyle: 'dashed' }]} />}
          label={t('Te espera')}
          colors={colors}
        />
        {weeks.some((w) => w.some((c) => c.index === null && !c.outside)) && (
          <Legend swatch={<MoonIcon color={colors.muted} size={14} />} label={t('Descanso')} colors={colors} />
        )}
      </View>
    </View>
  );
}

function Cell({
  cell,
  state,
  selected,
  onPress,
  tint,
  colors,
  plan,
}: {
  cell: CalendarCell;
  state: ReturnType<ReturnType<typeof retoProgress>['state']>;
  selected: boolean;
  onPress?: () => void;
  tint: Tint;
  colors: Colors;
  plan?: MyPlan;
}) {
  const n = parseDate(cell.date).getDate();
  if (cell.outside) {
    return (
      <View style={styles.cell}>
        <Text style={{ color: colors.border, fontSize: 12 }}>{n}</Text>
      </View>
    );
  }
  if (cell.index === null) {
    return (
      <View style={styles.cell} accessibilityLabel={`${longDay(cell.date)}: descanso`}>
        <MoonIcon color={colors.muted} size={14} />
      </View>
    );
  }
  const done = state === 'hecho';
  const label = `Día ${cell.index + 1}, ${longDay(cell.date)}${done ? ', leído' : state === 'pendiente' ? ', te espera' : state === 'hoy' ? ', hoy' : ''}`;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={styles.cell}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={label}
      aria-selected={onPress ? selected : undefined}
    >
      <View
        style={[
          styles.circle,
          { borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth * 2 },
          state === 'pendiente' && { borderColor: colors.muted, borderWidth: 1.5, borderStyle: 'dashed' },
          state === 'hoy' && { borderColor: tint.accent, borderWidth: 2.5 },
          done && { backgroundColor: tint.accent, borderColor: tint.accent },
          selected && { boxShadow: `0 0 0 3px ${tint.soft}, 0 0 0 5px ${tint.accent}55` },
        ]}
      >
        <Text style={{ color: done ? tint.soft : state === 'hoy' ? tint.accent : colors.text, fontWeight: done || state === 'hoy' ? '700' : '500', fontSize: 14 }}>
          {n}
        </Text>
      </View>
      {plan?.reflections?.[cell.index] && <View style={[styles.reflDot, { backgroundColor: tint.accent }]} />}
      {/* Al cambiar de mes, el nombre del mes nuevo */}
      {n === 1 && <Text style={[styles.month, { color: colors.muted }]}>{monthShort(cell.date)}</Text>}
    </Pressable>
  );
}

/** Los tres primeros días del reto, con su título si lo tiene, para la invitación. */
function primerosDias(def: PlanDef, books: Book[]) {
  const name = (id: string) => books.find((b) => b.id === id)?.name ?? id;
  return diasDeReto(def)
    .slice(0, 3)
    .map((lecturas, i) => {
      const [libro, desde] = def.spec[lecturas[0]];
      const hasta = def.spec[lecturas[lecturas.length - 1]][1];
      return { title: def.days?.[i], label: `${name(libro)} ${desde}${hasta !== desde ? `–${hasta}` : ''}` };
    });
}

/** Semanas que se muestran a la vez: en un reto de todo el año, cinco alrededor del día elegido (o las primeras). */
const SEMANAS_A_LA_VEZ = 5;
function semanasVisibles(weeks: CalendarCell[][], dates: string[], selected?: number) {
  if (weeks.length <= 8) return weeks;
  const fecha = selected !== undefined ? dates[selected] : dates[0];
  const i = Math.max(0, weeks.findIndex((w) => w.some((c) => c.date === fecha)));
  const desde = Math.max(0, Math.min(i - 1, weeks.length - SEMANAS_A_LA_VEZ));
  return weeks.slice(desde, desde + SEMANAS_A_LA_VEZ);
}

function Legend({ swatch, label, colors }: { swatch: ReactNode; label: string; colors: Colors }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {swatch}
      <Text style={{ color: colors.muted, fontSize: 12 }}>{label}</Text>
    </View>
  );
}

function DayCard({
  index,
  def,
  plan,
  books,
  tint,
  colors,
  date,
  lecturas,
  minutes,
  state,
}: {
  index: number;
  def: PlanDef;
  plan: MyPlan;
  books: Book[];
  tint: Tint;
  colors: Colors;
  date: string;
  /** Los capítulos del día (uno, salvo en La Biblia en un año). */
  lecturas: number[];
  minutes: number;
  state: ReturnType<ReturnType<typeof retoProgress>['state']>;
}) {
  const saved = plan.reflections?.[index] ?? '';
  const [draft, setDraft] = useState(saved);
  const [justSaved, setJustSaved] = useState(false);
  useEffect(() => setDraft(saved), [saved]);
  // Se abre el primer capítulo del día que falte por leer
  const [b, c] = plan.readings[lecturas.find((r) => !plan.done[r]) ?? lecturas[0]];
  const label = readingsLabel(plan, lecturas, books);
  const done = state === 'hecho';
  const anio = parseRetoId(plan.id)?.year;
  const changed = draft.trim() !== saved;

  const store = async () => {
    await saveReflection(plan.id, index, draft);
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1800);
  };

  return (
    <View style={[styles.card, styles.day, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={[styles.dayStripe, { backgroundColor: tint.accent }]} />
      <Text style={[styles.kicker, { color: tint.accent }]}>
        Día {index + 1} · {state === 'hoy' ? 'hoy' : longDay(date)}
      </Text>
      <Text style={[styles.dayTitle, { color: colors.text }]}>{def.days?.[index]}</Text>
      <Text style={{ color: colors.muted, fontSize: 14, marginTop: 4 }}>
        {label} · {minutes} min
      </Text>
      {done && (
        <IconText icon={CheckIcon} color={tint.accent} size={15} gap={5} style={{ marginTop: 8 }}>
          <Text style={{ color: tint.accent, fontSize: 13, fontWeight: '600' }}>Leído el {shortDate(plan.done[lecturas[lecturas.length - 1]])}</Text>
        </IconText>
      )}
      <Pressable
        onPress={() => navigate(() => router.push(chapterHref(b, c)), 'forward')}
        style={({ pressed }) => [
          done ? styles.secondary : styles.primary,
          done ? { borderColor: tint.accent } : { backgroundColor: tint.accent },
          pressed && styles.pressed,
        ]}
        accessibilityRole="button"
      >
        <Text style={{ color: done ? tint.accent : tint.soft, fontWeight: '700', fontSize: 15 }}>
          {done ? `Volver a leer ${label}` : `Leer ${label}`}
        </Text>
      </Pressable>
      {/* Mike (2026-12-20): en La Biblia en un año, escuchar el resumen de Ana y Tomás del capítulo que toca. Es el
          pódcast de siempre: se graba la primera vez que alguien lo pide y desde ahí se reutiliza para todos. */}
      {def.porDia && (
        <Boton
          label={t('Escuchar el resumen de {capitulo}', { capitulo: `${books.find((x) => x.id === b)?.name ?? b} ${c}` })}
          variante="quieto"
          icono={WavesIcon}
          rol="link"
          onPress={() => navigate(() => router.push(`/podcast${chapterHref(b, c)}` as never), 'forward')}
          style={{ marginTop: 6 }}
        />
      )}

      {/* Mike (2026-12-27): al terminar cada día, preguntas con el formato de los retos (src/lib/retoDelDia.ts). */}
      {def.id === PLAN_RETO_DIA && done && anio && <RetoDelDia anio={anio} dia={index} colors={colors} acento={tint.accent} compacta />}

      {def.questions?.[index] && (
        <View style={[styles.think, { borderColor: colors.border }]}>
          <Text style={[styles.kicker, { color: colors.muted }]}>{t('Para pensar')}</Text>
          <Text style={[styles.question, { color: colors.text }]}>{def.questions[index]}</Text>
          <View style={{ marginTop: 12 }}>
            <Field
              value={draft}
              onChangeText={setDraft}
              placeholder={t('Escribe lo que Dios te muestra… (solo tú lo verás)')}
              multiline
              maxLength={2000}
              accessibilityLabel={t('Tu respuesta')}
            />
          </View>
          {(changed || justSaved || saved) && (
            <View style={styles.saveRow}>
              <Text style={{ color: colors.muted, fontSize: 12, flex: 1 }}>
                {justSaved ? t('Guardado en tu dispositivo.') : saved && !changed ? t('Tu respuesta está guardada.') : ' '}
              </Text>
              {changed && (
                <Pressable
                  onPress={store}
                  style={({ pressed }) => [styles.save, { backgroundColor: tint.soft }, pressed && styles.pressed]}
                  accessibilityRole="button"
                >
                  <Text style={{ color: tint.accent, fontWeight: '700' }}>{t('Guardar respuesta')}</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

function Company({
  def,
  plan,
  together,
  tint,
  colors,
}: {
  def: PlanDef;
  plan: MyPlan;
  together: NonNullable<ReturnType<typeof useAccount>['grupos']>;
  tint: Tint;
  colors: Colors;
}) {
  const [copied, setCopied] = useState(false);
  const origin = origenCompartir();
  const url = `${origin}/planes/${def.id}`;
  const message = `Te invito a hacer conmigo el reto «${def.title}»: un capítulo al día y una pregunta para pensar. ${url}`;
  const canShare = Platform.OS !== 'web' || (typeof navigator !== 'undefined' && 'share' in navigator);
  const invite = async () => {
    if (canShare) return shareMessage(message);
    await Clipboard.setStringAsync(message);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {together.length > 0 ? (
        together.map((g) => (
          <Pressable
            key={g.id}
            onPress={() => navigate(() => router.push(`/grupos/${g.id}`), 'forward')}
            style={({ pressed }) => [styles.groupRow, { borderColor: colors.border }, pressed && styles.pressed]}
            accessibilityRole="link"
          >
            <View style={[styles.groupIcon, { backgroundColor: tint.soft }]}>
              <PeopleIcon color={tint.accent} size={18} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>{g.nombre}</Text>
              <Text style={{ color: colors.muted, fontSize: 13 }}>
                {g.lectura?.estado === 'activo'
                  ? t('{leyeronHoy} de {miembros} leyeron la lectura de hoy', { leyeronHoy: g.leyeronHoy, miembros: g.miembros })
                  : `${g.miembros} ${g.miembros === 1 ? 'persona' : 'personas'} en el reto`}
              </Text>
            </View>
            <ChevronRightIcon color={colors.muted} size={18} />
          </Pressable>
        ))
      ) : (
        <Text style={[text.body, { color: colors.text }]}>
          {t('Los retos se disfrutan más acompañados. Hazlo con tu célula o tu familia y conversen cada semana sobre las preguntas.')}
        </Text>
      )}
      <View style={styles.companyActions}>
        <Pressable
          onPress={() => navigate(() => router.push(`/grupos/nuevo?reto=${def.id}` as never), 'forward')}
          style={({ pressed }) => [styles.secondary, styles.flex, { borderColor: tint.accent, marginTop: 0 }, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={{ color: tint.accent, fontWeight: '700' }}>{t('Crear un grupo para el reto')}</Text>
        </Pressable>
        <Pressable
          onPress={invite}
          style={({ pressed }) => [styles.secondary, styles.flex, { borderColor: tint.accent, marginTop: 0 }, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={{ color: tint.accent, fontWeight: '700' }}>{copied ? 'Invitación copiada' : 'Invitar a alguien'}</Text>
        </Pressable>
      </View>
      {plan.finished && (
        <Text style={[text.small, { color: colors.muted, marginTop: 12 }]}>
          {t('¿Quién te acompañó en el camino? Cuéntale lo que más te habló estos días.')}
        </Text>
      )}
    </View>
  );
}

function Stat({ value, label, tint, colors }: { value: number; label: string; tint: Tint; colors: Colors }) {
  return (
    <View style={[styles.stat, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={{ color: tint.accent, fontSize: 24, fontFamily: serif }}>{value}</Text>
      <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center' }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  atrasado: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 14, gap: 8, marginTop: 14 },
  hero: { borderRadius: 24, padding: 22, overflow: 'hidden' },
  heroPortada: { height: 200, marginHorizontal: -22, marginTop: -22, marginBottom: 18 },
  heroGlyph: { position: 'absolute', right: -24, top: -26, opacity: 0.1 },
  badge: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  heroTitle: { fontFamily: serif, fontSize: 28, lineHeight: 34, fontWeight: '700', marginTop: 4 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  fact: { borderRadius: 14, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
  status: { fontSize: 15, fontWeight: '700', marginTop: 16 },
  meaning: { fontSize: 13, fontStyle: 'italic', marginTop: 4 },
  card: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 18 },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginTop: 14 },
  stepN: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  primary: { borderRadius: 24, paddingVertical: 13, alignItems: 'center', marginTop: 18 },
  secondary: { borderRadius: 24, paddingVertical: 11, paddingHorizontal: 14, alignItems: 'center', borderWidth: 1.5, marginTop: 10 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  celebrate: { borderRadius: 20, padding: 20, marginTop: 16 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  weekRow: { flexDirection: 'row', justifyContent: 'space-around' },
  weekday: { width: 40, textAlign: 'center', fontSize: 11, fontWeight: '700', marginBottom: 6 },
  cell: { width: 40, height: 46, alignItems: 'center', justifyContent: 'center' },
  circle: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  month: { position: 'absolute', top: -4, fontSize: 9, fontWeight: '700', textTransform: 'uppercase' },
  reflDot: { width: 5, height: 5, borderRadius: 3, position: 'absolute', bottom: 1 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14, marginTop: 10 },
  legendDot: { width: 12, height: 12, borderRadius: 6 },
  day: { marginTop: 16, paddingTop: 22, overflow: 'hidden' },
  dayStripe: { position: 'absolute', top: 0, left: 0, right: 0, height: 4 },
  dayTitle: { fontFamily: serif, fontSize: 23, lineHeight: 29, marginTop: 6 },
  think: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 18, paddingTop: 16 },
  question: { fontFamily: serif, fontSize: 18, lineHeight: 27, marginTop: 6 },
  saveRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, minHeight: 36 },
  save: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8 },
  stats: { flexDirection: 'row', gap: 10, marginTop: 14 },
  stat: { flex: 1, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 12, paddingHorizontal: 6, alignItems: 'center' },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  groupIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  companyActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  flex: { flexGrow: 1, flexBasis: 200 },
});

/**
 * Quien se atrasó en un reto no tiene que volver al día 1: puede «Seguir desde hoy» con todos, y lo de antes queda para
 * cuando quiera (sin contar como atrasado ni hacer falta para terminar). Con un solo día atrás, basta una línea.
 */
function Atrasado({
  plan,
  behind,
  desde,
  todayIndex,
  colors,
  onLeerAntes,
}: {
  plan: MyPlan;
  behind: number;
  desde: number;
  todayIndex: number | null;
  colors: Colors;
  onLeerAntes: () => void;
}) {
  // `behind` (src/lib/retos.ts) ya cuenta solo los días de antes de hoy: el de hoy no es atraso.
  const antes = behind;
  if (antes <= 0) {
    if (desde <= 0) return null;
    return (
      <Text style={[text.small, { color: colors.muted, marginTop: 10, textAlign: 'center' }]} testID="reto-desde">
        {t('Sigues desde el día {dia}. Lo de antes queda aquí para cuando quieras.', { dia: desde + 1 })}
      </Text>
    );
  }
  if (antes === 1)
    return (
      <Text style={[text.small, { color: colors.muted, marginTop: 10, textAlign: 'center' }]}>
        {t('Una lectura de días anteriores te espera. Léela cuando puedas, sin prisa.')}
      </Text>
    );
  return (
    <View style={[styles.atrasado, { backgroundColor: colors.surface, borderColor: colors.border }]} testID="reto-atrasado">
      <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>{t('Se quedaron {n} días atrás. Está bien.', { n: antes })}</Text>
      <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>
        {t('Puedes seguir desde hoy con todos y leer los anteriores cuando quieras, o ponerte al día.')}
      </Text>
      <FilaBotones>
        <Boton
          label={t('Seguir desde hoy')}
          tamano="chico"
          testID="reto-seguir-hoy"
          onPress={() => {
            tocar('plan', 'seguir-desde-hoy');
            if (todayIndex !== null) void seguirDesde(plan.id, todayIndex);
          }}
        />
        <Boton
          label={t('Ponerme al día')}
          variante="quieto"
          tamano="chico"
          testID="reto-ponerme-al-dia"
          onPress={() => {
            tocar('plan', 'ponerme-al-dia');
            onLeerAntes();
          }}
        />
      </FilaBotones>
    </View>
  );
}
