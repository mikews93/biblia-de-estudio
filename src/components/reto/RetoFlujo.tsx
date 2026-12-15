import { router } from 'expo-router';
import { ReactNode, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import Appear from '@/components/Appear';
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon, LockIcon, PeopleIcon, ShareIcon } from '@/components/icons';
import { useAccount } from '@/lib/comunidad';
import { lanzarConfeti } from '@/lib/confeti';
import { type Book, getBooks } from '@/lib/data';
import { leerCita } from '@/lib/eventos';
import { abiertaReto, enlaceReto, responderReto, sumarseReto, verReto } from '@/lib/retoPreguntas';
import {
  type ResultadoPregunta,
  type RetoVista,
  fraseVotos,
  lineaPresencia,
  lineaReciente,
  MAX_ABIERTA,
  mensajeFinal,
  porcentajes,
  quedan,
} from '@/lib/retoTexto';
import { verseHref } from '@/lib/routes';
import { type Colors, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

type Paso = 'portada' | 'pregunta' | 'abierta' | 'final';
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
  r.tipo === 'semana' ? 'Reto de la semana · Zarza' : r.tipo === 'grupo' ? `Reto de ${r.de}` : `Reto del mensaje · ${r.de}`;

function salir() {
  navigate(() => (router.canGoBack() ? router.back() : router.replace('/comunidades')), 'back');
}

/**
 * Un reto de preguntas, de principio a fin: la portada, una pregunta a la vez (al responder, la correcta, el versículo,
 * lo que eligió la iglesia y un mensaje que anima), la pregunta abierta con su muro y el final con la tarea.
 */
export default function RetoFlujo({ codigo }: { codigo: string }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [reto, setReto] = useState<RetoVista | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paso, setPaso] = useState<Paso>('portada');
  const [i, setI] = useState(0);
  const [books, setBooks] = useState<Book[]>([]);

  useEffect(() => {
    getBooks().then(setBooks).catch(() => {});
    verReto(codigo)
      .then((r) => {
        setReto(r);
        const p = pasoDe(r);
        setPaso(p.paso);
        setI(p.i);
      })
      .catch((e: Error) => setError(e.message));
  }, [codigo]);

  if (error)
    return (
      <View style={[styles.centro, { backgroundColor: colors.background, paddingTop: insets.top + 40 }]}>
        <Text style={[styles.titulo, { color: colors.text, textAlign: 'center' }]}>No encontramos ese reto</Text>
        <Text style={{ color: colors.muted, fontSize: 15, textAlign: 'center', marginTop: 8 }}>{error}</Text>
        <Boton colors={colors} label="Volver" onPress={salir} style={{ marginTop: 24, alignSelf: 'center', paddingHorizontal: 28 }} />
      </View>
    );
  if (!reto)
    return (
      <View style={[styles.centro, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );

  const total = reto.preguntas.length + 1;
  const actualizar = (r: RetoVista) => setReto(r);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {paso === 'portada' ? (
        <Portada reto={reto} colors={colors} top={insets.top} onEmpezar={() => (setPaso('pregunta'), setI(0))} />
      ) : (
        <ScrollView contentContainerStyle={[styles.pagina, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
          {paso !== 'final' && <Avance colors={colors} hechas={paso === 'abierta' ? total : i + 1} total={total} />}
          {paso === 'pregunta' && (
            <Pregunta
              key={i}
              reto={reto}
              i={i}
              colors={colors}
              books={books}
              onRespondida={(res) => {
                const resultados = [...reto.yo.resultados];
                resultados[i] = res;
                actualizar({ ...reto, yo: { ...reto.yo, resultados } });
              }}
              onSiguiente={() => (i + 1 < reto.preguntas.length ? setI(i + 1) : setPaso('abierta'))}
            />
          )}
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
    </View>
  );
}

function Avance({ colors, hechas, total }: { colors: Colors; hechas: number; total: number }) {
  return (
    <View style={styles.avance}>
      <Pressable onPress={salir} accessibilityRole="button" accessibilityLabel="Salir del reto" style={[styles.redondo, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <CloseIcon color={colors.text} size={18} />
      </Pressable>
      <View style={styles.rayas} accessibilityLabel={`Pregunta ${hechas} de ${total}`}>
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
    <Svg width={92} height={64} viewBox="0 0 92 64" fill="none" accessibilityLabel="Pergamino abierto">
      <Path d="M10 10h60a8 8 0 0 1 8 8v36H18a8 8 0 0 1-8-8z" fill={colors.surface} stroke={colors.warm} strokeWidth={2.2} />
      <Path d="M10 10a8 8 0 0 0-8 8v4h8M78 54a8 8 0 0 0 8-8V14M24 24h40M24 32h40M24 40h26" stroke={colors.warm} strokeWidth={2.2} strokeLinecap="round" />
      <Circle cx={70} cy={44} r={7} fill={colors.warmSoft} stroke={colors.warm} strokeWidth={2.2} />
      <Path d="m67 44 2 2 4-4" stroke={colors.warm} strokeWidth={2.2} strokeLinecap="round" />
    </Svg>
  );
}

function Portada({ reto, colors, top, onEmpezar }: { reto: RetoVista; colors: Colors; top: number; onEmpezar: () => void }) {
  const presencia = lineaPresencia(reto.presencia);
  const reciente = lineaReciente(reto.presencia.haceMin);
  const descripcion =
    reto.tipo === 'mensaje'
      ? `Del mensaje${reto.pasaje && reto.pasaje !== reto.titulo ? ` sobre ${reto.pasaje}` : ''}. Repasa lo que escuchaste y mira cómo respondió tu iglesia.`
      : reto.tipo === 'semana'
        ? `Cada semana, un capítulo para repasar con toda la comunidad de Zarza. Esta semana, ${reto.pasaje}.`
        : `${reto.pasaje ?? 'El capítulo'} con tu grupo. Repasen juntos y vean qué respondió cada uno.`;
  const filas: { icono: ReactNode; titulo: string; detalle: string }[] = [
    {
      icono: <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>{reto.preguntas.length}</Text>,
      titulo: 'Preguntas de opción múltiple.',
      detalle: 'Después de cada una ves la respuesta, el versículo y qué eligieron los demás.',
    },
    {
      icono: <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>1</Text>,
      titulo: 'Una pregunta para ti.',
      detalle: 'Escribes la tuya y luego lees las de los demás.',
    },
    ...(reto.tarea
      ? [{ icono: <CheckIcon color={colors.text} size={17} />, titulo: 'La tarea de la semana.', detalle: 'Lo que se pidió hacer, para sumarte con otros.' }]
      : []),
  ];
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
      <View style={[styles.banda, { backgroundColor: colors.warmSoft, paddingTop: top + 14 }]}>
        <View style={[styles.ancho, { gap: 14 }]}>
          <View style={styles.filaEntre}>
            <Pressable onPress={salir} accessibilityRole="button" accessibilityLabel="Volver" style={[styles.redondo, { backgroundColor: colors.surface, borderColor: colors.surface }]}>
              <ChevronLeftIcon color={colors.text} size={20} />
            </Pressable>
            <Text style={{ color: colors.muted, fontSize: 13 }}>{reto.terminado ? 'Este reto terminó' : quedan(reto.hasta)}</Text>
          </View>
          <Pergamino colors={colors} />
          <Text style={[styles.kicker, { color: colors.warm }]}>{kicker(reto)}</Text>
          <Text style={[styles.tituloGrande, { color: colors.text }]} accessibilityRole="header">
            {reto.titulo}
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
        <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>Tu resultado lo ves solo tú. Aquí nadie compite: hacemos el repaso juntos.</Text>
        <View style={{ marginTop: 'auto', gap: 10 }}>
          {reto.mio && (
            <Boton colors={colors} kind="outline" label="Ver cómo va" icon={<PeopleIcon color={colors.text} size={18} />} onPress={() => navigate(() => router.push(`/reto/${reto.codigo}/como-va` as never), 'forward')} />
          )}
          {reto.terminado ? (
            <Text style={{ color: colors.muted, fontSize: 14, textAlign: 'center' }}>Este reto ya cerró. Pronto habrá otro.</Text>
          ) : (
            <Boton colors={colors} label="Empezar el reto" onPress={onEmpezar} testID="reto-empezar" />
          )}
          <Text style={{ color: colors.muted, fontSize: 13, textAlign: 'center' }}>No necesitas cuenta para hacerlo</Text>
        </View>
      </View>
    </ScrollView>
  );
}

function Pregunta({
  reto,
  i,
  colors,
  books,
  onRespondida,
  onSiguiente,
}: {
  reto: RetoVista;
  i: number;
  colors: Colors;
  books: Book[];
  onRespondida: (r: ResultadoPregunta) => void;
  onSiguiente: () => void;
}) {
  const q = reto.preguntas[i];
  const res = reto.yo.resultados[i];
  const [enviando, setEnviando] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pct = useMemo(() => porcentajes(res?.votos ?? null), [res]);
  const ultima = i + 1 >= reto.preguntas.length;

  const elegir = async (n: number) => {
    if (res || enviando !== null) return;
    setEnviando(n);
    setError(null);
    try {
      onRespondida(await responderReto(reto.codigo, i, n));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(null);
    }
  };
  const cita = res?.cita ?? q.cita;
  const abrirCita = () => {
    const c = cita ? leerCita(cita, books) : null;
    if (c) navigate(() => router.push(verseHref(c.book, c.chapter, c.from ?? 1) as never), 'forward');
  };

  return (
    <Appear style={{ gap: 14 }}>
      {!res && <Text style={[styles.kicker, { color: colors.warm }]}>Pregunta {i + 1}</Text>}
      <Text style={[res ? styles.preguntaChica : styles.pregunta, { color: colors.text }]} accessibilityRole="header">
        {q.texto}
      </Text>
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
                {mia && <Text style={{ color: correcta ? colors.warm : colors.text, fontWeight: '700', fontSize: 12 }}>Tu respuesta · </Text>}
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
            {fraseVotos(res.votos, res.elegida) ?? 'Eres de los primeros en responder. Pronto verás qué eligieron los demás.'}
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
          <Boton colors={colors} label={ultima ? 'Última: una pregunta para ti' : 'Siguiente pregunta'} onPress={onSiguiente} testID="reto-siguiente" />
        </Appear>
      ) : (
        <View style={styles.pista}>
          <PeopleIcon color={colors.muted} size={18} />
          <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20, flex: 1 }}>Responde y verás qué eligieron los demás y el versículo que lo explica.</Text>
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
      <Text style={[styles.kicker, { color: colors.warm }]}>Para la vida · la tuya cuenta</Text>
      <Text style={[styles.pregunta, { color: colors.text }]} accessibilityRole="header">
        {reto.abierta}
      </Text>
      <TextInput
        value={texto}
        onChangeText={setTexto}
        multiline
        maxLength={MAX_ABIERTA}
        placeholder="Escribe con tus palabras"
        placeholderTextColor={colors.muted}
        accessibilityLabel="Tu respuesta"
        testID="reto-abierta"
        style={[styles.caja, { color: colors.text, backgroundColor: colors.surface, borderColor: texto ? colors.warm : colors.border }]}
      />
      {usuario ? (
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }} accessibilityRole="radiogroup">
          {[
            { v: false, l: 'Con mi nombre' },
            { v: true, l: 'Sin mi nombre' },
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
        <Text style={{ color: colors.muted, fontSize: 13 }}>Sin cuenta, tu respuesta sale como «Alguien».</Text>
      )}
      <View style={[styles.candado, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <LockIcon color={colors.warm} size={18} />
        <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20, flex: 1 }}>Las respuestas de los demás se abren cuando envíes la tuya.</Text>
      </View>
      {error && <Text style={{ color: colors.warm, fontSize: 14 }}>{error}</Text>}
      <Boton colors={colors} label="Enviar y ver las de los demás" onPress={enviar} busy={enviando} disabled={!texto.trim()} testID="reto-enviar" />
    </Appear>
  );
}

function Final({ reto, colors, onCambio }: { reto: RetoVista; colors: Colors; onCambio: (r: RetoVista) => void }) {
  const { usuario } = useAccount();
  const [todas, setTodas] = useState(false);
  const [sumando, setSumando] = useState(false);
  const aciertos = reto.yo.resultados.filter((r) => r && r.elegida === r.correcta).length;
  const muro = reto.muro ?? [];
  const otras = muro.filter((m) => !m.mia);
  const mia = muro.find((m) => m.mia);
  const visibles = todas ? otras : otras.slice(0, 3);

  const sumarse = async () => {
    setSumando(true);
    try {
      const r = await sumarseReto(reto.codigo, !reto.yo.sumado);
      onCambio({ ...reto, sumados: r.sumados, yo: { ...reto.yo, sumado: r.sumado } });
    } catch {
      /* sin red: se queda como estaba */
    } finally {
      setSumando(false);
    }
  };
  const invitar = async () => {
    const url = enlaceReto(reto.codigo);
    const message = `Hice el reto «${reto.titulo}» en Zarza. ¿Te animas? Son ${reto.preguntas.length + 1} preguntas y al final ves lo que respondimos todos. ${url}`;
    try {
      await Share.share(Platform.OS === 'ios' ? { message, url } : { message });
    } catch {
      /* cancelado */
    }
  };

  return (
    <Appear style={{ gap: 16 }}>
      <View style={{ alignItems: 'center', gap: 10, paddingTop: 8 }}>
        <Svg width={84} height={84} viewBox="0 0 84 84" accessibilityLabel="Sello del reto terminado">
          <Circle cx={42} cy={42} r={38} fill={colors.warmSoft} stroke={colors.warm} strokeWidth={2} strokeDasharray="4 5" />
          <Path d="M42 18c2 8 12 12 12 24a12 12 0 0 1-24 0c0-6 4-10 6-14 2 4 4 6 6 6 0-6-2-10 0-16z" fill={colors.warm} />
        </Svg>
        <Text style={[styles.tituloGrande, { color: colors.text, fontSize: 30, textAlign: 'center' }]} accessibilityRole="header">
          Terminaste el reto
        </Text>
        <Text style={{ color: colors.text, fontSize: 16, lineHeight: 23, textAlign: 'center' }} testID="reto-final">
          Acertaste {aciertos} de {reto.preguntas.length}. {mensajeFinal(aciertos, reto.preguntas.length)}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <LockIcon color={colors.muted} size={13} />
          <Text style={{ color: colors.muted, fontSize: 12 }}>Solo tú ves tu resultado</Text>
        </View>
      </View>

      {reto.tarea && (
        <View style={[styles.tarea, { backgroundColor: colors.accent }]} testID="reto-tarea">
          <Text style={{ color: colors.background, opacity: 0.75, fontSize: 13, fontWeight: '700' }}>
            La tarea de la semana{reto.tipo === 'mensaje' ? ` · ${reto.de}` : ''}
          </Text>
          <Text style={{ color: colors.background, fontFamily: serif, fontSize: 20, lineHeight: 27, fontWeight: '600' }}>{reto.tarea}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <Pressable
              onPress={sumarse}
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
            <Text style={{ color: colors.background, opacity: 0.7, fontSize: 13, lineHeight: 18 }}>
              {usuario ? 'Te la recordamos a mitad de semana.' : 'Con una cuenta y los avisos encendidos, te la recordamos a mitad de semana.'}
            </Text>
          )}
        </View>
      )}

      <View style={[styles.muro, { backgroundColor: colors.surface, borderColor: colors.border }]} testID="reto-muro">
        <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>
          {reto.tipo === 'semana' ? 'Lo que respondió la comunidad' : reto.tipo === 'grupo' ? 'Lo que respondió tu grupo' : 'Lo que respondió tu iglesia'}
        </Text>
        {mia && (
          <View style={[styles.respuesta, { borderColor: colors.border }]}>
            <Text style={{ color: colors.warm, fontSize: 13, fontWeight: '700' }}>Tú</Text>
            <Text style={{ color: colors.text, fontSize: 15, lineHeight: 21 }}>{mia.texto}</Text>
          </View>
        )}
        {visibles.length === 0 ? (
          <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>Eres de los primeros. Vuelve en unos días para leer lo que respondieron los demás.</Text>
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

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Boton colors={colors} kind="suave" label="Invitar a alguien" icon={<ShareIcon color={colors.text} size={18} />} onPress={invitar} style={{ flex: 1 }} />
        <Boton colors={colors} kind="outline" label="Listo" onPress={salir} style={{ flex: 1 }} />
      </View>
    </Appear>
  );
}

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
  const bg = kind === 'primary' ? colors.accent : kind === 'suave' ? colors.accentSoft : 'transparent';
  const fg = kind === 'primary' ? colors.background : colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || busy) }}
      testID={testID}
      style={({ pressed }) => [
        styles.boton,
        { backgroundColor: bg, borderColor: kind === 'outline' ? colors.border : bg, opacity: disabled ? 0.45 : 1 },
        pressed && { opacity: 0.8 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : icon}
      <Text style={{ color: fg, fontSize: 16, fontWeight: '700' }}>{label}</Text>
    </Pressable>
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
  boton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 28, borderWidth: 1, minHeight: 52, paddingHorizontal: 18 },
});
