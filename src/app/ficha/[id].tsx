// /ficha/h1732-david: ficha de una persona o un lugar de la Biblia (STEPBible TIPNR): quién fue, su familia, cuándo
// vivió, dónde, sus versículos clave y en qué libros aparece. Junta las genealogías, los mapas y la línea de tiempo.
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, type ReactNode, createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, type StyleProp, StyleSheet, Text, View, type ViewStyle, useWindowDimensions } from 'react-native';

import Appear from '@/components/Appear';
import ImagenCommons from '@/components/ImagenCommons';
import { Rich } from '@/components/Commentary';
import { Icono } from '@/components/FichaChips';
import Retrato from '@/components/Retrato';
import SignificadoNombre, { formaCorta } from '@/components/SignificadoNombre';
import { ArrowDownIcon, ChevronDownIcon, ChevronRightIcon, ChevronUpIcon, ClockIcon, LampIcon, StarIcon, TreeIcon } from '@/components/icons';
import PlaceMap from '@/components/PlaceMap';
import Svg, { Defs, LinearGradient as SvgGradient, Rect, Stop } from 'react-native-svg';
import { Book, Place, formatRef, getBooks, parseRef } from '@/lib/data';
import {
  FUENTE_FICHAS,
  type Lecciones,
  Ficha,
  FichaRef,
  LugarRef,
  epocaDe,
  fichaHref,
  fichaId,
  getDescripcion,
  getFicha,
  traducirFicha,
} from '@/lib/fichas';
import { ERAS, REGION_COLORS, esCorriente, eventosDe, fechaEvento, fechaPeriodo, rango } from '@/lib/historia';
import { verseHref } from '@/lib/routes';
import { huella, huellaLugar } from '@/lib/sellos';
import { Colors, isDark, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t as tr } from '@/lib/i18n';
/** Libros que se muestran antes de «Ver todos». */
const LIBROS_CORTO = 6;
const JESUS = 'g2424g';

export default function FichaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const fid = fichaId(String(id));
  const colors = useColors();
  const ancho = useWindowDimensions().width;
  const wide = ancho >= 1000;
  // Índice de la ficha en el teléfono: dónde empieza cada sección, para saltar con un toque
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [posiciones, setPosiciones] = useState<Record<string, { y: number; h: number }>>({});
  const marca = (clave: string) => (e: { nativeEvent: { layout: { y: number; height: number } } }) => {
    const { y, height } = e.nativeEvent.layout;
    setPosiciones((p) => (p[clave]?.y === y && p[clave]?.h === height ? p : { ...p, [clave]: { y, h: height } }));
  };
  // Lo cargado va con su id: al pasar de una ficha a otra no se ve la anterior
  const [loaded, setLoaded] = useState<{ id: string; ficha?: Ficha; error?: string } | null>(null);
  const [books, setBooks] = useState<Book[]>([]);

  useEffect(() => {
    getFicha(fid).then(
      (ficha) => setLoaded({ id: fid, ficha }),
      (e) =>
        setLoaded({
          id: fid,
          error: e instanceof Error && /404/.test(e.message) ? 'No encontramos esta ficha.' : 'No se pudo cargar la ficha.',
        }),
    );
    getBooks().then(setBooks, () => {});
  }, [fid]);
  const ficha = loaded?.id === fid ? loaded.ficha : undefined;
  const error = loaded?.id === fid ? loaded.error : undefined;
  // El pasaporte de Mis sellos: cada lugar visitado y cada persona conocida
  useEffect(() => {
    if (!ficha) return;
    if (ficha.tipo === 'l') huellaLugar(ficha.nombre);
    else if (ficha.tipo !== 'g') huella('persona', ficha.id);
  }, [ficha]);

  const go = (href: string) => navigate(() => router.push(href as never), 'forward');
  const open = (r: { id: string; nombre: string }) => go(fichaHref(r));
  const openRef = (ref: string) => {
    const { start } = parseRef(ref);
    go(verseHref(start.book, start.chapter, start.verse));
  };

  if (error) return <Text style={[styles.message, { color: colors.muted }]}>{error}</Text>;
  if (!ficha) return <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />;

  const lugar = ficha.tipo === 'l';
  const descripcion = <Descripcion ficha={ficha} books={books} colors={colors} onRef={openRef} />;
  const claves = ficha.claves.length > 0 && (
    <Section title={tr('Versículos clave')} colors={colors}>
      {ficha.claves.map(([ref, text]) => (
        <Pressable
          key={ref}
          onPress={() => openRef(ref)}
          style={({ pressed }) => [styles.verse, { borderColor: colors.accent }, pressed && styles.pressed]}
          accessibilityRole="link"
        >
          <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>{books.length ? formatRef(ref, books) : ref}</Text>
          <Text style={[styles.verseText, { color: colors.text }]} numberOfLines={4}>
            {text}
            {ref.includes('-') ? ' …' : ''}
          </Text>
        </Pressable>
      ))}
    </Section>
  );
  const lecciones = ficha.lecciones && <LeccionesVida ficha={ficha} lecciones={ficha.lecciones} books={books} colors={colors} onRef={openRef} />;
  const apariciones = <Apariciones ficha={ficha} books={books} colors={colors} onVerse={openRef} />;
  const contexto = (
    <>
      {lugar ? <MapaLugar ficha={ficha} colors={colors} onOpen={open} /> : <Epoca ficha={ficha} colors={colors} onGo={go} />}
      {!lugar && <Familia ficha={ficha} colors={colors} onOpen={open} onTree={go} />}
      {!lugar && !!ficha.lugares?.length && (
        <Section title={tr('Lugares de su historia')} colors={colors} hint={tr('Los que más se nombran con esta persona. Toca uno para ver su ficha.')}>
          <LugaresMapa ficha={ficha} colors={colors} onOpen={open} />
        </Section>
      )}
      {lugar && <Gente title={tr('Fundado por')} people={ficha.fundador} colors={colors} onOpen={open} />}
      {lugar && <Gente title={tr('Vivieron aquí')} people={ficha.habitantes} colors={colors} onOpen={open} />}
      <Gente
        title={lugar ? tr('Personas de este lugar') : tr('Aparece con')}
        hint={lugar ? tr('Las que más se nombran en los mismos versículos.') : tr('Otras personas que se nombran en los mismos versículos.')}
        people={lugar ? ficha.personas : ficha.junto}
        colors={colors}
        onOpen={open}
      />
    </>
  );

  return (
    <Libro.Provider value={!!ficha.retrato}>
    <ScrollView ref={scroll} style={{ backgroundColor: colors.background }} contentContainerStyle={[styles.content, wide && styles.contentWide]}>
      {/* Con retrato el nombre ya está en grande en la lámina: la barra no lo repite */}
      <Stack.Screen options={{ title: ficha.nombre.split(' (')[0], headerTitle: ficha.retrato ? '' : undefined, headerTransparent: !!ficha.retrato, headerShadowVisible: !ficha.retrato, ...(ficha.retrato ? { headerStyle: { backgroundColor: 'transparent' } } : {}) }} />
      {ficha.retrato ? (
        <Portada ficha={ficha} colors={colors} wide={wide} ancho={ancho} books={books} onRef={openRef} />
      ) : (
        <Hero ficha={ficha} colors={colors} wide={wide} books={books} onRef={openRef} />
      )}
      {wide ? (
        <View style={styles.columns}>
          <View style={{ flex: 1.15 }}>
            {lecciones}
            {descripcion}
            {claves}
            {apariciones}
          </View>
          <View style={{ flex: 1 }}>{contexto}</View>
        </View>
      ) : (
        <>
          {ficha.retrato && (
            <Indice
              secciones={SECCIONES.filter((x) => (posiciones[x.clave]?.h ?? 0) > 0)}
              colors={colors}
              onIr={(clave) => scroll.current?.scrollTo({ y: Math.max(0, posiciones[clave].y - 8), animated: true })}
            />
          )}
          <View onLayout={marca('lecciones')}>{lecciones}</View>
          <View onLayout={marca('quien')}>{descripcion}</View>
          <View onLayout={marca('claves')}>{claves}</View>
          <View onLayout={marca('contexto')}>{contexto}</View>
          <View onLayout={marca('apariciones')}>{apariciones}</View>
        </>
      )}
      <Text style={[styles.source, { color: colors.muted }]}>
        {FUENTE_FICHAS}
        {ficha.genealogia ? ' Árbol familiar: Theographic Bible Metadata (CC BY-SA 4.0).' : ''}
        {ficha.mapa || ficha.lugares?.length ? ' Ubicaciones: OpenBible.info (CC BY 4.0).' : ''}
      </Text>
    </ScrollView>
    </Libro.Provider>
  );
}

const toPlace = (l: LugarRef): Place => ({ ...l, name: l.nombre, en: '', type: '', alt: [], verses: [] });

/** Los lugares con la misma identidad entre pintadas: si no, el mapa se recalculaba entero cada vez que la ficha se
 * volvía a pintar (al medir sus secciones, al cargar los libros…). */
function LugaresMapa({ ficha, colors, onOpen }: { ficha: Ficha; colors: Colors; onOpen: (r: { id: string; nombre: string }) => void }) {
  const places = useMemo(() => (ficha.lugares ?? []).map(toPlace), [ficha]);
  return (
    <PlaceMap
      places={places}
      colors={colors}
      height={260}
      onOpen={(pid) => {
        const l = ficha.lugares?.find((x) => x.id === pid);
        if (l) onOpen(l);
      }}
    />
  );
}

/** Antetítulo, nombre y la línea breve sin repetir lo que ya dice el antetítulo («Rey, hijo de Isaí» -> «Hijo de Isaí»). */
function cabecera(ficha: Ficha) {
  const lugar = ficha.tipo === 'l';
  const kicker = lugar ? (ficha.clase ?? 'Lugar') : ficha.tipo === 'g' ? 'Pueblo' : ficha.rol ?? (ficha.tipo === 'f' ? 'Mujer de la Biblia' : 'Personaje');
  const [nombre, aparte] = ficha.nombre.split(' (');
  const quitar = [ficha.rol, ficha.clase].find((p) => p && ficha.breve.startsWith(p));
  const resto = quitar ? ficha.breve.slice(quitar.length).replace(/^,\s*/, '').trim() : ficha.breve;
  return { lugar, kicker, nombre, aparte, breve: resto.charAt(0).toUpperCase() + resto.slice(1) };
}

function Hero({ ficha, colors, wide, books, onRef }: { ficha: Ficha; colors: Colors; wide: boolean; books: Book[]; onRef: (ref: string) => void }) {
  const { lugar, kicker, nombre, aparte, breve } = cabecera(ficha);
  const libros = ficha.citas.length;
  return (
    <Appear>
      {ficha.foto && <Foto foto={ficha.foto} nombre={nombre} colors={colors} height={wide ? 320 : 210} />}
      <View style={styles.hero}>
        {ficha.retrato ? (
          <Retrato id={ficha.id} tipo={ficha.tipo} nombre={nombre} colors={colors} size={wide ? 128 : 96} />
        ) : (
          <Icono tipo={ficha.tipo} nombre={nombre} colors={colors} size={64} />
        )}
        <View style={{ flex: 1 }}>
          <Text style={[styles.kicker, { color: colors.accent }]}>{kicker.toUpperCase()}</Text>
          <Text style={[styles.title, { color: colors.text }]}>
            {nombre}
            {aparte ? <Text style={{ color: colors.muted, fontSize: 20 }}> ({aparte}</Text> : null}
          </Text>
          {!!breve && <Text style={{ color: colors.muted, fontSize: 15, lineHeight: 21 }}>{breve}</Text>}
        </View>
      </View>
      {(ficha.original.length > 0 || ficha.otros.length > 0) && (
        <View style={styles.names}>
          {ficha.original.map(([o]) => (
            <NombreOriginal key={o} ficha={ficha} forma={o} nombre={nombre} style={[styles.namePill, { backgroundColor: colors.accentSoft }]}>
              <Text style={{ color: colors.greek, fontSize: 16 }}>{o}</Text>
            </NombreOriginal>
          ))}
          {ficha.otros.filter((o) => !ficha.nombre.includes(o)).slice(0, 5).map((o) => (
            <View key={o} style={[styles.namePill, { borderColor: colors.border, borderWidth: 1 }]}>
              <Text style={{ color: colors.text, fontFamily: serif, fontSize: 14 }}>{o}</Text>
            </View>
          ))}
        </View>
      )}
      {(ficha.aspecto || ficha.retrato) && <Aspecto ficha={ficha} books={books} colors={colors} onRef={onRef} />}
      <View style={styles.stats}>
        <Stat value={ficha.menciones} label={ficha.menciones === 1 ? 'versículo' : 'versículos'} colors={colors} />
        <Stat value={libros} label={libros === 1 ? 'libro' : 'libros'} colors={colors} />
        {lugar ? (
          <Stat text={ficha.mapa ? (ficha.mapa.conf >= 800 ? tr('Segura') : ficha.mapa.conf >= 500 ? tr('Probable') : tr('Discutida')) : '—'} label={tr('ubicación')} colors={colors} />
        ) : (
          <Stat text={ficha.tribu?.replace(/^(Tribu|Pueblo) de /, '') ?? ficha.epoca?.replace(/^(El|La|Los) /, '') ?? '—'} label={ficha.tribu ? (ficha.tribu.startsWith('Tribu') ? 'tribu' : 'pueblo') : 'época'} colors={colors} />
        )}
      </View>
    </Appear>
  );
}

/** El nombre hebreo o griego de la ficha: al tocarlo se abre lo que significa. Sin significado no se puede tocar. */
function NombreOriginal({ ficha, forma, nombre, style, children }: { ficha: Ficha; forma: string; nombre: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  if (!ficha.original.find((o) => o[0] === forma)?.[4]) return <View style={style}>{children}</View>;
  return (
    <>
      <Pressable
        onPress={() => setAbierto(true)}
        hitSlop={8}
        style={({ pressed }) => [style, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={tr('Qué significa el nombre {nombre}', { nombre })}
      >
        {children}
      </Pressable>
      {abierto && <SignificadoNombre ficha={ficha} forma={forma} nombre={nombre} onClose={() => setAbierto(false)} />}
    </>
  );
}

/** Las secciones a las que salta el índice de la ficha (solo las que tienen algo). */
const SECCIONES = [
  { clave: 'lecciones', titulo: 'Lecciones' },
  { clave: 'quien', titulo: 'Quién fue' },
  { clave: 'claves', titulo: 'Versículos clave' },
  { clave: 'contexto', titulo: 'Época y familia' },
  { clave: 'apariciones', titulo: 'Dónde aparece' },
];

function Indice({ secciones, colors, onIr }: { secciones: typeof SECCIONES; colors: Colors; onIr: (clave: string) => void }) {
  if (secciones.length < 2) return null;
  return (
    <View style={[styles.indiceLibro, { borderColor: colors.border }]}>
      <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '800', letterSpacing: 2, marginBottom: 6 }}>{tr('EN ESTA PÁGINA')}</Text>
      <View style={styles.indiceFila}>
        {secciones.map((x, n) => (
          <Pressable
            key={x.clave}
            onPress={() => onIr(x.clave)}
            hitSlop={6}
            style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`Ir a ${x.titulo}`}
          >
            <Text style={{ color: colors.warm, fontFamily: serif, fontSize: 13 }}>{['I', 'II', 'III', 'IV', 'V'][n]}</Text>
            <Text style={{ color: colors.text, fontFamily: serif, fontSize: 17, textDecorationLine: 'underline', textDecorationColor: colors.border }}>{x.titulo}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** La portada de un personaje con retrato, como la lámina de un libro ilustrado: la acuarela a sangre que se funde
 * con la página, el nombre encima, su nombre original y una línea de datos como la ficha de un museo. */
function Portada({ ficha, colors, wide, ancho, books, onRef }: { ficha: Ficha; colors: Colors; wide: boolean; ancho: number; books: Book[]; onRef: (ref: string) => void }) {
  const { kicker, nombre, aparte, breve } = cabecera(ficha);
  const libros = ficha.citas.length;
  const otros = ficha.otros.filter((o) => !ficha.nombre.includes(o)).slice(0, 3);
  const datos = [
    ficha.tribu,
    `${ficha.menciones.toLocaleString('es')} ${ficha.menciones === 1 ? 'versículo' : 'versículos'}`,
    `${libros} ${libros === 1 ? 'libro' : 'libros'}`,
  ].filter(Boolean) as string[];
  const lado = wide ? 460 : Math.min(ancho, 560);
  const texto = (
    <View style={[wide ? { flex: 1, paddingVertical: 24 } : { paddingHorizontal: 4, marginTop: -lado * 0.2 }]}>
      <Text style={[styles.kicker, { color: colors.warm, letterSpacing: 2.4 }]}>
        {kicker.toUpperCase()}
        {ficha.epoca ? <Text style={{ color: colors.muted }}>{`   ·   ${ficha.epoca.toUpperCase()}`}</Text> : null}
      </Text>
      <Text style={[styles.portadaNombre, { color: colors.text, fontSize: wide ? 64 : 50, lineHeight: wide ? 68 : 54 }]}>
        {nombre}
        {aparte ? <Text style={{ color: colors.muted, fontSize: 22, fontWeight: '400' }}> ({aparte}</Text> : null}
      </Text>
      {(ficha.original.length > 0 || otros.length > 0) && (
        <View style={styles.nombresOriginales}>
          {ficha.original.map(([o]) => (
            <NombreOriginal key={o} ficha={ficha} forma={o} nombre={nombre}>
              <Text style={[{ color: colors.greek, fontSize: 21, lineHeight: 30 }, !!ficha.original.find((x) => x[0] === o)?.[4] && styles.subrayado]}>{formaCorta(o)}</Text>
            </NombreOriginal>
          ))}
          {otros.map((o) => (
            <Text key={o} style={{ color: colors.muted, fontFamily: serif, fontStyle: 'italic', fontSize: 17, lineHeight: 30 }}>
              {o}
            </Text>
          ))}
        </View>
      )}
      {!!breve && <Text style={{ color: colors.text, fontFamily: serif, fontSize: 19, lineHeight: 27, marginTop: 12 }}>{breve}.</Text>}
      <View style={[styles.ficheta, { borderColor: colors.text }]}>
        {datos.map((d, i) => (
          <Text key={d} style={{ color: colors.muted, fontSize: 11.5, fontWeight: '700', letterSpacing: 1.1 }}>
            {i > 0 ? <Text style={{ color: colors.warm }}>{'  ✦  '}</Text> : null}
            {d.toUpperCase()}
          </Text>
        ))}
      </View>
      {wide && <Aspecto ficha={ficha} books={books} colors={colors} onRef={onRef} />}
    </View>
  );
  return (
    <Appear>
      <View style={wide ? { flexDirection: 'row', gap: 48, alignItems: 'center', marginTop: 8 } : { marginHorizontal: -16, marginTop: -16 }}>
        <View style={[{ width: lado, height: lado }, !wide && { alignSelf: 'center' }]}>
          <Retrato id={ficha.id} tipo={ficha.tipo} nombre={nombre} colors={colors} size={lado} radio={wide ? 4 : 0} />
          <Fundido colors={colors} hacia={wide ? 'derecha' : 'abajo'} fuerte={isDark(colors)} />
        </View>
        {!wide && <View style={{ paddingHorizontal: 16 }}>{texto}</View>}
        {wide && texto}
      </View>
      {!wide && <Aspecto ficha={ficha} books={books} colors={colors} onRef={onRef} />}
    </Appear>
  );
}

/** El borde de la acuarela se funde con el papel de la página (abajo en el teléfono, a la derecha en escritorio). */
function Fundido({ colors, hacia, fuerte }: { colors: Colors; hacia: 'abajo' | 'derecha'; fuerte: boolean }) {
  // En el tema oscuro el papel claro de la acuarela se nota más: sus bordes se funden del todo con la noche
  const abajo = hacia === 'abajo';
  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
      <Defs>
        <SvgGradient id={`fundido-${hacia}`} x1="0" y1="0" x2={abajo ? '0' : '1'} y2={abajo ? '1' : '0'}>
          <Stop offset="0" stopColor={colors.background} stopOpacity={fuerte ? '1' : '0'} />
          <Stop offset={fuerte ? '0.26' : '0.01'} stopColor={colors.background} stopOpacity="0" />
          <Stop offset={abajo ? '0.45' : '0.6'} stopColor={colors.background} stopOpacity="0" />
          <Stop offset={abajo ? '0.8' : '0.92'} stopColor={colors.background} stopOpacity="0.85" />
          <Stop offset="1" stopColor={colors.background} stopOpacity="1" />
        </SvgGradient>
        <SvgGradient id={`fundido-${hacia}-b`} x1="0" y1="0" x2={abajo ? '1' : '0'} y2={abajo ? '0' : '1'}>
          <Stop offset="0" stopColor={colors.background} stopOpacity={fuerte ? '1' : '0.5'} />
          <Stop offset={fuerte ? '0.28' : '0.08'} stopColor={colors.background} stopOpacity="0" />
          <Stop offset={fuerte ? '0.72' : '0.92'} stopColor={colors.background} stopOpacity="0" />
          <Stop offset="1" stopColor={colors.background} stopOpacity={fuerte ? '1' : '0.5'} />
        </SvgGradient>
      </Defs>
      <Rect x="0" y="0" width="100" height="100" fill={`url(#fundido-${hacia}-b)`} />
      <Rect x="0" y="0" width="100" height="100" fill={`url(#fundido-${hacia})`} />
    </Svg>
  );
}

/** «Así lo describe la Biblia» como una cita de libro, y si el retrato es imaginado, que se sepa. */
function Aspecto({ ficha, books, colors, onRef }: { ficha: Ficha; books: Book[]; colors: Colors; onRef: (ref: string) => void }) {
  const a = ficha.aspecto;
  const nota = a
    ? tr('El retrato es una acuarela imaginada a partir de este texto y de su época.')
    : ficha.id === JESUS
      ? tr('La Biblia no describe su rostro, y no lo imaginamos: la acuarela lo muestra de espaldas, a la orilla del mar de Galilea.')
      : tr('La Biblia no describe su rostro: el retrato es una acuarela imaginada según su época y su historia.');
  if (!a) return ficha.retrato ? <Text style={[styles.notaRetrato, { color: colors.muted }]}>{nota}</Text> : null;
  const cita = books.length ? formatRef(a.ref, books) : a.ref;
  return (
    <View style={styles.aspecto}>
      <Text style={[styles.comillas, { color: colors.warm }]}>“</Text>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700', letterSpacing: 2 }}>{tr('ASÍ LO DESCRIBE LA BIBLIA')}</Text>
        <Text style={{ color: colors.text, fontFamily: serif, fontStyle: 'italic', fontSize: 23, lineHeight: 32, marginTop: 6 }}>{a.t}</Text>
        <Pressable onPress={() => onRef(a.ref)} accessibilityRole="link" accessibilityLabel={`Leer ${cita}`} style={({ pressed }) => [{ marginTop: 10, alignSelf: 'stretch' }, pressed && styles.pressed]}>
          <Text style={{ color: colors.muted, fontFamily: serif, fontSize: 14.5, lineHeight: 21 }} numberOfLines={3}>
            <Text style={{ color: colors.warm, fontWeight: '700' }}>{cita}</Text>
            {'  '}«{a.v}»
          </Text>
        </Pressable>
        {ficha.retrato && <Text style={[styles.notaRetrato, { color: colors.muted, marginTop: 10 }]}>{nota}</Text>}
      </View>
    </View>
  );
}

function Foto({ foto, nombre, colors, height }: { foto: NonNullable<Ficha['foto']>; nombre: string; colors: Colors; height: number }) {
  return (
    <View style={[styles.photo, { backgroundColor: colors.accentSoft }]}>
      <ImagenCommons url={foto.img} style={{ width: '100%', height }} resizeMode="cover" accessibilityLabel={`Foto de la zona de ${nombre}`} />
      <Text
        style={[styles.photoCredit, { color: colors.muted }]}
        onPress={() => Linking.openURL(foto.page)}
        accessibilityRole="link"
      >
        Foto actual de la zona{foto.author ? ` · ${foto.author}` : ''} · {foto.license} · Wikimedia Commons
      </Text>
    </View>
  );
}

function Stat({ value, text, label, colors }: { value?: number; text?: string; label: string; colors: Colors }) {
  return (
    <View style={[styles.stat, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      <Text style={{ color: colors.text, fontFamily: serif, fontSize: text ? 17 : 22, fontWeight: '600', lineHeight: 28 }} numberOfLines={1}>
        {text ?? value?.toLocaleString('es')}
      </Text>
      <Text style={{ color: colors.muted, fontSize: 11 }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** En la ficha con retrato (la lámina de libro) las secciones son capítulos de página, no tarjetas. */
const Libro = createContext(false);

function Section({ title, hint, colors, children, right }: { title: string; hint?: string; colors: Colors; children: ReactNode; right?: ReactNode }) {
  const libro = useContext(Libro);
  return (
    <Appear style={libro ? [styles.capitulo, { borderColor: colors.text }] : [styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      <View style={styles.sectionHead}>
        <Text style={[styles.h2, { color: colors.text }, libro && styles.h2Libro]}>{title}</Text>
        {right}
      </View>
      {!!hint && <Text style={[styles.hint, { color: colors.muted }]}>{hint}</Text>}
      {children}
    </Appear>
  );
}

type Desc = { state: 'cargando' } | { state: 'traduciendo'; texto: string } | { state: 'listo'; texto: string } | { state: 'error'; message: string };

/** La descripción de STEPBible en español: la ya traducida, o se traduce ahora (una vez para todos). */
function Descripcion(props: { ficha: Ficha; books: Book[]; colors: Colors; onRef: (ref: string) => void }) {
  // Cada intento vuelve a montar el cuerpo, que empieza cargando
  const [intento, setIntento] = useState(0);
  if (!props.ficha.en) return null;
  return <DescripcionCuerpo key={`${props.ficha.id}-${intento}`} {...props} onRetry={() => setIntento((n) => n + 1)} />;
}

function DescripcionCuerpo({
  ficha,
  books,
  colors,
  onRef,
  onRetry,
}: {
  ficha: Ficha;
  books: Book[];
  colors: Colors;
  onRef: (ref: string) => void;
  onRetry: () => void;
}) {
  const [desc, setDesc] = useState<Desc>(ficha.es ? { state: 'listo', texto: ficha.es } : { state: 'cargando' });

  useEffect(() => {
    if (ficha.es) return;
    let live = true;
    const controller = new AbortController();
    getDescripcion(ficha.id)
      .then(({ texto }) => {
        if (texto) return texto;
        if (live) setDesc({ state: 'traduciendo', texto: '' });
        return traducirFicha(ficha.id, (t) => live && setDesc({ state: 'traduciendo', texto: t }), controller.signal).then((r) => r.texto);
      })
      .then((texto) => live && setDesc({ state: 'listo', texto }))
      .catch((e) => live && !controller.signal.aborted && setDesc({ state: 'error', message: e instanceof Error ? e.message : tr('No se pudo traducir la descripción.') }));
    return () => {
      live = false;
      controller.abort();
    };
  }, [ficha.id, ficha.es]);

  const lugar = ficha.tipo === 'l';
  return (
    <Section title={lugar ? 'Qué fue' : ficha.tipo === 'g' ? 'Quiénes fueron' : 'Quién fue'} colors={colors}>
      {desc.state === 'cargando' && <Placeholder colors={colors} />}
      {desc.state === 'traduciendo' && (
        <>
          {desc.texto ? <Rich text={desc.texto} books={books} colors={colors} onRef={onRef} /> : <Placeholder colors={colors} />}
          <View style={styles.translating}>
            <ActivityIndicator color={colors.accent} size="small" />
            <Text style={{ color: colors.muted, fontSize: 13, marginLeft: 8, flex: 1 }}>
              {tr('Traduciendo la descripción al español. Queda guardada para todos.')}
            </Text>
          </View>
        </>
      )}
      {desc.state === 'listo' && <Rich text={desc.texto} books={books} colors={colors} onRef={onRef} />}
      {desc.state === 'error' && (
        <View>
          <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>{desc.message}</Text>
          <Pressable
            onPress={onRetry}
            style={({ pressed }) => [styles.secondary, { borderColor: colors.accent }, pressed && styles.pressed]}
          >
            <Text style={{ color: colors.accent, fontWeight: '700' }}>{tr('Intentar de nuevo')}</Text>
          </Pressable>
        </View>
      )}
      <Text style={[styles.credit, { color: colors.muted }]}>{tr('Descripción de STEPBible (Tyndale House), traducida con IA.')}</Text>
    </Section>
  );
}

/** El tono de las caídas: un óxido apagado, que se lea como sombra sin gritar. */
const sombra = (c: Colors) => (isDark(c) ? '#D9937F' : '#8E3F2C');

/** Su vida como un camino: virtudes y caídas en el orden en que las cuenta la Biblia, y al final lo que nos deja. */
function LeccionesVida({ ficha, lecciones, books, colors, onRef }: { ficha: Ficha; lecciones: Lecciones; books: Book[]; colors: Colors; onRef: (ref: string) => void }) {
  const nombre = ficha.nombre.split(' (')[0].split(',')[0];
  const orden = (ref: string) => {
    const { start } = parseRef(ref);
    const b = books.findIndex((x) => x.id === start.book);
    return (b < 0 ? 99 : b) * 1e6 + start.chapter * 1e3 + start.verse;
  };
  const camino = [
    ...lecciones.virtudes.map((l) => ({ ...l, clase: 'virtud' as const })),
    ...lecciones.caidas.map((l) => ({ ...l, clase: 'caida' as const })),
  ].sort((x, y) => orden(x.ref) - orden(y.ref));
  const cita = (ref: string) => (books.length ? formatRef(ref, books) : ref);
  return (
    <Appear style={{ marginTop: 36 }}>
      <Text style={[styles.kicker, { color: colors.warm, letterSpacing: 2.4 }]}>{tr('LECCIONES DE SU VIDA')}</Text>
      <Text style={[styles.tituloCamino, { color: colors.text }]}>{lecciones.caidas.length ? tr('Luces y sombras de {nombre}', { nombre }) : tr('El camino de {nombre}', { nombre })}</Text>
      <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 6 }}>{tr('En el orden en que lo cuenta la Biblia. Toca la cita para leerla.')}</Text>
      <View style={{ marginTop: 22 }}>
        {camino.map((l, i) => {
          const virtud = l.clase === 'virtud';
          const tono = virtud ? colors.warm : sombra(colors);
          const ultimo = i === camino.length - 1;
          // Dos lecciones del mismo versículo: el texto se lee una sola vez
          const repetido = i > 0 && camino[i - 1].ref === l.ref;
          return (
            <View key={l.t} style={styles.paso}>
              <View style={styles.riel}>
                <View style={[styles.nodo, virtud ? { backgroundColor: colors.warmSoft, borderColor: tono } : { backgroundColor: colors.background, borderColor: tono }]}>
                  {virtud ? <StarIcon color={tono} size={13} filled /> : <ArrowDownIcon color={tono} size={13} />}
                </View>
                {!ultimo && <View style={[styles.linea, { backgroundColor: colors.border }]} />}
              </View>
              <View style={{ flex: 1, paddingBottom: ultimo ? 0 : 26 }}>
                <Text style={{ fontSize: 11, fontWeight: '800', letterSpacing: 1.6 }}>
                  <Text style={{ color: tono }}>{virtud ? 'VIRTUD' : 'CAÍDA'}</Text>
                  <Text style={{ color: colors.muted }}>{'   '}{cita(l.ref).toUpperCase()}</Text>
                </Text>
                <Text style={{ color: colors.text, fontFamily: serif, fontSize: 19, lineHeight: 27, marginTop: 4 }}>{l.t}</Text>
                {!repetido && (
                <Pressable
                  onPress={() => onRef(l.ref)}
                  accessibilityRole="link"
                  accessibilityLabel={`Leer ${cita(l.ref)}`}
                  style={({ pressed }) => [styles.versoCamino, { borderColor: tono }, pressed && styles.pressed]}
                >
                  <Text style={{ color: colors.muted, fontFamily: serif, fontStyle: 'italic', fontSize: 15, lineHeight: 22 }} numberOfLines={3}>
                    «{l.v}»
                  </Text>
                </Pressable>
                )}
              </View>
            </View>
          );
        })}
      </View>
      {lecciones.aprender.length > 0 && (
        <View style={[styles.legado, { backgroundColor: colors.warmSoft }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <LampIcon color={colors.warm} size={16} />
            <Text style={{ color: colors.warm, fontSize: 11, fontWeight: '800', letterSpacing: 2 }}>{tr('LO QUE NOS DEJA')}</Text>
          </View>
          {lecciones.aprender.map((l, n) => (
            <View key={l.t} style={[styles.legadoFila, n > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.warm + '55' }]}>
              <Text style={[styles.legadoNum, { color: colors.warm }]}>{n + 1}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontFamily: serif, fontSize: 18, lineHeight: 26 }}>{l.t}</Text>
                <Pressable onPress={() => onRef(l.ref)} accessibilityRole="link" accessibilityLabel={`Leer ${cita(l.ref)}`} style={({ pressed }) => [{ marginTop: 4, alignSelf: 'flex-start' }, pressed && styles.pressed]}>
                  <Text style={{ color: colors.warm, fontWeight: '700', fontSize: 13 }}>{cita(l.ref)} →</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      )}
    </Appear>
  );
}

function Placeholder({ colors }: { colors: Colors }) {
  return (
    <View style={{ gap: 8, paddingVertical: 4 }}>
      {[1, 0.94, 0.98, 0.6].map((w, i) => (
        <View key={i} style={{ height: 12, borderRadius: 6, width: `${w * 100}%`, backgroundColor: colors.accentSoft }} />
      ))}
    </View>
  );
}

/** Cuándo vivió: los periodos de la línea de tiempo, una franja con las eras y qué pasaba en el mundo. */
function Epoca({ ficha, colors, onGo }: { ficha: Ficha; colors: Colors; onGo: (href: string) => void }) {
  const epoca = useMemo(() => epocaDe(ficha), [ficha]);
  if (!epoca?.periodos.length) {
    if (!ficha.epoca) return null;
    return (
      <Section title={tr('Época')} colors={colors}>
        <Text style={{ color: colors.text, fontFamily: serif, fontSize: 17 }}>{ficha.epoca}</Text>
      </Section>
    );
  }
  const { periodos } = epoca;
  const desde = Math.min(...periodos.map((p) => p.desde));
  const hasta = Math.max(...periodos.map((p) => p.hasta));
  const central = periodos[Math.floor((periodos.length - 1) / 2)];
  // Sin los imperios y culturas de siglos (siempre aparecerían los mismos)
  const eventos = eventosDe({ ...central, desde, hasta }, 8).filter((e) => !esCorriente(e)).slice(0, 3);
  return (
    <Section
      title={tr('Cuándo vivió')}
      colors={colors}
      right={
        <View style={[styles.datePill, { backgroundColor: colors.accent }]}>
          <Text style={{ color: colors.surface, fontSize: 12, fontWeight: '700' }}>{rango(desde, hasta, desde < -1000)}</Text>
        </View>
      }
    >
      {periodos.map((p) => (
        <View key={p.id} style={styles.periodRow}>
          <ClockIcon color={colors.accent} size={15} />
          <Text style={{ color: colors.text, fontFamily: serif, fontSize: 16, flex: 1 }}>{p.titulo}</Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>{fechaPeriodo(p)}</Text>
        </View>
      ))}
      <EraStrip desde={desde} hasta={hasta} colors={colors} />
      {eventos.length > 0 && (
        <>
          <Text style={[styles.sub, { color: colors.muted }]}>{tr('EN ESOS AÑOS, EN EL MUNDO')}</Text>
          {eventos.map((e) => (
            <View key={e.titulo} style={styles.eventRow}>
              <View style={[styles.eventDot, { backgroundColor: REGION_COLORS[e.region] }]} />
              <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20, flex: 1 }}>
                <Text style={{ fontWeight: '700' }}>{e.titulo}</Text>
                <Text style={{ color: colors.muted }}> · {e.region}, {fechaEvento(e)}</Text>
              </Text>
            </View>
          ))}
        </>
      )}
      <Pressable
        onPress={() => onGo(`/historia?libro=${epoca.libro}&cap=${epoca.capitulo}`)}
        style={({ pressed }) => [styles.secondary, { borderColor: colors.accent }, pressed && styles.pressed]}
        accessibilityRole="link"
      >
        <Text style={{ color: colors.accent, fontWeight: '700' }}>{tr('Ver en la línea de tiempo')}</Text>
      </Pressable>
    </Section>
  );
}

// Para que la franja no la ocupen los milenios de las primeras civilizaciones
const STRIP_FROM = -2200;
const STRIP_TO = ERAS[ERAS.length - 1].hasta;

/** Las eras de la historia bíblica a escala, con la vida de la persona marcada. */
function EraStrip({ desde, hasta, colors }: { desde: number; hasta: number; colors: Colors }) {
  const total = STRIP_TO - STRIP_FROM;
  const pct = (y: number) => `${((Math.max(STRIP_FROM, Math.min(STRIP_TO, y)) - STRIP_FROM) / total) * 100}%` as const;
  const eras = ERAS.filter((e) => e.hasta > STRIP_FROM);
  const actual = eras.find((e) => desde < e.hasta && hasta >= e.desde);
  return (
    <View style={{ marginTop: 14 }} accessibilityLabel={`Línea de tiempo: ${actual?.titulo ?? ''}`}>
      <View style={styles.strip}>
        {eras.map((e) => (
          <View
            key={e.titulo}
            style={{
              flex: Math.min(e.hasta, STRIP_TO) - Math.max(e.desde, STRIP_FROM),
              backgroundColor: e.color,
              opacity: desde < e.hasta && hasta >= e.desde ? 0.95 : 0.25,
            }}
          />
        ))}
        <View style={[styles.mark, { left: pct(desde), width: pct(STRIP_FROM + Math.max(hasta - desde, total * 0.012)), borderColor: colors.text }]} />
      </View>
      <View style={styles.stripLabels}>
        <Text style={{ color: colors.muted, fontSize: 11 }}>{tr('Abraham')}</Text>
        <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>{actual?.titulo}</Text>
        <Text style={{ color: colors.muted, fontSize: 11 }}>{tr('Iglesia')}</Text>
      </View>
    </View>
  );
}

function Familia({ ficha, colors, onOpen, onTree }: { ficha: Ficha; colors: Colors; onOpen: (r: FichaRef) => void; onTree: (href: string) => void }) {
  const f = ficha.familia;
  const libro = useContext(Libro);
  if (!f) return null;
  const groups: [string, FichaRef[]][] = [
    [tr('Padres'), f.padres],
    [ficha.tipo === 'f' ? 'Esposo' : 'Esposas', f.conyuges],
    [tr('Hermanos'), f.hermanos],
    [tr('Hijos'), f.hijos],
  ];
  if (!groups.some(([, g]) => g.length) && !ficha.genealogia) return null;
  return (
    <Section
      title={tr('Familia')}
      colors={colors}
      right={
        ficha.genealogia ? (
          <Pressable
            onPress={() => onTree(`/genealogia/${ficha.genealogia}`)}
            hitSlop={8}
            style={({ pressed }) => [styles.treeLink, { backgroundColor: colors.accentSoft }, pressed && styles.pressed]}
            accessibilityRole="link"
          >
            <TreeIcon color={colors.accent} size={15} />
            <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>{tr('Árbol')}</Text>
          </Pressable>
        ) : undefined
      }
    >
      {groups.map(
        ([title, people]) =>
          people.length > 0 && (
            <View key={title} style={{ marginTop: 6 }}>
              <Text style={[styles.sub, { color: colors.muted }]}>
                {(title === 'Esposas' && people.length === 1 ? 'Esposa' : title).toUpperCase()}
              </Text>
              {libro ? (
                <Nombres people={people} colors={colors} onOpen={onOpen} />
              ) : (
                <Chips
                  people={people}
                  colors={colors}
                  onOpen={onOpen}
                  note={(p) => (ficha.id === JESUS && title === 'Padres' && p.tipo === 'm' ? 'padre legal' : undefined)}
                />
              )}
            </View>
          ),
      )}
    </Section>
  );
}

function Gente({ title, hint, people, colors, onOpen }: { title: string; hint?: string; people?: FichaRef[]; colors: Colors; onOpen: (r: FichaRef) => void }) {
  const libro = useContext(Libro);
  if (!people?.length) return null;
  return (
    <Section title={title} hint={hint} colors={colors}>
      {libro ? <Nombres people={people} colors={colors} onOpen={onOpen} /> : <Chips people={people} colors={colors} onOpen={onOpen} />}
    </Section>
  );
}

/** En la ficha de libro, los nombres van en una línea como en un índice: los primeros y «y N más» para ver el resto. */
function Nombres({ people, colors, onOpen }: { people: FichaRef[]; colors: Colors; onOpen: (r: FichaRef) => void }) {
  const [todos, setTodos] = useState(false);
  const TOPE = 6;
  const vistos = todos ? people : people.slice(0, TOPE);
  const resto = people.length - vistos.length;
  return (
    <Text style={{ fontFamily: serif, fontSize: 18, lineHeight: 30, color: colors.muted, marginTop: 2 }}>
      {vistos.map((p, i) => (
        <Text key={p.id}>
          {i > 0 ? (i === vistos.length - 1 && !resto ? ' y ' : ', ') : ''}
          <Text
            onPress={() => onOpen(p)}
            accessibilityRole="link"
            style={{ color: colors.text, textDecorationLine: 'underline', textDecorationColor: colors.border }}
          >
            {p.nombre.split(' (')[0]}
          </Text>
        </Text>
      ))}
      {resto > 0 && (
        <Text onPress={() => setTodos(true)} accessibilityRole="button" style={{ color: colors.warm, fontWeight: '700' }}>
          {`  y ${resto} más`}
        </Text>
      )}
    </Text>
  );
}

function Chips({ people, colors, onOpen, note }: { people: FichaRef[]; colors: Colors; onOpen: (r: FichaRef) => void; note?: (p: FichaRef) => string | undefined }) {
  return (
    <View style={styles.chips}>
      {people.map((p) => (
        <Pressable
          key={p.id}
          onPress={() => onOpen(p)}
          style={({ pressed }) => [styles.chip, { borderColor: colors.border, backgroundColor: colors.background }, pressed && styles.pressed]}
          accessibilityRole="link"
          accessibilityLabel={p.nombre.split(' (')[0]}
        >
          <Icono tipo={p.tipo} nombre={p.nombre} colors={colors} size={24} />
          <Text style={{ color: colors.text, fontFamily: serif, fontSize: 15 }}>{p.nombre.split(' (')[0]}</Text>
          {!!note?.(p) && <Text style={{ color: colors.muted, fontSize: 12 }}>{note(p)}</Text>}
        </Pressable>
      ))}
    </View>
  );
}

function MapaLugar({ ficha, colors, onOpen }: { ficha: Ficha; colors: Colors; onOpen: (r: { id: string; nombre: string }) => void }) {
  const places = useMemo(() => {
    if (!ficha.mapa) return [];
    const self: Place = { id: ficha.id, name: ficha.nombre.split(' (')[0], en: '', type: ficha.clase ?? '', lon: ficha.mapa.lon, lat: ficha.mapa.lat, conf: ficha.mapa.conf, alt: ficha.mapa.alt, verses: [] };
    // Los lugares nombrados con este, cerca (hasta unos 150 km) para que el mapa no se aleje demasiado
    const near = (ficha.cerca ?? []).filter((c) => Math.hypot(c.lon - self.lon, c.lat - self.lat) < 1.4).map(toPlace);
    return [self, ...near.filter((p) => p.id !== self.id)];
  }, [ficha]);
  const foco = useMemo(() => [ficha.id], [ficha.id]);
  if (!ficha.mapa) {
    return (
      <Section title={tr('Dónde estaba')} colors={colors}>
        <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>{tr('No se conoce su ubicación con suficiente seguridad para ponerla en el mapa.')}</Text>
      </Section>
    );
  }
  return (
    <Section
      title={tr('Dónde estaba')}
      colors={colors}
      hint={ficha.mapa.cercaDe ? tr('Se ubica cerca de {cercaDe}; el punto es el de ese lugar.', { cercaDe: ficha.mapa.cercaDe }) : tr('En gris, otros lugares que se nombran con este. Toca uno para ver su ficha.')}
    >
      <PlaceMap
        places={places}
        colors={colors}
        height={280}
        focusIds={foco}
        onOpen={(pid) => {
          const p = places.find((x) => x.id === pid);
          if (p) onOpen({ id: pid, nombre: p.name });
        }}
      />
    </Section>
  );
}

/** En qué libros aparece, con una barra por libro; al tocar un libro, sus capítulos. */
function Apariciones({ ficha, books, colors, onVerse }: { ficha: Ficha; books: Book[]; colors: Colors; onVerse: (ref: string) => void }) {
  const [todos, setTodos] = useState(false);
  const [abierto, setAbierto] = useState<string | null>(null);
  const filas = useMemo(
    () => ficha.citas.map(([libro, caps]) => ({ libro, caps, n: caps.reduce((s, [, vs]) => s + vs.length, 0) })),
    [ficha],
  );
  if (!books.length) return null;
  const max = Math.max(...filas.map((f) => f.n));
  // Muchas filas: primero los libros donde más aparece, en orden bíblico
  const mostrar = todos || filas.length <= LIBROS_CORTO + 2 ? filas : filas.filter((f) => [...filas].sort((a, b) => b.n - a.n).slice(0, LIBROS_CORTO).includes(f));
  const name = (id: string) => books.find((b) => b.id === id)?.name ?? id;
  return (
    <Section title={tr('Dónde aparece')} colors={colors} hint={tr('Toca un libro para ver sus capítulos.')}>
      {mostrar.map((f) => {
        const on = abierto === f.libro;
        return (
          <View key={f.libro}>
            <Pressable
              onPress={() => setAbierto(on ? null : f.libro)}
              style={({ pressed }) => [styles.bookRow, pressed && styles.pressed]}
              accessibilityRole="button"
              aria-expanded={on}
            >
              <Text style={[styles.bookName, { color: colors.text }]} numberOfLines={1}>
                {name(f.libro)}
              </Text>
              <View style={[styles.barTrack, { backgroundColor: colors.accentSoft }]}>
                <View style={{ width: `${Math.max(4, (f.n / max) * 100)}%`, height: '100%', borderRadius: 4, backgroundColor: colors.accent, opacity: on ? 1 : 0.75 }} />
              </View>
              <Text style={{ color: colors.muted, fontSize: 12, width: 34, textAlign: 'right' }}>{f.n}</Text>
              {on ? <ChevronUpIcon color={colors.muted} size={14} /> : <ChevronDownIcon color={colors.muted} size={14} />}
            </Pressable>
            {on && (
              <View style={[styles.chips, { marginBottom: 10, marginTop: 2 }]}>
                {f.caps.map(([c, vs]) => (
                  <Pressable
                    key={c}
                    onPress={() => onVerse(`${f.libro}.${c}.${vs[0]}`)}
                    style={({ pressed }) => [styles.capChip, { borderColor: colors.border }, pressed && styles.pressed]}
                    accessibilityRole="link"
                    accessibilityLabel={`${name(f.libro)} ${c}, ${vs.length} ${vs.length === 1 ? 'versículo' : 'versículos'}`}
                  >
                    <Text style={{ color: colors.text, fontWeight: '600', fontSize: 13 }}>
                      {c}
                      <Text style={{ color: colors.muted, fontWeight: '400' }}>:{vs.slice(0, 3).join(', ')}{vs.length > 3 ? '…' : ''}</Text>
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        );
      })}
      {mostrar.length < filas.length && (
        <Pressable onPress={() => setTodos(true)} style={styles.more} accessibilityRole="button">
          <Text style={{ color: colors.accent, fontWeight: '700' }}>Ver los {filas.length} libros</Text>
          <ChevronRightIcon color={colors.accent} size={16} />
        </Pressable>
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 64, maxWidth: 760, width: '100%', alignSelf: 'center' },
  contentWide: { maxWidth: 1160, paddingHorizontal: 32 },
  columns: { flexDirection: 'row', gap: 20, alignItems: 'flex-start' },
  message: { textAlign: 'center', marginTop: 40, padding: 16 },
  photo: { borderRadius: 20, overflow: 'hidden', marginBottom: 16 },
  photoCredit: { fontSize: 11, paddingHorizontal: 12, paddingVertical: 6 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 4 },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  title: { fontSize: 32, fontFamily: serif, marginTop: 2, lineHeight: 38 },
  names: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 14 },
  namePill: { borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4 },
  stats: { flexDirection: 'row', gap: 8, marginTop: 16, marginBottom: 4 },
  stat: { flex: 1, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 6, alignItems: 'center' },
  indiceLibro: { marginTop: 34, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 14 },
  indiceFila: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 10 },
  capitulo: { borderTopWidth: 1.5, paddingTop: 14, marginTop: 40 },
  h2Libro: { fontSize: 26, fontWeight: '700', letterSpacing: -0.3 },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, padding: 16, marginTop: 16 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 },
  h2: { fontSize: 20, fontFamily: serif, fontWeight: '600', flexShrink: 1 },
  hint: { fontSize: 13, lineHeight: 18, marginBottom: 10 },
  sub: { fontSize: 11, fontWeight: '700', letterSpacing: 1, marginTop: 12, marginBottom: 8 },
  leccionGrupo: { marginTop: 14 },
  indice: { gap: 8, paddingHorizontal: 16 },
  indicePill: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 7 },
  marco: { borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, padding: 1, shadowOpacity: 0.14, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 4 },
  portadaNombre: { fontFamily: serif, fontWeight: '700', marginTop: 6, letterSpacing: -0.5 },
  subrayado: { textDecorationLine: 'underline', textDecorationStyle: 'dotted' },
  nombresOriginales: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, marginTop: 6 },
  ficheta: { flexDirection: 'row', flexWrap: 'wrap', borderTopWidth: 1.5, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10, marginTop: 18 },
  comillas: { fontFamily: serif, fontSize: 72, lineHeight: 72, marginTop: -6, width: 34 },
  notaRetrato: { fontSize: 12.5, lineHeight: 18 },
  tituloCamino: { fontFamily: serif, fontSize: 30, lineHeight: 36, fontWeight: '700', marginTop: 4, letterSpacing: -0.3 },
  paso: { flexDirection: 'row', gap: 14 },
  riel: { width: 28, alignItems: 'center' },
  nodo: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  linea: { width: 1.5, flex: 1, marginTop: 4, marginBottom: -2 },
  versoCamino: { borderLeftWidth: 2, paddingLeft: 12, marginTop: 10, alignSelf: 'stretch' },
  legado: { borderRadius: 20, padding: 20, marginTop: 28 },
  legadoFila: { flexDirection: 'row', gap: 14, paddingVertical: 14 },
  legadoNum: { fontFamily: serif, fontSize: 34, lineHeight: 36, fontWeight: '700', width: 26 },
  datos: { flexDirection: 'row', borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, marginTop: 18, paddingVertical: 10 },
  dato: { flex: 1, alignItems: 'center', paddingHorizontal: 6, gap: 2 },
  grupo: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 4, marginTop: 12 },
  grupoCabeza: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 },
  grupoIcono: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  grupoTitulo: { flex: 1, fontFamily: serif, fontSize: 18, fontWeight: '600' },
  citaPill: { alignSelf: 'flex-start', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  aspecto: { flexDirection: 'row', gap: 4, marginTop: 26 },
  leccionTitulo: { fontSize: 12, fontWeight: '700', letterSpacing: 1, marginBottom: 2 },
  leccion: { paddingVertical: 12 },
  leccionPunto: { width: 6, height: 6, borderRadius: 3, marginTop: 9 },
  leccionTexto: { fontSize: 16, lineHeight: 23 },
  leccionCita: { marginTop: 8, alignSelf: 'stretch' },
  verse: { borderLeftWidth: 2, paddingLeft: 12, paddingVertical: 6, marginTop: 8 },
  verseText: { fontFamily: serif, fontSize: 16, lineHeight: 24, marginTop: 2 },
  translating: { flexDirection: 'row', alignItems: 'center', paddingTop: 10 },
  credit: { fontSize: 11, marginTop: 12 },
  secondary: { marginTop: 14, borderWidth: 1, borderRadius: 24, paddingVertical: 10, alignItems: 'center' },
  datePill: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  periodRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 },
  strip: { flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden' },
  mark: { position: 'absolute', top: -3, bottom: -3, borderWidth: 2, borderRadius: 5, minWidth: 6 },
  stripLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  eventRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 4 },
  eventDot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  treeLink: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 18, paddingLeft: 5, paddingRight: 12, paddingVertical: 5 },
  bookRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
  bookName: { width: 110, fontFamily: serif, fontSize: 15 },
  barTrack: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  capChip: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  more: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingTop: 10 },
  source: { fontSize: 12, lineHeight: 17, marginTop: 32, textAlign: 'center' },
  pressed: { opacity: 0.7 },
});
