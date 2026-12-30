import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Boton, BotonIcono, Campo, Chip, FilaEnlace, Tarjeta, TituloSeccion, Ventana, espacio, papel, tipo } from '@/components/ds';
import { CopyIcon, MicIcon, PeopleIcon, PlusIcon, SearchIcon, SparkIcon, TrashIcon } from '@/components/icons';
import ComoPresentar from '@/components/taller/ComoPresentar';
import Comenzar from '@/components/taller/Comenzar';
import Deslizable from '@/components/taller/Deslizable';
import OpcionesMensaje, { type Opcion, PELIGRO } from '@/components/taller/OpcionesMensaje';
import { ago } from '@/lib/comunidad';
import { Book, getBooks } from '@/lib/data';
import { puntosDe, resumenDeHoja, romano } from '@/lib/hoja';
import { versiculoParaHoja } from '@/lib/hojaVersiculo';
import {
  type Forma,
  Mensaje,
  Pasaje,
  actualizarHoja,
  borrarConDeshacer,
  crearHoja,
  duplicarMensaje,
  esTerminado,
  hojaDe,
  pasajeLabel,
  terminarMensaje,
  tipoInfo,
  tituloDe,
  useTaller,
  volverABorrador,
} from '@/lib/taller';
import { isDark, serif, useColors, useSettings } from '@/lib/theme';
import { tocar } from '@/lib/toques';
import { navigate } from '@/lib/transition';
import EnlaceExportar from '@/components/EnlaceExportar';

import { t as tr } from '@/lib/i18n';
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

type Inicio = { id: 'blanco' | 'ia' | 'sermon' | 'encuentro' | 'pasaje'; nombre: string; detalle: string };
const INICIOS: Inicio[] = [
  { id: 'blanco', nombre: 'En blanco', detalle: 'Solo la hoja' },
  { id: 'ia', nombre: 'Con la IA', detalle: 'Te arma un borrador' },
  { id: 'sermon', nombre: 'Sermón', detalle: '3 puntos' },
  { id: 'encuentro', nombre: 'Encuentro', detalle: 'Para la célula' },
  { id: 'pasaje', nombre: 'Desde un pasaje', detalle: 'El de hoy u otro' },
];

type Filtro = 'todas' | 'borradores' | 'predicados';

/**
 * El Taller (rehecho como hoja libre, 2026-12-28): arriba, cómo empezar, como las plantillas de Word; abajo, las hojas
 * recientes como páginas en miniatura. Desde el lector llega con un pasaje: «Llevar a una hoja».
 */
export default function TallerScreen() {
  const colors = useColors();
  const { settings } = useSettings();
  const params = useLocalSearchParams<{ libro?: string; capitulo?: string; versiculo?: string; hasta?: string }>();
  const { mensajes, ready } = useTaller();
  const [books, setBooks] = useState<Book[]>([]);
  const [buscar, setBuscar] = useState('');
  const [buscando, setBuscando] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [opciones, setOpciones] = useState<Mensaje | null>(null);
  const [presentar, setPresentar] = useState<Mensaje | null>(null);
  const [borrado, setBorrado] = useState<{ titulo: string; terminado: boolean; deshacer: () => void; confirmar: () => void } | null>(null);
  const { width } = useWindowDimensions();
  const peligro = isDark(colors) ? PELIGRO.oscuro : PELIGRO.claro;
  const p = papel(colors);
  const insets = useSafeAreaInsets();

  // Los terminados se abren en su documento; los borradores, en la hoja.
  const abrir = (m: Mensaje) => {
    tocar('taller', 'abrir');
    navigate(() => router.push(esTerminado(m) ? `/taller/${m.id}/documento` : `/taller/${m.id}`), 'forward');
  };
  const copiar = async (m: Mensaje) => {
    const copia = await duplicarMensaje(m.id);
    if (copia) navigate(() => router.push(`/taller/${copia}`), 'forward');
  };
  const borrar = (m: Mensaje) => {
    borrado?.confirmar();
    setBorrado({ titulo: tituloDe(m, books), terminado: esTerminado(m), ...borrarConDeshacer(m.id) });
  };
  const elegir = (m: Mensaje, o: Opcion) => {
    if (o === 'abrir' || o === 'editar') navigate(() => router.push(`/taller/${m.id}`), 'forward');
    else if (o === 'documento') navigate(() => router.push(`/taller/${m.id}/documento`), 'forward');
    else if (o === 'presentar') setPresentar(m);
    else if (o === 'copia') copiar(m);
    else if (o === 'terminar') terminarMensaje(m.id);
    else if (o === 'borrador') volverABorrador(m.id);
    else if (o === 'borrar') borrar(m);
  };
  const acciones = (m: Mensaje) => [
    { label: esTerminado(m) ? 'Adaptar' : 'Copia', icon: CopyIcon, color: colors.text, fondo: colors.accentSoft, onPress: () => copiar(m) },
    { label: esTerminado(m) ? 'Borrar' : 'Descartar', icon: TrashIcon, color: '#FFFFFF', fondo: peligro, onPress: () => borrar(m) },
  ];
  // En el computador, además del clic derecho, un botón «⋯» a la vista.
  const conBoton = Platform.OS === 'web' && width >= 820;

  useEffect(() => {
    getBooks().then(setBooks).catch(() => {});
  }, []);

  const pasaje: Pasaje | null =
    params.libro && params.capitulo
      ? {
          book: params.libro,
          chapter: Number(params.capitulo),
          from: params.versiculo ? Number(params.versiculo) : undefined,
          // Varios versículos elegidos en el lector
          to: params.versiculo && params.hasta ? Number(params.hasta) : undefined,
        }
      : null;
  const [llevar, setLlevar] = useState(!!pasaje);
  const [comenzar, setComenzar] = useState(false);

  const nueva = async (forma: Forma, conPasaje: Pasaje | null = null) => {
    const id = await crearHoja(forma, conPasaje);
    navigate(() => router.push(`/taller/${id}`), 'forward');
  };
  const empezar = (i: Inicio['id']) => {
    tocar('taller', `empezar-${i}`);
    if (i === 'ia') navigate(() => router.push('/taller/preparar'), 'forward');
    else if (i === 'pasaje') setComenzar(true);
    else nueva(i);
  };
  // Desde el lector: el versículo va al final de una hoja que ya existe, o abre una nueva con ese pasaje.
  const llevarA = async (m: Mensaje | null) => {
    if (!pasaje) return;
    tocar('taller', 'llevar-hoja');
    setLlevar(false);
    if (!m) {
      const verso = await versiculoParaHoja(pasaje, books, settings.version);
      const id = await crearHoja('blanco', pasaje, '', [verso]);
      navigate(() => router.replace(`/taller/${id}`), 'forward');
      return;
    }
    const verso = await versiculoParaHoja(pasaje, books, settings.version);
    actualizarHoja(m.id, [...hojaDe(m), verso]);
    navigate(() => router.replace(`/taller/${m.id}`), 'forward');
  };

  const reciente = (m: Mensaje) => m.ocasiones?.[0]?.fecha ?? m.actualizado;
  const hojas = mensajes
    .filter((m) => (filtro === 'borradores' ? !esTerminado(m) : filtro === 'predicados' ? esTerminado(m) : true))
    .filter((m) => !buscar.trim() || fold(`${tituloDe(m, books)} ${pasajeLabel(m.pasaje, books)} ${m.tema} ${resumenDeHoja(hojaDe(m), 400)}`).includes(fold(buscar)))
    .sort((a, b) => reciente(b).localeCompare(reciente(a)));
  const columnas = width >= 900 ? 4 : width >= 560 ? 3 : 2;

  return (
    <View style={{ flex: 1, backgroundColor: p.fondo }}>
      <ScrollView style={{ backgroundColor: p.fondo }} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        {/* Como la portada de Word: sin barra arriba, el nombre en serif y lo demás debajo. */}
        <Stack.Screen options={{ title: tr('Taller'), headerShown: false }} />
        <View style={[styles.cabeza, { paddingTop: insets.top + 18 }]}>
          <Text style={[styles.titulo, { color: colors.text }]}>{tr('Taller')}</Text>
          {mensajes.length > 0 && (
            <BotonIcono icono={SearchIcon} variante="nada" onPress={() => setBuscando((b) => !b)} accessibilityLabel={tr('Buscar en tus hojas')} />
          )}
        </View>
        {buscando && (
          <Campo
            value={buscar}
            onChangeText={setBuscar}
            placeholder={tr('Buscar por título, pasaje o lo que escribiste')}
            accessibilityLabel={tr('Buscar en tus hojas')}
            autoFocus
          />
        )}

        <Text style={[styles.kicker, { color: colors.muted, marginTop: espacio.l }]}>{tr('EMPEZAR')}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.inicios} style={styles.carrusel}>
          {INICIOS.map((i) => (
            <Tarjeta
              key={i.id}
              onPress={() => empezar(i.id)}
              accessibilityLabel={`${tr(i.nombre)}: ${tr(i.detalle)}`}
              testID={`empezar-${i.id}`}
              style={styles.inicio}
            >
              <Miniatura id={i.id} />
              <View style={{ gap: 1 }}>
                <Text style={[styles.inicioNombre, { color: colors.text }]} numberOfLines={1}>
                  {tr(i.nombre)}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 11.5 }} numberOfLines={2}>
                  {tr(i.detalle)}
                </Text>
              </View>
            </Tarjeta>
          ))}
        </ScrollView>

        {ready && mensajes.length > 0 && (
          <>
            <View style={[styles.cabeza, { marginTop: espacio.xl }]}>
              <Text style={[styles.kicker, { color: colors.muted, flex: 1 }]}>{tr('RECIENTES')}</Text>
            </View>
            <View style={styles.filtros}>
              {(
                [
                  ['todas', 'Todas'],
                  ['borradores', 'Borradores'],
                  ['predicados', 'Predicados'],
                ] as [Filtro, string][]
              ).map(([v, l]) => (
                <Chip key={v} label={tr(l)} elegido={filtro === v} onPress={() => setFiltro(v)} rol="radio" lleno />
              ))}
            </View>
            <View style={styles.rejilla}>
              {hojas.map((m) => (
                <View key={m.id} style={{ width: `${100 / columnas}%`, paddingHorizontal: 7, paddingBottom: 20 }}>
                  <Deslizable
                    acciones={acciones(m)}
                    onPress={() => abrir(m)}
                    onOpciones={() => setOpciones(m)}
                    accessibilityLabel={`${esTerminado(m) ? tr('Predicado') : tr('Borrador')}: ${tituloDe(m, books)}`}
                  >
                    <PaginaReciente m={m} books={books} conBoton={conBoton} onMas={() => setOpciones(m)} />
                  </Deslizable>
                  <EstadoHoja m={m} books={books} />
                </View>
              ))}
            </View>
            {!hojas.length && <Text style={{ color: colors.muted, textAlign: 'center', marginTop: espacio.m }}>{tr('No hay hojas aquí.')}</Text>}
            <Pista conBoton={conBoton} />
          </>
        )}

        <View style={{ marginTop: espacio.xl, gap: espacio.xs }}>
          <Tarjeta style={{ padding: 0, overflow: 'hidden' }}>
            <FilaEnlace titulo={tr('Dinámicas para grupos')} detalle={tr('Las 23, con sus pasos')} icono={PeopleIcon} onPress={() => navigate(() => router.push('/taller/dinamicas'), 'forward')} />
            <FilaEnlace
              titulo={tr('Desde un tema')}
              detalle={tr('Cuenta de qué quieres hablar y la IA busca los pasajes')}
              icono={MicIcon}
              separada
              onPress={() => {
                tocar('taller', 'maqueta');
                navigate(() => router.push('/taller/tema'), 'forward');
              }}
            />
          </Tarjeta>
        </View>
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: 28, lineHeight: 17 }}>
          {tr('Tus hojas se guardan mientras escribes, en este dispositivo y en tu cuenta si entraste. Al darlas por terminadas pasan a «Predicados».')}
        </Text>
        {ready && mensajes.length > 0 && <EnlaceExportar texto={tr('Guardar todos tus mensajes en un documento')} />}
        {opciones && <OpcionesMensaje m={opciones} books={books} onElegir={(o) => elegir(opciones, o)} onClose={() => setOpciones(null)} />}
        {presentar && <ComoPresentar m={presentar} books={books} onClose={() => setPresentar(null)} />}
        {comenzar && (
          <Comenzar
            tipo="reflexion"
            books={books}
            onElegir={(elegido) => {
              setComenzar(false);
              nueva('blanco', elegido);
            }}
            onClose={() => setComenzar(false)}
          />
        )}
        {llevar && pasaje && (
          <Ventana onClose={() => setLlevar(false)}>
            <Text style={[styles.kicker, { color: colors.warm }]}>{pasajeLabel(pasaje, books).toUpperCase()}</Text>
            <Text style={[tipo.titulo, { color: colors.text, marginTop: 4 }]}>{tr('Llevar a una hoja')}</Text>
            <Boton label={tr('Hoja nueva con este pasaje')} icono={PlusIcon} onPress={() => llevarA(null)} ancho style={{ marginTop: espacio.m }} testID="llevar-nueva" />
            {mensajes.filter((m) => !esTerminado(m)).length > 0 && (
              <>
                <TituloSeccion>{tr('O ponlo al final de')}</TituloSeccion>
                <Tarjeta style={{ padding: 0, overflow: 'hidden' }}>
                  {mensajes
                    .filter((m) => !esTerminado(m))
                    .slice(0, 6)
                    .map((m, i) => (
                      <FilaEnlace
                        key={m.id}
                        titulo={tituloDe(m, books)}
                        detalle={`${tr(tipoInfo(m.tipo).nombre)} · ${ago(m.actualizado)}`}
                        separada={i > 0}
                        onPress={() => llevarA(m)}
                      />
                    ))}
                </Tarjeta>
              </>
            )}
          </Ventana>
        )}
      </ScrollView>
      {borrado && <AvisoBorrado {...borrado} onFin={() => setBorrado(null)} />}
    </View>
  );
}

/** Una página en miniatura para cada forma de empezar, como las plantillas de Word. */
function Miniatura({ id }: { id: Inicio['id'] }) {
  const colors = useColors();
  const p = papel(colors);
  const linea = (w: `${number}%`) => <View style={{ height: 3, width: w, borderRadius: 2, backgroundColor: colors.border }} />;
  const parte = (nombre: string) => (
    <View key={nombre} style={{ gap: 4, marginTop: 3 }}>
      <Text style={[styles.miniParte, { color: colors.warm }]}>{nombre}</Text>
      {linea('92%')}
      {linea('80%')}
      {linea('60%')}
    </View>
  );
  if (id === 'ia')
    return (
      <View style={[styles.mini, styles.miniCentro, { backgroundColor: colors.warmSoft, borderColor: colors.warm }, p.sombra]}>
        <SparkIcon color={colors.warm} size={22} />
        <Text style={[styles.miniParte, { color: colors.warm, fontSize: 10, textAlign: 'center' }]}>{tr('Cuéntale el tema')}</Text>
      </View>
    );
  return (
    <View style={[styles.mini, { backgroundColor: p.pagina, borderColor: colors.border }, p.sombra]}>
      {id === 'blanco' && (
        <View style={[styles.miniCentro, { flex: 1 }]}>
          <PlusIcon color={colors.text} size={26} />
        </View>
      )}
      {id === 'sermon' && (
        <>
          <Text style={[styles.miniNombre, { color: colors.text }]}>{tr('Sermón')}</Text>
          {['I.', 'II.', 'III.'].map(parte)}
        </>
      )}
      {id === 'encuentro' && (
        <>
          <Text style={[styles.miniNombre, { color: colors.text }]}>{tr('Encuentro')}</Text>
          {[tr('Bienvenida'), tr('Palabra'), tr('Oración')].map(parte)}
        </>
      )}
      {id === 'pasaje' && (
        <>
          <Text style={{ fontSize: 6.5, letterSpacing: 0.7, color: colors.warm }}>{tr('LUCAS 15')}</Text>
          <Text style={[styles.miniVerso, { color: colors.text, borderLeftColor: colors.warm }]}>{tr('Y como aún estuviese lejos, viólo su padre…')}</Text>
          {linea('90%')}
          {linea('70%')}
        </>
      )}
    </View>
  );
}

/** Una hoja reciente como página en miniatura: el pasaje, el título, sus primeras líneas y sus puntos. */
function PaginaReciente({ m, books, conBoton, onMas }: { m: Mensaje; books: Book[]; conBoton: boolean; onMas: () => void }) {
  const colors = useColors();
  const p = papel(colors);
  const hoja = hojaDe(m);
  const puntos = puntosDe(hoja).filter((b) => b.texto.trim());
  return (
    <View>
      <View style={[styles.pagina, { backgroundColor: p.pagina, borderColor: colors.border }, p.sombra]}>
        {conBoton && (
          <View style={styles.masEsquina}>
            <Mas onPress={onMas} />
          </View>
        )}
        <Text style={[styles.miniKicker, { color: colors.warm }]} numberOfLines={1}>
          {(m.pasaje ? pasajeLabel(m.pasaje, books) : tr(tipoInfo(m.tipo).nombre)).toUpperCase()}
        </Text>
        <Text style={[styles.paginaTitulo, { color: colors.text }]} numberOfLines={2}>
          {tituloDe(m, books)}
        </Text>
        <Text style={[styles.paginaTexto, { color: colors.muted }]} numberOfLines={puntos.length ? 2 : 4}>
          {resumenDeHoja(hoja, 220)}
        </Text>
        {puntos.slice(0, 2).map((b, i) => (
          <Text key={b.id} style={[styles.paginaPunto, { color: colors.text }]} numberOfLines={1}>
            {romano(i + 1)}. {b.texto}
          </Text>
        ))}
        {/* Como en una página de verdad vista de lejos: el resto del texto son rayas. */}
        {(['95%', '88%', '70%'] as const).map((w) => (
          <View key={w} style={{ height: 3, width: w, borderRadius: 2, backgroundColor: colors.border }} />
        ))}
      </View>
    </View>
  );
}

/** Debajo de la miniatura, fuera de lo que se desliza: si es borrador y cuándo se tocó, o cuántas veces se predicó. */
function EstadoHoja({ m, books }: { m: Mensaje; books: Book[] }) {
  const colors = useColors();
  const veces = m.ocasiones?.length ?? 0;
  const cuando = ago(m.actualizado);
  return (
    <View style={{ marginTop: 8, paddingHorizontal: 2, gap: 1 }}>
      <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600', lineHeight: 18 }} numberOfLines={2}>
        {tituloDe(m, books)}
      </Text>
      <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>
        {esTerminado(m)
          ? veces
            ? tr('Predicado {n} veces', { n: String(veces) }).replace(/^Predicado 1 veces$/, tr('Predicado una vez'))
            : tr('Terminado')
          : cuando.charAt(0).toUpperCase() + cuando.slice(1)}
      </Text>
    </View>
  );
}

/** El botón «⋯» de una fila, en el computador. */
function Mas({ onPress }: { onPress: () => void }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={(e) => {
        e.stopPropagation?.();
        onPress();
      }}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={tr('Opciones')}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.mas, (pressed || hovered) && { backgroundColor: colors.accentSoft }]}
    >
      <Text style={{ color: colors.muted, fontSize: 18, fontWeight: '800', lineHeight: 18, marginTop: -6 }}>···</Text>
    </Pressable>
  );
}

/** Cómo llegar a las opciones de un borrador o sermón. */
function Pista({ conBoton }: { conBoton: boolean }) {
  const colors = useColors();
  return (
    <Text style={{ color: colors.muted, fontSize: 12.5, marginTop: 10, textAlign: 'center' }}>
      {conBoton ? tr('Clic derecho o «···» para ver las opciones: copiar, presentar, borrar…') : tr('Mantén pulsado o desliza a la izquierda para ver las opciones')}
    </Text>
  );
}

/** «Se borró … · Deshacer», abajo, mientras todavía se puede deshacer. */
function AvisoBorrado({ titulo, terminado, deshacer, confirmar, onFin }: { titulo: string; terminado: boolean; deshacer: () => void; confirmar: () => void; onFin: () => void }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [y] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(y, { toValue: 1, duration: 220, useNativeDriver: Platform.OS !== 'web' }).start();
    const t = setTimeout(() => {
      confirmar();
      onFin();
    }, 7000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [titulo]);
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.aviso,
        { bottom: insets.bottom + 16, opacity: y, transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] },
      ]}
    >
      <View style={[styles.avisoCaja, { backgroundColor: colors.text }]} accessibilityLiveRegion="polite">
        <TrashIcon color={colors.background} size={17} strokeWidth={1.9} />
        <Text style={{ color: colors.background, fontSize: 14.5, flex: 1 }} numberOfLines={2}>
          {terminado ? 'Se borró' : 'Se descartó'} <Text style={{ fontWeight: '700' }}>{titulo}</Text>
        </Text>
        <Pressable
          onPress={() => {
            deshacer();
            onFin();
          }}
          hitSlop={10}
          accessibilityRole="button"
          style={({ pressed }) => [styles.deshacer, pressed && { opacity: 0.7 }]}
        >
          <Text style={{ color: isDark(colors) ? PELIGRO.claro : '#F2C48D', fontWeight: '800', fontSize: 14.5 }}>{tr('Deshacer')}</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 80, maxWidth: 960, width: '100%', alignSelf: 'center' },
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs },
  kicker: { fontSize: 11, fontWeight: '600', letterSpacing: 1.5 },
  carrusel: { marginHorizontal: -20, marginTop: espacio.xs },
  inicios: { gap: 14, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 10 },
  titulo: { flex: 1, fontFamily: serif, fontSize: 30, fontWeight: '400', letterSpacing: -0.3 },
  inicio: { width: 104, padding: 0, gap: 8, backgroundColor: 'transparent', borderWidth: 0, borderRadius: 0 },
  inicioNombre: { fontSize: 13, fontWeight: '600' },
  mini: { height: 136, borderRadius: 4, borderWidth: 1, paddingVertical: 12, paddingHorizontal: 10, gap: 5, overflow: 'hidden' },
  miniCentro: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  miniNombre: { fontFamily: serif, fontSize: 9, lineHeight: 11 },
  miniParte: { fontFamily: serif, fontStyle: 'italic', fontSize: 7 },
  miniVerso: { borderLeftWidth: 1.5, paddingLeft: 5, fontFamily: serif, fontStyle: 'italic', fontSize: 7.5, lineHeight: 10 },
  filtros: { flexDirection: 'row', gap: espacio.xs, marginTop: espacio.xs, marginBottom: espacio.xs },
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -7 },
  pagina: { height: 190, borderRadius: 4, borderWidth: 1, paddingVertical: 14, paddingHorizontal: 13, gap: 5, overflow: 'hidden' },
  miniKicker: { fontSize: 7, letterSpacing: 0.9 },
  paginaTitulo: { fontFamily: serif, fontSize: 13, lineHeight: 15 },
  paginaTexto: { fontFamily: serif, fontSize: 8, lineHeight: 12 },
  paginaPunto: { fontFamily: serif, fontSize: 9, fontStyle: 'italic', marginTop: 3 },
  masEsquina: { position: 'absolute', top: 4, right: 4, zIndex: 1 },
  mas: { width: 32, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  aviso: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  avisoCaja: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, paddingLeft: 16, paddingRight: 8, paddingVertical: 10, maxWidth: 520, width: '100%', boxShadow: '0 8px 24px rgba(0,0,0,0.22)' },
  deshacer: { paddingHorizontal: 10, paddingVertical: 6 },
});
