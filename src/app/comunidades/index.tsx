import { Stack, router, useFocusEffect } from 'expo-router';
import { type ReactNode, useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import CercaDeTi from '@/components/comunidad/CercaDeTi';
import Post from '@/components/comunidad/Post';
import { EntradaEventos } from '@/components/evento/piezas';
import Welcome from '@/components/comunidad/Welcome';
import { NeedsConnection } from '@/components/SinConexion';
import InvitarAmigosCard from '@/components/comunidad/InvitarAmigosCard';
import { Avatar, Button, Card, Chips, ErrorText, text } from '@/components/comunidad/ui';
import { useRacha } from '@/lib/racha';
import { ChevronRightIcon, ChurchIcon, HeartIcon, InviteIcon, LockIcon } from '@/components/icons';
import { type Cerca, getCerca } from '@/lib/cerca';
import { cuantasSinVer, paraDeslizar } from '@/lib/deslizar';
import { useVistas } from '@/lib/deslizarVistas';
import { medirPublicacion, pasoEmbudo } from '@/lib/medirComunidad';
import { useServicio } from '@/lib/servicioUso';
import { useAccount } from '@/lib/comunidad';
import { useOnline } from '@/lib/conexion';
import { Audiencia, Publicacion, network, wall } from '@/lib/social';
import { serif, useColors, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';

/**
 * La pestaña Comunidad. Primero «Cerca de ti» (tus amigos, lo que leyeron contigo, quién necesita oración), después
 * deslizar lo de hoy y, al fondo, el muro de lo que comparten tus amigos o toda la comunidad (doc «Comunidad sana»).
 */
export default function Comunidad() {
  const colors = useColors();
  const { ready, usuario } = useAccount();
  const racha = useRacha();
  const servicio = useServicio();
  const online = useOnline();
  // En el Modo Jóvenes solo se ve lo de los amigos y los grupos: nada de desconocidos.
  const jovenes = useSettings().settings.modo === 'jovenes';
  const [elegido, setFilter] = useState<Audiencia>('amigos');
  const filter: Audiencia = jovenes ? 'amigos' : elegido;
  const [posts, setPosts] = useState<Publicacion[] | null>(null);
  const [more, setMore] = useState(true);
  const [requests, setRequests] = useState(0);
  const [versos, setVersos] = useState(0);
  const [cerca, setCerca] = useState<Cerca | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Sin amigos todavía: se ve «Todos» por defecto y una invitación a traer 2 o 3 (Mike, 2026-12-15).
  const [sinAmigos, setSinAmigos] = useState<{ codigo: string | null } | null>(null);
  const elegidoAMano = useRef(false);
  const [refreshing, setRefreshing] = useState(false);
  // Solo cuenta la última carga: si se cambia de filtro a mitad, la respuesta anterior se descarta.
  const latest = useRef(0);

  const load = useCallback(async (which: Audiencia, append?: string) => {
    const n = ++latest.current;
    setError(null);
    try {
      const page = await wall(which, append);
      if (n !== latest.current) return;
      setPosts((old) => (append && old ? [...old, ...page] : page));
      setMore(page.length >= 30);
    } catch (e) {
      if (n !== latest.current) return;
      setError(e instanceof Error ? e.message : String(e));
      if (!append) setPosts([]);
    }
  }, []);

  // Al volver a la pestaña se refresca, para ver los «me gusta» y comentarios nuevos.
  useFocusEffect(
    useCallback(() => {
      if (!online || !ready) return;
      // Qué funciona en Comunidad (src/lib/medirComunidad.ts): cuántos llegan sin cuenta o sin amigos.
      pasoEmbudo(usuario ? 'con-cuenta' : 'sin-cuenta');
      if (!usuario) return;
      load(filter);
      getCerca().then(setCerca).catch(() => {});
      network()
        .then((r) => {
          setRequests(r.recibidas.length);
          setVersos(r.versiculosNuevos ?? 0);
          pasoEmbudo(r.amigos.length ? 'con-amigos' : 'sin-amigos');
          setSinAmigos(r.amigos.length ? null : { codigo: r.codigo ?? null });
          // Sin amigos, «Amigos» sería un muro vacío: se pasa a «Todos», salvo que la persona eligiera a mano.
          if (!r.amigos.length && !elegidoAMano.current && !jovenes) setFilter((f) => (f === 'amigos' ? 'todos' : f));
        })
        .catch(() => {});
    }, [usuario?.id, filter, load, online, ready, jovenes]),
  );

  // Qué publicaciones del muro llegan a verse (la mitad en pantalla), una vez cada una, sin saber quién las ve.
  const vista = useRef({ y: 0, alto: 0, lista: 0 });
  const capas = useRef(new Map<string, { y: number; alto: number; post: Publicacion }>());
  const yaVistas = useRef(new Set<string>());

  const change = (f: Audiencia) => {
    // Tocar el filtro que ya está no recarga nada: sin esto se quedaba cargando para siempre.
    if (f === filter) return;
    setFilter(f);
    setPosts(null);
    capas.current.clear();
  };

  const refresh = async () => {
    setRefreshing(true);
    getCerca().then(setCerca).catch(() => {});
    await load(filter);
    setRefreshing(false);
  };

  const go = (href: string) => navigate(() => router.push(href as never), 'forward');
  // Cuántas cosas nuevas hay para deslizar (de lo ya cargado: no pide nada más al servidor).
  // Solo las que no se han visto: al terminar de deslizar queda «Al día» (como el anillo gris de las historias).
  const vistas = useVistas();
  const nuevas = useMemo(() => (posts && vistas ? cuantasSinVer(paraDeslizar(posts), vistas) : 0), [posts, vistas]);

  const revisarVistas = () => {
    const { y, alto, lista } = vista.current;
    if (!alto) return;
    for (const [id, c] of capas.current) {
      const centro = lista + c.y + c.alto / 2;
      if (yaVistas.current.has(id) || centro < y || centro > y + alto) continue;
      yaVistas.current.add(id);
      medirPublicacion('ver', c.post);
      pasoEmbudo('ver-muro');
    }
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.page}
      onLayout={(e) => ((vista.current.alto = e.nativeEvent.layout.height), revisarVistas())}
      onScroll={(e) => ((vista.current.y = e.nativeEvent.contentOffset.y), revisarVistas())}
      scrollEventThrottle={250}
      refreshControl={usuario ? <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} /> : undefined}
    >
      <Stack.Screen
        options={{
          title: 'Comunidad',
          headerRight: () =>
            usuario ? (
              <Pressable onPress={() => go('/cuenta')} hitSlop={8} style={{ marginRight: 16 }} accessibilityLabel="Tu cuenta">
                <Avatar name={usuario.nombre} foto={usuario.foto} racha={racha.actual} servicio={servicio.total} size={30} />
              </Pressable>
            ) : null,
        }}
      />

      {!online ? (
        <NeedsConnection
          title="La comunidad necesita internet"
          intro="Las publicaciones, los amigos y los grupos viven en el servidor. Cuando vuelvas a tener conexión los verás aquí; mientras, puedes seguir leyendo lo que descargaste."
        />
      ) : !ready ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
      ) : !usuario ? (
        <>
          <Text style={[text.title, { color: colors.text, marginBottom: 12 }]}>La comunidad</Text>
          <Welcome intro="Mira lo que leen tus amigos, comparte los versículos que resaltas y las imágenes que creas, haz preguntas y anímense unos a otros." />
          <EntradaEventos style={{ marginTop: 14 }} />
        </>
      ) : (
        <>
          {/* Sin amigos, una sola tarjeta: invitar por WhatsApp o buscarlos (en vez de «Tu círculo empieza…»). */}
          {sinAmigos && !jovenes ? (
            <InvitarAmigosCard codigo={sinAmigos.codigo} />
          ) : cerca ? (
            <CercaDeTi cerca={cerca} onCambio={() => getCerca().then(setCerca).catch(() => {})} />
          ) : null}

          <Pressable
            onPress={() => (pasoEmbudo('entrada-deslizar'), go(`/comunidades/deslizar${filter === 'todos' ? '?filtro=todos' : ''}`))}
            accessibilityRole="link"
            testID="entrada-deslizar"
            accessibilityLabel={nuevas ? `Deslizar lo de hoy, ${nuevas} nuevas` : 'Deslizar lo de hoy'}
            style={({ pressed }) => [styles.deslizar, { backgroundColor: colors.warmSoft, borderColor: colors.warm }, pressed && { opacity: 0.8 }]}
          >
            <View style={styles.pila}>
              {[1, 0].map((n) => (
                <View
                  key={n}
                  style={[
                    styles.hoja,
                    { backgroundColor: colors.surface, borderColor: nuevas ? colors.warm : colors.border, opacity: 1 - n * 0.35, transform: [{ translateY: -n * 4 }, { scale: 1 - n * 0.1 }] },
                  ]}
                />
              ))}
            </View>
            <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15, flex: 1 }} numberOfLines={1}>
              Deslizar lo de hoy
            </Text>
            {posts !== null && vistas !== null && (
              <Text style={{ color: nuevas ? colors.warm : colors.muted, fontWeight: '700', fontSize: 13 }}>{nuevas ? `${nuevas} ${nuevas === 1 ? 'nueva' : 'nuevas'}` : 'Al día'}</Text>
            )}
            <ChevronRightIcon color={colors.warm} size={18} />
          </Pressable>

          {/* Accesos en una sola fila, para que el muro se vea sin bajar. */}
          <View style={styles.accesos}>
            <Acceso
              label="Eventos"
              onPress={() => go('/eventos')}
              icon={<ChurchIcon color={colors.warm} size={20} />}
              accessibilityLabel="Eventos de la iglesia"
            />
            <Acceso
              label="Para ti"
              onPress={() => go('/recibidos')}
              icon={<HeartIcon color={colors.warm} size={20} />}
              badge={versos}
              accessibilityLabel={versos ? `Versículos para ti, ${versos} nuevos` : 'Versículos para ti'}
            />
            <Acceso
              label="Invitar"
              onPress={() => go('/invitar')}
              icon={<InviteIcon color={colors.warm} size={20} />}
              testID="entrada-invitar"
              accessibilityLabel="Invitar amigos a Zarza"
            />
          </View>

          <Text style={[styles.seccion, { color: colors.text }]}>Lo que comparten</Text>
          <Pressable onPress={() => go('/comunidades/publicar')} accessibilityRole="button">
            <Card style={styles.composer}>
              <Avatar name={usuario.nombre} foto={usuario.foto} racha={racha.actual} servicio={servicio.total} size={36} filled />
              <Text style={{ color: colors.muted, flex: 1, fontSize: 15 }}>Comparte algo o pregúntales a tus amigos…</Text>
            </Card>
          </Pressable>

          <View style={styles.bar}>
            {jovenes ? (
              <Pressable onPress={() => go('/grupos')} hitSlop={8} accessibilityRole="link" testID="jovenes-grupos">
                <Text style={{ color: colors.muted, fontSize: 13 }}>
                  Solo tus amigos y <Text style={{ color: colors.accent, fontWeight: '700' }}>tus grupos ›</Text>
                </Text>
              </Pressable>
            ) : (
              <Chips
                options={[
                  { value: 'amigos', label: 'Amigos' },
                  { value: 'todos', label: 'Todos' },
                ]}
                value={filter}
                onChange={(f) => {
                  elegidoAMano.current = true;
                  change(f);
                }}
              />
            )}
            <Pressable onPress={() => go('/comunidades/amigos')} hitSlop={8} style={styles.friends} accessibilityRole="link">
              <Text style={{ color: colors.accent, fontWeight: '700' }}>＋ Amigos</Text>
              {requests > 0 && (
                <View style={[styles.badge, { backgroundColor: colors.accent }]}>
                  <Text style={{ color: colors.surface, fontSize: 11, fontWeight: '700' }}>{requests}</Text>
                </View>
              )}
            </Pressable>
          </View>

          <ErrorText>{error}</ErrorText>


          {posts === null ? (
            <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} />
          ) : posts.length === 0 ? (
            <Card style={{ gap: 12, marginTop: 4 }}>
              <Text style={[text.body, { color: colors.text }]}>
                {filter === 'amigos'
                  ? 'Aquí verás lo que leen tus amigos, los versículos que resaltan, las imágenes que crean y sus preguntas.'
                  : 'Todavía nadie ha publicado para toda la comunidad. ¡Sé el primero con una pregunta o un versículo!'}
              </Text>
              {filter === 'amigos' && <Button label="Agregar amigos" kind="outline" onPress={() => go('/comunidades/amigos')} />}
              <Text style={[text.small, { color: colors.muted }]}>
                Para compartir un versículo, tócalo mientras lees y elige «Compartir» y luego «Publicar en Comunidad».
              </Text>
            </Card>
          ) : (
            <View style={{ gap: 14 }} onLayout={(e) => ((vista.current.lista = e.nativeEvent.layout.y), revisarVistas())}>
              {posts.map((p) => (
                <View
                  key={p.id}
                  onLayout={(e) => {
                    capas.current.set(p.id, { y: e.nativeEvent.layout.y, alto: e.nativeEvent.layout.height, post: p });
                    revisarVistas();
                  }}
                >
                  <Post post={p} />
                </View>
              ))}
              {more && (
                <Button label="Ver más" kind="quiet" onPress={() => load(filter, posts[posts.length - 1].actualizado)} />
              )}
            </View>
          )}

          {/* La promesa de privacidad, a la vista (en contraste con apps que venden los pedidos de oración). */}
          <Pressable
            onPress={() => go('/comunidades/privacidad')}
            style={({ pressed }) => [styles.promesa, { borderColor: colors.border }, pressed && { opacity: 0.75 }]}
            accessibilityRole="link"
            testID="promesa-privacidad"
          >
            <LockIcon color={colors.muted} size={16} />
            <Text style={{ color: colors.muted, fontSize: 13, flex: 1 }}>
              Tus oraciones y lo que compartes no se venden ni se analizan para anuncios.
            </Text>
            <ChevronRightIcon color={colors.muted} size={16} />
          </Pressable>
        </>
      )}
    </ScrollView>
  );
}

/** Un acceso pequeño de la fila de Comunidad: ícono y una palabra. */
function Acceso({
  label,
  icon,
  onPress,
  badge = 0,
  testID,
  accessibilityLabel,
}: {
  label: string;
  icon: ReactNode;
  onPress: () => void;
  badge?: number;
  testID?: string;
  accessibilityLabel: string;
}) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={({ pressed }) => [styles.acceso, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && { opacity: 0.75 }]}
    >
      <View style={[styles.accesoIcon, { backgroundColor: colors.warmSoft }]}>
        {icon}
        {badge > 0 && (
          <View style={[styles.badge, styles.badgeIcon, { backgroundColor: colors.warm }]}>
            <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>{badge}</Text>
          </View>
        )}
      </View>
      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 60, maxWidth: 640, width: '100%', alignSelf: 'center' },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, marginBottom: 14 },
  seccion: { fontFamily: serif, fontSize: 20, fontWeight: '700', marginTop: 26, marginBottom: 10 },
  promesa: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16, marginTop: 28 },
  friends: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  deslizar: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: 1, paddingVertical: 10, paddingHorizontal: 12, marginTop: 10 },
  pila: { width: 20, height: 24, alignItems: 'center', justifyContent: 'flex-end' },
  hoja: { position: 'absolute', bottom: 0, width: 18, height: 22, borderRadius: 4, borderWidth: 1.5 },
  accesos: { flexDirection: 'row', gap: 8, marginTop: 8 },
  acceso: { flex: 1, alignItems: 'center', gap: 6, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 10 },
  accesoIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  badgeIcon: { position: 'absolute', top: -4, right: -8 },
  badge: { minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
});
