import { router } from 'expo-router';
import { BotonIcono, Boton as DSBoton } from '@/components/ds/Boton';
import { ComponentRef, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import Appear from '@/components/Appear';
import AvisoDerechos from '@/components/AvisoDerechos';
import { BooksIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon, InterlinearIcon, LockIcon, PeopleIcon, ShareIcon } from '@/components/icons';
import { FilaInterruptor } from '@/components/ds/Formas';
import StudyVerse from '@/components/StudyVerse';
import WordCard from '@/components/WordCard';
import { Avatar } from '@/components/comunidad/ui';
import { useAccount } from '@/lib/comunidad';
import { lanzarConfeti } from '@/lib/confeti';
import { type Book, type Word, getBooks, getChapter, getInterlinear } from '@/lib/data';
import { original } from '@/lib/original';
import { useCapitulo } from '@/lib/enVersion';
import { leerCita } from '@/lib/eventos';
import { useProgress } from '@/lib/progress';
import { abiertaReto, enlaceReto, invitarAlReto, mensajeReto, responderReto, sumarseReto, verReto } from '@/lib/retoPreguntas';
import { NOMBRE_JUEGO } from '@/lib/retoDelDia';
import { RULETA } from '@/lib/repaso';
import { CasillaPill, Leyenda, Rueda } from '@/components/vivo/Ruleta';
import {
  type ResultadoPregunta,
  type RetoVista,
  type Momento,
  aciertaPalabra,
  fraseVotos,
  huecoDelVersiculo,
  lineaPresencia,
  lineaReciente,
  MAX_ABIERTA,
  MOMENTOS,
  mensajeFinal,
  metaColectiva,
  porcentajes,
  preguntasDeRepaso,
  quedan,
} from '@/lib/retoTexto';
import { network } from '@/lib/social';
import { chapterHref, verseHref } from '@/lib/routes';
import { type Colors, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
type Paso = 'portada' | 'pregunta' | 'versiculo' | 'abierta' | 'final' | 'repaso';
type Verso = { cita: string; antes: string; despues: string; palabra: string };
/** Lo que se lee antes de las preguntas: el capítulo entero o, si el reto es de unos versículos, solo esos. */
type Lectura = { book: string; chapter: number; from: number | null; to: number | null; titulo: string };
/** Un pasaje en la hoja encima del reto: una cita, o la lectura del reto para mirarla mientras se responde. */
type Pasaje = Lectura & {
  /** Abrir con el interlineal puesto (la pregunta habla del hebreo o del griego). */
  interlineal?: boolean;
  /** El versículo del que habla la pregunta: se resalta y la hoja baja hasta él. */
  marcar?: number | null;
  /** Viene de una cita: se ofrece abrirla en la Biblia. */
  cita?: boolean;
};

// Las preguntas que hablan de palabras en hebreo, arameo o griego necesitan el interlineal para responderse.
const RE_ORIGINAL = /\b(hebre[oa]s?|griegos?|griegas?|arameos?|arameas?|original(es)?|transliteraci[oó]n)\b/i;
const hablaDelOriginal = (texto: string) => RE_ORIGINAL.test(texto);
/** «aparece en el versículo 2» → 2. */
const versoDe = (texto: string) => {
  const m = /vers[íi]culo\s+(\d+)/i.exec(texto);
  return m ? Number(m[1]) : null;
};
const nombreOriginal = (libro: Book) => t(original(libro).name);
const LETRAS = ['A', 'B', 'C', 'D'];

/** Dónde retomar: lo que falta por responder. */
function pasoDe(r: RetoVista): { paso: Paso; i: number } {
  if (r.yo.terminado) return { paso: 'final', i: r.preguntas.length };
  const falta = r.yo.resultados.findIndex((x) => !x);
  if (falta === -1) return { paso: 'abierta', i: r.preguntas.length };
  if (falta > 0) return { paso: 'pregunta', i: falta };
  return { paso: 'portada', i: 0 };
}

const kicker = (r: RetoVista) =>
  r.tipo === 'dia'
    ? r.titulo
    : r.tipo === 'semana'
      ? 'Reto de la semana · Zarza'
      : r.tipo === 'grupo'
        ? `Reto de ${r.de}`
        : `Reto del mensaje · ${r.de}`;
/** Los de toda la comunidad (el de la semana y el de cada día de La Biblia en un año) y los de un grupo o una iglesia. */
const deLaComunidad = (r: RetoVista) => r.tipo === 'semana' || r.tipo === 'dia';

function salir() {
  navigate(() => (router.canGoBack() ? router.back() : router.replace('/comunidades')), 'back');
}

/**
 * Un reto de preguntas, de principio a fin: la portada, una pregunta a la vez (al responder, la correcta, el versículo,
 * lo que eligió la iglesia y un mensaje que anima), la pregunta abierta con su muro y el final con la tarea.
 */
export default function RetoFlujo({ codigo, repaso = false, por }: { codigo: string; repaso?: boolean; por?: string }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [reto, setReto] = useState<RetoVista | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paso, setPaso] = useState<Paso>('portada');
  const [i, setI] = useState(0);
  const [books, setBooks] = useState<Book[]>([]);
  const verso = useVerso(reto, books);
  const lectura = useMemo(() => lecturaDe(reto, books), [reto, books]);
  const libro = lectura ? books.find((b) => b.id === lectura.book) : undefined;
  // ¿Alguna pregunta es sobre el hebreo o el griego? Entonces leer trae el interlineal puesto.
  const pideOriginal = !!reto?.preguntas.some((q) => hablaDelOriginal(q.texto));
  // El pasaje que se abre sin salir del reto: una cita (tras responder o en el repaso) o la lectura mientras se responde.
  const [pasaje, setPasaje] = useState<Pasaje | null>(null);
  const setCita = (cita: string) => {
    const c = leerCita(cita, books);
    if (c) setPasaje({ book: c.book, chapter: c.chapter, from: c.from ?? 1, to: c.to ?? c.from ?? 1, titulo: cita, cita: true });
  };

  useEffect(() => {
    getBooks().then(setBooks).catch(() => {});
    verReto(codigo, por)
      .then((r) => {
        setReto(r);
        // Desde el aviso de mitad de semana: el repaso de quien ya lo terminó.
        const p = repaso && r.yo.terminado ? { paso: 'repaso' as Paso, i: 0 } : pasoDe(r);
        setPaso(p.paso);
        setI(p.i);
      })
      .catch((e: Error) => setError(e.message));
  }, [codigo, repaso, por]);

  if (error)
    return (
      <View style={[styles.centro, { backgroundColor: colors.background, paddingTop: insets.top + 40 }]}>
        <Text style={[styles.titulo, { color: colors.text, textAlign: 'center' }]}>{t('No encontramos ese reto')}</Text>
        <Text style={{ color: colors.muted, fontSize: 15, textAlign: 'center', marginTop: 8 }}>{error}</Text>
        <Boton colors={colors} label={t('Volver')} onPress={salir} style={{ marginTop: 24, alignSelf: 'center', paddingHorizontal: 28 }} />
      </View>
    );
  if (!reto)
    return (
      <View style={[styles.centro, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );

  // Las de opción múltiple, la de completar el versículo (si el pasaje da para eso) y la abierta.
  const total = reto.preguntas.length + (verso ? 2 : 1);
  const actualizar = (r: RetoVista) => setReto(r);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {paso === 'portada' ? (
        <Portada
          reto={reto}
          lectura={lectura}
          colors={colors}
          top={insets.top}
          onLeer={() => {
            // Se lee en el lector de siempre, con todas sus herramientas; al volver, las preguntas esperan aquí.
            setPaso('pregunta');
            setI(0);
            if (lectura) leerEnLector(reto.codigo, lectura, pideOriginal);
          }}
          onEmpezar={() => (setPaso('pregunta'), setI(0))}
        />
      ) : (
        <ScrollView contentContainerStyle={[styles.pagina, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
          {paso !== 'final' && paso !== 'repaso' && (
            <Avance colors={colors} hechas={paso === 'abierta' ? total : paso === 'versiculo' ? total - 1 : i + 1} total={total} />
          )}
          {paso === 'repaso' && <Repaso reto={reto} verso={verso} colors={colors} onCita={setCita} onVer={() => setPaso('final')} />}
          {paso === 'pregunta' && (
            <Pregunta
              key={i}
              reto={reto}
              i={i}
              por={por}
              colors={colors}
              lectura={lectura}
              libro={libro}
              onCita={setCita}
              onRespondida={(res) => {
                const resultados = [...reto.yo.resultados];
                resultados[i] = res;
                actualizar({ ...reto, yo: { ...reto.yo, resultados } });
              }}
              onSiguiente={() => (i + 1 < reto.preguntas.length ? setI(i + 1) : setPaso(verso ? 'versiculo' : 'abierta'))}
              ultimaLabel={verso ? t('Una más: de memoria') : undefined}
            />
          )}
          {paso === 'versiculo' && verso && <Completar verso={verso} colors={colors} siguiente="Última: una pregunta para ti" onListo={() => setPaso('abierta')} />}
          {paso === 'abierta' && (
            <Abierta
              reto={reto}
              colors={colors}
              onEnviada={(r) => {
                actualizar(r);
                setPaso('final');
                lanzarConfeti();
              }}
            />
          )}
          {paso === 'final' && <Final reto={reto} colors={colors} onCambio={actualizar} />}
        </ScrollView>
      )}
      <PasajeHoja pasaje={pasaje} libro={pasaje ? books.find((b) => b.id === pasaje.book) : undefined} colors={colors} onCerrar={() => setPasaje(null)} />
    </View>
  );
}

function Avance({ colors, hechas, total }: { colors: Colors; hechas: number; total: number }) {
  return (
    <View style={styles.avance}>
      <Pressable onPress={salir} accessibilityRole="button" accessibilityLabel={t('Salir del reto')} style={[styles.redondo, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <CloseIcon color={colors.text} size={18} />
      </Pressable>
      <View style={styles.rayas} accessibilityLabel={t('Pregunta {hechas} de {total}', { hechas, total })}>
        {Array.from({ length: total }, (_, n) => (
          <View key={n} style={[styles.raya, { backgroundColor: n < hechas ? colors.warm : colors.border }]} />
        ))}
      </View>
      <Text style={{ color: colors.muted, fontSize: 13 }}>
        {hechas} de {total}
      </Text>
    </View>
  );
}

function Pergamino({ colors }: { colors: Colors }) {
  return (
    <Svg width={92} height={64} viewBox="0 0 92 64" fill="none" accessibilityLabel={t('Pergamino abierto')}>
      <Path d="M10 10h60a8 8 0 0 1 8 8v36H18a8 8 0 0 1-8-8z" fill={colors.surface} stroke={colors.warm} strokeWidth={2.2} />
      <Path d="M10 10a8 8 0 0 0-8 8v4h8M78 54a8 8 0 0 0 8-8V14M24 24h40M24 32h40M24 40h26" stroke={colors.warm} strokeWidth={2.2} strokeLinecap="round" />
      <Circle cx={70} cy={44} r={7} fill={colors.warmSoft} stroke={colors.warm} strokeWidth={2.2} />
      <Path d="m67 44 2 2 4-4" stroke={colors.warm} strokeWidth={2.2} strokeLinecap="round" />
    </Svg>
  );
}

function Portada({
  reto,
  lectura,
  colors,
  top,
  onLeer,
  onEmpezar,
}: {
  reto: RetoVista;
  lectura: Lectura | null;
  colors: Colors;
  top: number;
  onLeer: () => void;
  onEmpezar: () => void;
}) {
  const progreso = useProgress();
  // Si ya lo leyó (en el lector o aquí), empezar va primero; si no, leer va primero, sin salir del reto.
  const yaLeido = !!lectura && lectura.from === null && !!progreso.chapters[lectura.book]?.includes(lectura.chapter);
  const leerPrimero = !!lectura && !yaLeido && !reto.terminado;
  const presencia = lineaPresencia(reto.presencia);
  const reciente = lineaReciente(reto.presencia.haceMin);
  const descripcion =
    reto.tipo === 'mensaje'
      ? `Del mensaje${reto.pasaje && reto.pasaje !== reto.titulo ? ` sobre ${reto.pasaje}` : ''}. Repasa lo que escuchaste y mira cómo respondió tu iglesia.`
      : reto.tipo === 'semana'
        ? t('Cada semana, un capítulo para repasar con toda la comunidad de Zarza. Esta semana, {pasaje}.', { pasaje: reto.pasaje })
        : reto.tipo === 'dia'
          ? t('La lectura de este día, repasada con todos los que leen la Biblia en un año en Zarza. Cada día trae una pregunta de juego distinta.')
          : `${reto.pasaje ?? t('El capítulo')} con tu grupo. Repasen juntos y vean qué respondió cada uno.`;
  const especial = reto.preguntas.find((q) => q.juego)?.juego;
  const filas: { icono: ReactNode; titulo: string; detalle: string }[] = [
    ...(lectura && !reto.terminado
      ? [
          {
            icono: <BooksIcon color={colors.text} size={17} />,
            titulo: yaLeido ? t('Ya leíste {pasaje}.', { pasaje: lectura.titulo }) : t('Primero, {pasaje}.', { pasaje: lectura.titulo }),
            detalle: yaLeido ? t('Si quieres, vuelve a leerlo aquí antes de empezar.') : t('Lo lees aquí mismo, sin salir del reto. Si ya lo leíste, empieza de una.'),
          },
        ]
      : []),
    {
      icono: <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>{reto.preguntas.length}</Text>,
      titulo: t('Preguntas de opción múltiple.'),
      detalle: especial
        ? t('Una de ellas es de «{juego}». Después de cada una ves la respuesta, el versículo y qué eligieron los demás.', {
            juego: t(NOMBRE_JUEGO[especial].kicker),
          })
        : t('Después de cada una ves la respuesta, el versículo y qué eligieron los demás.'),
    },
    {
      icono: <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>1</Text>,
      titulo: t('Una pregunta para ti.'),
      detalle: t('Escribes la tuya y luego lees las de los demás.'),
    },
    ...(reto.tarea
      ? [{ icono: <CheckIcon color={colors.text} size={17} />, titulo: t('La tarea de la semana.'), detalle: t('Lo que se pidió hacer, para sumarte con otros.') }]
      : []),
  ];
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
      <View style={[styles.banda, { backgroundColor: colors.warmSoft, paddingTop: top + 14 }]}>
        <View style={[styles.ancho, { gap: 14 }]}>
          <View style={styles.filaEntre}>
            <Pressable onPress={salir} accessibilityRole="button" accessibilityLabel={t('Volver')} style={[styles.redondo, { backgroundColor: colors.surface, borderColor: colors.surface }]}>
              <ChevronLeftIcon color={colors.text} size={20} />
            </Pressable>
            <Text style={{ color: colors.muted, fontSize: 13 }}>{reto.terminado ? 'Este reto terminó' : quedan(reto.hasta)}</Text>
          </View>
          <Pergamino colors={colors} />
          {reto.retador && !reto.yo.terminado ? (
            <View style={[styles.retador, { backgroundColor: colors.surface }]} testID="reto-retador">
              <PeopleIcon color={colors.warm} size={16} />
              <Text style={{ color: colors.text, fontSize: 14, fontWeight: '700' }}>{reto.retador} te retó a hacerlo</Text>
            </View>
          ) : null}
          <Text style={[styles.kicker, { color: colors.warm }]}>{kicker(reto)}</Text>
          <Text style={[styles.tituloGrande, { color: colors.text }]} accessibilityRole="header">
            {reto.tipo === 'dia' && reto.pasaje ? reto.pasaje : reto.titulo}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 16, lineHeight: 24 }}>{descripcion}</Text>
        </View>
      </View>
      <View style={[styles.ancho, { padding: 22, gap: 18, flex: 1 }]}>
        <View style={{ gap: 14 }}>
          {filas.map((f) => (
            <View key={f.titulo} style={styles.filaInfo}>
              <View style={[styles.circulo, { backgroundColor: colors.accentSoft }]}>{f.icono}</View>
              <Text style={{ flex: 1, fontSize: 15, lineHeight: 22, color: colors.text }}>
                <Text style={{ fontWeight: '700' }}>{f.titulo}</Text> <Text style={{ color: colors.muted }}>{f.detalle}</Text>
              </Text>
            </View>
          ))}
        </View>
        {(presencia || reciente) && (
          <View style={[styles.presencia, { borderColor: colors.border }]} testID="reto-presencia">
            <View style={[styles.punto, { backgroundColor: colors.warm }]} />
            <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20, flex: 1 }}>{[presencia && `${presencia}.`, reciente && `${reciente}.`].filter(Boolean).join(' ')}</Text>
          </View>
        )}
        <MetaIglesia reto={reto} colors={colors} />
        <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>{t('Tu resultado lo ves solo tú. Aquí nadie compite: hacemos el repaso juntos.')}</Text>
        <View style={{ marginTop: 'auto', gap: 10 }}>
          {reto.mio && (
            <Boton colors={colors} kind="outline" label={t('Ver cómo va')} icon={<PeopleIcon color={colors.text} size={18} />} onPress={() => navigate(() => router.push(`/reto/${reto.codigo}/como-va` as never), 'forward')} />
          )}
          {reto.terminado ? (
            <Text style={{ color: colors.muted, fontSize: 14, textAlign: 'center' }}>{t('Este reto ya cerró. Pronto habrá otro.')}</Text>
          ) : leerPrimero && lectura ? (
            <>
              <Boton colors={colors} label={t('Leer {pasaje}', { pasaje: lectura.titulo })} icon={<BooksIcon color={colors.background} size={18} />} onPress={onLeer} testID="reto-leer" />
              <Boton colors={colors} kind="outline" label={t('Ya lo leí, empezar')} onPress={onEmpezar} testID="reto-empezar" />
            </>
          ) : (
            <>
              <Boton colors={colors} label={t('Empezar el reto')} onPress={onEmpezar} testID="reto-empezar" />
              {lectura && (
                <Pressable onPress={onLeer} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'center', paddingVertical: 4 }} testID="reto-leer">
                  <Text style={{ color: colors.warm, fontSize: 14, fontWeight: '700' }}>{t('Leer {pasaje} otra vez', { pasaje: lectura.titulo })}</Text>
                </Pressable>
              )}
            </>
          )}
          <Text style={{ color: colors.muted, fontSize: 13, textAlign: 'center' }}>{t('No necesitas cuenta para hacerlo')}</Text>
        </View>
      </View>
    </ScrollView>
  );
}

function Pregunta({
  reto,
  i,
  colors,
  onCita,
  onRespondida,
  onSiguiente,
  ultimaLabel,
  por,
  lectura,
  libro,
}: {
  reto: RetoVista;
  i: number;
  por?: string;
  colors: Colors;
  lectura: Lectura | null;
  libro?: Book;
  onCita: (cita: string) => void;
  onRespondida: (r: ResultadoPregunta) => void;
  onSiguiente: () => void;
  ultimaLabel?: string;
}) {
  const q = reto.preguntas[i];
  const res = reto.yo.resultados[i];
  const [enviando, setEnviando] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pct = useMemo(() => porcentajes(res?.votos ?? null), [res]);
  const ultima = i + 1 >= reto.preguntas.length;
  // La ruleta del reto del día: se gira primero y la pregunta aparece cuando para (la casilla es la de todos ese día).
  const casilla = q.juego === 'ruleta' ? RULETA.findIndex((c) => c.categoria === q.categoria && c.nivel === q.nivel) : -1;
  const [giro, setGiro] = useState(0);
  const [parada, setParada] = useState(false);

  const elegir = async (n: number) => {
    if (res || enviando !== null) return;
    setEnviando(n);
    setError(null);
    try {
      onRespondida(await responderReto(reto.codigo, i, n, por));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(null);
    }
  };
  const cita = res?.cita ?? q.cita;
  const abrirCita = () => cita && onCita(cita);
  // Mirar el texto sin salir de la pregunta; si pregunta por el hebreo o el griego, con el interlineal puesto.
  const delOriginal = hablaDelOriginal(q.texto) && !!libro?.interlinear;
  const marcar = versoDe(q.texto);
  const verTexto = () =>
    lectura &&
    leerEnLector(reto.codigo, lectura, delOriginal, marcar !== null && (lectura.from === null || (marcar >= lectura.from && marcar <= (lectura.to ?? lectura.from))) ? marcar : null);

  if (casilla >= 0 && !res && !parada)
    return (
      <Appear style={{ gap: 14 }}>
        <Text style={[styles.kicker, { color: colors.warm }]}>{`Pregunta ${i + 1} · ${t(NOMBRE_JUEGO.ruleta.kicker)}`}</Text>
        <Text style={[styles.pregunta, { color: colors.text }]} accessibilityRole="header">
          {t('Gira la ruleta')}
        </Text>
        <Text style={{ color: colors.muted, fontSize: 15, lineHeight: 22 }}>
          {t('Ella elige qué clase de pregunta te toca: lo que dice el texto, qué significa, el tema o para la vida. Los puntos dicen qué tan difícil es.')}
        </Text>
        <Rueda casilla={giro ? casilla : null} giro={giro} sinPuntos onParada={() => setParada(true)} />
        <Leyenda />
        <DSBoton
          colors={colors}
          label={giro ? t('Girando…') : t('Girar la ruleta')}
          ocupado={giro > 0}
          onPress={() => setGiro(1)}
          testID="reto-girar"
        />
      </Appear>
    );

  return (
    <Appear style={{ gap: 14 }}>
      {casilla >= 0 && <CasillaPill casilla={casilla} sinPuntos />}
      {!res && (
        <Text style={[styles.kicker, { color: colors.warm }]}>
          {q.juego ? `Pregunta ${i + 1} · ${t(NOMBRE_JUEGO[q.juego].kicker)}` : `Pregunta ${i + 1}`}
        </Text>
      )}
      {!res && q.juego && <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: -6 }}>{t(NOMBRE_JUEGO[q.juego].ayuda)}</Text>}
      <Text style={[res ? styles.preguntaChica : styles.pregunta, { color: colors.text }]} accessibilityRole="header">
        {q.texto}
      </Text>
      {!res && lectura && (
        <DSBoton
          colors={colors}
          variante="contorno"
          tamano="chico"
          label={delOriginal && libro ? t('Ver {pasaje} en {original}', { pasaje: lectura.titulo, original: nombreOriginal(libro) }) : t('Volver a leer {pasaje}', { pasaje: lectura.titulo })}
          iconoNodo={delOriginal && libro ? <InterlinearIcon color={colors.text} size={18} letter={original(libro).icon} /> : <BooksIcon color={colors.text} size={16} />}
          onPress={verTexto}
          style={{ alignSelf: 'flex-start' }}
          testID="reto-ver-texto"
        />
      )}
      <View style={{ gap: res ? 8 : 10 }}>
        {q.opciones.map((o, n) => {
          const correcta = res && n === res.correcta;
          const mia = res && n === res.elegida;
          const p = pct?.[n];
          return (
            <Pressable
              key={n}
              onPress={() => elegir(n)}
              disabled={!!res || enviando !== null}
              accessibilityRole="button"
              accessibilityState={{ selected: !!mia, disabled: !!res }}
              accessibilityLabel={`${LETRAS[n]}. ${o}${correcta ? '. Correcta' : ''}${mia ? '. Tu respuesta' : ''}${p !== undefined ? `. ${p} %` : ''}`}
              testID={`reto-opcion-${n}`}
              style={({ pressed }) => [
                styles.opcion,
                res && styles.opcionRespondida,
                {
                  backgroundColor: colors.surface,
                  borderColor: correcta ? colors.warm : mia ? colors.text : colors.border,
                },
                pressed && !res && { opacity: 0.7 },
              ]}
            >
              {p !== undefined && (
                <View pointerEvents="none" style={[StyleSheet.absoluteFill, { width: `${p}%`, backgroundColor: correcta ? colors.warmSoft : colors.accentSoft }]} />
              )}
              {correcta ? (
                <View style={[styles.letra, { backgroundColor: colors.warm, borderColor: colors.warm }]}>
                  <CheckIcon color={colors.background} size={16} strokeWidth={3} />
                </View>
              ) : (
                <View style={[styles.letra, { borderColor: mia ? colors.text : colors.border }]}>
                  {enviando === n ? <ActivityIndicator size="small" color={colors.muted} /> : <Text style={{ color: res && !mia ? colors.muted : colors.text, fontWeight: '700', fontSize: 14 }}>{LETRAS[n]}</Text>}
                </View>
              )}
              <Text style={{ flex: 1, color: res && !correcta && !mia ? colors.muted : colors.text, fontSize: res ? 14 : 16, lineHeight: res ? 20 : 22 }}>
                {mia && <Text style={{ color: correcta ? colors.warm : colors.text, fontWeight: '700', fontSize: 12 }}>{t('Tu respuesta ·')} </Text>}
                {o}
              </Text>
              {p !== undefined && <Text style={{ color: correcta ? colors.warm : colors.muted, fontWeight: '700', fontSize: 14 }}>{p} %</Text>}
            </Pressable>
          );
        })}
      </View>
      {error && <Text style={{ color: colors.warm, fontSize: 14 }}>{error}</Text>}

      {res ? (
        <Appear style={{ gap: 14 }}>
          <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>
            {fraseVotos(res.votos, res.elegida) ?? t('Eres de los primeros en responder. Pronto verás qué eligieron los demás.')}
          </Text>
          <View style={[styles.explica, { backgroundColor: colors.warmSoft }]} testID="reto-mensaje">
            <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700', lineHeight: 24 }}>{res.mensaje}</Text>
            {res.solucion && <Text style={{ color: colors.text, fontSize: 15, lineHeight: 22 }}>{res.solucion}</Text>}
            {cita && (
              <Pressable onPress={abrirCita} accessibilityRole="link" hitSlop={8}>
                <Text style={{ color: colors.warm, fontWeight: '700', fontSize: 14 }}>{cita} · Leer el pasaje</Text>
              </Pressable>
            )}
          </View>
          <Boton colors={colors} label={ultima ? (ultimaLabel ?? 'Última: una pregunta para ti') : 'Siguiente pregunta'} onPress={onSiguiente} testID="reto-siguiente" />
        </Appear>
      ) : (
        <View style={styles.pista}>
          <PeopleIcon color={colors.muted} size={18} />
          <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20, flex: 1 }}>{t('Responde y verás qué eligieron los demás y el versículo que lo explica.')}</Text>
        </View>
      )}
    </Appear>
  );
}

function Abierta({ reto, colors, onEnviada }: { reto: RetoVista; colors: Colors; onEnviada: (r: RetoVista) => void }) {
  const { usuario } = useAccount();
  const [texto, setTexto] = useState('');
  const [anonima, setAnonima] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enviar = async () => {
    if (!texto.trim() || enviando) return;
    setEnviando(true);
    setError(null);
    try {
      onEnviada(await abiertaReto(reto.codigo, texto.trim(), anonima));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  };
  return (
    <Appear style={{ gap: 14 }}>
      <Text style={[styles.kicker, { color: colors.warm }]}>{t('Para la vida · la tuya cuenta')}</Text>
      <Text style={[styles.pregunta, { color: colors.text }]} accessibilityRole="header">
        {reto.abierta}
      </Text>
      <TextInput
        value={texto}
        onChangeText={setTexto}
        multiline
        maxLength={MAX_ABIERTA}
        placeholder={t('Escribe con tus palabras')}
        placeholderTextColor={colors.muted}
        accessibilityLabel={t('Tu respuesta')}
        testID="reto-abierta"
        style={[styles.caja, { color: colors.text, backgroundColor: colors.surface, borderColor: texto ? colors.warm : colors.border }]}
      />
      {usuario ? (
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }} accessibilityRole="radiogroup">
          {[
            { v: false, l: t('Con mi nombre') },
            { v: true, l: t('Sin mi nombre') },
          ].map((o) => (
            <Pressable
              key={o.l}
              onPress={() => setAnonima(o.v)}
              accessibilityRole="radio"
              accessibilityState={{ selected: anonima === o.v }}
              style={[styles.chip, { backgroundColor: anonima === o.v ? colors.accent : colors.accentSoft }]}
            >
              <Text style={{ color: anonima === o.v ? colors.background : colors.text, fontWeight: '600', fontSize: 14 }}>{o.l}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <Text style={{ color: colors.muted, fontSize: 13 }}>{t('Sin cuenta, tu respuesta sale como «Alguien».')}</Text>
      )}
      <View style={[styles.candado, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <LockIcon color={colors.warm} size={18} />
        <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20, flex: 1 }}>{t('Las respuestas de los demás se abren cuando envíes la tuya.')}</Text>
      </View>
      {error && <Text style={{ color: colors.warm, fontSize: 14 }}>{error}</Text>}
      <Boton colors={colors} label={t('Enviar y ver las de los demás')} onPress={enviar} busy={enviando} disabled={!texto.trim()} testID="reto-enviar" />
    </Appear>
  );
}

function Final({ reto, colors, onCambio }: { reto: RetoVista; colors: Colors; onCambio: (r: RetoVista) => void }) {
  const { usuario } = useAccount();
  const [todas, setTodas] = useState(false);
  const [sumando, setSumando] = useState(false);
  const [amigos, setAmigos] = useState(false);
  const aciertos = reto.yo.resultados.filter((r) => r && r.elegida === r.correcta).length;
  const muro = reto.muro ?? [];
  const otras = muro.filter((m) => !m.mia);
  const mia = muro.find((m) => m.mia);
  const visibles = todas ? otras : otras.slice(0, 3);

  const sumarse = async (momento?: Momento) => {
    setSumando(true);
    try {
      const r = await sumarseReto(reto.codigo, momento ? true : !reto.yo.sumado, momento);
      onCambio({ ...reto, sumados: r.sumados, yo: { ...reto.yo, sumado: r.sumado, momento: r.momento ?? null } });
    } catch {
      /* sin red: se queda como estaba */
    } finally {
      setSumando(false);
    }
  };
  const invitar = () => (usuario ? setAmigos(true) : compartirReto(reto));

  return (
    <Appear style={{ gap: 16 }}>
      <View style={{ alignItems: 'center', gap: 10, paddingTop: 8 }}>
        <Svg width={84} height={84} viewBox="0 0 84 84" accessibilityLabel={t('Sello del reto terminado')}>
          <Circle cx={42} cy={42} r={38} fill={colors.warmSoft} stroke={colors.warm} strokeWidth={2} strokeDasharray="4 5" />
          <Path d="M42 18c2 8 12 12 12 24a12 12 0 0 1-24 0c0-6 4-10 6-14 2 4 4 6 6 6 0-6-2-10 0-16z" fill={colors.warm} />
        </Svg>
        <Text style={[styles.tituloGrande, { color: colors.text, fontSize: 30, textAlign: 'center' }]} accessibilityRole="header">
          {t('Terminaste el reto')}
        </Text>
        <Text style={{ color: colors.text, fontSize: 16, lineHeight: 23, textAlign: 'center' }} testID="reto-final">
          Acertaste {aciertos} de {reto.preguntas.length}. {mensajeFinal(aciertos, reto.preguntas.length)}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <LockIcon color={colors.muted} size={13} />
          <Text style={{ color: colors.muted, fontSize: 12 }}>{t('Solo tú ves tu resultado')}</Text>
        </View>
      </View>

      {reto.tarea && (
        <View style={[styles.tarea, { backgroundColor: colors.accent }]} testID="reto-tarea">
          <Text style={{ color: colors.background, opacity: 0.75, fontSize: 13, fontWeight: '700' }}>
            {t('La tarea de la semana')}{reto.tipo === 'mensaje' ? ` · ${reto.de}` : ''}
          </Text>
          <Text style={{ color: colors.background, fontFamily: serif, fontSize: 20, lineHeight: 27, fontWeight: '600' }}>{reto.tarea}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <Pressable
              onPress={() => sumarse()}
              disabled={sumando}
              accessibilityRole="button"
              accessibilityState={{ selected: reto.yo.sumado }}
              testID="reto-sumarme"
              style={({ pressed }) => [styles.sumarme, { backgroundColor: reto.yo.sumado ? 'transparent' : colors.warm, borderColor: colors.warm }, pressed && { opacity: 0.8 }]}
            >
              {reto.yo.sumado && <CheckIcon color={colors.warm} size={16} strokeWidth={2.6} />}
              <Text style={{ color: reto.yo.sumado ? colors.warm : colors.background, fontWeight: '700', fontSize: 15 }}>{reto.yo.sumado ? 'Te sumaste' : 'Me sumo'}</Text>
            </Pressable>
            {reto.sumados !== null && <Text style={{ color: colors.background, opacity: 0.85, fontSize: 14 }}>{reto.sumados} personas ya se sumaron</Text>}
          </View>
          {reto.yo.sumado && (
            <View style={{ gap: 10 }} testID="reto-momento">
              <Text style={{ color: colors.background, fontSize: 14, fontWeight: '700' }}>{t('¿Cuándo la vas a hacer?')}</Text>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }} accessibilityRole="radiogroup">
                {MOMENTOS.map((m) => {
                  const sel = reto.yo.momento === m.id;
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => sumarse(m.id)}
                      disabled={sumando}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: sel }}
                      style={[styles.chipMomento, { backgroundColor: sel ? colors.warm : 'transparent', borderColor: sel ? colors.warm : colors.background }]}
                    >
                      <Text style={{ color: colors.background, fontWeight: '700', fontSize: 14, opacity: sel ? 1 : 0.85 }}>{m.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={{ color: colors.background, opacity: 0.7, fontSize: 13, lineHeight: 18 }}>
                {!usuario
                  ? t('Con una cuenta y los avisos encendidos, te la recordamos a esa hora.')
                  : reto.yo.momento
                    ? `Te la recordamos ${MOMENTOS.find((m) => m.id === reto.yo.momento)?.frase} a mitad de semana. Decir cuándo ayuda a cumplirla.`
                    : t('Decir cuándo ayuda a cumplirla. Te la recordamos a esa hora.')}
              </Text>
            </View>
          )}
        </View>
      )}

      <MetaIglesia reto={reto} colors={colors} />

      <View style={[styles.muro, { backgroundColor: colors.surface, borderColor: colors.border }]} testID="reto-muro">
        <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>
          {deLaComunidad(reto) ? 'Lo que respondió la comunidad' : reto.tipo === 'grupo' ? 'Lo que respondió tu grupo' : 'Lo que respondió tu iglesia'}
        </Text>
        {mia && (
          <View style={[styles.respuesta, { borderColor: colors.border }]}>
            <Text style={{ color: colors.warm, fontSize: 13, fontWeight: '700' }}>{t('Tú')}</Text>
            <Text style={{ color: colors.text, fontSize: 15, lineHeight: 21 }}>{mia.texto}</Text>
          </View>
        )}
        {visibles.length === 0 ? (
          <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>{t('Eres de los primeros. Vuelve en unos días para leer lo que respondieron los demás.')}</Text>
        ) : (
          visibles.map((m) => (
            <View key={m.id} style={[styles.respuesta, { borderColor: colors.border }]}>
              <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{m.nombre ?? 'Alguien'}</Text>
              <Text style={{ color: colors.text, fontSize: 15, lineHeight: 21 }}>{m.texto}</Text>
            </View>
          ))
        )}
        {otras.length > 3 && !todas && (
          <Pressable onPress={() => setTodas(true)} accessibilityRole="button" hitSlop={8} style={styles.ver}>
            <Text style={{ color: colors.warm, fontWeight: '700', fontSize: 14 }}>Ver las {otras.length} respuestas</Text>
            <ChevronRightIcon color={colors.warm} size={16} />
          </Pressable>
        )}
      </View>

      {!reto.terminado && (
        <View style={[styles.amigo, { backgroundColor: colors.warmSoft }]} testID="reto-retar">
          <Text style={{ color: colors.text, fontFamily: serif, fontSize: 21, fontWeight: '700' }}>
            {reto.tipo === 'semana' ? 'Reta a alguien esta semana' : 'Reta a alguien'}
          </Text>
          <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20 }}>
            {t('Mándale el reto por WhatsApp o a un amigo de Zarza. Con alguien al lado es más fácil seguir: la Palabra se conversa mejor de a dos.')}
          </Text>
          {reto.porMi && reto.porMi.total > 0 ? (
            <View style={[styles.porMi, { backgroundColor: colors.surface }]} testID="reto-por-mi">
              <Text style={{ color: colors.warm, fontFamily: serif, fontSize: 26, fontWeight: '700' }}>{reto.porMi.total}</Text>
              <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20, flex: 1 }}>
                {reto.porMi.total === 1 ? 'persona lo hizo' : 'personas lo hicieron'} porque se lo pasaste
                {reto.porMi.amigos.length ? `: ${unirNombres(reto.porMi.amigos)}` : ''}. Solo tú ves esto.
              </Text>
            </View>
          ) : null}
          <Boton colors={colors} label={t('Enviar el reto')} icon={<ShareIcon color={colors.background} size={18} />} onPress={() => compartirReto(reto)} testID="reto-compartir" />
          {usuario ? (
            <Boton colors={colors} kind="outline" label={t('Elegir a un amigo de Zarza')} icon={<PeopleIcon color={colors.text} size={18} />} onPress={invitar} testID="reto-amigo" />
          ) : null}
        </View>
      )}
      <Boton colors={colors} kind="outline" label={t('Listo')} onPress={salir} />
      {amigos && <ElegirAmigo reto={reto} colors={colors} onCerrar={() => setAmigos(false)} />}
    </Appear>
  );
}

const unirNombres = (n: string[]) => (n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}` : (n[0] ?? ''));

const compartirReto = async (reto: RetoVista) => {
  const url = enlaceReto(reto.codigo, reto.miCodigo);
  const message = mensajeReto({ ...reto, preguntas: reto.preguntas.length + 1 }, url);
  try {
    await Share.share(Platform.OS === 'ios' ? { message, url } : { message });
  } catch {
    /* cancelado */
  }
};

/**
 * Qué leer antes de las preguntas. Del pasaje del reto («Juan 3» o «Hechos 17:10-12») si se entiende; si no, del libro y
 * capítulo guardados. Sin capítulo (un reto de un tema) no hay lectura.
 */
function lecturaDe(reto: RetoVista | null, books: Book[]): Lectura | null {
  if (!reto) return null;
  // El día de La Biblia en un año son varios capítulos («Génesis 12–15»): se lee desde el primero.
  if (reto.tipo === 'dia' && reto.libro && reto.capitulo)
    return { book: reto.libro, chapter: reto.capitulo, from: null, to: null, titulo: reto.pasaje ?? `${reto.libro} ${reto.capitulo}` };
  const c = reto.pasaje && books.length ? leerCita(reto.pasaje, books) : null;
  if (c) {
    const desde = /:\d/.test(reto.pasaje ?? '') ? (c.from ?? null) : null;
    return { book: c.book, chapter: c.chapter, from: desde, to: desde === null ? null : (c.to ?? desde), titulo: reto.pasaje! };
  }
  if (!reto.libro || !reto.capitulo) return null;
  const libro = books.find((b) => b.id === reto.libro);
  return { book: reto.libro, chapter: reto.capitulo, from: null, to: null, titulo: libro ? `${libro.name} ${reto.capitulo}` : (reto.pasaje ?? t('El capítulo')) };
}

/**
 * Los versículos con su número pequeño, en la versión que la persona lee (o la RV1909 si no carga). Con «interlineal»,
 * cada versículo lleva debajo el hebreo o el griego palabra por palabra, como en el lector, y tocar una palabra abre su
 * ficha (significado, forma, dónde más aparece).
 */
function TextoLectura({
  lectura,
  libro,
  colors,
  tamano,
  interlineal,
  marcar,
  onMarcado,
}: {
  lectura: Pick<Lectura, 'book' | 'chapter' | 'from' | 'to'>;
  libro?: Book;
  colors: Colors;
  tamano: number;
  interlineal?: boolean;
  marcar?: number | null;
  /** Dónde quedó el versículo marcado, para bajar hasta él. */
  onMarcado?: (y: number) => void;
}) {
  const capitulo = useCapitulo(lectura.book, lectura.chapter);
  const conPalabras = !!interlineal && !!libro?.interlinear;
  const [palabras, setPalabras] = useState<{ clave: string; p: Record<string, Word[]> } | null>(null);
  const [palabra, setPalabra] = useState<{ verse: number; index: number } | null>(null);
  // Dónde empiezan los versículos dentro del texto: el versículo marcado se mide desde ahí.
  // Las dos medidas llegan en cualquier orden: se baja cuando están las dos.
  const medidas = useRef<{ arriba?: number; verso?: number }>({});
  const medir = (m: { arriba?: number; verso?: number }) => {
    Object.assign(medidas.current, m);
    const { arriba, verso } = medidas.current;
    if (arriba !== undefined && verso !== undefined) onMarcado?.(arriba + verso);
  };
  const clave = `${lectura.book}.${lectura.chapter}`;
  useEffect(() => {
    if (!conPalabras || palabras?.clave === clave) return;
    let vivo = true;
    getInterlinear(lectura.book, lectura.chapter)
      .then((p) => vivo && setPalabras({ clave, p }))
      .catch(() => vivo && setPalabras({ clave, p: {} }));
    return () => {
      vivo = false;
    };
  }, [conPalabras, clave]); // eslint-disable-line react-hooks/exhaustive-deps
  const deEste = palabras?.clave === clave ? palabras.p : null;
  if (!capitulo || (conPalabras && !deEste)) return <ActivityIndicator color={colors.accent} style={{ marginVertical: 24 }} />;
  const { from, to } = lectura;
  const versos = from === null ? capitulo.verses : capitulo.verses.filter(([v]) => v >= from && v <= (to ?? from));
  const elegida = palabra && deEste?.[String(palabra.verse)]?.[palabra.index];
  if (conPalabras && libro && deEste)
    return (
      <View style={{ gap: 6 }} testID="reto-interlineal">
        <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '600' }}>
          {capitulo.sigla} · {t('Interlineal en {original}', { original: nombreOriginal(libro) })}
        </Text>
        <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>{t('Toca una palabra para ver qué significa.')}</Text>
        <View onLayout={(e) => medir({ arriba: e.nativeEvent.layout.y })}>
          {versos.map(([v, texto]) => (
            <View key={v} onLayout={v === marcar && onMarcado ? (e) => medir({ verso: e.nativeEvent.layout.y }) : undefined}>
              <StudyVerse
                n={v}
                text={texto}
                words={deEste[String(v)]}
                rtl={original(libro).rtl}
                refCount={0}
                selected={v === marcar}
                fontSize={tamano}
                fontFamily={serif}
                colors={colors}
                onSelect={() => {}}
                onWord={(index) => setPalabra({ verse: v, index })}
                onRefs={() => {}}
              />
            </View>
          ))}
        </View>
        <Text style={{ color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 6 }}>{original(libro).credit}</Text>
        <AvisoDerechos version={capitulo.sigla} colors={colors} forma="corto" align="left" />
        {elegida && palabra && (
          <WordCard
            word={elegida}
            reference={`${libro.name} ${lectura.chapter}:${palabra.verse}`}
            study={{ book: libro, chapter: lectura.chapter, verse: palabra.verse, index: palabra.index }}
            onClose={() => setPalabra(null)}
          />
        )}
      </View>
    );
  return (
    <View style={{ gap: 14 }}>
      <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '600' }}>{capitulo.sigla}</Text>
      <Text style={{ color: colors.text, fontFamily: serif, fontSize: tamano, lineHeight: Math.round(tamano * 1.62) }} testID="reto-lectura-texto">
        {versos.map(([v, texto]) => (
          <Text key={v} style={v === marcar ? { backgroundColor: colors.highlight } : undefined}>
            <Text style={{ color: colors.muted, fontSize: Math.round(tamano * 0.62), fontFamily: undefined }}>{v} </Text>
            {texto}{' '}
          </Text>
        ))}
      </Text>
      <AvisoDerechos version={capitulo.sigla} colors={colors} forma="corto" align="left" />
    </View>
  );
}

/** El interruptor del interlineal, solo si el libro lo tiene. */
function InterruptorInterlineal({ libro, value, onChange, pide }: { libro?: Book; value: boolean; onChange: (v: boolean) => void; pide?: boolean }) {
  if (!libro?.interlinear) return null;
  const nombre = nombreOriginal(libro);
  return (
    <FilaInterruptor
      titulo={t('Interlineal en {original}', { original: nombre })}
      detalle={
        pide
          ? t('Hay preguntas sobre palabras en {original}: aquí ves cada una bajo el texto.', { original: nombre })
          : t('Cada palabra en {original} bajo el texto. Tócala para ver qué significa.', { original: nombre })
      }
      value={value}
      onValueChange={onChange}
    />
  );
}

/**
 * Leer en el lector de siempre (interlineal, comentarios, estudio, audio), con la franja del reto para volver a las
 * preguntas (src/components/reto/RetoEnLector.tsx). Con «interlineal», el lector lo abre puesto; con «verso», va a él.
 */
function leerEnLector(codigo: string, lectura: Lectura, interlineal: boolean, verso: number | null = null) {
  const v = verso ?? lectura.from;
  const ruta = v ? verseHref(lectura.book, lectura.chapter, v) : chapterHref(lectura.book, lectura.chapter);
  const q = `?reto=${encodeURIComponent(codigo)}${interlineal ? '&interlineal=1' : ''}`;
  navigate(() => router.push(`${ruta}${q}` as never), 'forward');
}

/**
 * Un pasaje encima del reto: una cita, o la lectura del reto para mirarla mientras se responde (con el interlineal si la
 * pregunta es sobre el hebreo o el griego). Se lee y se vuelve a la pregunta sin perder el lugar.
 */
function PasajeHoja({ pasaje, libro, colors, onCerrar }: { pasaje: Pasaje | null; libro?: Book; colors: Colors; onCerrar: () => void }) {
  return (
    <Modal visible={!!pasaje} transparent animationType="fade" onRequestClose={onCerrar}>
      {pasaje && <HojaPasaje key={`${pasaje.titulo}.${pasaje.marcar ?? ''}`} pasaje={pasaje} libro={libro} colors={colors} onCerrar={onCerrar} />}
    </Modal>
  );
}

function HojaPasaje({ pasaje, libro, colors, onCerrar }: { pasaje: Pasaje; libro?: Book; colors: Colors; onCerrar: () => void }) {
  const { height } = useWindowDimensions();
  const [interlineal, setInterlineal] = useState(!!pasaje.interlineal);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const abrirEnBiblia = () => {
    onCerrar();
    navigate(() => router.push(verseHref(pasaje.book, pasaje.chapter, pasaje.from ?? 1) as never), 'forward');
  };
  return (
    <Pressable style={styles.fondo} onPress={onCerrar} accessibilityLabel={t('Cerrar')}>
      <Pressable
        style={[styles.hoja, { backgroundColor: colors.background, maxHeight: height * 0.86 }, interlineal && { maxWidth: ANCHO }]}
        onPress={() => {}}
        testID="reto-pasaje"
      >
        <View style={styles.filaEntre}>
          <Text style={[styles.preguntaChica, { color: colors.text, flex: 1 }]} accessibilityRole="header">
            {pasaje.titulo}
          </Text>
          <BotonIcono colors={colors} icono={CloseIcon} onPress={onCerrar} accessibilityLabel={t('Cerrar')} />
        </View>
        <InterruptorInterlineal libro={libro} value={interlineal} onChange={setInterlineal} />
        <ScrollView ref={scroll} style={{ flexShrink: 1 }}>
          <TextoLectura
            lectura={pasaje}
            libro={libro}
            colors={colors}
            tamano={18}
            interlineal={interlineal}
            marcar={pasaje.marcar}
            onMarcado={(y) => scroll.current?.scrollTo({ y: Math.max(0, y - 12), animated: false })}
          />
        </ScrollView>
        <Boton colors={colors} label={t('Seguir con el reto')} onPress={onCerrar} />
        {pasaje.cita && <DSBoton colors={colors} variante="quieto" tamano="chico" rol="link" label={t('Abrir el capítulo en la Biblia')} onPress={abrirEnBiblia} style={{ alignSelf: 'center' }} />}
      </Pressable>
    </Pressable>
  );
}

/** El versículo para completar de memoria: el de la primera cita de las preguntas, en RV1909. */
function useVerso(reto: RetoVista | null, books: Book[]) {
  const [verso, setVerso] = useState<Verso | null>(null);
  const cita = reto?.preguntas.map((q) => q.cita).find(Boolean) ?? null;
  useEffect(() => {
    if (!cita || !books.length) return;
    const c = leerCita(cita, books);
    if (!c) return;
    let vivo = true;
    getChapter(c.book, c.chapter)
      .then((vs) => {
        const v = vs.find(([n]) => n === (c.from ?? 1));
        const h = v ? huecoDelVersiculo(v[1]) : null;
        if (vivo && h) setVerso({ cita: c.from && c.from !== c.to ? cita.replace(/[-–]\d+$/, '') : cita, ...h });
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [cita, books]);
  return verso;
}

/** Completar el versículo de memoria: recordar sin opciones fija más que elegir entre cuatro. */
function Completar({ verso, colors, siguiente, onListo }: { verso: Verso; colors: Colors; siguiente: string; onListo: () => void }) {
  const [escrito, setEscrito] = useState('');
  const [visto, setVisto] = useState<null | boolean>(null);
  const revisar = (rendirse = false) => setVisto(rendirse ? false : aciertaPalabra(escrito, verso.palabra));
  return (
    <Appear style={{ gap: 14 }}>
      <Text style={[styles.kicker, { color: colors.warm }]}>{t('De memoria')}</Text>
      <Text style={[styles.preguntaChica, { color: colors.text }]} accessibilityRole="header">
        {t('Completa el versículo')}
      </Text>
      <View style={[styles.versiculo, { backgroundColor: colors.surface, borderColor: colors.border }]} testID="reto-versiculo">
        <Text style={{ color: colors.text, fontFamily: serif, fontSize: 19, lineHeight: 29 }}>
          «{verso.antes}
          <Text style={{ color: visto === null ? colors.muted : colors.warm, fontWeight: '700', textDecorationLine: visto === null ? undefined : 'underline' }}>
            {visto === null ? '______' : verso.palabra}
          </Text>
          {verso.despues}»
        </Text>
        <Text style={{ color: colors.muted, fontSize: 13 }}>{verso.cita} · RV1909</Text>
      </View>
      {visto === null ? (
        <>
          <TextInput
            value={escrito}
            onChangeText={setEscrito}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={t('La palabra que falta')}
            placeholderTextColor={colors.muted}
            accessibilityLabel={t('La palabra que falta')}
            onSubmitEditing={() => escrito.trim() && revisar()}
            returnKeyType="done"
            testID="reto-palabra"
            style={[styles.palabra, { color: colors.text, backgroundColor: colors.surface, borderColor: escrito ? colors.warm : colors.border }]}
          />
          <Boton colors={colors} label={t('Revisar')} onPress={() => revisar()} disabled={!escrito.trim()} testID="reto-revisar" />
          <Pressable onPress={() => revisar(true)} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'center' }}>
            <Text style={{ color: colors.muted, fontSize: 14, fontWeight: '600' }}>{t('No me acuerdo')}</Text>
          </Pressable>
        </>
      ) : (
        <Appear style={{ gap: 14 }}>
          <View style={[styles.explica, { backgroundColor: colors.warmSoft }]} testID="reto-palabra-resultado">
            <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700', lineHeight: 24 }}>
              {visto ? t('¡Eso es! La tenías guardada.') : `Era «${verso.palabra}».`}
            </Text>
            <Text style={{ color: colors.text, fontSize: 15, lineHeight: 22 }}>
              {visto ? t('Recordar sin ayuda es lo que más la fija en la memoria.') : t('Intentar recordarla ya la fija: la próxima vez saldrá sola.')}
            </Text>
          </View>
          <Boton colors={colors} label={siguiente} onPress={onListo} testID="reto-seguir" />
        </Appear>
      )}
    </Appear>
  );
}

/**
 * El repaso de mitad de semana (desde el aviso): dos preguntas otra vez, primero las que se fallaron, y el versículo de
 * memoria. No cambia el resultado ni cuenta para nadie: es solo para recordar.
 */
function Repaso({ reto, verso, colors, onCita, onVer }: { reto: RetoVista; verso: Verso | null; colors: Colors; onCita: (cita: string) => void; onVer: () => void }) {
  const indices = useMemo(() => preguntasDeRepaso(reto.yo.resultados), [reto]);
  const [paso, setPaso] = useState(0);
  const [elegida, setElegida] = useState<number | null>(null);
  const enVerso = paso === indices.length && verso;
  const listo = paso >= indices.length + (verso ? 1 : 0);
  const n = indices[paso];
  const q = n !== undefined ? reto.preguntas[n] : null;
  const res = n !== undefined ? reto.yo.resultados[n] : null;
  const siguiente = () => {
    setElegida(null);
    setPaso(paso + 1);
  };
  const abrirCita = onCita;

  return (
    <View style={{ gap: 16 }}>
      <View style={styles.avance}>
        <Pressable onPress={salir} accessibilityRole="button" accessibilityLabel={t('Salir del repaso')} style={[styles.redondo, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <CloseIcon color={colors.text} size={18} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.kicker, { color: colors.warm }]}>{t('Repaso de mitad de semana')}</Text>
          <Text style={{ color: colors.muted, fontSize: 13 }} numberOfLines={1}>
            {reto.titulo}
          </Text>
        </View>
      </View>
      {listo ? (
        <Appear style={{ gap: 14, alignItems: 'center', paddingTop: 10 }}>
          <Svg width={72} height={72} viewBox="0 0 84 84" accessibilityLabel={t('Repaso hecho')}>
            <Circle cx={42} cy={42} r={38} fill={colors.warmSoft} stroke={colors.warm} strokeWidth={2} />
            <Path d="m28 43 9 9 19-20" stroke={colors.warm} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </Svg>
          <Text style={[styles.titulo, { color: colors.text, textAlign: 'center' }]}>{t('Repaso hecho')}</Text>
          <Text style={{ color: colors.text, fontSize: 16, lineHeight: 23, textAlign: 'center' }}>
            {t('Volver a recordar días después es lo que hace que la Palabra se quede contigo.')}
          </Text>
          <Boton colors={colors} label={t('Ver lo que respondieron')} onPress={onVer} style={{ alignSelf: 'stretch' }} testID="reto-repaso-ver" />
          <Boton colors={colors} kind="outline" label={t('Listo')} onPress={salir} style={{ alignSelf: 'stretch' }} />
        </Appear>
      ) : enVerso ? (
        <Completar key="verso" verso={verso} colors={colors} siguiente="Terminar el repaso" onListo={siguiente} />
      ) : q && res ? (
        <Appear key={n} style={{ gap: 12 }}>
          <Text style={[styles.kicker, { color: colors.warm }]}>¿Te acuerdas? · {paso + 1} de {indices.length + (verso ? 1 : 0)}</Text>
          <Text style={[styles.pregunta, { color: colors.text }]} accessibilityRole="header">
            {q.texto}
          </Text>
          {q.opciones.map((o, k) => {
            const correcta = elegida !== null && k === res.correcta;
            const mia = elegida === k;
            return (
              <Pressable
                key={k}
                onPress={() => elegida === null && setElegida(k)}
                disabled={elegida !== null}
                accessibilityRole="button"
                testID={`reto-repaso-opcion-${k}`}
                style={[styles.opcion, { backgroundColor: correcta ? colors.warmSoft : colors.surface, borderColor: correcta ? colors.warm : mia ? colors.text : colors.border }]}
              >
                <View style={[styles.letra, correcta ? { backgroundColor: colors.warm, borderColor: colors.warm } : { borderColor: colors.border }]}>
                  {correcta ? <CheckIcon color={colors.background} size={16} strokeWidth={3} /> : <Text style={{ color: colors.text, fontWeight: '700' }}>{LETRAS[k]}</Text>}
                </View>
                <Text style={{ flex: 1, color: colors.text, fontSize: 16, lineHeight: 22 }}>{o}</Text>
              </Pressable>
            );
          })}
          {elegida !== null && (
            <Appear style={{ gap: 12 }}>
              <View style={[styles.explica, { backgroundColor: colors.warmSoft }]}>
                <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700', lineHeight: 24 }}>
                  {elegida === res.correcta
                    ? res.elegida === res.correcta
                      ? t('La recordaste. Ya es tuya.')
                      : t('Esta vez sí. Así se aprende: volviendo.')
                    : t('Era la {correcta}. Ahora sí se queda.', { correcta: LETRAS[res.correcta] })}
                </Text>
                {res.solucion && <Text style={{ color: colors.text, fontSize: 15, lineHeight: 22 }}>{res.solucion}</Text>}
                {res.cita && (
                  <Pressable onPress={() => abrirCita(res.cita!)} accessibilityRole="link" hitSlop={8}>
                    <Text style={{ color: colors.warm, fontWeight: '700', fontSize: 14 }}>{res.cita} · Leer el pasaje</Text>
                  </Pressable>
                )}
              </View>
              <Boton colors={colors} label={paso + 1 < indices.length ? 'Siguiente' : verso ? 'Una de memoria' : 'Terminar el repaso'} onPress={siguiente} testID="reto-repaso-siguiente" />
            </Appear>
          )}
        </Appear>
      ) : null}
    </View>
  );
}

/** La meta de toda la iglesia (o la comunidad, o el grupo): cuántos lo terminaron rumbo al siguiente número redondo. */
function MetaIglesia({ reto, colors }: { reto: RetoVista; colors: Colors }) {
  const m = metaColectiva(reto.presencia.total);
  if (!m) return null;
  const quien = deLaComunidad(reto) ? 'La comunidad' : reto.tipo === 'grupo' ? 'El grupo' : 'La iglesia';
  return (
    <View style={[styles.meta, { backgroundColor: colors.surface, borderColor: colors.border }]} testID="reto-meta">
      <View style={styles.filaEntre}>
        <Text style={{ color: colors.text, fontSize: 14, fontWeight: '700' }}>
          {quien} va en {m.total} de {m.meta}
        </Text>
        <Text style={{ color: colors.muted, fontSize: 13 }}>{t('Meta de todos')}</Text>
      </View>
      <View style={[styles.metaBarra, { backgroundColor: colors.accentSoft }]}>
        <View style={[styles.metaRelleno, { width: `${Math.round((m.total / m.meta) * 100)}%`, backgroundColor: colors.warm }]} />
      </View>
      <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 18 }}>
        {m.meta - m.total === 1 ? 'Falta una persona.' : `Faltan ${m.meta - m.total}.`} Cada quien que lo hace suma para todos.
      </Text>
    </View>
  );
}

/** Elegir a quién invitar entre los amigos (les llega un aviso), o enviar el enlace a otra persona. */
function ElegirAmigo({ reto, colors, onCerrar }: { reto: RetoVista; colors: Colors; onCerrar: () => void }) {
  const [amigos, setAmigos] = useState<{ id: string; nombre: string; foto: string | null }[] | null>(null);
  const [estado, setEstado] = useState<Record<string, 'enviando' | 'invitado' | 'hecho'>>({});
  useEffect(() => {
    network()
      .then((r) => setAmigos(r.amigos))
      .catch(() => setAmigos([]));
  }, []);
  const invitar = async (id: string) => {
    setEstado((e) => ({ ...e, [id]: 'enviando' }));
    try {
      const r = await invitarAlReto(reto.codigo, id);
      setEstado((e) => ({ ...e, [id]: r.yaLoHizo ? 'hecho' : 'invitado' }));
    } catch {
      setEstado((e) => {
        const { [id]: _, ...resto } = e;
        return resto;
      });
    }
  };
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onCerrar}>
      <Pressable style={styles.fondo} onPress={onCerrar} accessibilityLabel={t('Cerrar')}>
        <Pressable style={[styles.hoja, { backgroundColor: colors.background }]} onPress={() => {}}>
          <Text style={[styles.titulo, { color: colors.text, fontSize: 22 }]}>{t('Hazlo con un amigo')}</Text>
          <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>{t('Le llega un aviso con el reto. Nadie ve el resultado del otro.')}</Text>
          {amigos === null ? (
            <ActivityIndicator color={colors.accent} style={{ marginVertical: 20 }} />
          ) : amigos.length === 0 ? (
            <Text style={{ color: colors.text, fontSize: 15, lineHeight: 21 }}>{t('Aún no tienes amigos en Zarza. Envíale el enlace a alguien.')}</Text>
          ) : (
            <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 4 }}>
              {amigos.map((a) => {
                const e = estado[a.id];
                return (
                  <View key={a.id} style={[styles.filaAmigo, { borderColor: colors.border }]}>
                    <Avatar name={a.nombre} foto={a.foto} size={36} />
                    <Text style={{ flex: 1, color: colors.text, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>
                      {a.nombre}
                    </Text>
                    {e === 'invitado' || e === 'hecho' ? (
                      <Text style={{ color: colors.muted, fontSize: 13 }}>{e === 'hecho' ? 'Ya lo hizo' : 'Invitado'}</Text>
                    ) : (
                      <DSBoton colors={colors} label={t('Invitar')} tamano="chico" ocupado={e === 'enviando'} accessibilityLabel={`Invitar a ${a.nombre}`} onPress={() => invitar(a.id)} />
                    )}
                  </View>
                );
              })}
            </ScrollView>
          )}
          <Boton colors={colors} kind="suave" label={t('Enviar el enlace a otra persona')} icon={<ShareIcon color={colors.text} size={18} />} onPress={() => compartirReto(reto)} />
          <Boton colors={colors} kind="outline" label={t('Cerrar')} onPress={onCerrar} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** El botón del reto: el del design system con los nombres de variante de antes. */
function Boton({
  colors,
  label,
  onPress,
  kind = 'primary',
  icon,
  busy,
  disabled,
  style,
  testID,
}: {
  colors: Colors;
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'outline' | 'suave';
  icon?: ReactNode;
  busy?: boolean;
  disabled?: boolean;
  style?: object;
  testID?: string;
}) {
  return (
    <DSBoton
      colors={colors}
      label={label}
      onPress={onPress}
      variante={kind === 'primary' ? 'primario' : kind === 'suave' ? 'secundario' : 'contorno'}
      tamano="grande"
      iconoNodo={icon}
      ocupado={busy}
      disabled={disabled}
      style={style}
      testID={testID}
    />
  );
}

const ANCHO = 560;
const styles = StyleSheet.create({
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  pagina: { paddingHorizontal: 18, gap: 18, width: '100%', maxWidth: ANCHO, alignSelf: 'center' },
  ancho: { width: '100%', maxWidth: ANCHO, alignSelf: 'center' },
  banda: { paddingHorizontal: 22, paddingBottom: 30 },
  filaEntre: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  avance: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  rayas: { flex: 1, flexDirection: 'row', gap: 5 },
  raya: { flex: 1, height: 5, borderRadius: 3 },
  redondo: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontSize: 13, fontWeight: '700' },
  titulo: { fontFamily: serif, fontSize: 26, fontWeight: '700' },
  tituloGrande: { fontFamily: serif, fontSize: 36, lineHeight: 40, fontWeight: '700' },
  pregunta: { fontFamily: serif, fontSize: 27, lineHeight: 33, fontWeight: '700' },
  preguntaChica: { fontFamily: serif, fontSize: 21, lineHeight: 27, fontWeight: '700' },
  filaInfo: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  circulo: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  presencia: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16 },
  punto: { width: 8, height: 8, borderRadius: 4 },
  opcion: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1.5, borderRadius: 18, padding: 16, minHeight: 56, overflow: 'hidden' },
  opcionRespondida: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, gap: 12 },
  letra: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  explica: { borderRadius: 20, padding: 18, gap: 10 },
  pista: { flexDirection: 'row', gap: 10, alignItems: 'center', paddingTop: 8 },
  caja: { borderWidth: 1.5, borderRadius: 16, padding: 14, fontSize: 16, lineHeight: 23, minHeight: 110, textAlignVertical: 'top' },
  chip: { borderRadius: 22, paddingHorizontal: 16, minHeight: 44, justifyContent: 'center' },
  candado: { flexDirection: 'row', gap: 10, alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 14 },
  tarea: { borderRadius: 22, padding: 18, gap: 12 },
  sumarme: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 22, borderWidth: 1.5, paddingHorizontal: 20, minHeight: 44 },
  muro: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 10 },
  respuesta: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 3 },
  ver: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  chipMomento: { borderRadius: 20, borderWidth: 1.5, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' },
  amigo: { borderRadius: 22, padding: 18, gap: 10 },
  finLectura: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 20, gap: 12, marginTop: 8 },
  versiculo: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 18, gap: 10 },
  palabra: { borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 16, minHeight: 52, fontSize: 18 },
  meta: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 8 },
  metaBarra: { height: 8, borderRadius: 4, overflow: 'hidden' },
  metaRelleno: { height: 8, borderRadius: 4 },
  fondo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 20 },
  hoja: { borderRadius: 24, padding: 20, gap: 12, width: '100%', maxWidth: 460, alignSelf: 'center' },
  filaAmigo: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  retador: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7 },
  porMi: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 12 },
});
