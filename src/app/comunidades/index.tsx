import { Stack, router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import Post from '@/components/comunidad/Post';
import { EntradaEventos } from '@/components/evento/piezas';
import Welcome from '@/components/comunidad/Welcome';
import { NeedsConnection } from '@/components/SinConexion';
import { Avatar, Button, Card, Chips, ErrorText, text } from '@/components/comunidad/ui';
import { useRacha } from '@/lib/racha';
import { ChevronRightIcon, HeartIcon, InviteIcon } from '@/components/icons';
import { paraDeslizar } from '@/lib/deslizar';
import { useServicio } from '@/lib/servicioUso';
import { useAccount } from '@/lib/comunidad';
import { useOnline } from '@/lib/conexion';
import { Audiencia, Publicacion, network, wall } from '@/lib/social';
import { useColors, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';

/** La pestaña Comunidad: lo que leen y comparten tus amigos y la comunidad, con «me gusta» y comentarios. */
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
  const [error, setError] = useState<string | null>(null);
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
      if (!usuario || !online) return;
      load(filter);
      network()
        .then((r) => (setRequests(r.recibidas.length), setVersos(r.versiculosNuevos ?? 0)))
        .catch(() => {});
    }, [usuario?.id, filter, load, online]),
  );

  const change = (f: Audiencia) => {
    setFilter(f);
    setPosts(null);
  };

  const refresh = async () => {
    setRefreshing(true);
    await load(filter);
    setRefreshing(false);
  };

  const go = (href: string) => navigate(() => router.push(href as never), 'forward');
  // Cuántas cosas nuevas hay para deslizar (de lo ya cargado: no pide nada más al servidor).
  const nuevas = useMemo(() => (posts ? paraDeslizar(posts).length : 0), [posts]);

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.page}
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
          <Pressable onPress={() => go('/comunidades/publicar')} accessibilityRole="button">
            <Card style={styles.composer}>
              <Avatar name={usuario.nombre} foto={usuario.foto} racha={racha.actual} servicio={servicio.total} size={36} filled />
              <Text style={{ color: colors.muted, flex: 1, fontSize: 15 }}>
                {jovenes ? 'Pregúntales algo a tus amigos…' : 'Pregúntale algo a la comunidad…'}
              </Text>
            </Card>
          </Pressable>

          <Pressable
            onPress={() => go(`/comunidades/deslizar${filter === 'todos' ? '?filtro=todos' : ''}`)}
            accessibilityRole="link"
            testID="entrada-deslizar"
            accessibilityLabel={nuevas ? `Deslizar lo de hoy, ${nuevas} nuevas` : 'Deslizar lo de hoy'}
            style={({ pressed }) => [styles.deslizar, { backgroundColor: colors.warmSoft, borderColor: colors.warm }, pressed && { opacity: 0.8 }]}
          >
            <View style={styles.pila}>
              {[2, 1, 0].map((n) => (
                <View
                  key={n}
                  style={[
                    styles.hoja,
                    { backgroundColor: colors.surface, borderColor: colors.warm, opacity: 1 - n * 0.28, transform: [{ translateY: -n * 5 }, { scale: 1 - n * 0.08 }] },
                  ]}
                >
                  {n === 0 && [16, 12, 14].map((w, i) => <View key={i} style={{ width: w, height: 2, borderRadius: 1, backgroundColor: colors.warm, opacity: 0.55, marginTop: i ? 4 : 0 }} />)}
                </View>
              ))}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '800', fontSize: 16 }}>Deslizar lo de hoy</Text>
              <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>
                {posts === null
                  ? 'Lo que leen y comparten tus amigos, uno a uno'
                  : nuevas
                    ? `${nuevas === 1 ? '1 cosa nueva' : `${nuevas} cosas nuevas`} · termina cuando estés al día`
                    : 'Estás al día: nada nuevo por ahora'}
              </Text>
            </View>
            <ChevronRightIcon color={colors.warm} size={20} />
          </Pressable>

          <EntradaEventos style={{ marginTop: 10 }} />
          <Pressable
            onPress={() => go('/recibidos')}
            accessibilityRole="link"
            accessibilityLabel={versos ? `Versículos para ti, ${versos} nuevos` : 'Versículos para ti'}
            style={({ pressed }) => [styles.entry, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && { opacity: 0.75 }]}
          >
            <View style={[styles.entryIcon, { backgroundColor: colors.warmSoft }]}>
              <HeartIcon color={colors.warm} size={20} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>Versículos para ti</Text>
              <Text style={{ color: colors.muted, fontSize: 13, marginTop: 1 }}>
                {versos ? `${versos === 1 ? 'Un amigo te envió uno' : `Te enviaron ${versos}`}: responde «Amén» o «Gracias»` : 'Los que te envían tus amigos y los que tú envías'}
              </Text>
            </View>
            {versos > 0 ? (
              <View style={[styles.badge, { backgroundColor: colors.warm }]}>
                <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>{versos}</Text>
              </View>
            ) : (
              <ChevronRightIcon color={colors.muted} size={18} />
            )}
          </Pressable>

          <Pressable
            onPress={() => go('/invitar')}
            accessibilityRole="link"
            testID="entrada-invitar"
            style={({ pressed }) => [styles.entry, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && { opacity: 0.75 }]}
          >
            <View style={[styles.entryIcon, { backgroundColor: colors.warmSoft }]}>
              <InviteIcon color={colors.warm} size={20} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>Invitar amigos a Zarza</Text>
              <Text style={{ color: colors.muted, fontSize: 13, marginTop: 1 }}>Un enlace para compartir: quien se une queda como tu amigo</Text>
            </View>
            <ChevronRightIcon color={colors.muted} size={18} />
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
                onChange={change}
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
            <View style={{ gap: 14 }}>
              {posts.map((p) => (
                <Post key={p.id} post={p} />
              ))}
              {more && (
                <Button label="Ver más" kind="quiet" onPress={() => load(filter, posts[posts.length - 1].actualizado)} />
              )}
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 60, maxWidth: 640, width: '100%', alignSelf: 'center' },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 14 },
  friends: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 12, marginTop: 10 },
  deslizar: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 18, borderWidth: 1, paddingVertical: 14, paddingHorizontal: 14, marginTop: 12 },
  pila: { width: 34, height: 44, alignItems: 'center', justifyContent: 'flex-end' },
  hoja: { position: 'absolute', bottom: 0, width: 30, height: 38, borderRadius: 7, borderWidth: 1.5, alignItems: 'flex-start', justifyContent: 'center', paddingLeft: 5 },
  entryIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  badge: { minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
});
