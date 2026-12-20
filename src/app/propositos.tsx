// /propositos: «Encomienda tu 2027» (Mike, 2026-12-18). Mirar atrás con gratitud, encomendar el año por áreas con un
// versículo cada una y entregarlo en oración. Durante el año, Hoy recuerda revisarlo cada mes (src/lib/propositosDatos.ts).
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Boton } from '@/components/ds/Boton';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Appear from '@/components/Appear';
import PortadaPlan from '@/components/PortadaPlan';
import {
  ArrowRightIcon,
  CheckIcon,
  ChevronLeftIcon,
  CloseIcon,
  CrossIcon,
  HammerIcon,
  HeartIcon,
  HomeIcon,
  MicIcon,
  PlantIcon,
  PlusIcon,
  PrayIcon,
} from '@/components/icons';
import type { IconProps } from '@/components/iconLine';
import { getChapter } from '@/lib/data';
import { useDiario } from '@/lib/diario';
import { t as tr } from '@/lib/i18n';
import { useOraciones } from '@/lib/oraciones';
import {
  AREAS,
  type Area,
  type AreaInfo,
  areaInfo,
  ESTADOS,
  MAX_TEXTO,
  type Proposito,
  agregar,
  anoParaEncomendar,
  entregar,
  guardarGracias,
  marcar,
  oracionDeEntrega,
  quitar,
  reabrir,
  ultimoEstado,
  usePropositos,
} from '@/lib/propositos';
import { verseHref } from '@/lib/routes';
import { type Colors, ColoresForzados, historia, isDark, serif, useColors, useSettings } from '@/lib/theme';
import { tocar } from '@/lib/toques';
import { navigate } from '@/lib/transition';
import { listen, voiceSupported } from '@/lib/voz';

const ICONOS: Record<Area, (p: IconProps) => ReactNode> = {
  dios: PrayIcon,
  familia: HomeIcon,
  iglesia: CrossIcon,
  trabajo: HammerIcon,
  caracter: PlantIcon,
  otros: HeartIcon,
};

const GRACIAS = ['Por mi familia', 'Por mi salud', 'Porque me sostuvo en…', 'Por mi iglesia', 'Por una oración respondida'];

/** Ya pasó al menos un mes desde que lo entregó: entonces se pregunta cómo va. */
const otroMes = (t: number) => {
  const a = new Date(t);
  const b = new Date();
  return a.getFullYear() * 12 + a.getMonth() !== b.getFullYear() * 12 + b.getMonth();
};

const larga = (t: number) => new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'long' });

const IMAGEN: Record<Area, string> = {
  dios: 'juan',
  familia: 'proverbios',
  iglesia: 'galeria-8',
  trabajo: 'galeria-2',
  caracter: 'galeria-3',
  otros: 'galeria-10',
};

export default function Propositos() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const params = useLocalSearchParams<{ ano?: string }>();
  const ano = Number(params.ano) || anoParaEncomendar();
  const { propositos, encomiendas } = usePropositos();
  const oraciones = useOraciones();
  const diario = useDiario();
  const encomienda = encomiendas.find((e) => e.ano === ano);
  const entregado = !!encomienda?.entregado;
  const delAno = propositos.filter((p) => p.ano === ano);
  const anterior = propositos.filter((p) => p.ano === ano - 1);
  const [abierta, setAbierta] = useState<Area>('dios');
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // Dónde está cada cosa dentro del contenido, para bajar hasta el área que se toca.
  const pos = useRef({ page: 0, rejilla: 0, fila: {} as Record<string, number>, editor: { fila: '', y: 0 } });
  const bajar = useRef(false);
  const ancho = width >= 900;
  const columnas = width >= 700 ? 3 : 2;
  const altoHero = Math.round(Math.min(ancho ? 600 : height * 0.74, 680));

  // Mirar atrás: el año que se va.
  const enAno = (t: number) => new Date(t).getFullYear() === ano - 1;
  const respondidas = oraciones.filter((o) => o.respondida && enAno(o.respondida.fecha));
  const devocionales = new Set(diario.filter((e) => enAno(e.created)).map((e) => new Date(e.created).toDateString())).size;

  const filas = Array.from({ length: Math.ceil(AREAS.length / columnas) }, (_, i) => AREAS.slice(i * columnas, (i + 1) * columnas));
  /** Baja hasta el editor del área abierta, dejando a la vista el final de su tesela para que se entienda de dónde sale. */
  const verEditor = () => {
    bajar.current = false;
    const { page, rejilla, fila, editor } = pos.current;
    const y = page + rejilla + (fila[editor.fila] ?? 0) + editor.y - Math.min(130, height * 0.16);
    scroll.current?.scrollTo({ y: Math.max(0, y), animated: true });
  };
  const abrir = (a: Area) => {
    bajar.current = true;
    if (a === abierta) verEditor();
    else setAbierta(a);
  };

  const areasLlenas = AREAS.map((a) => a.id).filter((a) => delAno.some((p) => p.area === a));
  const salir = () => (router.canGoBack() ? router.back() : router.replace('/' as never));

  return (
    <ScrollView ref={scroll} style={{ backgroundColor: colors.background }} contentContainerStyle={{ paddingBottom: 90 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ headerShown: false, title: `Tu ${ano} con Dios` }} />

      {/* Portada: la acuarela de año nuevo a todo lo ancho, y el título encima, donde se funde con la página. */}
      <View style={{ height: altoHero }} testID="propositos-portada">
        <PortadaPlan id="propositos" colors={colors} style={StyleSheet.absoluteFill} />
        <Degradado color={colors.background} desde={0.42} />
        <Pressable
          onPress={salir}
          style={[s.atras, { top: insets.top + 12, backgroundColor: 'rgba(20,14,8,0.42)' }]}
          accessibilityRole="button"
          accessibilityLabel={tr('Volver')}
        >
          <ChevronLeftIcon color="#FFF8EE" size={22} />
        </Pressable>
        <View style={[s.heroTexto, { maxWidth: 720 }]}>
          <Appear>
            <View style={[s.anos, { backgroundColor: colors.surface + 'E0', borderColor: colors.border }]}>
              <Text style={[s.anoViejo, { color: colors.text }]}>{ano - 1}</Text>
              <ArrowRightIcon color={colors.warm} size={18} />
              <Text style={[s.anoNuevo, { color: colors.warm }]}>{ano}</Text>
            </View>
            <Text style={[s.titulo, { color: colors.text }, ancho && { fontSize: 56, lineHeight: 62 }]}>{tr('Encomienda tu {ano}', { ano })}</Text>
            <Text style={[s.versoHero, { color: colors.text }]}>{tr('«Encomienda á Jehová tus obras, y tus pensamientos serán afirmados.»')}</Text>
            <Text style={{ color: colors.muted, fontSize: 13, marginTop: 6, letterSpacing: 0.4 }}>{tr('Proverbios 16:3')}</Text>
          </Appear>
        </View>
      </View>

      <View style={s.page} onLayout={(e) => (pos.current.page = e.nativeEvent.layout.y)}>
        <Text style={[s.intro, { color: colors.muted }]}>
          {tr('No es un mapa de sueños ni algo que se decreta: es mirar lo que Dios hizo, ponerle por delante lo que anhelas y orar por ello todo el año, diciendo «si el Señor quiere».')}
        </Text>

        {anterior.length > 0 && !params.ano && (
          <Pressable
            onPress={() => navigate(() => router.push(`/propositos?ano=${ano - 1}` as never), 'forward')}
            style={({ pressed }) => [s.anterior, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            testID="propositos-anterior"
          >
            <Text style={[s.kicker, { color: colors.warm }]}>{tr('HACE UN AÑO')}</Text>
            <Text style={[s.serif18, { color: colors.text }]}>
              {tr('Encomendaste {n} cosas para {ano}. Mira cómo te fue.', { n: anterior.length, ano: ano - 1 })}
            </Text>
          </Pressable>
        )}

        {entregado && delAno.length > 0 && otroMes(encomienda!.entregado!) && (
          <Appear>
            <View style={[s.revisar, sombra(colors), { backgroundColor: colors.surface, borderColor: colors.border }]} testID="propositos-como-vas">
              <Text style={[s.kicker, { color: colors.warm }]}>{tr('CÓMO VAS EN {mes}', { mes: new Date().toLocaleDateString('es', { month: 'long' }).toUpperCase() })}</Text>
              <Text style={[s.serif24, { color: colors.text }]}>{tr('Sigue orando por lo que encomendaste')}</Text>
              <Text style={[s.lead, { color: colors.muted }]}>{tr('Toca cómo va cada uno. Lo que sueltas también es entregárselo a Dios.')}</Text>
              {AREAS.filter((a) => delAno.some((p) => p.area === a.id)).map((a) => {
                const Icono = ICONOS[a.id];
                return (
                  <View key={a.id} style={{ marginTop: 6 }}>
                    <View style={s.revisarArea}>
                      <Icono color={colors.muted} size={15} />
                      <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700' }}>{tr(a.nombre)}</Text>
                    </View>
                    {delAno
                      .filter((p) => p.area === a.id)
                      .map((p) => (
                        <Fila key={p.id} p={p} entregado conEstado colors={colors} />
                      ))}
                  </View>
                );
              })}
            </View>
          </Appear>
        )}

        {/* 1. Mirar atrás: las piedras de Samuel. */}
        <Banda n={1} imagen="no-temas" titulo={tr('Mirar atrás')} sub={tr('«Hasta aquí nos ayudó Jehová.» · 1 Samuel 7:12')} colors={colors} />
        <Text style={[s.lead, { color: colors.muted }]}>
          {tr('Samuel levantó una piedra para no olvidar lo que Dios había hecho. Estas son las tuyas de {ano}.', { ano: ano - 1 })}
        </Text>
        {(devocionales > 0 || respondidas.length > 0) && (
          <View style={s.cifras}>
            {devocionales > 0 && (
              <View style={[s.cifraCaja, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={[s.cifra, { color: colors.warm }]}>{devocionales}</Text>
                <Text style={{ color: colors.text, fontSize: 14 }}>{devocionales === 1 ? tr('día con Dios en el devocional') : tr('días con Dios en el devocional')}</Text>
              </View>
            )}
            {respondidas.length > 0 && (
              <View style={[s.cifraCaja, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={[s.cifra, { color: colors.warm }]}>{respondidas.length}</Text>
                <Text style={{ color: colors.text, fontSize: 14 }}>{respondidas.length === 1 ? tr('oración que Dios respondió') : tr('oraciones que Dios respondió')}</Text>
              </View>
            )}
          </View>
        )}
        {respondidas.length > 0 && (
          <View style={s.piedras}>
            {respondidas.slice(0, 6).map((o, i) => (
              <View key={o.id} style={[s.piedra, PIEDRAS[i % PIEDRAS.length], { backgroundColor: colors.warmSoft, borderColor: colors.border }]}>
                <CheckIcon color={colors.warm} size={14} strokeWidth={2.2} />
                <Text style={{ color: colors.text, fontFamily: serif, fontSize: 16 }} numberOfLines={1}>
                  {o.titulo}
                </Text>
              </View>
            ))}
          </View>
        )}
        <Gracias ano={ano} inicial={encomienda?.gracias ?? ''} colors={colors} />

        {/* 2. Encomendar: seis áreas en acuarela. */}
        <Banda n={2} imagen="galeria-5" titulo={tr('Encomendar {ano}', { ano })} sub={tr('Toca un área y escribe o toca un comienzo')} colors={colors} />
        {/* El área abierta se escribe justo debajo de su fila y la pantalla baja hasta ella: antes quedaba bajo las seis
            teselas y en el teléfono nadie la veía sin desplazarse (Mike, 2026-12-20). */}
        <View style={s.rejilla} onLayout={(e) => (pos.current.rejilla = e.nativeEvent.layout.y)}>
          {filas.map((fila) => (
            <View key={fila.map((a) => a.id).join()} style={{ gap: 12 }} onLayout={(e) => (pos.current.fila[fila[0].id] = e.nativeEvent.layout.y)}>
              <View style={s.filaTeselas}>
                {fila.map((a) => (
                  <Tesela
                    key={a.id}
                    area={a}
                    n={delAno.filter((p) => p.area === a.id).length}
                    activa={abierta === a.id}
                    ancho={`${100 / columnas - 2}%`}
                    onPress={() => abrir(a.id)}
                    colors={colors}
                  />
                ))}
              </View>
              {fila.some((a) => a.id === abierta) && (
                <View
                  key={abierta}
                  onLayout={(e) => {
                    pos.current.editor = { fila: fila[0].id, y: e.nativeEvent.layout.y };
                    if (bajar.current) setTimeout(verEditor, 60);
                  }}
                >
                  <Appear>
                    <AreaEditor area={areaInfo(abierta)} ano={ano} lista={delAno.filter((p) => p.area === abierta)} entregado={entregado} colors={colors} />
                  </Appear>
                </View>
              )}
            </View>
          ))}
        </View>

        {/* 3. Entregar: de noche, con la lámpara encendida. */}
        <ColoresForzados colors={historia}>
          <Entrega ano={ano} delAno={delAno} areas={areasLlenas} gracias={encomienda?.gracias} entregado={encomienda?.entregado} />
        </ColoresForzados>
      </View>
    </ScrollView>
  );
}

/** Formas de piedra: esquinas un poco distintas en cada una, como piedras de río. */
const PIEDRAS = [
  { borderTopLeftRadius: 22, borderTopRightRadius: 16, borderBottomRightRadius: 24, borderBottomLeftRadius: 14 },
  { borderTopLeftRadius: 14, borderTopRightRadius: 24, borderBottomRightRadius: 16, borderBottomLeftRadius: 22 },
  { borderTopLeftRadius: 20, borderTopRightRadius: 20, borderBottomRightRadius: 13, borderBottomLeftRadius: 24 },
];

/**
 * Del todo transparente arriba al color pedido abajo, para que la acuarela se funda con la página (o se oscurezca bajo
 * un título). Son franjas de opacidad creciente: igual en la web y en el teléfono, sin otra librería.
 */
function Degradado({ color, desde = 0.4, hasta = 1 }: { color: string; desde?: number; hasta?: number }) {
  const N = 28;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {Array.from({ length: N }, (_, i) => {
        const y = (i + 0.5) / N;
        const t = y <= desde ? 0 : (y - desde) / (1 - desde);
        // Suave al principio y llena al final (curva de facilidad).
        const o = hasta * t * t * (3 - 2 * t);
        return <View key={i} style={{ flex: 1, backgroundColor: color, opacity: o }} />;
      })}
    </View>
  );
}

/** El encabezado de un paso: una franja en acuarela con su número y su título. */
function Banda({ n, imagen, titulo, sub, colors }: { n: number; imagen: string; titulo: string; sub: string; colors: Colors }) {
  return (
    <View style={[s.banda, sombra(colors)]}>
      <PortadaPlan id={imagen} colors={colors} style={StyleSheet.absoluteFill} />
      <Degradado color="#120B05" desde={0.2} hasta={0.78} />
      <View style={s.bandaTexto}>
        <View style={s.bandaNumero}>
          <Text style={{ color: '#1E140B', fontWeight: '800', fontSize: 15 }}>{n}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.bandaTitulo}>{titulo}</Text>
          <Text style={s.bandaSub} numberOfLines={2}>
            {sub}
          </Text>
        </View>
      </View>
    </View>
  );
}

/** Un área en la rejilla: su acuarela, su nombre y cuántas cosas lleva. */
function Tesela({ area, n, activa, ancho, onPress, colors }: { area: AreaInfo; n: number; activa: boolean; ancho: string; onPress: () => void; colors: Colors }) {
  const Icono = ICONOS[area.id];
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        s.tesela,
        { width: ancho as `${number}%`, borderColor: activa ? colors.warm : 'transparent' },
        pressed && { transform: [{ scale: 0.98 }] },
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected: activa }}
      testID={`area-${area.id}`}
    >
      <PortadaPlan id={IMAGEN[area.id]} colors={colors} style={[StyleSheet.absoluteFill, { borderRadius: 16 }]} />
      <Degradado color="#120B05" desde={0.45} hasta={0.8} />
      {n > 0 ? (
        <View style={[s.teselaCuenta, { backgroundColor: colors.warm }]}>
          <Text style={{ color: '#1E140B', fontWeight: '800', fontSize: 12 }}>{n}</Text>
        </View>
      ) : null}
      <View style={s.teselaPie}>
        <Icono color="#FFF3E2" size={18} />
        <Text style={s.teselaNombre} numberOfLines={2}>
          {tr(area.nombre)}
        </Text>
      </View>
    </Pressable>
  );
}

function Entrega({ ano, delAno, areas, gracias, entregado }: { ano: number; delAno: Proposito[]; areas: Area[]; gracias?: string; entregado?: number }) {
  const colors = useColors();
  return (
    <View style={[s.entrega, { backgroundColor: colors.background }]} testID={entregado ? 'propositos-entregado' : 'propositos-entrega'}>
      <View style={s.entregaImagen}>
        <PortadaPlan id="galeria-9" colors={colors} style={StyleSheet.absoluteFill} />
        <Degradado color={colors.background} desde={0.35} />
        <View style={s.entregaTitulo}>
          <View style={[s.bandaNumero, { backgroundColor: colors.warm }]}>
            <Text style={{ color: '#1E140B', fontWeight: '800', fontSize: 15 }}>3</Text>
          </View>
          <Text style={[s.bandaTitulo, { color: colors.text }]}>{tr('Entregarlo en oración')}</Text>
        </View>
      </View>
      <View style={s.entregaCuerpo}>
        {entregado ? (
          <>
            <View style={[s.sello, { backgroundColor: colors.warm }]}>
              <CheckIcon color={colors.background} size={26} strokeWidth={2.4} />
            </View>
            <Text style={[s.serif24, { color: colors.text, textAlign: 'center' }]}>{tr('Encomendado el {fecha}', { fecha: larga(entregado) })}</Text>
            <Text style={[s.lead, { color: colors.muted, textAlign: 'center' }]}>
              {tr('El primer día de cada mes te lo recordamos en Hoy, y de vez en cuando aparecerá en tu devocional para que sigas orando.')}
            </Text>
            <Text style={[s.versoHero, { color: colors.text, textAlign: 'center', marginTop: 10 }]}>
              {tr('«El corazón del hombre piensa su camino: mas Jehová endereza sus pasos.»')}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center' }}>{tr('Proverbios 16:9')}</Text>
            <Pressable onPress={() => reabrir(ano)} hitSlop={8} style={{ alignSelf: 'center', marginTop: 10 }} accessibilityRole="button">
              <Text style={{ color: colors.accent, fontWeight: '600' }}>{tr('Cambiar algo')}</Text>
            </Pressable>
          </>
        ) : (
          <>
            {oracionDeEntrega(ano, areas, gracias).map((linea) => (
              <Text key={linea} style={[s.lineaOracion, { color: colors.text }]}>
                {linea}
              </Text>
            ))}
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{tr('Basada en Santiago 4:15 y Proverbios 16:9')}</Text>
            <Boton
              label={tr('Amén, lo encomiendo a Dios')}
              icono={PrayIcon}
              tono="calido"
              tamano="grande"
              ancho
              disabled={!delAno.length}
              testID="propositos-amen"
              onPress={() => {
                tocar('propositos', 'entregar');
                entregar(ano);
              }}
            />
            {!delAno.length && <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center' }}>{tr('Escribe al menos una cosa en el paso 2.')}</Text>}
          </>
        )}
      </View>
    </View>
  );
}

function Gracias({ ano, inicial, colors }: { ano: number; inicial: string; colors: Colors }) {
  const [texto, setTexto] = useState(inicial);
  const guardado = useRef(inicial);
  useEffect(() => {
    if (inicial !== guardado.current) {
      guardado.current = inicial;
      setTexto(inicial);
    }
  }, [inicial]);
  useEffect(() => {
    if (texto === guardado.current) return;
    const id = setTimeout(() => {
      guardado.current = texto;
      guardarGracias(ano, texto);
    }, 600);
    return () => clearTimeout(id);
  }, [texto, ano]);
  const sumar = (c: string) => {
    tocar('propositos', 'gracias');
    setTexto((t) => `${t}${t && !/\s$/.test(t) ? ' ' : ''}${c.replace(/…$/, ' ')}`);
  };
  return (
    <View style={[s.hoja, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[s.serif18, { color: colors.text }]}>{tr('¿Por qué le das gracias a Dios este año?')}</Text>
      <TextInput
        value={texto}
        onChangeText={setTexto}
        placeholder={tr('Escribe lo que no quieres olvidar…')}
        placeholderTextColor={colors.muted}
        multiline
        maxLength={600}
        style={[s.gracias, { color: colors.text, borderColor: colors.border }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
        accessibilityLabel={tr('Por qué le das gracias a Dios')}
        testID="propositos-gracias"
      />
      <View style={s.chips}>
        {GRACIAS.map((c) => (
          <Chip key={c} label={c} onPress={() => sumar(c)} colors={colors} />
        ))}
      </View>
    </View>
  );
}

/** Lo que se escribe en el área elegida: su pregunta, su versículo, lo ya escrito y los comienzos. */
function AreaEditor({ area, ano, lista, entregado, colors }: { area: AreaInfo; ano: number; lista: Proposito[]; entregado: boolean; colors: Colors }) {
  const verso = useVerso(area.versiculo);
  const [texto, setTexto] = useState('');
  const [dictando, setDictando] = useState(false);
  const [problema, setProblema] = useState<string | null>(null);
  const [seleccion, setSeleccion] = useState<{ start: number; end: number } | undefined>();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const stop = useRef<(() => void) | null>(null);

  const anadir = (t = texto) => {
    const limpio = t.replace(/\s+/g, ' ').trim();
    if (!limpio) return;
    tocar('propositos', 'agregar');
    agregar(ano, area.id, limpio);
    setTexto('');
  };
  const comienzo = (c: string) => {
    const i = c.indexOf('…');
    if (i >= 0) {
      // «Que … conozca a Cristo»: se completa a mano, con el cursor donde iban los puntos.
      const sinPuntos = `${c.slice(0, i)}${i === c.length - 1 ? ' ' : ''}${c.slice(i + 1)}`;
      const cursor = i + (c[i - 1] === ' ' ? 0 : 1);
      setTexto(sinPuntos);
      setSeleccion({ start: cursor, end: cursor });
      input.current?.focus();
      setTimeout(() => {
        input.current?.focus();
        const el = input.current as unknown as { setSelectionRange?: (a: number, b: number) => void };
        el?.setSelectionRange?.(cursor, cursor);
      }, 60);
      return;
    }
    anadir(c);
  };
  const dictar = () => {
    if (dictando) {
      stop.current?.();
      setDictando(false);
      return;
    }
    setProblema(null);
    setDictando(true);
    stop.current = listen({
      onPartial: () => {},
      onFinal: ([t]) => t && setTexto((n) => `${n}${n && !/\s$/.test(n) ? ' ' : ''}${t.charAt(0).toUpperCase()}${t.slice(1)}`),
      onError: setProblema,
      onEnd: () => setDictando(false),
    });
  };

  return (
    <View style={[s.area, sombra(colors), { backgroundColor: colors.surface, borderColor: colors.border }]} testID={`editor-${area.id}`}>
      <Text style={[s.kicker, { color: colors.warm }]}>{tr(area.nombre).toUpperCase()}</Text>
      <Text style={[s.serif24, { color: colors.text, marginTop: 4 }]}>{tr(area.pregunta)}</Text>
      {(
        <View style={{ gap: 12, marginTop: 4 }}>
          {verso && (
            <Pressable
              onPress={() => navigate(() => router.push(verseHref(area.versiculo[0], area.versiculo[1], area.versiculo[2])), 'forward')}
              style={[s.versoArea, { borderColor: colors.warm }]}
              accessibilityRole="link"
            >
              <Text style={[s.verso, { color: colors.text, fontSize: 16 }]}>«{verso}»</Text>
              <Text style={{ color: colors.muted, fontSize: 12 }}>{area.versiculo[3]}</Text>
            </Pressable>
          )}

          {lista.map((p) => (
            <Fila key={p.id} p={p} entregado={entregado} colors={colors} />
          ))}

          <View style={[s.escribir, { borderColor: colors.border, backgroundColor: colors.background }]}>
            <TextInput
              ref={input}
              value={texto}
              onChangeText={setTexto}
              selection={seleccion}
              onSelectionChange={() => seleccion && setTimeout(() => setSeleccion(undefined), 0)}
              onSubmitEditing={() => anadir()}
              placeholder={area.id === 'otros' ? tr('Nombre y lo que pides por esa persona') : tr('Escribe con tus palabras')}
              placeholderTextColor={colors.muted}
              maxLength={MAX_TEXTO}
              returnKeyType="done"
              style={[s.input, { color: colors.text }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
              accessibilityLabel={tr(area.pregunta)}
              testID={`escribir-${area.id}`}
            />
            {voiceSupported() && (
              <Pressable
                onPress={dictar}
                style={[s.redondo, { backgroundColor: dictando ? colors.text : colors.accentSoft }]}
                accessibilityRole="button"
                accessibilityLabel={dictando ? tr('Dejar de dictar') : tr('Dictar')}
              >
                <MicIcon color={dictando ? colors.background : colors.text} size={18} />
              </Pressable>
            )}
            <Pressable
              onPress={() => anadir()}
              disabled={!texto.trim()}
              style={[s.redondo, { backgroundColor: texto.trim() ? colors.text : colors.accentSoft }]}
              accessibilityRole="button"
              accessibilityLabel={tr('Añadir')}
              testID={`anadir-${area.id}`}
            >
              <PlusIcon color={texto.trim() ? colors.background : colors.muted} size={18} />
            </Pressable>
          </View>
          {problema && <Text style={{ color: colors.warm, fontSize: 12 }}>{problema}</Text>}

          <View>
            <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700', marginBottom: 8 }}>{tr('Empieza con…')}</Text>
            <View style={s.chips}>
              {area.comienzos
                .filter((c) => !lista.some((p) => p.texto === c))
                .map((c) => (
                  <Chip key={c} label={tr(c)} onPress={() => comienzo(tr(c))} colors={colors} mas={!c.includes('…')} />
                ))}
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

/** Un propósito: su texto y, ya entregado el año, cómo va (una marca por mes). */
function Fila({ p, entregado, conEstado, colors }: { p: Proposito; entregado: boolean; conEstado?: boolean; colors: Colors }) {
  const estado = ultimoEstado(p);
  const tachado = estado === 'suelto';
  return (
    <View style={[s.fila, { borderColor: colors.border }]} testID={`proposito-${p.id}`}>
      <View style={s.filaArriba}>
        <View style={[s.punto, { backgroundColor: estado === 'respondio' ? colors.warm : colors.text }]} />
        <Text style={[s.filaTexto, { color: tachado ? colors.muted : colors.text }, tachado && { textDecorationLine: 'line-through' }]}>{p.texto}</Text>
        {!entregado && (
          <Pressable onPress={() => quitar(p.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr('Quitar {texto}', { texto: p.texto })}>
            <CloseIcon color={colors.muted} size={16} />
          </Pressable>
        )}
      </View>
      {conEstado && (
        <View style={[s.estados, { marginTop: 8 }]}>
          {ESTADOS.map((e) => {
            const activo = estado === e.id;
            return (
              <Pressable
                key={e.id}
                onPress={() => {
                  tocar('propositos', 'estado');
                  marcar(p.id, e.id);
                }}
                style={[s.estado, { borderColor: activo ? colors.warm : colors.border, backgroundColor: activo ? colors.warmSoft : 'transparent' }]}
                accessibilityRole="button"
                accessibilityState={{ selected: activo }}
              >
                <Text style={{ color: activo ? colors.warm : colors.muted, fontSize: 12, fontWeight: '700' }} numberOfLines={1}>{tr(e.label)}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

function Chip({ label, onPress, colors, mas }: { label: string; onPress: () => void; colors: Colors; mas?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [s.chip, { backgroundColor: colors.accentSoft }, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
    >
      {mas && <PlusIcon color={colors.muted} size={13} />}
      <Text style={{ color: colors.text, fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

/** El texto del versículo del área en la versión que lee la persona (o la RV1909 si esa no se puede). */
function useVerso([book, chapter, verse]: [string, number, number, string]) {
  const { settings } = useSettings();
  const [texto, setTexto] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    getChapter(book, chapter, settings.version)
      .catch(() => getChapter(book, chapter))
      .then((vs) => vivo && setTexto(vs.find((v) => v[0] === verse)?.[1] ?? null))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [book, chapter, verse, settings.version]);
  return texto;
}

const sombra = (colors: Colors) => (isDark(colors) ? null : { boxShadow: '0 1px 2px rgba(60, 40, 20, 0.05), 0 8px 24px rgba(60, 40, 20, 0.05)' });

const BLANCO = '#FFF6EA';

const s = StyleSheet.create({
  page: { paddingHorizontal: 20, gap: 18, maxWidth: 720, width: '100%', alignSelf: 'center', marginTop: -6 },
  atras: { position: 'absolute', left: 16, width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  heroTexto: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 24, paddingBottom: 18, alignSelf: 'center', width: '100%' },
  // Los años van en una pastilla casi opaca: sobre la acuarela, el texto suelto casi no se veía (Mike, 2026-12-20).
  anos: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 10, marginBottom: 10, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  anoViejo: { fontFamily: serif, fontSize: 20, textDecorationLine: 'line-through', opacity: 0.7 },
  anoNuevo: { fontFamily: serif, fontSize: 22, fontWeight: '700' },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.4 },
  titulo: { fontFamily: serif, fontSize: 44, lineHeight: 48, fontWeight: '700', marginBottom: 12, letterSpacing: -0.5 },
  versoHero: { fontFamily: serif, fontSize: 20, lineHeight: 29, fontStyle: 'italic' },
  intro: { fontSize: 15, lineHeight: 23, textAlign: 'center', paddingHorizontal: 6, marginVertical: 6 },
  lead: { fontSize: 15, lineHeight: 22 },
  serif24: { fontFamily: serif, fontSize: 24, lineHeight: 30, fontWeight: '700' },
  banda: { height: 150, borderRadius: 22, overflow: 'hidden', marginTop: 22, justifyContent: 'flex-end' },
  bandaTexto: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18 },
  bandaNumero: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F2C792' },
  bandaTitulo: { fontFamily: serif, fontSize: 28, lineHeight: 32, fontWeight: '700', color: BLANCO },
  bandaSub: { fontSize: 13, color: 'rgba(255,246,234,0.86)', marginTop: 3 },
  cifras: { flexDirection: 'row', gap: 10 },
  cifraCaja: { flex: 1, borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, padding: 16, gap: 2 },
  cifra: { fontFamily: serif, fontSize: 44, lineHeight: 50, fontWeight: '700' },
  piedras: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  piedra: { flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingVertical: 10, maxWidth: '100%' },
  rejilla: { gap: 12 },
  filaTeselas: { flexDirection: 'row', justifyContent: 'space-between' },
  tesela: { aspectRatio: 1, borderRadius: 19, borderWidth: 3, overflow: 'hidden', justifyContent: 'flex-end' },
  teselaPie: { padding: 12, gap: 4 },
  teselaNombre: { fontFamily: serif, fontSize: 19, lineHeight: 22, fontWeight: '700', color: BLANCO },
  teselaCuenta: { position: 'absolute', top: 10, right: 10, minWidth: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 },
  entrega: { borderRadius: 26, overflow: 'hidden', marginTop: 22 },
  entregaImagen: { height: 210, justifyContent: 'flex-end' },
  entregaTitulo: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 22 },
  entregaCuerpo: { padding: 22, paddingTop: 14, gap: 12 },
  anterior: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 16, gap: 4 },
  revisar: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 22, padding: 18, gap: 6 },
  revisarArea: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, marginBottom: 2 },
  verso: { fontFamily: serif, fontSize: 18, lineHeight: 26, fontStyle: 'italic' },
  serif18: { fontFamily: serif, fontSize: 18, lineHeight: 24 },
  serif20: { fontFamily: serif, fontSize: 21, lineHeight: 28, fontWeight: '700' },
  hoja: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, padding: 16, gap: 12 },
  gracias: { fontFamily: serif, fontSize: 17, lineHeight: 26, minHeight: 84, borderBottomWidth: StyleSheet.hairlineWidth, textAlignVertical: 'top', paddingVertical: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 18, paddingHorizontal: 13, minHeight: 36 },
  area: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 22, padding: 18 },
  versoArea: { borderLeftWidth: 3, paddingLeft: 12, gap: 4, marginTop: 6 },
  fila: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
  filaArriba: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  punto: { width: 8, height: 8, borderRadius: 4 },
  filaTexto: { flex: 1, fontFamily: serif, fontSize: 17, lineHeight: 23 },
  estados: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, maxWidth: 420 },
  estado: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 8, minHeight: 34, justifyContent: 'center', alignItems: 'center', flexBasis: '47%', flexGrow: 1 },
  escribir: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 26, paddingLeft: 16, paddingRight: 6, minHeight: 52 },
  input: { flex: 1, minWidth: 0, width: '100%', fontSize: 16, paddingVertical: 10 },
  redondo: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  lineaOracion: { fontFamily: serif, fontSize: 18, lineHeight: 28 },
  amen: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderRadius: 28, minHeight: 54, marginTop: 10 },
  sello: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 4 },
});
