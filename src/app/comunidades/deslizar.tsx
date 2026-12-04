import { Stack, router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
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

import MedioZarza from '@/components/comunidad/MedioZarza';
import { Avatar, AvatarZarza, SelloOficial } from '@/components/comunidad/ui';
import Reacciones from '@/components/comunidad/Reacciones';
import { CloseIcon, CommentIcon, FlameIcon, OpenBookIcon } from '@/components/icons';
import { type Cerca, getCerca } from '@/lib/cerca';
import { nombresJuntos } from '@/lib/cercaTexto';
import { ago, chapterHref, useAccount } from '@/lib/comunidad';
import { idsUnicos, useLetras } from '@/lib/fondos';
import { Audiencia, Publicacion, chaptersLabel, postReference, wall } from '@/lib/social';
import { getLastRead, isDark, serif, useColors, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';
import { DIAS_DESLIZAR, aspectoDe, paraDeslizar } from '@/lib/deslizar';

const QUE: Record<Publicacion['tipo'], string> = {
  lectura: 'leyó',
  resaltado: 'resaltó',
  imagen: 'compartió',
  pregunta: 'pregunta',
  reflexion: 'aprendió',
  video: 'compartió un video',
  carrusel: 'compartió',
};

/**
 * «Deslizar lo de hoy»: lo que compartieron tus amigos estos días, una cosa por pantalla, como en las apps de
 * videos, pero con un final («Ya estás al día»), cada versículo con su capítulo a un toque y reacciones con
 * sentido (Amén, Oré por esto, Me habló) en vez de un contador de «me gusta».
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
  const [error, setError] = useState<string | null>(null);
  const [actual, setActual] = useState(0);
  // Para terminar con un gesto hacia alguien: orar por un pedido o conversar sobre un capítulo leído juntos.
  const [cerca, setCerca] = useState<Cerca | null>(null);
  const lista = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (!usuario) return;
    const desde = new Date(Date.now() - DIAS_DESLIZAR * 86_400_000).toISOString();
    wall(filtro, undefined, desde)
      .then((p) => setPosts(paraDeslizar(p)))
      .catch((e) => (setError(e instanceof Error ? e.message : String(e)), setPosts([])));
    getCerca().then(setCerca).catch(() => {});
  }, [usuario?.id, filtro]);

  const go = (href: string) => navigate(() => router.push(href as never), 'forward');
  const salir = () => (router.canGoBack() ? router.back() : router.replace('/comunidades' as never));
  const total = (posts?.length ?? 0) + 1; // + la pantalla final
  const irA = useCallback(
    (i: number) => {
      const n = Math.max(0, Math.min(total - 1, i));
      lista.current?.scrollTo({ y: n * alto, animated: true });
      setActual(n);
    },
    [alto, total],
  );

  // En el computador: flechas ↑ ↓ (y espacio) para pasar, Escape para salir.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      const paso = ['ArrowDown', 'PageDown', ' '].includes(e.key) ? 1 : ['ArrowUp', 'PageUp'].includes(e.key) ? -1 : 0;
      if (paso) {
        e.preventDefault();
        irA(actual + paso);
      } else if (e.key === 'Escape') salir();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actual, irA]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.y / alto);
    if (i !== actual) setActual(i);
  };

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
          label: `Conversar sobre ${juntos.libroNombre} ${juntos.capitulo} con ${nombresJuntos(juntos.amigos)}`,
          onPress: () => go(`/comunidades/charla/${juntos.libro}/${juntos.capitulo}`),
        }
      : null;

  const columna = Math.min(ancho, 560);
  // Sobre los fondos dibujados, la barra de arriba va en blanco; en la pantalla final, con los colores de la app.
  const sobreArte = !!posts && actual < posts.length;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} testID="deslizar">
      <Stack.Screen options={{ headerShown: false, title: 'Deslizar lo de hoy' }} />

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

      {!ready || (usuario && posts === null) ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: alto * 0.4 }} />
      ) : !usuario ? (
        <Final
          titulo="Entra para ver a tus amigos"
          texto="Aquí deslizas lo que leen y comparten tus amigos. Necesitas una cuenta para tener amigos."
          botones={[
            { label: 'Entrar', onPress: () => go('/entrar') },
            { label: 'Volver', onPress: salir, quiet: true },
          ]}
          alto={alto}
        />
      ) : (
        <ScrollView
          ref={lista}
          pagingEnabled
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={64}
          testID="deslizar-lista"
        >
          {posts!.map((p, i) => (
            <Pantalla key={p.id} post={p} alto={alto} ancho={ancho} columna={columna} cerca={Math.abs(i - actual) <= 2} activo={i === actual} />
          ))}
          {posts!.length ? (
            <Final
              titulo="Ya estás al día"
              texto={`Viste lo que ${filtro === 'todos' ? 'compartió la comunidad' : 'compartieron tus amigos'} en los últimos ${DIAS_DESLIZAR} días. ${gesto ? 'Antes de irte, un gesto para alguien:' : 'Lo que sigue es tu propia lectura.'}`}
              botones={[
                ...(gesto ? [gesto] : []),
                { label: 'Seguir leyendo mi Biblia', onPress: seguirLeyendo, quiet: !!gesto },
                { label: 'Volver a Comunidad', onPress: salir, quiet: true },
              ]}
              alto={alto}
            />
          ) : (
            <Final
              titulo={error ? 'No se pudo cargar' : 'Nada nuevo por ahora'}
              texto={
                error ??
                `Tus amigos no han compartido nada en los últimos ${DIAS_DESLIZAR} días. Cuando lean, resalten o pregunten algo, lo verás aquí.`
              }
              botones={[
                { label: 'Seguir leyendo mi Biblia', onPress: seguirLeyendo },
                { label: 'Agregar amigos', onPress: () => go('/comunidades/amigos'), quiet: true },
              ]}
              alto={alto}
            />
          )}
        </ScrollView>
      )}

      {/* Arriba: salir y cuánto falta. Se ve el final desde el principio: no es un pozo sin fondo. */}
      <View
        style={[styles.arriba, { top: insets.top + 8, left: Math.max(16, (ancho - columna) / 2 + 8), right: Math.max(16, (ancho - columna) / 2 + 8) }]}
        pointerEvents="box-none"
      >
        <Pressable
          onPress={salir}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          style={[styles.cerrar, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <CloseIcon color={colors.text} size={18} />
        </Pressable>
        {posts && posts.length > 0 ? (
          <View style={styles.progreso} accessibilityLabel={`${Math.min(actual + 1, posts.length)} de ${posts.length}`}>
            {posts.length <= 24 ? (
              posts.map((p, i) => (
                <View
                  key={p.id}
                  style={[styles.raya, { backgroundColor: i <= actual ? colors.warm : sobreArte ? 'rgba(128,128,128,0.45)' : colors.border }]}
                />
              ))
            ) : (
              <View style={[styles.raya, { backgroundColor: colors.border, flex: 1 }]}>
                <View style={{ height: 3, borderRadius: 2, backgroundColor: colors.warm, width: `${(Math.min(actual + 1, posts.length) / posts.length) * 100}%` }} />
              </View>
            )}
          </View>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        {posts && posts.length > 0 && (
          <Text
            style={[
              { color: sobreArte ? '#FFFFFF' : colors.muted, fontSize: 12, fontWeight: '700', minWidth: 38, textAlign: 'right' },
              sobreArte && { textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 6 },
            ]}
          >
            {actual >= posts.length ? '✓' : `${actual + 1}/${posts.length}`}
          </Text>
        )}
      </View>
    </View>
  );
}

/** Una publicación a pantalla completa. */
function Pantalla({
  post,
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
  /** Es la pantalla a la vista: el video de Zarza arranca sin sonido. */
  activo: boolean;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const go = (href: string) => navigate(() => router.push(href as never), 'forward');
  const referencia = postReference(post);
  const capitulo = post.tipo === 'lectura' ? post.datos.capitulos?.at(-1) ?? post.capitulo : post.capitulo;
  const pregunta = post.tipo === 'pregunta';
  const largo = ((pregunta ? post.texto : post.cita) ?? post.texto ?? '').length;
  const tam = largo > 320 ? 21 : largo > 180 ? 25 : largo > 90 ? 29 : 34;

  // El mismo fondo dibujado de «compartir como imagen» detrás de cada pantalla.
  const look = aspectoDe(post);
  const { fondo, letra } = look;
  const letras = useLetras(!!letra.family);
  const xml = useMemo(() => {
    if (!cerca) return null;
    const svg = fondo.svg?.(Math.round(ancho), Math.round(alto));
    return svg ? idsUnicos(svg, `d${post.id.replace(/[^a-zA-Z0-9]/g, '')}`) : null;
  }, [cerca, fondo, ancho, alto, post.id]);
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
    <View style={{ height: alto, width: ancho, alignItems: 'center', backgroundColor: fondo.background }} testID="deslizar-pantalla">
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
                <Text style={[{ color: fondo.text, fontWeight: '700', fontSize: 15 }, sombra]}>Zarza</Text>
                <SelloOficial />
              </View>
              <Text style={[{ color: fondo.muted, fontSize: 12, marginTop: 1 }, sombra]} numberOfLines={1}>
                {post.datos.etiqueta ?? QUE[post.tipo]} · {ago(post.actualizado)}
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
              <MedioZarza post={post} ancho={columna - 48} alto={alto - 330} activo={activo} />
              {post.texto ? (
                <Text style={[styles.nota, { color: fondo.text, textAlign: 'center' }, sombra]} numberOfLines={3}>
                  {post.texto}
                </Text>
              ) : null}
            </>
          ) : post.tipo === 'lectura' ? (
            <>
              <Text style={[styles.etiqueta, { color: fondo.accent }, sombra]}>LEYÓ HOY</Text>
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
            onPress={() => go(`/comunidades/publicacion/${post.id}`)}
            style={({ pressed }) => [styles.leer, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.75 }]}
            accessibilityRole="button"
          >
            <CommentIcon color={colors.accent} size={18} />
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>
              {post.autorOficial ? 'Responder' : `Responder a ${post.autor.split(' ')[0]}`}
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

        <Reacciones
          post={post}
          grande
          extra={
            <Pressable
              onPress={() => go(`/comunidades/publicacion/${post.id}`)}
              accessibilityRole="button"
              accessibilityLabel={post.tipo === 'pregunta' ? 'Responder' : 'Comentar'}
              style={({ pressed }) => [styles.comentar, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.75 }]}
            >
              <CommentIcon color={colors.muted} size={18} />
              {post.comentarios ? <Text style={{ color: colors.muted, fontWeight: '700', fontSize: 13 }}>{post.comentarios}</Text> : null}
            </Pressable>
          }
        />
      </View>
    </View>
  );
}

type Boton = { label: string; onPress: () => void; quiet?: boolean };

/** La pantalla del final: el feed se acaba y te devuelve a tu propia lectura. */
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
  progreso: { flex: 1, flexDirection: 'row', gap: 3, alignItems: 'center' },
  raya: { flex: 1, height: 3, borderRadius: 2, overflow: 'hidden' },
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
