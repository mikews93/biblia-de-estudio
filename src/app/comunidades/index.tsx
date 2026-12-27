import AsyncStorage from '@react-native-async-storage/async-storage';
import { Stack, router, useFocusEffect } from 'expo-router';
import { type ReactNode, useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import CercaDeTi from '@/components/comunidad/CercaDeTi';
import FilaHistorias from '@/components/comunidad/FilaHistorias';
import Post from '@/components/comunidad/Post';
import { EntradaEventos } from '@/components/evento/piezas';
import Welcome from '@/components/comunidad/Welcome';
import { NeedsConnection } from '@/components/SinConexion';
import InvitarAmigosCard from '@/components/comunidad/InvitarAmigosCard';
import { Avatar, Button, Card, Chips, ErrorText, text } from '@/components/comunidad/ui';
import { useRacha } from '@/lib/racha';
import { ArrowUpIcon, ChevronRightIcon, ChurchIcon, HeartIcon, LockIcon } from '@/components/icons';
import { type Cerca, getCerca } from '@/lib/cerca';
import { cuantasSinVer, paraDeslizar } from '@/lib/deslizar';
import { useVistas } from '@/lib/deslizarVistas';
import { medirPublicacion, pasoEmbudo } from '@/lib/medirComunidad';
import { useServicio } from '@/lib/servicioUso';
import { useCaminoPropio } from '@/lib/sellosBibliaAnio';
import { useAccount } from '@/lib/comunidad';
import { useOnline } from '@/lib/conexion';
import { Audiencia, Publicacion, type Red, askFriend, historias, network, wall } from '@/lib/social';
import { isDark, serif, useColors, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
// Una vez por cada vez que se abre la app: así, al cerrar Deslizar, el Muro queda a la vista y no vuelve a saltar.
let deslizarYaAbierto = false;
/** Las pruebas de punta a punta guardan `comunidad-muro-primero` para empezar en el Muro como antes. */
function abrirDeslizarPrimero(abrir: () => void) {
  if (deslizarYaAbierto) return;
  deslizarYaAbierto = true;
  AsyncStorage.getItem('comunidad-muro-primero')
    .then((v) => v !== '1' && abrir())
    .catch(() => abrir());
}

/**
 * La pestaña Comunidad. Primero «Cerca de ti» (tus amigos, lo que leyeron contigo, quién necesita oración), después
 * deslizar lo de hoy y, al fondo, el muro de lo que comparten tus amigos o toda la comunidad (doc «Comunidad sana»).
 */
export default function Comunidad() {
  const colors = useColors();
  const { ready, usuario } = useAccount();
  const racha = useRacha();
  const servicio = useServicio();
  const camino = useCaminoPropio();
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
  // Las historias de 24 horas de los amigos (y las mías), para la fila de arriba y el aviso de nuevas.
  const [hist, setHist] = useState<Publicacion[]>([]);
  const [error, setError] = useState<string | null>(null);
  // Sin amigos todavía: se ve «Todos» por defecto y una invitación a traer 2 o 3 (Mike, 2026-12-15).
  const [sinAmigos, setSinAmigos] = useState<{ codigo: string | null } | null>(null);
  const elegidoAMano = useRef(false);
  const [cercaAbierta, setCercaAbierta] = useState(false);
  const [lectores, setLectores] = useState<Red['sugerencias']>([]);
  const [pedidos, setPedidos] = useState<Set<string>>(new Set());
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
      if (!usuario) {
        // Sin cuenta también se abre Deslizar primero, con lo de Zarza (Mike, 2026-12-19: 10 de cada 14 que abrían
        // Comunidad no tenían cuenta y solo veían «Entra»).
        abrirDeslizarPrimero(() => (pasoEmbudo('entrada-deslizar'), navigate(() => router.push('/comunidades/deslizar' as never), 'forward')));
        return;
      }
      load(filter);
      getCerca().then(setCerca).catch(() => {});
      historias().then(setHist).catch(() => {});
      network()
        .then((r) => {
          setRequests(r.recibidas.length);
          setLectores(r.sugerencias.filter((p) => p.origen === 'lectura'));
          setVersos(r.versiculosNuevos ?? 0);
          pasoEmbudo(r.amigos.length ? 'con-amigos' : 'sin-amigos');
          setSinAmigos(r.amigos.length ? null : { codigo: r.codigo ?? null });
          // Sin amigos, «Amigos» sería un muro vacío: se pasa a «Todos», salvo que la persona eligiera a mano.
          if (!r.amigos.length && !elegidoAMano.current && !jovenes) setFilter((f) => (f === 'amigos' ? 'todos' : f));
          // Comunidad abre primero en Deslizar (Mike, 2026-12-18: casi nadie llegaba allá); la X vuelve al Muro.
          abrirDeslizarPrimero(() => (pasoEmbudo('entrada-deslizar'), navigate(() => router.push(`/comunidades/deslizar${!r.amigos.length && !jovenes ? '?filtro=todos' : ''}` as never), 'forward')));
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
  // Solo las que no se han visto (como el anillo gris de las historias); lo de antes que sigue al deslizar no cuenta.
  const vistas = useVistas();
  const nuevas = useMemo(
    () => (posts && vistas ? cuantasSinVer([...hist.filter((h) => !h.mia), ...paraDeslizar(posts)], vistas) : 0),
    [posts, vistas, hist],
  );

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
          title: t('Comunidad'),
          headerRight: () =>
            usuario ? (
              <Pressable onPress={() => go('/cuenta')} hitSlop={8} style={{ marginRight: 16 }} accessibilityLabel={t('Tu cuenta')}>
                <Avatar name={usuario.nombre} foto={usuario.foto} racha={racha.actual} servicio={servicio.total} camino={camino} size={30} />
              </Pressable>
            ) : null,
        }}
      />

      {!online ? (
        <NeedsConnection
          title={t('La comunidad necesita internet')}
          intro={t('Las publicaciones, los amigos y los grupos viven en el servidor. Cuando vuelvas a tener conexión los verás aquí; mientras, puedes seguir leyendo lo que descargaste.')}
        />
      ) : !ready ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />
      ) : !usuario ? (
        <>
          <Text style={[text.title, { color: colors.text, marginBottom: 12 }]}>{t('La comunidad')}</Text>
          {/* Sin cuenta se puede deslizar lo de Zarza; la cuenta se pide al reaccionar o comentar. */}
          <Pressable
            onPress={() => (pasoEmbudo('entrada-deslizar'), go('/comunidades/deslizar'))}
            accessibilityRole="button"
            testID="entrada-deslizar"
            style={({ pressed }) => [
              styles.deslizarSinCuenta,
              { backgroundColor: colors.surface, borderColor: colors.border },
              !isDark(colors) && { boxShadow: '0 1px 2px rgba(60, 40, 20, 0.05), 0 6px 20px rgba(60, 40, 20, 0.05)' },
              pressed && { opacity: 0.8 },
            ]}
          >
            <View style={[styles.deslizarIcono, { backgroundColor: colors.accentSoft }]}>
              <ArrowUpIcon color={colors.accent} size={22} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ color: colors.text, fontWeight: '800', fontSize: 16 }}>{t('Deslizar')}</Text>
              <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 19 }}>
                {t('Videos, carruseles y versículos de Zarza, uno tras otro. Sin cuenta.')}
              </Text>
            </View>
            <ChevronRightIcon color={colors.muted} size={18} />
          </Pressable>
          <Welcome intro={t('Mira lo que leen tus amigos, comparte los versículos que resaltas y las imágenes que creas, haz preguntas y anímense unos a otros.')} />
          <EntradaEventos style={{ marginTop: 14 }} />
        </>
      ) : (
        <>
          {/* Dos pestañas: Deslizar primero (Mike, 2026-12-18), con el aviso de lo nuevo, y el muro (aquí). */}
          <View style={[styles.tabs, { backgroundColor: colors.accentSoft }]} accessibilityRole="tablist">
            <Pressable
              onPress={() => (pasoEmbudo('entrada-deslizar'), go(`/comunidades/deslizar${filter === 'todos' ? '?filtro=todos' : ''}`))}
              accessibilityRole="tab"
              testID="entrada-deslizar"
              accessibilityLabel={nuevas ? t('Deslizar, {nuevas} nuevas', { nuevas }) : t('Deslizar')}
              style={({ pressed }) => [styles.tab, pressed && { opacity: 0.7 }]}
            >
              <Text style={{ color: colors.muted, fontWeight: '800', fontSize: 15 }}>{t('Deslizar')}</Text>
              {posts !== null && vistas !== null && nuevas > 0 && (
                <View style={[styles.badge, { backgroundColor: colors.warm }]} testID="deslizar-nuevas">
                  <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>{nuevas > 99 ? '99+' : nuevas}</Text>
                </View>
              )}
            </Pressable>
            <View style={[styles.tab, { backgroundColor: colors.surface }]} accessibilityRole="tab" accessibilityState={{ selected: true }}>
              <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>{t('Muro')}</Text>
            </View>
          </View>

          {/* Historias de 24 horas: la mía con un + y las de los amigos con aro si no las he visto. */}
          <View style={{ marginBottom: 18 }}>
            <FilaHistorias
              historias={hist}
              vistas={vistas}
              miNombre={usuario.nombre}
              miFoto={usuario.foto ?? null}
              onNueva={() => go('/comunidades/nueva-historia')}
              onVer={() => (pasoEmbudo('entrada-deslizar'), go('/comunidades/deslizar'))}
            />
          </View>

          {/* Sin amigos, una sola tarjeta: invitar por WhatsApp o buscarlos. Con amigos, «Cerca de ti» en una línea. */}
          {sinAmigos && !jovenes ? (
            <InvitarAmigosCard codigo={sinAmigos.codigo} />
          ) : cerca && (cercaAbierta || hayCerca(cerca)) ? (
            cercaAbierta ? (
              <CercaDeTi cerca={cerca} onCambio={() => getCerca().then(setCerca).catch(() => {})} />
            ) : (
              <Pressable
                onPress={() => setCercaAbierta(true)}
                accessibilityRole="button"
                testID="cerca-linea"
                style={({ pressed }) => [styles.cercaLinea, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && { opacity: 0.75 }]}
              >
                <View style={[styles.punto, { backgroundColor: cerca.leyeron.length || cerca.oracion.length ? colors.warm : colors.border }]} />
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>{t('Cerca de ti')}</Text>
                <Text style={{ color: colors.muted, fontSize: 13, flex: 1 }} numberOfLines={1}>
                  {resumenCerca(cerca)}
                </Text>
                <ChevronRightIcon color={colors.muted} size={16} />
              </Pressable>
            )
          ) : null}

          {/* El reto de la semana vive en Hoy: aquí era una opción más (Mike, 2026-12-18: «demasiadas opciones»). */}

          {/* Conocer gente sin competir: quienes leen lo mismo que tú. */}
          {lectores.length > 0 && !jovenes && (
            <View style={[styles.lectores, { backgroundColor: colors.surface, borderColor: colors.border }]} testID="leen-lo-mismo">
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>{t('Leen lo mismo que tú')}</Text>
              {lectores.slice(0, 3).map((p) => (
                <View key={p.id} style={styles.lector}>
                  <Pressable onPress={() => go(`/comunidades/persona/${p.id}`)} style={styles.lectorQuien} accessibilityRole="link">
                    <Avatar name={p.nombre} foto={p.foto} size={32} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.text, fontWeight: '600', fontSize: 14 }} numberOfLines={1}>{p.nombre}</Text>
                      <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>{p.grupo}</Text>
                    </View>
                  </Pressable>
                  {pedidos.has(p.id) ? (
                    <Text style={{ color: colors.muted, fontSize: 13 }}>{t('Enviada')}</Text>
                  ) : (
                    <Pressable
                      onPress={() => {
                        setPedidos((s) => new Set(s).add(p.id));
                        askFriend({ usuario: p.id }).catch(() => setPedidos((s) => (s.delete(p.id), new Set(s))));
                      }}
                      style={[styles.agregar, { borderColor: colors.border }]}
                      accessibilityRole="button"
                      accessibilityLabel={`Agregar a ${p.nombre}`}
                    >
                      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{t('Agregar')}</Text>
                    </Pressable>
                  )}
                </View>
              ))}
            </View>
          )}

          {/* Accesos como una fila de botones pequeños, para que el muro se vea sin bajar. */}
          <View style={styles.accesos}>
            <Acceso
              label={t('Eventos')}
              onPress={() => go('/eventos')}
              icon={<ChurchIcon color={colors.warm} size={16} />}
              accessibilityLabel={t('Eventos de la iglesia')}
            />
            <Acceso
              label={t('Para ti')}
              onPress={() => go('/recibidos')}
              icon={<HeartIcon color={colors.warm} size={16} />}
              badge={versos}
              accessibilityLabel={versos ? t('Versículos para ti, {versos} nuevos', { versos }) : t('Versículos para ti')}
            />
          </View>

          <Text style={[styles.seccion, { color: colors.text }]}>{t('Lo que comparten')}</Text>
          <Pressable onPress={() => go('/comunidades/publicar')} accessibilityRole="button">
            <Card style={styles.composer}>
              <Avatar name={usuario.nombre} foto={usuario.foto} racha={racha.actual} servicio={servicio.total} camino={camino} size={36} filled />
              <Text style={{ color: colors.muted, flex: 1, fontSize: 15 }}>{t('Comparte algo o pregúntales a tus amigos…')}</Text>
            </Card>
          </Pressable>

          <View style={styles.bar}>
            {jovenes ? (
              <Pressable onPress={() => go('/grupos')} hitSlop={8} accessibilityRole="link" testID="jovenes-grupos">
                <Text style={{ color: colors.muted, fontSize: 13 }}>
                  {t('Solo tus amigos y')} <Text style={{ color: colors.accent, fontWeight: '700' }}>{t('tus grupos ›')}</Text>
                </Text>
              </Pressable>
            ) : (
              <Chips
                options={[
                  { value: 'amigos', label: t('Amigos') },
                  { value: 'todos', label: t('Todos') },
                ]}
                value={filter}
                onChange={(f) => {
                  elegidoAMano.current = true;
                  change(f);
                }}
              />
            )}
            <Pressable onPress={() => go('/comunidades/amigos')} hitSlop={8} style={styles.friends} accessibilityRole="link">
              <Text style={{ color: colors.accent, fontWeight: '700' }}>{t('＋ Amigos')}</Text>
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
                  ? t('Aquí verás lo que leen tus amigos, los versículos que resaltan, las imágenes que crean y sus preguntas.')
                  : t('Todavía nadie ha publicado para toda la comunidad. ¡Sé el primero con una pregunta o un versículo!')}
              </Text>
              {filter === 'amigos' && <Button label={t('Agregar amigos')} kind="outline" onPress={() => go('/comunidades/amigos')} />}
              <Text style={[text.small, { color: colors.muted }]}>
                {t('Para compartir un versículo, tócalo mientras lees y elige «Compartir» y luego «Publicar en Comunidad».')}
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
                <Button label={t('Ver más')} kind="quiet" onPress={() => load(filter, posts[posts.length - 1].actualizado)} />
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
              {t('Tus oraciones y lo que compartes no se venden ni se analizan para anuncios.')}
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
      {icon}
      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }} numberOfLines={1}>
        {label}
      </Text>
      {badge > 0 && (
        <View style={[styles.badge, { backgroundColor: colors.warm }]}>
          <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>{badge}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  deslizarSinCuenta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderRadius: 18,
    paddingVertical: 16,
    paddingHorizontal: 16,
    marginBottom: 14,
  },
  deslizarIcono: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  page: { padding: 20, paddingBottom: 60, maxWidth: 640, width: '100%', alignSelf: 'center' },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, marginBottom: 14 },
  seccion: { fontFamily: serif, fontSize: 20, fontWeight: '700', marginTop: 32, marginBottom: 12 },
  promesa: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16, marginTop: 28 },
  friends: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  accesos: { flexDirection: 'row', gap: 8, marginTop: 4, flexWrap: 'wrap' },
  acceso: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 7, paddingHorizontal: 12 },
  tabs: { flexDirection: 'row', borderRadius: 14, padding: 4, gap: 4, marginBottom: 20 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 11, paddingVertical: 9 },
  cercaLinea: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 11, paddingHorizontal: 14 },
  punto: { width: 7, height: 7, borderRadius: 4 },
  lectores: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10, marginTop: 18 },
  lector: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  lectorQuien: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  agregar: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  badge: { minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
});

/** Si «Cerca de ti» tiene algo de alguien (no solo la invitación a leer): si no, no ocupa lugar. */
function hayCerca(c: Cerca) {
  return c.oracion.length > 0 || c.leyeron.length > 0 || c.juntos.length > 0 || c.semana.dias > 0;
}

/** «Cerca de ti» en una línea: lo más humano de hoy, sin abrir la tarjeta. */
function resumenCerca(c: Cerca) {
  if (c.oracion.length) return c.oracion.length === 1 ? 'Alguien de los tuyos pidió oración' : `${c.oracion.length} de los tuyos pidieron oración`;
  if (c.leyeron.length) return c.leyeron.length === 1 ? 'Un amigo leyó hoy' : `${c.leyeron.length} amigos leyeron hoy`;
  if (c.juntos.length) return 'Leyeron lo mismo que tú';
  return c.semana.dias ? t('Leíste con tus amigos {dias} de 7 días', { dias: c.semana.dias }) : 'Lee hoy y tus amigos lo verán';
}
