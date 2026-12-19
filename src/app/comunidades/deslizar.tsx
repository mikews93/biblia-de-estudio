import { lineaVida } from '@/lib/vidaComunidad';
import { Stack, router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, memo, startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop, SvgXml } from 'react-native-svg';

import AmenQueSalta, { useDobleToque } from '@/components/comunidad/AmenQueSalta';
import MedioZarza from '@/components/comunidad/MedioZarza';
import { Avatar, AvatarZarza, SelloOficial } from '@/components/comunidad/ui';
import Reacciones from '@/components/comunidad/Reacciones';
import { CloseIcon, CommentIcon, FlameIcon, OpenBookIcon } from '@/components/icons';
import { type Cerca, getCerca } from '@/lib/cerca';
import { nombresJuntos } from '@/lib/cercaTexto';
import { ago, chapterHref, useAccount } from '@/lib/comunidad';
import { idsUnicos, useLetras } from '@/lib/fondos';
import { Audiencia, Publicacion, chaptersLabel, historias, postReference, wall } from '@/lib/social';
import { getLastRead, isDark, serif, useColors, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';
import { DIAS_DESLIZAR, aspectoDe, claveVista, deAntes, ordenParaVer, otraVuelta, paraDeslizar } from '@/lib/deslizar';
import { hitoDeslizar, medirMirada, medirPublicacion, pasoEmbudo } from '@/lib/medirComunidad';
import { type Gustos, aprenderDe, claseDe, descubrir, guardarGustos, leerGustos, mezclar, sinRepetir } from '@/lib/descubrir';
import { aprenderGuia, guiaAprendida, marcarVista, vistas } from '@/lib/deslizarVistas';
import GuiaDeslizar from '@/components/comunidad/GuiaDeslizar';
import VideoPantalla, { marcoVideo } from '@/components/comunidad/VideoPantalla';
import { usePrimerPlano } from '@/lib/sonidoVideos';
import { useCitaZarza } from '@/lib/citaZarza';

import { t } from '@/lib/i18n';
const QUE: Record<Publicacion['tipo'], string> = {
  lectura: 'leyó',
  resaltado: 'resaltó',
  imagen: 'compartió',
  pregunta: 'pregunta',
  reflexion: 'aprendió',
  video: 'compartió un video',
  carrusel: 'compartió',
  historia: 'compartió una historia',
};

/**
 * «Deslizar lo de hoy»: lo que compartieron tus amigos estos días, una cosa por pantalla, como en las apps de
 * videos, con cada versículo a un toque de su capítulo y reacciones con sentido (Amén, Oré por esto, Me habló) en vez
 * de un contador de «me gusta». Cuando se acaba lo nuevo no hay «Ya estás al día» (Mike, 2026-12-18): sigue, al azar,
 * lo de antes de los amigos y de Zarza (videos, carruseles, versículos), vuelta tras vuelta.
 */
export default function Deslizar() {
  const colors = useColors();
  const dark = isDark(colors);
  const insets = useSafeAreaInsets();
  const { height: alto, width: ancho } = useWindowDimensions();
  const { usuario, ready } = useAccount();
  const jovenes = useSettings().settings.modo === 'jovenes';
  const params = useLocalSearchParams<{ filtro?: string }>();
  const filtro: Audiencia = !jovenes && params.filtro === 'todos' ? 'todos' : 'amigos';

  const [posts, setPosts] = useState<Publicacion[] | null>(null);
  // Lo de antes (amigos y Zarza) para cuando se acaba lo nuevo (src/lib/descubrir.ts), ya mezclado; crece con cada
  // vuelta. `reserva` es de donde sale cada vuelta nueva.
  const [mas, setMas] = useState<Publicacion[]>([]);
  const reserva = useRef<Publicacion[]>([]);
  const gustos = useRef<Gustos>({});
  const [error, setError] = useState<string | null>(null);
  const [actual, setActual] = useState(0);
  const actualRef = useRef(0);
  useEffect(() => {
    actualRef.current = actual;
  }, [actual]);
  // Para terminar con un gesto hacia alguien: orar por un pedido o conversar sobre un capítulo leído juntos.
  const [cerca, setCerca] = useState<Cerca | null>(null);
  const lista = useRef<ComponentRef<typeof ScrollView>>(null);
  // Los videos suenan solo con esta pantalla al frente: no detrás de un capítulo abierto ni con la app en segundo plano.
  const enfocada = useIsFocused();
  const primerPlano = usePrimerPlano();

  useEffect(() => {
    if (!ready) return;
    if (!usuario) {
      // Sin cuenta (Mike, 2026-12-19): se desliza lo de Zarza (videos, carruseles, versículos y el «Zarza del día»); la
      // cuenta se pide al reaccionar o comentar. Sin amigos ni historias, todo es «lo de antes», vuelta tras vuelta.
      Promise.all([descubrir().catch((e) => (setError(e instanceof Error ? e.message : String(e)), [] as Publicacion[])), vistas(), leerGustos()]).then(
        ([extra, v, g]) => {
          gustos.current = g;
          pasoEmbudo('deslizar-sin-cuenta');
          setPosts([]);
          reserva.current = extra;
          setMas(mezclar(extra, g, v));
        },
      );
      return;
    }
    const desde = new Date(Date.now() - DIAS_DESLIZAR * 86_400_000).toISOString();
    Promise.all([
      wall(filtro, undefined, desde).catch((e) => (setError(e instanceof Error ? e.message : String(e)), [] as Publicacion[])),
      // Lo de antes de los días del deslizar: lo de amigos y el «Zarza del día» de otros días.
      wall(filtro, desde).catch(() => [] as Publicacion[]),
      descubrir().catch(() => [] as Publicacion[]),
      vistas(),
      leerGustos(),
      // Las historias de 24 horas de los amigos (y las mías) van antes que todo.
      historias().catch(() => [] as Publicacion[]),
    ]).then(([muro, viejo, extra, v, g, hist]) => {
      gustos.current = g;
      // Qué funciona en Comunidad (src/lib/medirComunidad.ts): si al abrir había algo de personas o solo de Zarza.
      pasoEmbudo('deslizar');
      if (!paraDeslizar(muro).some((p) => !p.autorOficial)) pasoEmbudo('deslizar-sin-amigos');
      // Primero lo que falta por ver; lo ya visto queda después, para repasarlo.
      const recientes = [...hist].sort((a, b) => Date.parse(b.creado) - Date.parse(a.creado));
      setPosts([...ordenParaVer(recientes, v), ...ordenParaVer(paraDeslizar(muro), v)]);
      reserva.current = [...deAntes(viejo), ...sinRepetir(extra, [...muro, ...viejo])];
      setMas(mezclar(reserva.current, g, v));
    });
    getCerca().then(setCerca).catch(() => {});
  }, [usuario?.id, filtro, ready]);

  const go = (href: string) => navigate(() => router.push(href as never), 'forward');
  const salir = () => (router.canGoBack() ? router.back() : router.replace('/comunidades' as never));
  // Lo nuevo de los amigos y, sin aviso de por medio, lo de antes. Solo si no hay nada de antes queda un final.
  const items = useMemo<Publicacion[]>(() => (posts ? [...posts, ...mas] : []), [posts, mas]);
  // Son cientos de pantallas: solo se dibujan las cercanas a la vista (ver `CERCA`).
  const datos = useMemo<Item[]>(() => (mas.length ? items : [...items, 'final']), [items, mas.length]);
  // Antes de llegar al fondo se suma otra vuelta de lo de antes, mezclada de nuevo y con lo que se aprendió que gusta.
  useEffect(() => {
    if (!posts || !mas.length || actual < posts.length + mas.length - 4) return;
    setMas((m) => [...m, ...otraVuelta(mezclar(reserva.current, gustos.current, new Set()), m[m.length - 1])]);
  }, [actual, posts, mas.length]);
  const total = datos.length; // con la pantalla final
  // Adónde va el scroll animado: mientras llega, el onScroll no cambia `actual` (si no, dos pasos seguidos con el
  // teclado volvían a contar desde la pantalla de antes).
  const destino = useRef<{ n: number; hasta: number } | null>(null);
  const irA = useCallback(
    (i: number) => {
      const n = Math.max(0, Math.min(total - 1, i));
      destino.current = { n, hasta: Date.now() + 900 };
      lista.current?.scrollTo({ y: n * alto, animated: true });
      setActual(n);
    },
    [alto, total],
  );

  // Como en TikTok: se pasa deslizando hacia arriba. Mientras la persona no lo haya hecho nunca, la pantalla
  // «asoma» la siguiente cada pocos segundos (sube un poco y vuelve) con un aviso suave abajo; en cuanto desliza una
  // vez, no vuelve a salir. Con lector de pantalla no se mueve nada solo.
  const [aprendio, setAprendio] = useState(true);
  const [asomando, setAsomando] = useState(false);
  const [lector, setLector] = useState(false);
  useEffect(() => {
    guiaAprendida().then(setAprendio);
    // En la web, react-native-web siempre responde que hay lector de pantalla: allí se mira solo en las apps.
    if (Platform.OS === 'web') return;
    AccessibilityInfo.isScreenReaderEnabled().then(setLector).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setLector);
    return () => sub.remove();
  }, []);
  const enPantalla = items[actual];
  const postActual = enPantalla ?? null;
  const invitar = !aprendio && !lector && !!postActual;
  useEffect(() => {
    if (!invitar) return;
    let vez = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const asomar = () => {
      if (vez++ >= 4) return;
      setAsomando(true);
      // En la web el «scroll-snap» devolvería la pantalla al instante: se suelta mientras asoma.
      const nodo =
        Platform.OS === 'web' ? (lista.current as unknown as { getScrollableNode?: () => HTMLElement } | null)?.getScrollableNode?.() : null;
      if (nodo) nodo.style.scrollSnapType = 'none';
      lista.current?.scrollTo({ y: actual * alto + Math.min(150, alto * 0.18), animated: true });
      timers.push(setTimeout(() => lista.current?.scrollTo({ y: actual * alto, animated: true }), 520));
      if (nodo) timers.push(setTimeout(() => (nodo.style.scrollSnapType = ''), 1100));
      timers.push(setTimeout(asomar, 4500));
    };
    timers.push(setTimeout(asomar, 1800));
    return () => timers.forEach(clearTimeout);
  }, [invitar, actual, alto]);
  const aprender = () => {
    setAsomando(false);
    if (!aprendio) {
      setAprendio(true);
      aprenderGuia();
    }
  };

  // Lo que llega a la vista queda como visto: al volver a Comunidad ya no cuenta como nuevo. Y cuánto se miró enseña
  // qué clase de cosas gustan más (solo en este dispositivo).
  useEffect(() => {
    if (!postActual) return;
    marcarVista(claveVista(postActual));
    medirPublicacion('ver', postActual);
    const desde = Date.now();
    return () => {
      medirMirada(postActual, Date.now() - desde);
      gustos.current = aprenderDe(gustos.current, claseDe(postActual), Date.now() - desde);
      guardarGustos(gustos.current);
    };
  }, [postActual]);

  // Hasta dónde se llega: 3, 10 y 30 pantallas, el paso de lo nuevo a lo de antes («al-dia», ya sin aviso) y el
  // final si lo hay (sin saber quién).
  useEffect(() => {
    if (!posts) return;
    hitoDeslizar(actual + 1);
    if (posts.length && mas.length && actual === posts.length) pasoEmbudo('al-dia');
    else if (datos[actual] === 'final') pasoEmbudo('fin');
  }, [actual, posts, datos, mas.length]);

  // En el computador: flechas (y espacio) para pasar, Escape para salir.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      const paso = ['ArrowDown', 'PageDown', ' '].includes(e.key) ? 1 : ['ArrowUp', 'PageUp'].includes(e.key) ? -1 : 0;
      if (paso) {
        e.preventDefault();
        aprender();
        const desde = destino.current && Date.now() < destino.current.hasta ? destino.current.n : actual;
        irA(desde + paso);
      } else if (e.key === 'Escape') salir();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actual, irA]); // eslint-disable-line react-hooks/exhaustive-deps

  // Qué pantalla está a la vista se decide cuando el deslizamiento se asienta, no a mitad del gesto: cambiar `actual`
  // vuelve a dibujar las pantallas cercanas y arranca o pausa videos, y hacerlo mientras el dedo arrastra trababa la
  // animación en Android.
  const asentar = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fijar = (y: number) => {
    const i = Math.round(y / alto);
    const d = destino.current;
    if (d) {
      if (i === d.n || Date.now() > d.hasta) destino.current = null;
      else return;
    }
    if (i === actualRef.current) return;
    // Como transición: montar las pantallas que se acercan (fondos, carruseles, videos) se hace a pedazos y no
    // congela el siguiente deslizamiento.
    startTransition(() => setActual(i));
    // Pasó de pantalla (el asomo nunca llega a la mitad): ya sabe deslizar.
    aprender();
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    if (asentar.current) clearTimeout(asentar.current);
    asentar.current = setTimeout(() => fijar(y), 110);
  };
  const onMomentumScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (asentar.current) clearTimeout(asentar.current);
    asentar.current = null;
    fijar(e.nativeEvent.contentOffset.y);
  };
  useEffect(() => () => void (asentar.current && clearTimeout(asentar.current)), []);

  const seguirLeyendo = async () => {
    const last = await getLastRead();
    go(last ? chapterHref(last.book, last.chapter) : '/libros');
  };

  // El final propone un gesto hacia una persona antes de volver a la lectura propia (idea 9 del doc).
  const pedido = cerca?.oracion[0];
  const juntos = cerca?.juntos[0];
  const gesto: Boton | null = pedido
    ? {
        label: `Orar por lo que pidió ${pedido.autor ? pedido.autor.split(' ')[0] : `alguien de ${pedido.grupo}`}`,
        onPress: () => go(`/grupos/${pedido.grupoId}?tab=oracion`),
      }
    : juntos
      ? {
          label: t('Conversar sobre {libroNombre} {capitulo} con {nombresJuntos}', { libroNombre: juntos.libroNombre, capitulo: juntos.capitulo, nombresJuntos: nombresJuntos(juntos.amigos) }),
          onPress: () => go(`/comunidades/charla/${juntos.libro}/${juntos.capitulo}`),
        }
      : null;

  const columna = Math.min(ancho, 560);
  // Sobre un video, el botón de cerrar va oscuro y translúcido, dentro de su marco.
  const enVideo = (postActual?.tipo === 'video' || postActual?.tipo === 'historia') && !!postActual.datos.medios?.length;
  const marco = marcoVideo(ancho, alto);
  const margen = enVideo ? (marco.marco ? (ancho - marco.w) / 2 - 36 + 14 : 14) : Math.max(16, (ancho - columna) / 2 + 8);

  const pantalla = (p: Item, i: number) =>
    // Lejos de la vista, solo un hueco del mismo alto y color: así la lista no cambia de tamaño (en la web el
    // «scroll-snap» se reacomodaba con cada cambio y la rueda del ratón no pasaba) y no se dibujan cien pantallas.
    Math.abs(i - actual) > CERCA ? (
      <Hueco key={typeof p === 'string' ? p : `${p.id}#${i}`} alto={alto} color={typeof p === 'string' ? 'transparent' : colorDe(p)} />
    ) : p === 'final' ? (
      items.length ? (
        // Solo se llega aquí si no hay nada de antes (ni de amigos ni de Zarza) con qué seguir.
        <Final
          key="final"
          titulo={t('Ya estás al día')}
          texto={`Viste lo que ${filtro === 'todos' ? 'compartió la comunidad' : 'compartieron tus amigos'} en los últimos ${DIAS_DESLIZAR} días. ${gesto ? 'Antes de irte, un gesto para alguien:' : 'Lo que sigue es tu propia lectura.'}`}
          botones={[
            ...(gesto ? [gesto] : []),
            { label: t('Seguir leyendo mi Biblia'), onPress: seguirLeyendo, quiet: !!gesto },
            { label: t('Volver a Comunidad'), onPress: salir, quiet: true },
          ]}
          alto={alto}
        />
      ) : (
        <Final
          key="final"
          titulo={error ? t('No se pudo cargar') : t('Nada nuevo por ahora')}
          texto={
            error ??
            (usuario
              ? t('Tus amigos no han compartido nada en los últimos {DIAS_DESLIZAR} días. Cuando lean, resalten o pregunten algo, lo verás aquí.', { DIAS_DESLIZAR })
              : t('Vuelve más tarde: cada día hay algo nuevo de Zarza para deslizar.'))
          }
          botones={[
            { label: t('Seguir leyendo mi Biblia'), onPress: seguirLeyendo },
            usuario
              ? { label: t('Agregar amigos'), onPress: () => go('/comunidades/amigos'), quiet: true }
              : { label: t('Crear cuenta gratis'), onPress: () => (pasoEmbudo('pedir-cuenta'), go('/registro')), quiet: true },
          ]}
          alto={alto}
        />
      )
    ) : (p.tipo === 'video' || p.tipo === 'historia') && p.datos.medios?.length ? (
      <VideoPantalla
        key={`${p.id}#${i}`}
        post={p}
        ancho={ancho}
        alto={alto}
        activo={i === actual && enfocada && primerPlano}
        cargar={Math.abs(i - actual) <= 1}
      />
    ) : (
      <Pantalla key={`${p.id}#${i}`} post={p} alto={alto} ancho={ancho} columna={columna} cerca={Math.abs(i - actual) <= 2} activo={i === actual} />
    );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} testID="deslizar">
      <Stack.Screen options={{ headerShown: false, title: t('Deslizar lo de hoy') }} />

      {/* Una luz suave detrás, cálida, para que se sienta como un momento y no como un muro. */}
      <Svg style={StyleSheet.absoluteFill} width={ancho} height={alto} pointerEvents="none">
        <Defs>
          <RadialGradient id="luz" cx="50%" cy="46%" r="60%">
            <Stop offset="0" stopColor={colors.warm} stopOpacity={dark ? 0.16 : 0.12} />
            <Stop offset="1" stopColor={colors.background} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#luz)" />
      </Svg>

      {!ready || posts === null ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: alto * 0.4 }} />
      ) : (
        <ScrollView
          ref={lista}
          pagingEnabled
          decelerationRate="fast"
          disableIntervalMomentum
          showsVerticalScrollIndicator={false}
          onScroll={onScroll}
          onMomentumScrollEnd={onMomentumScrollEnd}
          onScrollBeginDrag={aprender}
          scrollEventThrottle={32}
          testID="deslizar-lista"
        >
          {datos.map(pantalla)}
        </ScrollView>
      )}

      <GuiaDeslizar visible={invitar && asomando} abajo={insets.bottom + 150} />

      {/* Arriba, solo salir: sin barras ni contador, como en TikTok. Lo de antes sigue sin final. */}
      <View
        style={[styles.arriba, { top: enVideo ? (marco.marco ? 16 + 14 : insets.top + 10) : insets.top + 8, left: margen, right: margen }]}
        pointerEvents="box-none"
      >
        <Pressable
          onPress={salir}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={t('Cerrar')}
          style={[
            styles.cerrar,
            enVideo ? styles.cerrarVideo : { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <CloseIcon color={enVideo ? '#FFFFFF' : colors.text} size={18} />
        </Pressable>
      </View>
    </View>
  );
}

/** Una publicación a pantalla completa. Memorizada: al pasar de pantalla solo se vuelven a dibujar las que cambian. */
const Pantalla = memo(function Pantalla({
  post: original,
  alto,
  ancho,
  columna,
  cerca,
  activo,
}: {
  post: Publicacion;
  alto: number;
  ancho: number;
  columna: number;
  cerca: boolean;
  /** Es la pantalla a la vista (los videos van aparte, en VideoPantalla). */
  activo: boolean;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { usuario } = useAccount();
  const go = (href: string) => navigate(() => router.push(href as never), 'forward');
  // Sin cuenta se desliza igual; la cuenta se pide al querer responder o comentar (Mike, 2026-12-19).
  const pedirCuenta = () => (pasoEmbudo('pedir-cuenta'), go('/registro'));
  // Dos toques en cualquier parte = Amén, nuestro «me gusta» (Mike, 2026-12-19). No en lo mío ni en lo que no es
  // publicación (el banco de Zarza); sin cuenta lleva a crearla, como los botones.
  const reaccionable = !original.mia && !original.id.startsWith('semilla:') && !original.id.startsWith('medio:');
  // (En la web, sin seleccionar texto: el doble clic marcaba una palabra del versículo.)
  const [amen, setAmen] = useState(0);
  const dobleToque = useDobleToque(() => {
    if (!reaccionable) return;
    if (!usuario) return pedirCuenta();
    setAmen((n) => n + 1);
  });
  // Las de Zarza traen el versículo en la RV1909: aquí va en la versión que lee cada quien.
  const { cita, version } = useCitaZarza(original);
  const post = { ...original, cita, version };
  const referencia = postReference(post);
  const capitulo = post.tipo === 'lectura' ? post.datos.capitulos?.at(-1) ?? post.capitulo : post.capitulo;
  const pregunta = post.tipo === 'pregunta';
  const largo = ((pregunta ? post.texto : post.cita) ?? post.texto ?? '').length;
  const tam = largo > 320 ? 21 : largo > 180 ? 25 : largo > 90 ? 29 : 34;

  // El mismo fondo dibujado de «compartir como imagen» detrás de cada pantalla.
  const look = aspectoDe(original);
  const { fondo, letra } = look;
  const letras = useLetras(!!letra.family);
  const xml = useMemo(() => {
    if (!cerca) return null;
    const svg = fondo.svg?.(Math.round(ancho), Math.round(alto));
    return svg ? idsUnicos(svg, `d${original.id.replace(/[^a-zA-Z0-9]/g, '')}`) : null;
  }, [cerca, fondo, ancho, alto, original.id]);
  const sombra = fondo.sombra
    ? { textShadowColor: fondo.sombra, textShadowRadius: 14, textShadowOffset: { width: 0, height: 1 } }
    : null;
  const verso = {
    fontFamily: (letras && letra.family) || serif,
    fontSize: tam * letra.escala,
    lineHeight: tam * letra.escala * letra.interlinea,
    textTransform: letra.mayusculas ? ('uppercase' as const) : ('none' as const),
  };

  return (
    <Pressable
      onPress={dobleToque}
      accessible={false}
      focusable={false}
      style={[{ height: alto, width: ancho, alignItems: 'center', backgroundColor: fondo.background }, Platform.OS === 'web' && ({ cursor: 'auto', userSelect: 'none' } as object)]}
      testID="deslizar-pantalla"
    >
      {xml ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <SvgXml xml={xml} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" />
        </View>
      ) : null}
      <View style={[styles.pantalla, { width: columna, paddingTop: insets.top + 56, paddingBottom: insets.bottom + 20 }]}>
        {post.autorOficial ? (
          <View style={styles.autor} testID="deslizar-zarza">
            <AvatarZarza size={40} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={[{ color: fondo.text, fontWeight: '700', fontSize: 15 }, sombra]}>{t('Zarza')}</Text>
                <SelloOficial />
              </View>
              <Text style={[{ color: fondo.muted, fontSize: 12, marginTop: 1 }, sombra]} numberOfLines={1}>
                {post.datos.etiqueta ?? QUE[post.tipo]}
                {post.datos.descubrir ? '' : ` · ${ago(post.actualizado)}`}
              </Text>
            </View>
          </View>
        ) : (
        <Pressable onPress={() => go(`/comunidades/persona/${post.autorId}`)} style={styles.autor} accessibilityRole="link">
          <Avatar name={post.autor} foto={post.autorFoto} racha={post.autorRacha} servicio={post.autorServicio} size={40} filled />
          <View style={{ flex: 1 }}>
            <Text style={[{ color: fondo.text, fontWeight: '700', fontSize: 15 }, sombra]} numberOfLines={1}>
              {post.autor} <Text style={{ color: fondo.muted, fontWeight: '500' }}>{QUE[post.tipo]}</Text>
            </Text>
            <Text style={[{ color: fondo.muted, fontSize: 12, marginTop: 1 }, sombra]}>{ago(post.actualizado)}</Text>
          </View>
        </Pressable>
        )}

        <View style={styles.centro}>
          {!cerca ? null : post.tipo === 'video' || post.tipo === 'carrusel' ? (
            <>
              <MedioZarza post={post} ancho={columna - 48} alto={alto - 330} activo={activo} enEspera={!activo} />
              {post.texto ? (
                <Text style={[styles.nota, { color: fondo.text, textAlign: 'center' }, sombra]} numberOfLines={3}>
                  {post.texto}
                </Text>
              ) : null}
            </>
          ) : post.tipo === 'lectura' ? (
            <>
              <Text style={[styles.etiqueta, { color: fondo.accent }, sombra]}>{t('LEYÓ HOY')}</Text>
              <View style={[styles.raya2, { backgroundColor: fondo.accent }]} />
              <Text style={[styles.grande, { color: fondo.text, fontSize: 44, lineHeight: 52, textAlign: 'center' }, sombra]}>{chaptersLabel(post)}</Text>
              {post.texto ? <Text style={[styles.nota, { color: fondo.muted, textAlign: 'center' }, sombra]}>{post.texto}</Text> : null}
            </>
          ) : (
            <>
              {post.texto && post.tipo !== 'resaltado' && post.tipo !== 'pregunta' && post.cita ? (
                <Text style={[styles.nota, { color: fondo.muted, textAlign: 'center' }, sombra]} numberOfLines={4}>
                  {post.texto}
                </Text>
              ) : null}
              <View style={[styles.raya2, { backgroundColor: fondo.accent }]} />
              <Text
                style={[styles.grande, verso, { color: fondo.text, textAlign: 'center' }, sombra]}
                numberOfLines={post.cita && !pregunta ? 14 : 12}
              >
                {post.cita && !pregunta ? post.cita : post.texto}
              </Text>
              {/* En una pregunta manda la pregunta; el versículo que la acompaña va debajo, más chico. */}
              {pregunta && post.cita ? (
                <Text style={[styles.nota, { color: fondo.muted, textAlign: 'center' }, sombra]} numberOfLines={4}>
                  «{post.cita}»
                </Text>
              ) : null}
              {referencia ? (
                <Text style={[styles.referencia, { color: fondo.accent, textAlign: 'center' }, sombra]}>
                  {referencia}
                  {post.version ? ` · ${post.version}` : ''}
                </Text>
              ) : null}
              {post.tipo === 'resaltado' && post.texto ? (
                <Text style={[styles.nota, { color: fondo.muted, textAlign: 'center' }, sombra]}>«{post.texto}»</Text>
              ) : null}
            </>
          )}
        </View>

        {/* El versículo nunca queda suelto: su capítulo, a un toque. */}
        {post.tipo === 'pregunta' ? (
          <Pressable
            onPress={() => (usuario ? go(`/comunidades/publicacion/${post.id}`) : pedirCuenta())}
            style={({ pressed }) => [styles.leer, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.75 }]}
            accessibilityRole="button"
          >
            <CommentIcon color={colors.accent} size={18} />
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>
              {post.autorOficial ? t('Responder') : `Responder a ${post.autor.split(' ')[0]}`}
              {post.comentarios ? ` · ${post.comentarios} ${post.comentarios === 1 ? 'respuesta' : 'respuestas'}` : ''}
            </Text>
          </Pressable>
        ) : post.libro && capitulo ? (
          <Pressable
            onPress={() => go(chapterHref(post.libro!, capitulo))}
            style={({ pressed }) => [styles.leer, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.75 }]}
            accessibilityRole="link"
            testID="deslizar-leer"
          >
            <OpenBookIcon color={colors.accent} size={18} />
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>
              Leer {post.libroNombre} {capitulo} completo
            </Text>
          </Pressable>
        ) : null}

        {/* Vida sin número: quién de tus amigos reaccionó, o «alguien oró hace 5 min» (src/lib/vidaComunidad.ts). */}
        {!post.mia && lineaVida(post.amigosReaccion, post.presencia) ? (
          <Text style={{ color: colors.muted, fontSize: 13.5, textAlign: 'center' }} numberOfLines={1} testID="deslizar-vida">
            {lineaVida(post.amigosReaccion, post.presencia)}
          </Text>
        ) : null}

        {/* Los versículos del banco de Zarza no son publicaciones: sin reacciones ni comentarios. */}
        {post.id.startsWith('semilla:') || post.id.startsWith('medio:') ? null : (
        <Reacciones
          post={post}
          grande
          extra={
            <Pressable
              onPress={() => (usuario ? go(`/comunidades/publicacion/${post.id}`) : pedirCuenta())}
              accessibilityRole="button"
              accessibilityLabel={post.tipo === 'pregunta' ? 'Responder' : 'Comentar'}
              style={({ pressed }) => [styles.comentar, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.75 }]}
            >
              <CommentIcon color={colors.muted} size={18} />
              {post.comentarios ? <Text style={{ color: colors.muted, fontWeight: '700', fontSize: 13 }}>{post.comentarios}</Text> : null}
            </Pressable>
          }
          amen={amen}
        />
        )}
      </View>
      <AmenQueSalta senal={amen} />
    </Pressable>
  );
});

type Item = Publicacion | 'final';

/** Cuántas pantallas a cada lado de la que se ve se dibujan de verdad (las demás son huecos). */
const CERCA = 2;

/** El color de fondo de una pantalla, para su hueco mientras está lejos. */
const colorDe = (p: Publicacion) => (p.tipo === 'video' && p.datos.medios?.length ? '#000' : aspectoDe(p).fondo.background);

const Hueco = memo(function Hueco({ alto, color }: { alto: number; color: string }) {
  return <View style={{ height: alto, backgroundColor: color }} />;
});

type Boton = { label: string; onPress: () => void; quiet?: boolean };

/** La pantalla del final, solo cuando no hay nada más (ni de antes) con qué seguir: te devuelve a tu propia lectura. */
function Final({ titulo, texto, botones, alto }: { titulo: string; texto: string; botones: Boton[]; alto: number }) {
  const colors = useColors();
  return (
    <View style={[styles.final, { height: alto }]} testID="deslizar-final">
      <View style={[styles.sello, { backgroundColor: colors.warmSoft }]}>
        <FlameIcon color={colors.warm} size={30} filled />
      </View>
      <Text style={[styles.grande, { color: colors.text, fontSize: 30, lineHeight: 38, textAlign: 'center' }]}>{titulo}</Text>
      <Text style={[styles.nota, { color: colors.muted, maxWidth: 380, textAlign: 'center' }]}>{texto}</Text>
      <View style={{ gap: 10, marginTop: 14, width: '100%', maxWidth: 340 }}>
        {botones.map((b) => (
          <Pressable
            key={b.label}
            onPress={b.onPress}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.boton,
              b.quiet
                ? { borderColor: colors.border, backgroundColor: colors.surface }
                : { borderColor: colors.accent, backgroundColor: colors.accent },
              pressed && { opacity: 0.8 },
            ]}
          >
            <Text style={{ color: b.quiet ? colors.text : colors.surface, fontWeight: '700', fontSize: 15 }}>{b.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  arriba: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  cerrar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  cerrarVideo: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'transparent' },
  pantalla: { flex: 1, paddingHorizontal: 24, gap: 18 },
  autor: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  centro: { flex: 1, justifyContent: 'center', gap: 16, paddingHorizontal: 6 },
  etiqueta: { fontSize: 12, fontWeight: '800', letterSpacing: 1.4, textAlign: 'center' },
  raya2: { width: 36, height: 3, borderRadius: 2, alignSelf: 'center' },
  grande: { fontFamily: serif, fontWeight: '600', textAlign: 'left' },
  nota: { fontSize: 16, lineHeight: 23 },
  referencia: { fontWeight: '800', fontSize: 15 },
  leer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 13,
  },
  reacciones: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  reaccion: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  comentar: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, borderWidth: 1, paddingVertical: 10, paddingHorizontal: 12 },
  final: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, gap: 12 },
  sello: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  boton: { borderRadius: 14, borderWidth: 1, paddingVertical: 14, alignItems: 'center' },
});
