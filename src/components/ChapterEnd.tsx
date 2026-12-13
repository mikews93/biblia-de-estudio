// Cierre del capítulo (propuesta C, elegida por Mike el 2026-12-13): lo principal justo debajo del último versículo
// («Terminé» y «Siguiente» en un botón partido; ya leído, la semana en una franja), una sola sugerencia elegida para
// ese capítulo (src/lib/finCapitulo.ts) y una fila de accesos con «Más» para lo demás, en una hoja.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import Appear from '@/components/Appear';
import { HallazgoFila } from '@/components/Hallazgo';
import SermonesCapitulo from '@/components/SermonesCapitulo';
import { CardsIcon, CheckIcon, ChevronRightIcon, CloseIcon, CommentIcon, InviteIcon, LecternIcon, PinIcon } from '@/components/icons';
import { SITE, shareMessage } from '@/lib/compartir';
import { useAccount } from '@/lib/comunidad';
import { Book, getBooks, getPlaces } from '@/lib/data';
import { claveCerrada, elegirSugerencia, type Sugerencia } from '@/lib/finCapitulo';
import { hallazgosDe } from '@/lib/patrones';
import { planDef, plansWaitingFor, todayKey, usePlans } from '@/lib/planes';
import { questionFor, seasonTint } from '@/lib/retos';
import { WEEKLY_GOAL, markChapterRead, useProgress, weekDays } from '@/lib/progress';
import { pedirResenaSiToca } from '@/lib/resena';
import { BOOK_SLUGS, chapterHref } from '@/lib/routes';
import { sermonesDe } from '@/lib/sermones';
import { Colors, serif } from '@/lib/theme';
import { navigate } from '@/lib/transition';

type Props = {
  book: Book;
  chapter: number;
  next: string | null;
  colors: Colors;
  onNext: () => void;
};

const CERRADAS = 'final-cerradas';
const ir = (href: string) => navigate(() => router.push(href as never), 'forward');

export default function ChapterEnd({ book, chapter, next, colors, onNext }: Props) {
  const progress = useProgress();
  const readInBook = progress.chapters[book.id] ?? [];
  const plans = usePlans();
  // Un capítulo ya leído antes vuelve a ofrecer el botón si un plan lo tiene pendiente
  const done = readInBook.includes(chapter) && plansWaitingFor(plans, book.id, chapter).length === 0;
  const [books, setBooks] = useState<Book[]>([]);
  useEffect(() => {
    getBooks()
      .then(setBooks)
      .catch(() => {});
  }, []);
  const name = (id: string) => books.find((b) => b.id === id)?.name ?? '';
  // Planes en curso con este capítulo, y los que se terminaron hoy
  const myPlans = plans.filter(
    (p) => (!p.finished || p.finished === todayKey()) && p.started <= todayKey() && p.readings.some(([b, c]) => b === book.id && c === chapter),
  );
  const week = weekDays(progress.days);
  const daysThisWeek = week.filter((d) => d.read).length;
  const { grupos, usuario } = useAccount();

  // Lugares y sermones del capítulo; se guardan con su capítulo para no mostrar los del anterior mientras llegan.
  const clave = `${book.id}.${chapter}`;
  const [datos, setDatos] = useState<{
    clave: string;
    places: string[];
    sermones: number;
  }>({ clave: '', places: [], sermones: 0 });
  const [cerradas, setCerradas] = useState<string[] | null>(null);
  const [mas, setMas] = useState(false);
  useEffect(() => {
    let vivo = true;
    Promise.all([getPlaces(book.id, chapter).catch(() => []), sermonesDe(book.id, chapter).catch(() => [])]).then(([p, l]) => {
      if (vivo)
        setDatos({
          clave: `${book.id}.${chapter}`,
          places: p.map((x) => x.name),
          sermones: l.length,
        });
    });
    return () => {
      vivo = false;
    };
  }, [book.id, chapter]);
  const places = datos.clave === clave ? datos.places : [];
  const sermones = datos.clave === clave ? datos.sermones : 0;
  useEffect(() => {
    AsyncStorage.getItem(CERRADAS)
      .then((raw) => setCerradas(raw ? JSON.parse(raw) : []))
      .catch(() => setCerradas([]));
  }, []);

  // La pregunta del reto de temporada, si hay un plan con este capítulo (solo después de leerlo)
  const reto = done
    ? myPlans
        .map((p) => {
          const def = planDef(p.def, books);
          const q = def && questionFor(p, def, book.id, chapter);
          return def?.season && q ? { p, q, tint: seasonTint(def.season, colors) } : null;
        })
        .find(Boolean)
    : undefined;

  // Se espera a saber qué tiene el capítulo, para no enseñar una sugerencia y cambiarla al instante.
  const sugerencia =
    cerradas && datos.clave === clave
      ? elegirSugerencia(
          {
            reto: !!reto,
            hallazgo: hallazgosDe(book.id, chapter).length > 0,
            sermones: sermones > 0,
            mapa: places.length > 0,
            juntos: true,
          },
          book.id,
          chapter,
          cerradas,
        )
      : null;
  const cerrar = (s: Sugerencia) => {
    const nuevas = [...(cerradas ?? []), claveCerrada(s, book.id, chapter)].slice(-300);
    setCerradas(nuevas);
    AsyncStorage.setItem(CERRADAS, JSON.stringify(nuevas)).catch(() => {});
  };

  const slug = BOOK_SLUGS[book.id] ?? book.id;
  const mapaHref = `/mapa/${slug}/${chapter}`;
  const sermonesHref = `/sermones?libro=${book.id}&cap=${chapter}`;
  const mapaEtiqueta = `Ver en el mapa ${places.length === 1 ? 'el lugar' : `los ${places.length} lugares`} de este capítulo ›`;
  const invitar = () => shareMessage(`Estoy leyendo ${book.name} ${chapter} en Zarza. ¿Lo leemos juntos? ${SITE}${chapterHref(book.id, chapter)}`);
  /** Las filas de la hoja la cierran antes de ir a su destino. */
  const deHoja = (fn: () => void) => () => {
    setMas(false);
    fn();
  };
  const terminar = () => markChapterRead(book.id, chapter).then(pedirResenaSiToca);
  const terminarYSeguir = () => {
    void markChapterRead(book.id, chapter);
    onNext();
  };

  // La fila de accesos: lo que tiene el capítulo y no salió como sugerencia, más «Más».
  const chips: {
    key: string;
    label: string;
    a11y?: string;
    onPress: () => void;
  }[] = [
    ...(sermones > 0 && sugerencia !== 'sermones'
      ? [
          {
            key: 'sermones',
            label: sermones === 1 ? '1 sermón' : `${sermones} sermones`,
            a11y: `Sermones clásicos sobre ${book.name} ${chapter}`,
            onPress: () => ir(sermonesHref),
          },
        ]
      : []),
    ...(places.length > 0 && sugerencia !== 'mapa'
      ? [
          {
            key: 'mapa',
            label: 'En el mapa',
            a11y: mapaEtiqueta,
            onPress: () => ir(mapaHref),
          },
        ]
      : []),
    ...(sugerencia !== 'juntos' ? [{ key: 'juntos', label: 'Leer juntos', onPress: () => setMas(true) }] : []),
  ];

  return (
    <View style={styles.wrap}>
      <View style={[styles.ornament, { backgroundColor: colors.border }]} />

      {done ? (
        <>
          <View style={[styles.franja, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.franjaFila}>
              <CheckIcon color={colors.accent} size={16} />
              <Text style={[styles.leido, { color: colors.accent }]}>Capítulo leído</Text>
              <View style={{ flex: 1 }} />
              <View style={styles.week} accessibilityLabel={`${daysThisWeek} de ${WEEKLY_GOAL} días esta semana`}>
                {week.map((d, i) => (
                  <View
                    key={i}
                    style={[
                      styles.dot,
                      {
                        borderColor: d.isToday ? colors.accent : colors.border,
                      },
                      d.read && {
                        backgroundColor: colors.accent,
                        borderColor: colors.accent,
                      },
                    ]}
                  />
                ))}
              </View>
            </View>
            <View style={styles.franjaFila}>
              <Text style={[styles.small, { color: colors.muted, flex: 1 }]}>
                {daysThisWeek >= WEEKLY_GOAL ? '¡Meta de la semana cumplida!' : `${daysThisWeek} de ${WEEKLY_GOAL} días esta semana`}
              </Text>
              <Text style={[styles.small, { color: colors.muted }]}>
                {readInBook.length === book.chapters
                  ? `Terminaste ${book.name}`
                  : `${readInBook.length} de ${book.chapters} capítulos de ${book.name}`}
              </Text>
            </View>
            <View style={[styles.bar, { backgroundColor: colors.accentSoft }]}>
              <View
                style={[
                  styles.barFill,
                  {
                    backgroundColor: colors.accent,
                    width: `${(readInBook.length / book.chapters) * 100}%`,
                  },
                ]}
              />
            </View>
            {myPlans.map((p) => {
              const sig = p.readings.findIndex((_, i) => !p.done[i]);
              const [nb, nc] = sig === -1 ? ['', 0] : p.readings[sig];
              return (
                <Fila
                  key={p.id}
                  colors={colors}
                  onPress={() => ir(sig === -1 || (nb === book.id && nc === chapter + 1) ? `/planes/${p.def}` : chapterHref(nb, nc))}
                  texto={
                    p.finished
                      ? `¡Terminaste el plan «${p.title}»! Ver tu recorrido ›`
                      : `${p.title}: ${Object.keys(p.done).length} de ${p.readings.length}` +
                        (nb === book.id && nc === chapter + 1 ? ' · ver el plan ›' : ` · Sigue con ${name(nb)} ${nc} ›`)
                  }
                />
              );
            })}
            {grupos?.map((g) => (
              <Fila
                key={g.id}
                colors={colors}
                onPress={() => ir(`/grupos/${g.id}`)}
                texto={`${g.nombre}: ${g.leyeronHoy} de ${g.miembros} leyeron hoy ›`}
              />
            ))}
          </View>
          {next && (
            <Pressable
              onPress={onNext}
              style={({ pressed }) => [styles.siguiente, { backgroundColor: colors.accent }, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              testID="siguiente-capitulo"
            >
              <Text style={[styles.sigOver, { color: colors.background }]}>SIGUIENTE</Text>
              <Text style={[styles.sigTitulo, { color: colors.background }]}>{next} ›</Text>
            </Pressable>
          )}
        </>
      ) : (
        <View style={styles.partido}>
          <Pressable
            onPress={terminar}
            style={({ pressed }) => [
              styles.termine,
              { borderColor: colors.accent },
              !next && { flex: 1 },
              pressed && { backgroundColor: colors.accentSoft },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Terminé este capítulo"
          >
            <CheckIcon color={colors.accent} size={16} />
            <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 15 }}>Terminé</Text>
          </Pressable>
          {next && (
            <Pressable
              onPress={terminarYSeguir}
              style={({ pressed }) => [styles.siguiente, { flex: 1, backgroundColor: colors.accent }, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={`Terminé, seguir con ${next}`}
              testID="siguiente-capitulo"
            >
              <Text style={[styles.sigOver, { color: colors.background }]}>SIGUIENTE</Text>
              <Text style={[styles.sigTitulo, { color: colors.background }]} numberOfLines={1}>
                {next} ›
              </Text>
            </Pressable>
          )}
        </View>
      )}

      {/* Una sola sugerencia para quedarse un momento con lo leído */}
      <View style={{ alignSelf: 'stretch' }} testID={sugerencia ? `sugerencia-${sugerencia}` : undefined}>
        {sugerencia === 'reto' && reto && (
          <View style={[styles.card, { backgroundColor: reto.tint.soft, borderWidth: 0 }]}>
            <Text style={[styles.over, { color: reto.tint.accent }]}>PARA PENSAR · RETO DE {reto.tint.name.toUpperCase()}</Text>
            <Text style={[styles.pregunta, { color: colors.text }]}>{reto.q.question}</Text>
            <Pressable onPress={() => ir(`/planes/${reto.p.def}?dia=${reto.q.index + 1}`)} accessibilityRole="link">
              <Text
                style={{
                  color: reto.tint.accent,
                  fontWeight: '700',
                  marginTop: 10,
                }}
              >
                {reto.q.answered ? 'Ver mi respuesta ›' : 'Escribir mi respuesta ›'}
              </Text>
            </Pressable>
          </View>
        )}
        {sugerencia === 'hallazgo' && <HallazgoFila h={hallazgosDe(book.id, chapter)[0]} colors={colors} onCerrar={() => cerrar('hallazgo')} />}
        {sugerencia === 'sermones' && (
          <SermonesCapitulo book={book} chapter={chapter} colors={colors} mostrar={1} onCerrar={() => cerrar('sermones')} />
        )}
        {sugerencia === 'mapa' && (
          <Tarjeta colors={colors} over="En el mapa" icono={<PinIcon color={colors.warm} size={18} />} onCerrar={() => cerrar('mapa')}>
            <Text style={[styles.titulo, { color: colors.text }]}>
              {places.length === 1 ? `Un lugar de ${book.name} ${chapter}` : `${places.length} lugares de ${book.name} ${chapter}`}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 13 }} numberOfLines={2}>
              {places.slice(0, 5).join(', ')}
              {places.length > 5 ? '…' : ''}
            </Text>
            <Pressable onPress={() => ir(mapaHref)} accessibilityRole="link" accessibilityLabel={mapaEtiqueta} style={styles.accion}>
              <Text
                style={{
                  color: colors.accent,
                  fontWeight: '700',
                  fontSize: 14,
                }}
              >
                Ver en el mapa ›
              </Text>
            </Pressable>
          </Tarjeta>
        )}
        {sugerencia === 'juntos' && (
          <Tarjeta
            colors={colors}
            over="Leer juntos"
            icono={<InviteIcon color={colors.warm} size={18} />}
            onCerrar={() => cerrar('juntos')}
            testID="leer-juntos"
          >
            <Text style={[styles.titulo, { color: colors.text }]}>¿Lo leemos juntos?</Text>
            {usuario && (
              <Pressable onPress={() => ir(`/comunidades/charla/${book.id}/${chapter}`)} style={styles.accionFila} accessibilityRole="link">
                <CommentIcon color={colors.accent} size={16} />
                <Text
                  style={{
                    color: colors.accent,
                    fontWeight: '700',
                    fontSize: 14,
                  }}
                >
                  Conversar con tus amigos que lo leyeron ›
                </Text>
              </Pressable>
            )}
            <Pressable onPress={invitar} style={styles.accionFila} accessibilityRole="button">
              <InviteIcon color={colors.accent} size={16} />
              <Text
                style={{
                  color: colors.accent,
                  fontWeight: '700',
                  fontSize: 14,
                }}
              >
                Invitar a alguien a leerlo contigo
              </Text>
            </Pressable>
          </Tarjeta>
        )}
      </View>

      {datos.clave === clave && (
        <View style={styles.chips}>
          {chips.map((c) => (
            <Pressable
              key={c.key}
              onPress={c.onPress}
              accessibilityRole={c.key === 'juntos' ? 'button' : 'link'}
              accessibilityLabel={c.a11y}
              style={({ pressed }) => [
                styles.chip,
                {
                  borderColor: colors.border,
                  backgroundColor: pressed ? colors.accentSoft : colors.surface,
                },
              ]}
            >
              <Text style={[styles.chipTexto, { color: colors.text }]}>{c.label}</Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => setMas(true)}
            accessibilityRole="button"
            accessibilityLabel={`Más de ${book.name} ${chapter}`}
            style={({ pressed }) => [
              styles.chip,
              {
                borderColor: colors.accentSoft,
                backgroundColor: pressed ? colors.border : colors.accentSoft,
              },
            ]}
          >
            <Text style={[styles.chipTexto, { color: colors.text }]}>Más ›</Text>
          </Pressable>
        </View>
      )}

      {mas && (
        <HojaMas colors={colors} titulo={`Más de ${book.name} ${chapter}`} onClose={() => setMas(false)}>
          {sermones > 0 && (
            <FilaHoja
              colors={colors}
              icono={<LecternIcon color={colors.accent} size={20} />}
              titulo={sermones === 1 ? 'Un sermón clásico' : `${sermones} sermones clásicos`}
              detalle={`Lo que predicaron sobre ${book.name} ${chapter}`}
              onPress={deHoja(() => ir(sermonesHref))}
            />
          )}
          {places.length > 0 && (
            <FilaHoja
              colors={colors}
              icono={<PinIcon color={colors.accent} size={20} />}
              titulo="Ver en el mapa"
              detalle={places.slice(0, 4).join(', ')}
              onPress={deHoja(() => ir(mapaHref))}
            />
          )}
          {usuario && (
            <FilaHoja
              colors={colors}
              icono={<CommentIcon color={colors.accent} size={20} />}
              titulo="Conversar con tus amigos"
              detalle="Los que también lo leyeron"
              onPress={deHoja(() => ir(`/comunidades/charla/${book.id}/${chapter}`))}
            />
          )}
          <FilaHoja
            colors={colors}
            icono={<InviteIcon color={colors.accent} size={20} />}
            titulo="Invitar a alguien a leerlo contigo"
            detalle="Le llega el enlace a este capítulo"
            onPress={deHoja(invitar)}
          />
          <FilaHoja
            colors={colors}
            icono={<CardsIcon color={colors.accent} size={20} />}
            titulo="Tarjetas para recordar"
            detalle="Repasa lo que acabas de leer"
            onPress={deHoja(() => ir(`/tarjetas/${slug}/${chapter}`))}
          />
        </HojaMas>
      )}
    </View>
  );
}

function Fila({ colors, texto, onPress }: { colors: Colors; texto: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.fila, { borderColor: colors.border }]} accessibilityRole="link">
      <Text style={{ color: colors.text, fontSize: 13, flex: 1 }}>{texto}</Text>
    </Pressable>
  );
}

function Tarjeta({
  colors,
  over,
  icono,
  onCerrar,
  testID,
  children,
}: {
  colors: Colors;
  over: string;
  icono: ReactNode;
  onCerrar: () => void;
  testID?: string;
  children: ReactNode;
}) {
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]} testID={testID}>
      <View style={styles.cabeza}>
        <View style={[styles.icono, { backgroundColor: colors.warmSoft }]}>{icono}</View>
        <Text style={[styles.over, { color: colors.warm, flex: 1 }]}>{over}</Text>
        <Pressable onPress={onCerrar} hitSlop={10} accessibilityRole="button" accessibilityLabel="Cerrar la sugerencia">
          <CloseIcon color={colors.muted} size={16} />
        </Pressable>
      </View>
      <View style={{ gap: 4, marginTop: 8 }}>{children}</View>
    </View>
  );
}

function HojaMas({ colors, titulo, onClose, children }: { colors: Colors; titulo: string; onClose: () => void; children: ReactNode }) {
  const { width } = useWindowDimensions();
  const wide = width >= 700;
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <Pressable style={styles.fondo} onPress={onClose} accessibilityLabel="Cerrar" />
      <Appear
        from={24}
        style={[styles.hoja, wide ? styles.hojaAncha : styles.hojaTel, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        {!wide && <View style={[styles.agarre, { backgroundColor: colors.border }]} />}
        <Text style={[styles.hojaTitulo, { color: colors.text }]}>{titulo}</Text>
        <View style={{ gap: 2 }}>{children}</View>
      </Appear>
    </Modal>
  );
}

function FilaHoja({
  colors,
  icono,
  titulo,
  detalle,
  onPress,
}: {
  colors: Colors;
  icono: ReactNode;
  titulo: string;
  detalle: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.filaHoja,
        (hovered || pressed) && { backgroundColor: colors.accentSoft },
      ]}
      accessibilityRole="button"
    >
      <View style={[styles.filaIcono, { backgroundColor: colors.accentSoft }]}>{icono}</View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.filaTitulo, { color: colors.text }]}>{titulo}</Text>
        {!!detalle && (
          <Text style={[styles.filaDetalle, { color: colors.muted }]} numberOfLines={2}>
            {detalle}
          </Text>
        )}
      </View>
      <ChevronRightIcon color={colors.muted} size={18} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', marginTop: 32, gap: 14 },
  ornament: { width: 48, height: 2, borderRadius: 1, marginBottom: 6 },
  partido: { flexDirection: 'row', gap: 10, alignSelf: 'stretch' },
  termine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderRadius: 16,
    paddingHorizontal: 18,
    minHeight: 58,
  },
  siguiente: {
    borderRadius: 16,
    minHeight: 58,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'stretch',
  },
  sigOver: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    opacity: 0.75,
  },
  sigTitulo: { fontSize: 18, fontFamily: serif, marginTop: 1 },
  franja: {
    alignSelf: 'stretch',
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 6,
  },
  franjaFila: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  leido: { fontSize: 14, fontWeight: '700' },
  week: { flexDirection: 'row', gap: 4 },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5 },
  small: { fontSize: 12 },
  bar: { height: 4, borderRadius: 2, alignSelf: 'stretch', overflow: 'hidden' },
  barFill: { height: 4, borderRadius: 2 },
  fila: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 9,
    marginTop: 4,
  },
  card: {
    alignSelf: 'stretch',
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
  },
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icono: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  over: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  titulo: { fontFamily: serif, fontSize: 18, lineHeight: 24 },
  pregunta: { fontFamily: serif, fontSize: 17, lineHeight: 25, marginTop: 6 },
  accion: { marginTop: 8 },
  accionFila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignSelf: 'stretch',
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    minHeight: 36,
    justifyContent: 'center',
  },
  chipTexto: { fontSize: 13.5, fontWeight: '600' },
  fondo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' },
  hoja: {
    position: 'absolute',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    paddingBottom: 24,
    gap: 10,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: -4 },
    elevation: 10,
  },
  hojaTel: {
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
  },
  hojaAncha: { top: '18%', alignSelf: 'center', width: 440, borderRadius: 18 },
  agarre: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    marginBottom: 4,
  },
  hojaTitulo: {
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 4,
    paddingHorizontal: 4,
    fontFamily: serif,
  },
  filaHoja: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  filaIcono: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filaTitulo: { fontSize: 15, fontWeight: '700' },
  filaDetalle: { fontSize: 12.5, marginTop: 1, lineHeight: 17 },
});
