import { Stack, router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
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
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Avatar } from '@/components/comunidad/ui';
import { CloseIcon, CommentIcon, FlameIcon, HeartIcon, OpenBookIcon, PrayIcon } from '@/components/icons';
import { ago, chapterHref, useAccount } from '@/lib/comunidad';
import { HIGHLIGHT_COLORS } from '@/lib/highlights';
import { Audiencia, Publicacion, REACCIONES, Reaccion, chaptersLabel, like, postReference, wall } from '@/lib/social';
import { getLastRead, isDark, serif, useColors, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';
import { DIAS_DESLIZAR, paraDeslizar } from '@/lib/deslizar';

const QUE: Record<Publicacion['tipo'], string> = {
  lectura: 'leyó',
  resaltado: 'resaltó',
  imagen: 'compartió',
  pregunta: 'pregunta',
  reflexion: 'aprendió',
};

const ICONO: Record<Reaccion, typeof HeartIcon> = { amen: FlameIcon, ore: PrayIcon, mehablo: HeartIcon };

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
  const lista = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (!usuario) return;
    const desde = new Date(Date.now() - DIAS_DESLIZAR * 86_400_000).toISOString();
    wall(filtro, undefined, desde)
      .then((p) => setPosts(paraDeslizar(p)))
      .catch((e) => (setError(e instanceof Error ? e.message : String(e)), setPosts([])));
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

  const columna = Math.min(ancho, 560);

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
            <Pantalla key={p.id} post={p} alto={alto} columna={columna} cerca={Math.abs(i - actual) <= 2} />
          ))}
          {posts!.length ? (
            <Final
              titulo="Ya estás al día"
              texto={`Viste lo que ${filtro === 'todos' ? 'compartió la comunidad' : 'compartieron tus amigos'} en los últimos ${DIAS_DESLIZAR} días. Lo que sigue es tu propia lectura.`}
              botones={[
                { label: 'Seguir leyendo mi Biblia', onPress: seguirLeyendo },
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
                  style={[styles.raya, { backgroundColor: i <= actual ? colors.warm : colors.border }]}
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
          <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700', minWidth: 38, textAlign: 'right' }}>
            {actual >= posts.length ? '✓' : `${actual + 1}/${posts.length}`}
          </Text>
        )}
      </View>
    </View>
  );
}

/** Una publicación a pantalla completa. */
function Pantalla({ post, alto, columna, cerca }: { post: Publicacion; alto: number; columna: number; cerca: boolean }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [mia, setMia] = useState<Reaccion | null>(
    post.miReaccion && post.miReaccion !== 'megusta' ? post.miReaccion : null,
  );
  const go = (href: string) => navigate(() => router.push(href as never), 'forward');
  const referencia = postReference(post);
  const capitulo = post.tipo === 'lectura' ? post.datos.capitulos?.at(-1) ?? post.capitulo : post.capitulo;
  const largo = (post.cita ?? post.texto ?? '').length;
  const tam = largo > 320 ? 20 : largo > 180 ? 24 : largo > 90 ? 28 : 32;

  const reaccionar = (r: Reaccion) => {
    const antes = mia;
    const nueva = mia === r ? null : r;
    setMia(nueva);
    like(post.id, nueva !== null, nueva ?? undefined).catch(() => setMia(antes));
  };

  return (
    <View style={{ height: alto, alignItems: 'center' }} testID="deslizar-pantalla">
      <View style={[styles.pantalla, { width: columna, paddingTop: insets.top + 56, paddingBottom: insets.bottom + 20 }]}>
        <Pressable onPress={() => go(`/comunidades/persona/${post.autorId}`)} style={styles.autor} accessibilityRole="link">
          <Avatar name={post.autor} foto={post.autorFoto} racha={post.autorRacha} servicio={post.autorServicio} size={40} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }} numberOfLines={1}>
              {post.autor} <Text style={{ color: colors.muted, fontWeight: '500' }}>{QUE[post.tipo]}</Text>
            </Text>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 1 }}>{ago(post.actualizado)}</Text>
          </View>
        </Pressable>

        <View style={styles.centro}>
          {!cerca ? null : post.tipo === 'lectura' ? (
            <>
              <Text style={[styles.etiqueta, { color: colors.warm }]}>LEYÓ HOY</Text>
              <Text style={[styles.grande, { color: colors.text, fontSize: 40, lineHeight: 48 }]}>{chaptersLabel(post)}</Text>
              {post.texto ? <Text style={[styles.nota, { color: colors.muted }]}>{post.texto}</Text> : null}
            </>
          ) : (
            <>
              {post.texto && post.tipo !== 'resaltado' ? (
                <Text
                  style={[
                    post.cita ? styles.nota : styles.grande,
                    { color: post.cita ? colors.muted : colors.text },
                    !post.cita && { fontSize: tam, lineHeight: tam * 1.32 },
                  ]}
                  numberOfLines={post.cita ? 4 : 12}
                >
                  {post.texto}
                </Text>
              ) : null}
              {post.cita ? (
                <View
                  style={
                    post.tipo === 'resaltado'
                      ? [styles.resaltado, { backgroundColor: HIGHLIGHT_COLORS[post.datos.color ?? 'amarillo'] }]
                      : undefined
                  }
                >
                  <Text style={[styles.grande, { color: colors.text, fontSize: tam, lineHeight: tam * 1.32 }]} numberOfLines={14}>
                    «{post.cita}»
                  </Text>
                </View>
              ) : null}
              {referencia ? (
                <Text style={[styles.referencia, { color: colors.accent }]}>
                  {referencia}
                  {post.version ? ` · ${post.version}` : ''}
                </Text>
              ) : null}
              {post.tipo === 'resaltado' && post.texto ? <Text style={[styles.nota, { color: colors.muted }]}>{post.texto}</Text> : null}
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
              Responder a {post.autor.split(' ')[0]}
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

        <View style={styles.reacciones}>
          {REACCIONES.map((r) => {
            const Icono = ICONO[r.valor];
            const on = mia === r.valor;
            return (
              <Pressable
                key={r.valor}
                onPress={() => reaccionar(r.valor)}
                accessibilityRole="button"
                aria-selected={on}
                accessibilityLabel={on ? `${r.hecho}. Tocar para quitar` : r.nombre}
                testID={`reaccion-${r.valor}`}
                style={({ pressed }) => [
                  styles.reaccion,
                  { borderColor: on ? colors.warm : colors.border, backgroundColor: on ? colors.warmSoft : colors.surface },
                  pressed && { transform: [{ scale: 0.96 }] },
                ]}
              >
                <Icono color={on ? colors.warm : colors.muted} size={18} {...(r.valor !== 'ore' ? { filled: on } : {})} />
                <Text style={{ color: on ? colors.warm : colors.text, fontWeight: '700', fontSize: 13 }} numberOfLines={1}>
                  {r.corto}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => go(`/comunidades/publicacion/${post.id}`)}
            accessibilityRole="button"
            accessibilityLabel={post.tipo === 'pregunta' ? 'Responder' : 'Comentar'}
            style={({ pressed }) => [styles.comentar, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.75 }]}
          >
            <CommentIcon color={colors.muted} size={18} />
            {post.comentarios ? <Text style={{ color: colors.muted, fontWeight: '700', fontSize: 13 }}>{post.comentarios}</Text> : null}
          </Pressable>
        </View>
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
  centro: { flex: 1, justifyContent: 'center', gap: 14 },
  etiqueta: { fontSize: 12, fontWeight: '800', letterSpacing: 1.4 },
  grande: { fontFamily: serif, fontWeight: '600', textAlign: 'left' },
  nota: { fontSize: 16, lineHeight: 23 },
  referencia: { fontWeight: '800', fontSize: 15 },
  resaltado: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, alignSelf: 'flex-start' },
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
