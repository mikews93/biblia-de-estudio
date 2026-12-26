import { router } from 'expo-router';
import { ComponentRef, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Boton } from '@/components/ds/Boton';
import { Chip } from '@/components/ds/Formas';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import Appear from '@/components/Appear';
import Historias from '@/components/estudio/Historias';
import RepasoAmen from '@/components/RepasoAmen';
import { dueCards, useCards } from '@/lib/tarjetas';
import { IconText } from '@/components/comunidad/ui';
import MuroCandado from '@/components/MuroCandado';
import { ArrowRightIcon, CheckIcon, ChevronRightIcon, HeartIcon, type IconProps, ListenIcon, LockIcon, PencilIcon, PrayIcon, RefreshIcon, ShareIcon, SunIcon } from '@/components/icons';
import { Markdown, Sources } from '@/components/StudyText';
import VerseImage from '@/components/VerseImage';
import { playChapter } from '@/lib/audio';
import { Book, Verse } from '@/lib/data';
import AvisoDerechos from '@/components/AvisoDerechos';
import { useCapitulo } from '@/lib/enVersion';
import { parseDevocional, saveEntrada } from '@/lib/diario';
import { ordenarPistas, pedidosDelDia } from '@/lib/oraGuiada';
import { guardarPedidos } from '@/lib/oraciones';
import { propositoDelDia, usePropositos } from '@/lib/propositos';
import { useRacha } from '@/lib/racha';
import { diasLabel, fechaLocal, siguienteHito } from '@/lib/rachaTexto';
import { resplandorNuevo } from '@/lib/resplandor';
import Resplandor from '@/components/Resplandor';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { RachaChip } from '@/components/Racha';
import { Source, pasoDelFallo } from '@/lib/estudio';
import { muroDevocional } from '@/lib/muroTexto';
import { studyKeep, useKept } from '@/lib/recordado';
import { Colors, isDark, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';
import { useTranquila } from '@/lib/tranquila';

import { t as tr } from '@/lib/i18n';
type Props = {
  book: Book;
  chapter: number;
  verse?: number;
  /** Respuesta de la IA, que puede ir llegando mientras la persona se aquieta y lee. */
  text: string;
  sources: Source[];
  busy: boolean;
  /** Lo que se muestra si la IA no pudo responder (error, cuenta). */
  problem?: ReactNode;
  /** El error de la IA tal cual, para contar aparte si faltó la cuenta, la conexión o el tope del día. */
  error?: string | null;
  onOpen: (ref: string) => void;
  /** Al tocar un número ⟦n⟧ de una cita. */
  onCite?: (source: Source) => void;
  /** Al cambiar de paso, para volver arriba. */
  onStep?: () => void;
  /** Último versículo de un pasaje (con `verse` como el primero): se lee entero en vez del versículo y su contexto. */
  hasta?: number;
  /** Dónde se recuerda el paso y lo escrito, si no es el estudio del pasaje (un día de la semana del sermón). */
  keepKey?: string;
  /** Al guardar en el diario, con el id de la entrada. */
  onSaved?: (entrada: string) => void;
  /** Lo que se muestra al final, debajo del resumen (por ejemplo, el día siguiente). */
  after?: ReactNode;
  /** La versión libre con que trabajó la IA: el pasaje se lee en la de la persona y, si no carga, en esta (o la RV1909). */
  version?: { id: string; abbr: string };
  /**
   * Pantalla completa (src/app/devocional, Mike 2026-12-18 eligió «como historias»): los pasos ocupan toda la pantalla
   * con la luz de la hora detrás, se pasa tocando a la izquierda o a la derecha (o con las flechas del teclado), y quien
   * la abre pone lo de arriba (cerrar, música) y lo de abajo (la caja de preguntas).
   */
  pantalla?: { izquierda?: ReactNode; derecha?: ReactNode; abajo?: ReactNode; inicio?: ReactNode };
};

/** Cuenta un paso del devocional guiado (src/lib/usoClaves.ts): sin saber quién, una vez al día por teléfono. */
const contar = (clave: string) => {
  void import('@/lib/medir').then((m) => m.contar(clave)).catch(() => {});
};
const contarPaso = (paso: string) => contar(`funcion:devocional-${paso}`);

/** El paso del embudo de Quilate (src/lib/usoClaves.ts EMBUDOS): `paso:devocional:<n>-<paso>`. */
const EMBUDO = ['1-aquietate', '2-lee', '3-medita', '4-vive', '5-ora'];
const contarEmbudo = (i: number) => contar(`paso:devocional:${i < EMBUDO.length ? EMBUDO[i] : '6-amen'}`);

const STEPS = [
  { key: 'quietud', label: 'Aquiétate', title: 'Aquiétate', hint: 'Prepara el corazón', min: 1 },
  { key: 'lee', label: 'Lee', title: 'Lee despacio', hint: 'Dos veces, sin prisa', min: 2 },
  { key: 'medita', label: 'Medita', title: 'Medita', hint: 'Qué dice el texto y qué te dice a ti', min: 4 },
  { key: 'vive', label: 'Vive', title: 'Llévalo a tu día', hint: 'Un paso pequeño y concreto', min: 2 },
  { key: 'ora', label: 'Ora', title: 'Habla con Dios', hint: 'Con tus propias palabras', min: 3 },
] as const;

const ORA: Record<string, { icon: (p: IconProps) => ReactNode; hint: string }> = {
  Adora: { icon: SunIcon, hint: 'Quién es Dios' },
  Confiesa: { icon: RefreshIcon, hint: 'Lo que reconoces' },
  Agradece: { icon: HeartIcon, hint: 'Lo que te ha dado' },
  Pide: { icon: PrayIcon, hint: 'Lo que necesitas' },
};

/** Contexto que se lee alrededor del versículo, para no sacarlo de su capítulo. */
const AROUND = 3;
/** Hasta cuántos versículos se ofrecen para tocar en «Medita» (con más, solo se escribe o se marca al leer). */
const MAX_CHIPS = 10;
const native = Platform.OS !== 'web';

/** Sin las marcas de cita ni el formato, para leerlo grande. */
const limpiar = (t: string) => t.replace(/\s*⟦\d+⟧/g, '').replace(/\*\*?|__?/g, '').trim();

/**
 * Devocional guiado en cinco pasos: aquietarse, leer despacio, meditar con preguntas, elegir un paso
 * para hoy y orar con pistas del texto. La IA abre el texto y pregunta; lo que la persona escribe es suyo
 * y se guarda en su diario.
 */
/**
 * El candado del devocional (hilo de la psicología de los retos): la frase que te detuvo, si quieres, abre lo que
 * otros vieron en el mismo pasaje. Cerrado hasta que la persona lo pide; nunca obliga a compartir.
 */
function MuroDelPasaje({ muro, palabra, marcado, colors }: { muro: string; palabra: string; marcado: number | null; colors: Colors }) {
  const [abierto, setAbierto] = useState(false);
  if (!abierto) {
    return (
      <Pressable
        onPress={() => setAbierto(true)}
        accessibilityRole="button"
        testID="devocional-muro-abrir"
        style={({ pressed }) => [styles.muroFila, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.8 }]}
      >
        <LockIcon color={colors.warm} size={18} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>{tr('Lo que otros vieron en este pasaje')}</Text>
          <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 18 }}>{tr('Comparte tu frase, con o sin tu nombre, y se abre.')}</Text>
        </View>
        <ChevronRightIcon color={colors.muted} size={18} />
      </Pressable>
    );
  }
  return (
    <View style={{ marginTop: 18 }}>
      <MuroCandado
        muro={muro}
        colors={colors}
        abierta={tr('¿Qué palabra o frase te detuvo?')}
        textoInicial={palabra.trim()}
        eleccion={marcado === null ? undefined : String(marcado)}
        etiquetaEleccion={(e) => `v. ${e}`}
        testID="devocional-muro"
      />
    </View>
  );
}

export default function Devotional({ book, chapter, verse, text, sources, busy, problem, error, onOpen, onCite, onStep, hasta, keepKey, onSaved, after, version, pantalla }: Props) {
  const colors = useColors();
  // El paso y lo escrito sobreviven a seguir un enlace y volver atrás (src/lib/recordado.ts).
  const keep = keepKey ?? `${studyKeep(book.id, chapter, verse)}devocional.`;
  const [step, setStepState] = useKept(`${keep}paso`, 0);
  // El pasaje se lee en la versión de la persona, aunque la IA haya trabajado con una libre (`version`).
  const capitulo = useCapitulo(book.id, chapter, version?.id);
  const verses: Verse[] = capitulo?.verses ?? [];
  const [palabra, setPalabra] = useKept(`${keep}palabra`, '');
  const [oracion, setOracion] = useKept(`${keep}oracion`, '');
  const [paso, setPaso] = useKept(`${keep}hoy`, '');
  // Orar sin escribir: una pista por pantalla y, en «Pide», pedidos para tocar (src/lib/oraGuiada.ts).
  const [oraI, setOraI] = useKept(`${keep}orai`, 0);
  const [pidio, setPidio] = useKept<string[]>(`${keep}pidio`, []);
  // Un día sí y otro no, en «Pide» aparece algo que encomendó para el año (/propositos).
  const encomendado = propositoDelDia(usePropositos().propositos);
  const [saved, setSaved] = useKept(`${keep}guardado`, false);
  // Si hubo tarjetas pendientes, el repaso se queda en el Amén aunque al calificarla ya no queden.
  const pendientes = dueCards(useCards()).length;
  const [conRepaso, setConRepaso] = useState(false);
  if (pendientes > 0 && !conRepaso) setConRepaso(true);
  const hayRepaso = conRepaso;
  const [sharing, setSharing] = useState(false);
  const [marked, setMarked] = useKept<number | null>(`${keep}marcado`, null);
  const [id] = useKept(`${keep}id`, () => `${Date.now()}`);
  const d = useMemo(() => parseDevocional(text), [text]);
  const pedidos = useMemo(() => pedidosDelDia(d.pedidos), [d.pedidos]);
  const range = !!verse && !!hasta && hasta > verse;
  const passage = verse ? `${book.name} ${chapter}:${verse}${range ? `-${hasta}` : ''}` : `${book.name} ${chapter}`;

  const pantallaScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // El embudo empieza al abrir la pantalla; salir sin guardar cuenta como dejarlo a medias (Quilate, ADR 0012).
  const savedRef = useRef(saved);
  useEffect(() => {
    savedRef.current = saved;
  }, [saved]);
  const esPantalla = !!pantalla;
  useEffect(() => {
    if (!esPantalla) return;
    if (!savedRef.current) contarEmbudo(0);
    return () => {
      if (!savedRef.current) contar('abandono:devocional');
    };
  }, [esPantalla]);
  const setStep = (i: number) => {
    if (i === STEPS.length - 1 && i > step) setOraI(0);
    // Hasta qué paso llega la gente (Mike, 2026-12-18: «si se quedan en algún punto»): una vez al día por teléfono.
    if (i > step && STEPS[i]) {
      contarPaso(STEPS[i].key);
      contarEmbudo(i);
    }
    setStepState(i);
    pantallaScroll.current?.scrollTo({ y: 0, animated: false });
    onStep?.();
  };

  const reading = range
    ? verses.filter(([n]) => n >= verse && n <= hasta)
    : verse
      ? verses.filter(([n]) => Math.abs(n - verse) <= AROUND)
      : verses;
  const readingRef = verse && reading.length
    ? `${book.name} ${chapter}:${reading[0][0]}-${reading[reading.length - 1][0]}`
    : passage;
  const llevarVerse = verses.find(([n]) => n === (d.llevar ?? verse));
  const ready = !busy && !!d.observa;
  // De noche el paso mira al día que termina, como en el Examen.
  const evening = new Date().getHours() >= 19;

  // El versículo que la persona toca al leer se vuelve su primera respuesta al meditar.
  const quote = (v: number, s: string) => `«${s}» (v. ${v})`;
  const mark = (n: number, t: string) => {
    const prev = verses.find(([v]) => v === marked);
    const untouched = !palabra.trim() || (prev && palabra === quote(prev[0], prev[1]));
    if (marked === n) {
      setMarked(null);
      if (untouched) setPalabra('');
      return;
    }
    setMarked(n);
    if (untouched) setPalabra(quote(n, t));
  };

  const save = async () => {
    await saveEntrada({
      id,
      book: book.id,
      chapter,
      verse,
      reference: passage,
      palabra: palabra.trim(),
      oracion: oracion.trim(),
      ...(pidio.length ? { pidio } : {}),
      paso: paso.trim(),
      llevar: llevarVerse ? { verse: llevarVerse[0], text: llevarVerse[1] } : undefined,
      created: Date.now(),
    });
    if (pidio.length) {
      const v = llevarVerse ?? verses.find(([n]) => n === verse);
      await guardarPedidos(
        pidio,
        v ? { book: book.id, chapter, verse: v[0], reference: `${book.name} ${chapter}:${v[0]}`, text: v[1] } : undefined,
      );
    }
    setSaved(true);
    contarEmbudo(STEPS.length);
    contar('funcion:devocional');
    onSaved?.(id);
    onStep?.();
  };

  const openDiario = () => {
    navigate(() => router.push('/diario' as never), 'forward');
  };

  // En el resumen final no se repite la frase si es el mismo versículo que se lleva contigo.
  const frase = llevarVerse && palabra.includes(llevarVerse[1]) ? '' : palabra.trim();
  const meta = STEPS[step];
  const next = STEPS[step + 1];
  const waitingAI = step >= 2 && !d.observa && !problem;
  // Si la IA falla al meditar, el devocional se corta ahí: se cuenta aparte para no confundirlo con quien se va.
  const fallaIA = step >= 2 && !!problem;
  // A pantalla completa (diseño B): sin tarjetas, la letra grande sobre la noche cálida.
  const inm = !!pantalla;
  const pistas = useMemo(() => ordenarPistas(d.ora), [d.ora]);
  const pista = pistas[Math.min(oraI, Math.max(0, pistas.length - 1))];
  const infoPista = pista ? ORA[pista.label] : undefined;
  const ultimaPista = oraI >= pistas.length - 1;
  // En «Ora», tocar a los lados pasa de pista antes que de paso.
  const irPaso = (i: number) => {
    if (inm && step === STEPS.length - 1 && !saved) {
      if (i > step) {
        if (!ultimaPista) setOraI(oraI + 1);
        return;
      }
      if (i === step - 1 && oraI > 0) {
        setOraI(oraI - 1);
        return;
      }
    }
    setStep(i);
  };
  useEffect(() => {
    if (fallaIA) contarPaso(pasoDelFallo(error));
  }, [fallaIA, error]);


  const cuerpo = (
    <>
      {step === 0 && !inm && (
        <Appear key="quietud" style={styles.step}>
          <Sanctuary colors={colors} />
          <Text style={[styles.lead, { color: colors.muted, textAlign: 'center', marginTop: 18 }]}>
            Busca un lugar tranquilo. Respira despacio{'\n'}y pide a Dios que te hable por su Palabra.
          </Text>
        </Appear>
      )}
      {step === 0 && inm && (
        <Appear key="quietud" style={{ alignItems: 'center' }}>
          <Sanctuary colors={colors} desnudo />
          {pantalla?.inicio}
        </Appear>
      )}

      {step === 1 && (
        <Appear key="lee" style={styles.step}>
          <View style={inm ? styles.paperDesnudo : [styles.paper, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <View style={styles.paperHead}>
              <Text style={[styles.paperRef, { color: colors.accent }]}>
                {readingRef.toUpperCase()}
                {capitulo ? ` · ${capitulo.sigla}` : ''}
              </Text>
              <Pressable
                onPress={() =>
                  reading.length && verse
                    ? playChapter(book.id, chapter, readingRef, undefined, {
                        desde: reading[0][0],
                        hasta: reading[reading.length - 1][0],
                        versiculos: verses.map(([n, t]) => [n, t] as [number, string]),
                      })
                    : playChapter(book.id, chapter, `${book.name} ${chapter}`)
                }
                style={({ pressed }) => [styles.listen, { backgroundColor: colors.accentSoft }, pressed && { opacity: 0.7 }]}
                accessibilityRole="button"
                accessibilityLabel={`Escuchar ${verse && reading.length ? readingRef : `${book.name} ${chapter}`}`}
              >
                <IconText icon={ListenIcon} color={colors.accent} size={14} gap={5}>
                  <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 12 }}>{tr('Escuchar')}</Text>
                </IconText>
              </Pressable>
            </View>
            {reading.length ? (
              <Text style={[styles.readingText, inm && styles.readingGrande, { color: colors.text }]}>
                {reading.map(([n, t]) => (
                  <Text
                    key={n}
                    onPress={() => mark(n, t)}
                    style={[
                      verse && !range && n !== verse && marked !== n ? { color: colors.muted } : undefined,
                      marked === n && { backgroundColor: colors.highlight, color: colors.text },
                    ]}
                  >
                    <Text style={[styles.verseNum, inm && styles.verseNumGrande, { color: colors.accent }]}>{n} </Text>
                    {t}{' '}
                  </Text>
                ))}
              </Text>
            ) : (
              <ActivityIndicator color={colors.accent} style={{ marginVertical: 24 }} />
            )}
            {reading.length ? <AvisoDerechos version={capitulo?.sigla} colors={colors} forma="corto" align="left" /> : null}
          </View>
          {marked ? (
            <Appear key={marked} style={[styles.markNote, { backgroundColor: colors.accentSoft }]}>
              <CheckIcon color={colors.accent} size={18} strokeWidth={2.4} />
              <Text style={{ color: colors.text, flex: 1, fontSize: 14, lineHeight: 20 }}>
                El versículo {marked} te detuvo. Lo guardamos para meditarlo.
              </Text>
            </Appear>
          ) : (
            <Text style={[styles.tip, { color: colors.muted }]}>
              {tr('Toca el versículo que te llame la atención. La segunda vez, léelo en voz alta si puedes.')}
            </Text>
          )}
        </Appear>
      )}

      {step >= 2 && problem}

      {waitingAI && (
        <View style={styles.waiting}>
          <Breath colors={colors} size={64} />
          <Text style={{ color: colors.muted, marginTop: 14, textAlign: 'center' }}>{tr('Preparando las preguntas…')}</Text>
        </View>
      )}

      {step === 2 && !!d.observa && (
        <Appear key="medita" style={styles.step}>
          <View style={inm ? styles.insightDesnudo : [styles.insight, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {/* A pantalla completa sin raya: junto al borde ámbar de las citas hacía un doble borde (Mike, 2026-12-19). */}
            {!inm && <View style={[styles.insightRule, { backgroundColor: colors.accent }]} />}
            <View style={{ flex: 1 }}>
              <Label colors={colors}>{tr('LO QUE DICE EL TEXTO')}</Label>
              <Markdown text={d.observa} colors={colors} sources={sources} onCite={onCite} onOpenRef={onOpen} />
            </View>
          </View>
          <Label colors={colors} style={{ marginTop: 22 }}>
            {tr('PARA MEDITAR')}
          </Label>
          {d.medita.map((q, i) => (
            <Appear key={i} delay={i * 90} style={inm ? styles.questionGrande : styles.question}>
              {inm ? (
                <Text style={[styles.qNumGrande, { color: colors.warm }]}>{i + 1}</Text>
              ) : (
                <View style={[styles.qNum, { backgroundColor: colors.accentSoft }]}>
                  <Text style={[styles.qNumText, { color: colors.accent }]}>{i + 1}</Text>
                </View>
              )}
              <View style={{ flex: 1, paddingTop: 3 }}>
                {inm ? (
                  // Grande y en serif, como el diseño B; las citas siguen abajo, en las fuentes.
                  <Text style={[styles.preguntaGrande, { color: colors.text }]}>{q.replace(/\s*⟦\d+⟧/g, '').replace(/\*\*?|__?/g, '').trim()}</Text>
                ) : (
                  <Markdown text={q} colors={colors} sources={sources} onCite={onCite} onOpenRef={onOpen} />
                )}
              </View>
            </Appear>
          ))}
          {inm && reading.length > 0 && reading.length <= MAX_CHIPS && (
            // Tocar antes que escribir (Mike, 2026-12-21: 4 de cada 10 se iban entre Lee y Medita): el versículo que te
            // detuvo se elige con un toque; escribir queda para quien quiera.
            <View style={styles.detuvo} testID="devocional-detuvo">
              <Label colors={colors}>{tr('¿QUÉ VERSÍCULO TE DETUVO?')}</Label>
              <View style={styles.detuvoChips}>
                {reading.map(([n, t]) => (
                  <Chip key={n} label={`v. ${n}`} elegido={marked === n} onPress={() => mark(n, t)} testID={`devocional-detuvo-${n}`} />
                ))}
              </View>
            </View>
          )}
          <Journal
            label={inm ? tr('Escríbelo con tus palabras, si quieres') : tr('¿Qué palabra o frase te detuvo?')}
            placeholder={tr('Escríbela con tus palabras…')}
            value={palabra}
            onChange={setPalabra}
            colors={colors}
            hoja={inm}
          />
          <MuroDelPasaje muro={muroDevocional(book.id, chapter)} palabra={palabra} marcado={marked} colors={colors} />
        </Appear>
      )}

      {step === 3 && !!d.observa && (
        <Appear key="vive" style={styles.step}>
          <Text style={[styles.lead, { color: colors.muted }]}>
            {evening
              ? tr('Mira tu día: ¿dónde notaste a Dios? Elige un paso pequeño para mañana, o escribe el tuyo.')
              : tr('Elige un paso pequeño para hoy, o escribe el tuyo.')}
          </Text>
          {d.vive.map((v, i) => {
            const plain = v.replace(/\s*⟦\d+⟧/g, '').trim();
            const on = paso === plain;
            return (
              <Appear key={i} delay={i * 70}>
                <Pressable
                  onPress={() => setPaso(on ? '' : plain)}
                  style={({ pressed }) => [
                    styles.option,
                    { borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accentSoft : colors.surface },
                    pressed && { opacity: 0.75 },
                  ]}
                  accessibilityRole="radio"
                  aria-checked={on}
                >
                  <View style={[styles.radio, { borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accent : 'transparent' }]}>
                    {on && <CheckIcon color={colors.surface} size={13} strokeWidth={2.6} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Markdown text={v} colors={colors} sources={sources} onCite={onCite} onOpenRef={onOpen} />
                  </View>
                </Pressable>
              </Appear>
            );
          })}
          <Journal
            label={evening ? tr('Mi paso para mañana') : tr('Mi paso para hoy')}
            placeholder={evening ? tr('Mañana voy a…') : tr('Hoy voy a…')}
            value={paso}
            onChange={setPaso}
            colors={colors}
            hoja={inm}
          />
        </Appear>
      )}

      {step === 4 && !!d.observa && !saved && inm && pista && (
        // Se ora, no se redacta (Mike 2026-12-18): una pista a la vez, «Amén» para seguir; escribir no hace falta.
        <Appear key={`ora-${oraI}`} style={[styles.step, { alignItems: 'center' }]}>
          <View style={styles.oraHead}>
            {infoPista && <infoPista.icon color={colors.warm} size={16} strokeWidth={2} />}
            <Text style={[styles.prayLabel, { color: colors.warm }]}>
              {tr(pista.label).toUpperCase()}
              {infoPista ? ` · ${tr(infoPista.hint).toUpperCase()}` : ''}
            </Text>
          </View>
          <Text style={[styles.preguntaGrande, { color: colors.text, textAlign: 'center' }]}>
            {limpiar(pista.text.charAt(0).toUpperCase() + pista.text.slice(1))}
          </Text>
          {pista.label === 'Pide' && encomendado && (
            <Pressable
              onPress={() => setPidio(pidio.includes(encomendado.texto) ? pidio.filter((x) => x !== encomendado.texto) : [...pidio, encomendado.texto])}
              style={({ pressed }) => [
                styles.encomendado,
                { borderColor: colors.warm, backgroundColor: pidio.includes(encomendado.texto) ? colors.warmSoft : 'transparent' },
                pressed && { opacity: 0.75 },
              ]}
              accessibilityRole="checkbox"
              aria-checked={pidio.includes(encomendado.texto)}
              testID="devocional-encomendado"
            >
              <Text style={[styles.encomendadoKicker, { color: colors.warm }]}>{tr('LO QUE ENCOMENDASTE PARA {ano}', { ano: encomendado.ano })}</Text>
              <Text style={[styles.encomendadoTexto, { color: colors.text }]}>{encomendado.texto}</Text>
            </Pressable>
          )}
          {pista.label === 'Pide' && (
            <View style={styles.pedidos}>
              {/* Primero los del pasaje (la IA los saca del texto) y después unos generales (Mike, 2026-12-19: «parecen
                  estáticas, deberían ser dinámicas respecto al tema del devocional»). */}
              {[...pedidos.pasaje, ...pedidos.generales].map((p) => {
                const on = pidio.includes(p);
                const delPasaje = pedidos.pasaje.includes(p);
                return (
                  <Pressable
                    key={p}
                    onPress={() => setPidio(on ? pidio.filter((x) => x !== p) : [...pidio, p])}
                    style={({ pressed }) => [
                      styles.pedido,
                      { borderColor: on || delPasaje ? colors.warm : colors.border, backgroundColor: on ? colors.warmSoft : 'transparent' },
                      pressed && { opacity: 0.75 },
                    ]}
                    accessibilityRole="checkbox"
                    aria-checked={on}
                  >
                    <Text style={{ color: on || delPasaje ? colors.text : colors.muted, fontSize: 14, fontWeight: on ? '700' : '500' }}>
                      {delPasaje ? p : tr(p)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          <View style={styles.oraPausa}>
            <Breath colors={colors} size={40} />
            <Text style={[styles.oraDilo, { color: colors.muted }]}>
              {pista.label === 'Pide'
                ? tr('Toca por qué quieres orar y díselo a Dios con tus palabras. Irá a tu diario de oración.')
                : tr('Díselo a Dios con tus palabras, en silencio o en voz alta.')}
            </Text>
          </View>
          {/* Terminar está siempre a mano, en el mismo lugar que «Amén ›» (Mike, 2026-12-21: de cada 5 que llegaban a
              «Ora», 2 no guardaban; el botón final quedaba abajo, debajo de los pedidos). */}
          {ultimaPista ? (
            <Boton label={tr('Amén · Terminar')} onPress={save} style={styles.oraAmen} testID="devocional-terminar" />
          ) : (
            <View style={styles.oraBotones}>
              <Boton label={tr('Amén ›')} onPress={() => setOraI(oraI + 1)} variante="contorno" tono="calido" style={styles.oraAmen} />
              <Boton label={tr('Terminar aquí')} onPress={save} variante="quieto" tamano="chico" testID="devocional-terminar-aqui" />
            </View>
          )}
          <Text style={[styles.oraCuenta, { color: colors.muted }]}>
            {oraI + 1} / {pistas.length}
          </Text>
        </Appear>
      )}

      {step === 4 && !!d.observa && !saved && !inm && (
        <Appear key="ora" style={styles.step}>
          <Text style={[styles.lead, { color: colors.muted }]}>
            {tr('Estas pistas salen del texto. No hace falta usarlas todas: son para empezar a hablar con Él.')}
          </Text>
          <View style={styles.grid}>
            {d.ora.map((o, i) => {
              const info = ORA[o.label];
              return (
                <Appear
                  key={i}
                  delay={i * 70}
                  style={[styles.prayCard, { borderColor: colors.border, backgroundColor: colors.surface }]}
                >
                  {info && (
                    <View style={styles.prayHead}>
                      <View style={[styles.prayIcon, { backgroundColor: colors.accentSoft }]}>
                        <info.icon color={colors.accent} size={15} strokeWidth={2} />
                      </View>
                      <Text style={[styles.prayLabel, { color: colors.accent }]}>{o.label.toUpperCase()}</Text>
                      <Text style={{ color: colors.muted, fontSize: 12 }}>{info.hint}</Text>
                    </View>
                  )}
                  <Markdown text={o.text.charAt(0).toUpperCase() + o.text.slice(1)} colors={colors} sources={sources} onCite={onCite} onOpenRef={onOpen} />
                </Appear>
              );
            })}
          </View>
          <Journal label={tr('Tu oración')} placeholder={tr('Señor…')} value={oracion} onChange={setOracion} colors={colors} tall hoja={inm} />
        </Appear>
      )}

      {saved && inm && (
        // Todo en una pantalla, sin bajar (Mike 2026-12-18): el resumen va en el diario.
        <View style={styles.doneCompacto}>
          <Halo colors={colors} size={92} />
          <Appear delay={150}>
            <Text style={[styles.doneTitle, styles.doneTitleCompacto, { color: colors.text }]}>{tr('Amén')}</Text>
            <Text style={{ color: colors.muted, textAlign: 'center', fontSize: 14, lineHeight: 20 }}>
              {tr('Quedó en tu diario. Solo tú lo ves.')}
            </Text>
          </Appear>
          <RachaAmen colors={colors} />
          {/* Con tarjetas pendientes, un repaso de 20 s en lugar de «Para llevar» (Mike, 2026-12-18), sin bajar. */}
          {hayRepaso ? (
            <Appear delay={300} style={{ alignSelf: 'stretch' }}>
              <RepasoAmen colors={colors} />
            </Appear>
          ) : (
            llevarVerse && (
              <Appear delay={300} style={{ alignSelf: 'stretch' }}>
                <Carry colors={colors} book={book} chapter={chapter} verse={llevarVerse} onShare={() => setSharing(true)} compacta />
              </Appear>
            )
          )}
          {after && (
            <Appear delay={380} style={{ alignSelf: 'stretch', marginTop: 12 }}>
              {after}
            </Appear>
          )}
          <Appear delay={440}>
            <Pressable onPress={openDiario} hitSlop={8} style={({ pressed }) => [{ marginTop: 14 }, pressed && { opacity: 0.7 }]}>
              <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 14 }}>{tr('Ver mi diario ›')}</Text>
            </Pressable>
          </Appear>
        </View>
      )}

      {saved && !inm && (
        <View style={styles.done}>
          <Halo colors={colors} />
          <Appear delay={150}>
            <Text style={[styles.doneTitle, { color: colors.text }]}>{tr('Amén')}</Text>
            <Text style={[styles.lead, { color: colors.muted, textAlign: 'center' }]}>
              Tu devocional de {passage} quedó en tu diario. Solo tú lo ves.
            </Text>
          </Appear>
          <RachaAmen colors={colors} />

          {(!!frase || !!paso.trim()) && (
            <Appear delay={260} style={[styles.summary, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              {!!frase && (
                <View>
                  <Text style={[styles.summaryLabel, { color: colors.muted }]}>{tr('LO QUE TE DETUVO')}</Text>
                  <Text style={[styles.summaryQuote, { color: colors.text }]}>{frase}</Text>
                </View>
              )}
              {!!frase && !!paso.trim() && <View style={[styles.divider, { backgroundColor: colors.border }]} />}
              {!!paso.trim() && (
                <View>
                  <Text style={[styles.summaryLabel, { color: colors.muted }]}>{evening ? 'TU PASO PARA MAÑANA' : 'TU PASO PARA HOY'}</Text>
                  <Text style={{ color: colors.text, fontSize: 16, lineHeight: 23 }}>{paso.trim()}</Text>
                </View>
              )}
            </Appear>
          )}

          {llevarVerse && (
            <Appear delay={360} style={{ alignSelf: 'stretch' }}>
              <Carry colors={colors} book={book} chapter={chapter} verse={llevarVerse} onShare={() => setSharing(true)} />
            </Appear>
          )}
          {after && (
            <Appear delay={420} style={{ alignSelf: 'stretch' }}>
              {after}
            </Appear>
          )}
          <Appear delay={440}>
            <Pressable onPress={openDiario} style={({ pressed }) => [styles.secondary, { borderColor: colors.accent }, pressed && { opacity: 0.7 }]}>
              <Text style={{ color: colors.accent, fontWeight: '700' }}>{tr('Ver mi diario ›')}</Text>
            </Pressable>
          </Appear>
        </View>
      )}

      {step >= 2 && ready && sources.length > 0 && !(inm && saved) && <FoldedSources sources={sources} colors={colors} onOpen={onOpen} />}
    </>
  );

  if (pantalla) {
    return (
      <Pasos
        step={step}
        saved={saved}
        puedeSeguir={step < 2 || ready}
        onStep={irPaso}
        interior={step === STEPS.length - 1 && !saved && ready ? { despues: !ultimaPista } : undefined}
        colors={colors}
        scrollRef={pantallaScroll}
        izquierda={pantalla.izquierda}
        derecha={pantalla.derecha}
        abajo={pantalla.abajo}
        guardar={
          // Un botón claro para seguir, además de tocar a la derecha (Mike, 2026-12-21: muchos no pasaban de «Lee»).
          !saved && next && (step < 2 || ready) ? (
            <Boton
              label={step === 0 ? tr('Estoy listo · Leer') : step === 1 ? tr('Ya lo leí · Meditar') : tr(next.label)}
              icono={ArrowRightIcon}
              iconoDespues
              variante="secundario"
              onPress={() => setStep(step + 1)}
              style={styles.pGuardar}
              testID="devocional-seguir"
            />
          ) : null
        }
      >
        {cuerpo}
        {sharing && llevarVerse && (
          <VerseImage
            verse={{
              book: book.id,
              chapter,
              verse: llevarVerse[0],
              text: llevarVerse[1],
              reference: `${book.name} ${chapter}:${llevarVerse[0]}`,
              version: capitulo?.sigla ?? version?.abbr ?? tr('RV1909'),
            }}
            onClose={() => setSharing(false)}
          />
        )}
      </Pasos>
    );
  }

  return (
    <View>
      {!saved && (
        <StepHeader
          step={step}
          onStep={(i) => i < step && setStep(i)}
          colors={colors}
          kicker={tr('PASO {step} DE {length} · {min} MIN', { step: step + 1, length: STEPS.length, min: meta.min })}
          title={meta.title}
          hint={meta.hint}
        />
      )}

      {cuerpo}

      {!saved && (
        <View style={styles.nav}>
          {step > 0 ? (
            <Pressable onPress={() => setStep(step - 1)} hitSlop={8} style={styles.back}>
              <Text style={{ color: colors.muted, fontWeight: '600' }}>‹ {STEPS[step - 1].label}</Text>
            </Pressable>
          ) : (
            <View />
          )}
          {next ? (
            <Boton label={step === 0 ? 'Estoy listo · Leer' : step === 1 ? 'Ya lo leí' : next.label} icono={ArrowRightIcon} iconoDespues onPress={() => setStep(step + 1)} disabled={step >= 2 && !ready} ancho />
          ) : (
            <Boton label={tr('Amén · Guardar')} onPress={save} disabled={!ready} ancho />
          )}
        </View>
      )}

      {sharing && llevarVerse && (
        <VerseImage
          verse={{
            book: book.id,
            chapter,
            verse: llevarVerse[0],
            text: llevarVerse[1],
            reference: `${book.name} ${chapter}:${llevarVerse[0]}`,
            version: capitulo?.sigla ?? version?.abbr ?? tr('RV1909'),
          }}
          onClose={() => setSharing(false)}
        />
      )}
    </View>
  );
}

/** El devocional a pantalla completa, como historias (src/components/estudio/Historias.tsx). */
function Pasos({
  step,
  saved,
  puedeSeguir,
  onStep,
  colors,
  scrollRef,
  izquierda,
  derecha,
  abajo,
  guardar,
  interior,
  children,
}: {
  /** En «Ora» quedan pistas por orar: tocar a la derecha pasa a la siguiente pista. */
  interior?: { despues: boolean };
  step: number;
  saved: boolean;
  puedeSeguir: boolean;
  onStep: (i: number) => void;
  colors: Colors;
  scrollRef: React.RefObject<ComponentRef<typeof ScrollView> | null>;
  izquierda?: ReactNode;
  derecha?: ReactNode;
  abajo?: ReactNode;
  guardar?: ReactNode;
  children: ReactNode;
}) {
  const meta = STEPS[step];
  return (
    <Historias
      partes={STEPS.map((s) => s.label)}
      actual={step}
      terminada={saved}
      puedeSeguir={puedeSeguir}
      onIr={onStep}
      haySiguienteDentro={interior?.despues}
      colors={colors}
      scrollRef={scrollRef}
      izquierda={izquierda}
      derecha={derecha}
      abajo={abajo}
      kicker={saved ? '' : `${tr(meta.label).toUpperCase()} · ${tr('{min} MIN', { min: meta.min })}`}
      centrar
      clave={meta.key}
    >
      {children}
      {guardar}
    </Historias>
  );
}

/** Progreso en segmentos y el nombre del paso, grande, como el título de una página de diario. */
function StepHeader({
  step,
  onStep,
  colors,
  kicker,
  title,
  hint,
}: {
  step: number;
  onStep: (i: number) => void;
  colors: Colors;
  kicker: string;
  title: string;
  hint: string;
}) {
  return (
    <View style={styles.header}>
      <View style={styles.segments} accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: STEPS.length, now: step + 1 }}>
        {STEPS.map((s, i) => (
          <Pressable
            key={s.key}
            onPress={() => onStep(i)}
            disabled={i >= step}
            style={styles.segmentHit}
            accessibilityLabel={i < step ? `Volver a ${s.label}` : s.label}
          >
            <View style={[styles.segment, { backgroundColor: i <= step ? colors.accent : colors.border, opacity: i < step ? 0.55 : 1 }]} />
            <Text
              style={[
                styles.segmentLabel,
                { color: i === step ? colors.accent : colors.muted, fontWeight: i === step ? '700' : '500' },
              ]}
              numberOfLines={1}
            >
              {s.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <Appear key={title}>
        <Text style={[styles.kicker, { color: colors.muted }]}>{kicker}</Text>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        <Text style={{ color: colors.muted, fontSize: 15, marginTop: 2 }}>{hint}</Text>
      </Appear>
    </View>
  );
}

/** Un círculo de luz que respira despacio (4 s al inhalar, 4 s al exhalar). */
function Breath({ colors, size, running = true }: { colors: Colors; size: number; running?: boolean }) {
  const t = useRef(new Animated.Value(0)).current;
  const gid = useRef(`glow${Math.random().toString(36).slice(2, 8)}`).current;
  useEffect(() => {
    if (!running) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 4000, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
        Animated.timing(t, { toValue: 0, duration: 4000, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t, running]);
  const scale = t.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] });
  const opacity = t.interpolate({ inputRange: [0, 1], outputRange: [0.65, 1] });
  return (
    <Animated.View style={{ width: size, height: size, transform: [{ scale }], opacity }}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={gid} cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={colors.accent} stopOpacity={isDark(colors) ? 0.6 : 0.5} />
            <Stop offset="55%" stopColor={colors.accent} stopOpacity={isDark(colors) ? 0.16 : 0.2} />
            <Stop offset="100%" stopColor={colors.accent} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${gid})`} />
      </Svg>
    </Animated.View>
  );
}

/** El inicio del devocional: la luz que respira, Salmo 119:18 y un minuto de silencio opcional. */
function Sanctuary({ colors, desnudo }: { colors: Colors; desnudo?: boolean }) {
  const [left, setLeft] = useState<number | null>(null);
  const ORB = 150;
  const R = 70;
  const C = 2 * Math.PI * R;

  useEffect(() => {
    if (left === null) return;
    if (left <= 0) {
      setLeft(null);
      return;
    }
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  return (
    <View style={desnudo ? styles.sanctuaryDesnudo : [styles.sanctuary, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={{ width: ORB, height: ORB, alignItems: 'center', justifyContent: 'center' }}>
        <Breath colors={colors} size={ORB} />
        {left !== null && (
          <>
            <Svg width={ORB} height={ORB} style={StyleSheet.absoluteFill}>
              <Circle cx={ORB / 2} cy={ORB / 2} r={R} stroke={colors.border} strokeWidth={2} fill="none" />
              <Circle
                cx={ORB / 2}
                cy={ORB / 2}
                r={R}
                stroke={colors.accent}
                strokeWidth={2.5}
                strokeLinecap="round"
                fill="none"
                strokeDasharray={`${C}`}
                strokeDashoffset={C * (left / 60)}
                transform={`rotate(-90 ${ORB / 2} ${ORB / 2})`}
              />
            </Svg>
            <Text style={[styles.silenceTime, { color: colors.text }]}>
              {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
            </Text>
          </>
        )}
      </View>
      {desnudo && (
        <Text style={[styles.respira, { color: colors.text }]}>{tr('Respira despacio. Pide a Dios que te hable por su Palabra.')}</Text>
      )}
      <Text style={[styles.quoteText, desnudo && styles.quotePequena, { color: desnudo ? colors.muted : colors.text }]}>
        {tr('«Abre mis ojos, y miraré las maravillas de tu ley.»')}
      </Text>
      <Text style={[styles.quoteRef, { color: colors.accent }]}>{tr('SALMO 119:18')}</Text>
      <Pressable
        onPress={() => setLeft(left === null ? 60 : null)}
        style={({ pressed }) => [
          styles.silenceBtn,
          { borderColor: colors.border, backgroundColor: desnudo ? 'transparent' : colors.background },
          pressed && { opacity: 0.7 },
        ]}
        accessibilityRole="button"
      >
        <Text style={{ color: left === null ? colors.text : colors.muted, fontWeight: '600', fontSize: 14 }}>
          {left === null ? 'Un minuto de silencio' : 'Inhala… exhala · Terminar'}
        </Text>
      </Pressable>
    </View>
  );
}

/** Al guardar: un halo que se abre alrededor del ✓. */
function Halo({ colors, size = 140 }: { colors: Colors; size?: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(t, { toValue: 1, friction: 6, tension: 60, useNativeDriver: native }).start();
  }, [t]);
  const scale = t.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });
  return (
    <View style={[styles.halo, { width: size, height: size }]}>
      <View style={StyleSheet.absoluteFill}>
        <Breath colors={colors} size={size} />
      </View>
      <Animated.View style={[styles.doneMark, { backgroundColor: colors.accent, transform: [{ scale }], opacity: t }]}>
        <CheckIcon color={colors.surface} size={28} strokeWidth={2.6} />
      </Animated.View>
    </View>
  );
}

/** La hoja para escribir: la caja grande arriba (el teclado sube por debajo), «Listo» para volver al paso. */
function HojaEscribir({
  label,
  placeholder,
  value,
  onChange,
  colors,
  onClose,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (t: string) => void;
  colors: Colors;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal animationType="slide" visible onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top }}>
        <View style={styles.hoja}>
          <View style={styles.hojaHead}>
            <IconText icon={LockIcon} color={colors.muted} size={12} gap={5}>
              <Text style={{ color: colors.muted, fontSize: 12 }}>{tr('Solo tú lo ves')}</Text>
            </IconText>
            <Boton label={tr('Listo')} tamano="chico" onPress={onClose} />
          </View>
          <Text style={[styles.hojaLabel, { color: colors.warm }]}>{label}</Text>
          <TextInput
            value={value}
            onChangeText={onChange}
            placeholder={placeholder}
            placeholderTextColor={colors.muted}
            multiline
            autoFocus
            maxLength={2000}
            style={[styles.hojaInput, { color: colors.text }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
            accessibilityLabel={label}
          />
        </View>
      </View>
    </Modal>
  );
}

function Journal({
  label,
  placeholder,
  value,
  onChange,
  colors,
  tall,
  hoja,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (t: string) => void;
  colors: Colors;
  tall?: boolean;
  /**
   * A pantalla completa (Mike 2026-12-18: «escribir quizá sea complicado y el teclado oculte ese campo»): una fila que
   * abre una hoja para escribir, con la caja arriba, donde el teclado no la tapa.
   */
  hoja?: boolean;
}) {
  const [focus, setFocus] = useState(false);
  const [abierta, setAbierta] = useState(false);
  if (hoja) {
    const escrito = value.trim();
    return (
      <>
        <Pressable
          onPress={() => setAbierta(true)}
          accessibilityRole="button"
          accessibilityLabel={escrito ? `${label}: ${escrito}` : label}
          style={({ pressed }) => [styles.fila, { borderColor: colors.border }, pressed && { opacity: 0.75 }]}
        >
          <View style={[styles.filaIcono, { backgroundColor: colors.accentSoft }]}>
            <PencilIcon color={colors.accent} size={15} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.filaLabel, { color: escrito ? colors.muted : colors.text }]}>{label}</Text>
            {!!escrito && (
              <Text style={[styles.filaTexto, { color: colors.text }]} numberOfLines={2}>
                {escrito}
              </Text>
            )}
          </View>
          <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>{escrito ? tr('Editar') : tr('Escribir')}</Text>
        </Pressable>
        {abierta && (
          <HojaEscribir label={label} placeholder={placeholder} value={value} onChange={onChange} colors={colors} onClose={() => setAbierta(false)} />
        )}
      </>
    );
  }
  return (
    <View
      style={[
        styles.journal,
        { borderColor: focus ? colors.accent : colors.border, backgroundColor: colors.surface },
      ]}
    >
      <View style={styles.journalHead}>
        <IconText icon={PencilIcon} color={colors.accent} size={14}>
          <Text style={[styles.journalLabel, { color: colors.accent }]}>{label}</Text>
        </IconText>
        <IconText icon={LockIcon} color={colors.muted} size={11} gap={4}>
          <Text style={{ color: colors.muted, fontSize: 11 }}>{tr('Solo tú')}</Text>
        </IconText>
      </View>
      <TextInput
        value={value}
        onChangeText={onChange}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        multiline
        maxLength={2000}
        style={[
          styles.journalInput,
          { color: colors.text, minHeight: tall ? 132 : 72 },
          Platform.OS === 'web' && ({ outlineStyle: 'none' } as object),
        ]}
        accessibilityLabel={label}
      />
    </View>
  );
}

function Carry({
  colors,
  book,
  chapter,
  verse,
  onShare,
  compacta,
}: {
  colors: Colors;
  book: Book;
  chapter: number;
  verse: Verse;
  onShare: () => void;
  compacta?: boolean;
}) {
  return (
    <View style={[styles.carry, compacta && styles.carryCompacta, { backgroundColor: colors.accentSoft }]}>
      <Text style={[styles.carryKicker, { color: colors.accent }]}>{tr('LLÉVALO CONTIGO')}</Text>
      <Text style={[styles.carryText, compacta && styles.carryTextCompacto, { color: colors.text }]}>«{verse[1]}»</Text>
      <View style={styles.carryFoot}>
        <Text style={{ color: colors.muted, fontSize: 13 }}>
          {book.name} {chapter}:{verse[0]}
        </Text>
        <Pressable onPress={onShare} hitSlop={8} accessibilityRole="button">
          <IconText icon={ShareIcon} color={colors.accent} size={14} gap={5}>
            <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>{tr('Compartir')}</Text>
          </IconText>
        </Pressable>
      </View>
    </View>
  );
}

/** Las fuentes, plegadas para no distraer: se abren con un toque. */
function FoldedSources({ sources, colors, onOpen }: { sources: Source[]; colors: Colors; onOpen: (ref: string) => void }) {
  const [open, setOpen] = useState(false);
  if (open) return <Sources sources={sources} colors={colors} onOpen={onOpen} abierta />;
  return (
    <Pressable onPress={() => setOpen(true)} style={[styles.fold, { borderColor: colors.border }]} accessibilityRole="button">
      <Text style={{ color: colors.muted, fontSize: 13 }}>
        Preguntas y pistas hechas con IA a partir del texto ·{' '}
        <Text style={{ color: colors.accent, fontWeight: '700' }}>{sources.length} fuentes ›</Text>
      </Text>
    </Pressable>
  );
}

function Label({ children, colors, style }: { children: ReactNode; colors: Colors; style?: object }) {
  return <Text style={[styles.label, { color: colors.muted }, style]}>{children}</Text>;
}

const styles = StyleSheet.create({
  muroFila: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 14, marginTop: 18 },
  pGuardar: { alignSelf: 'center', marginTop: 24, paddingHorizontal: 28 },
  racha: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, marginTop: 14, alignSelf: 'center' },
  header: { paddingTop: 16 },
  segments: { flexDirection: 'row', gap: 6, marginBottom: 18 },
  segmentHit: { flex: 1 },
  segment: { height: 4, borderRadius: 2 },
  segmentLabel: { fontSize: 11, marginTop: 6 },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  title: { fontFamily: serif, fontSize: 30, lineHeight: 36, marginTop: 4 },
  step: { paddingTop: 18 },
  lead: { fontSize: 15, lineHeight: 22, marginBottom: 14 },
  sanctuary: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 24,
    paddingTop: 18,
    paddingBottom: 22,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  sanctuaryDesnudo: { alignItems: 'center', alignSelf: 'stretch' },
  respira: { fontFamily: serif, fontSize: 27, lineHeight: 37, textAlign: 'center', marginTop: 18, marginBottom: 18 },
  quotePequena: { fontSize: 16, lineHeight: 24 },
  paperDesnudo: { paddingTop: 4 },
  readingGrande: { fontSize: 22, lineHeight: 35 },
  verseNumGrande: { lineHeight: 35 },
  insightDesnudo: { flexDirection: 'row', gap: 14 },
  questionGrande: { marginTop: 16, gap: 0 },
  preguntaGrande: { fontFamily: serif, fontSize: 22, lineHeight: 31 },
  qNumGrande: { fontFamily: serif, fontSize: 30, lineHeight: 36 },
  quoteText: { fontFamily: serif, fontSize: 22, lineHeight: 32, textAlign: 'center', fontStyle: 'italic', marginTop: 4 },
  quoteRef: { fontSize: 11, fontWeight: '700', letterSpacing: 1.5, marginTop: 10 },
  silenceBtn: { borderWidth: 1, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 10, marginTop: 20 },
  silenceTime: { position: 'absolute', fontSize: 26, fontFamily: serif },
  paper: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, paddingHorizontal: 22, paddingTop: 16, paddingBottom: 18 },
  paperHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  paperRef: { fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  listen: { borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  readingText: { fontFamily: serif, fontSize: 19, lineHeight: 32 },
  verseNum: { fontSize: 11, fontWeight: '700', fontFamily: undefined },
  tip: { fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 12, paddingHorizontal: 12 },
  markNote: { flexDirection: 'row', gap: 10, alignItems: 'center', borderRadius: 14, padding: 12, marginTop: 12 },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2, marginBottom: 8 },
  insight: { flexDirection: 'row', gap: 14, borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 18, paddingLeft: 16 },
  insightRule: { width: 3, borderRadius: 2 },
  question: { flexDirection: 'row', gap: 14, marginBottom: 12 },
  qNum: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  qNumText: { fontFamily: serif, fontSize: 16, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  oraHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  pedidos: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 20 },
  encomendado: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 18, paddingVertical: 12, marginTop: 20, alignItems: 'center', gap: 4, maxWidth: 420 },
  encomendadoKicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  encomendadoTexto: { fontFamily: serif, fontSize: 19, lineHeight: 25, textAlign: 'center' },
  pedido: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 },
  oraPausa: { alignItems: 'center', gap: 10, marginTop: 26 },
  oraDilo: { fontSize: 14, lineHeight: 20, textAlign: 'center', maxWidth: 300 },
  oraAmen: { marginTop: 22, alignSelf: 'center' },
  oraBotones: { alignItems: 'center', gap: 4 },
  detuvo: { marginTop: 22, gap: 10 },
  detuvoChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  oraCuenta: { marginTop: 14, fontSize: 12, letterSpacing: 1 },
  prayCard: {
    flexGrow: 1,
    flexBasis: 260,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 4,
  },
  prayHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  prayIcon: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  prayLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 1.3 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, marginTop: 22 },
  filaIcono: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  filaLabel: { fontSize: 14, fontWeight: '700' },
  filaTexto: { fontFamily: serif, fontSize: 16, lineHeight: 22, marginTop: 2 },
  hoja: { flex: 1, paddingHorizontal: 24, paddingTop: 18, maxWidth: 760, width: '100%', alignSelf: 'center' },
  hojaHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 22 },
  listo: { borderRadius: 18, paddingHorizontal: 18, paddingVertical: 8 },
  hojaLabel: { fontFamily: serif, fontSize: 24, lineHeight: 31, marginBottom: 10 },
  hojaInput: { flex: 1, fontFamily: serif, fontSize: 21, lineHeight: 31, textAlignVertical: 'top' },
  journal: { borderWidth: 1, borderRadius: 18, padding: 16, marginTop: 18 },
  journalHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  journalLabel: { fontSize: 13, fontWeight: '700' },
  journalInput: { fontSize: 17, lineHeight: 26, textAlignVertical: 'top', fontFamily: serif, paddingVertical: 4 },
  option: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingTop: 13,
    paddingBottom: 5,
    marginBottom: 10,
  },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, marginTop: 3, alignItems: 'center', justifyContent: 'center' },
  summary: { alignSelf: 'stretch', borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 18, marginTop: 20, gap: 0 },
  summaryLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2, marginBottom: 6 },
  summaryQuote: { fontFamily: serif, fontSize: 17, lineHeight: 25, fontStyle: 'italic' },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 14 },
  carry: { borderRadius: 20, padding: 20, marginTop: 14 },
  carryCompacta: { padding: 16, borderRadius: 18 },
  carryTextCompacto: { fontSize: 17, lineHeight: 24, marginTop: 6 },
  doneCompacto: { alignItems: 'center' },
  doneTitleCompacto: { fontSize: 30, marginTop: 0, marginBottom: 2 },
  carryKicker: { fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  carryText: { fontFamily: serif, fontSize: 19, lineHeight: 28, marginTop: 8 },
  carryFoot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  fold: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 22, paddingTop: 14, alignItems: 'center' },
  waiting: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 24 },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24 },
  back: { paddingVertical: 10, paddingHorizontal: 4 },
  primary: { borderRadius: 26, paddingHorizontal: 24, paddingVertical: 13 },
  primaryText: { fontWeight: '700', fontSize: 15 },
  secondary: { borderWidth: 1.5, borderRadius: 22, paddingHorizontal: 20, paddingVertical: 10, marginTop: 20 },
  done: { alignItems: 'center', paddingTop: 20 },
  halo: { width: 140, height: 140, alignItems: 'center', justifyContent: 'center' },
  doneMark: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { fontFamily: serif, fontSize: 34, textAlign: 'center', marginTop: 4, marginBottom: 6 },
});

/** Al terminar: cuántos días seguidos lleva la racha y cuánto falta para la próxima insignia. */
function RachaAmen(p: { colors: Colors }) {
  return useTranquila() ? null : <RachaDeHoy {...p} />;
}

function RachaDeHoy({ colors }: { colors: Colors }) {
  const racha = useRacha();
  // El día en que la racha llega a una meta, la luz sale sola (una vez).
  const nueva = racha.hoyHecho ? resplandorNuevo(racha.actual) : null;
  const [brilla, setBrilla] = useState(false);
  useEffect(() => {
    if (!nueva) return;
    const clave = `${fechaLocal()}|${nueva.dias}`;
    AsyncStorage.getItem('resplandor-visto')
      .then((visto) => {
        if (visto === clave) return;
        AsyncStorage.setItem('resplandor-visto', clave).catch(() => {});
        setBrilla(true);
      })
      .catch(() => {});
  }, [nueva]);
  if (!racha.hoyHecho) return null;
  const meta = siguienteHito(racha.actual);
  return (
    <Appear delay={220} style={[styles.racha, { backgroundColor: colors.warmSoft }]}>
      <RachaChip dias={racha.actual} hecha colors={colors} />
      <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20, flexShrink: 1 }}>
        {racha.actual === 1 ? 'Hoy empieza tu racha devocional.' : `${diasLabel(racha.actual)} seguidos con tu devocional.`}
        {meta ? ` ${meta - racha.actual === 1 ? 'Mañana' : `En ${meta - racha.actual} días`} ganas una insignia nueva.` : ''}
      </Text>
      {brilla && nueva && <Resplandor nivel={nueva} dias={racha.actual} onClose={() => setBrilla(false)} />}
    </Appear>
  );
}
