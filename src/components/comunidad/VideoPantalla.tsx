import { lineaVida, preguntaDelVideo } from '@/lib/vidaComunidad';
import MuroCandado from '@/components/MuroCandado';
import { ENCUESTA_ZARZA, PREGUNTA_ZARZA, muroZarza } from '@/lib/muroTexto';
import { useEvent } from 'expo';
import { router } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { type ReactNode, memo, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { CommentIcon, FlagIcon, FlameIcon, HeartIcon, PlayIcon, ShareIcon, TrashIcon } from '@/components/icons';
import { Line, type IconProps } from '@/components/iconLine';
import { useAccount } from '@/lib/comunidad';
import { medirPublicacion, pasoEmbudo } from '@/lib/medirComunidad';
import { origenCompartir } from '@/lib/sitio';
import { quedaHistoria } from '@/lib/historias';
import { type Publicacion, deletePost, like, report } from '@/lib/social';
import { puedeSonarSolo, useSonidoVideos } from '@/lib/sonidoVideos';
import { historia as nocheCalida, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import AmenQueSalta from './AmenQueSalta';
import ComentariosHoja from './ComentariosHoja';
import CompartirHoja from './CompartirHoja';
import { Avatar, AvatarZarza, SelloOficial } from './ui';
import { Boton } from '@/components/ds';

import { t as tr } from '@/lib/i18n';
/** Desde este ancho (computador, tableta acostada) el video va en un marco 9:16 al centro, con los botones al lado. */
export const ANCHO_MARCO = 720;

/** El tamaño del marco del video en una pantalla: toda la pantalla en el teléfono, un 9:16 centrado en el computador. */
export function marcoVideo(ancho: number, alto: number) {
  if (ancho < ANCHO_MARCO) return { w: ancho, h: alto, marco: false };
  const h = alto - 32;
  return { w: Math.min(560, Math.round((h * 9) / 16)), h, marco: true };
}

/** El id del video de /cuidar → Redes, para su enlace zarzabiblia.com/video/<id>. */
export const medioDe = (p: Publicacion) => p.datos.medio ?? (p.id.startsWith('medio:') ? p.id.slice(6) : null);

/**
 * Un video de Zarza a pantalla completa, como en TikTok o Reels: arranca solo y con sonido al llegar a él, se pausa al
 * salir (o al dejar la app), tocar pausa, dos toques es «Amén», y al lado van Me gusta, Amén, comentarios y
 * compartir. Si el navegador no deja sonar sin un toque previo (un enlace recién abierto), arranca en silencio con
 * un aviso para activar el sonido.
 */
export default memo(function VideoPantalla({
  post,
  ancho,
  alto,
  activo,
  cargar,
  abajo,
}: {
  post: Publicacion;
  ancho: number;
  alto: number;
  /** Su pantalla está a la vista (y la app al frente): suena. */
  activo: boolean;
  /** Está cerca: se va cargando para que arranque al instante. */
  cargar: boolean;
  /** Algo más bajo el texto (en la página pública, la invitación a Zarza). */
  abajo?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { usuario } = useAccount();
  const url = post.datos.medios?.[0];
  const { w, h, marco } = marcoVideo(ancho, alto);
  const medio = medioDe(post);
  // Los de servidores viejos («medio:…») no son publicaciones: sin reacciones ni comentarios.
  const conversa = !post.id.startsWith('medio:') && !post.id.startsWith('semilla:');
  // Una historia de 24 horas de un amigo (src/lib/historias.ts): su nombre en vez de Zarza, sin compartir afuera
  // (es solo para sus amigos), con reportar o, si es mía, quitarla. Puede ser una foto.
  const historia = post.tipo === 'historia';
  const foto = historia && post.datos.tipoMedio === 'foto';
  const [aviso, setAviso] = useState<'reportar' | 'reportada' | 'quitar' | 'quitada' | null>(null);

  const [mia, setMia] = useState<'megusta' | 'amen' | null>(
    post.miReaccion === 'amen' ? 'amen' : post.miReaccion ? 'megusta' : null,
  );
  const [comentarios, setComentarios] = useState(post.comentarios);
  const [hoja, setHoja] = useState<'comentarios' | 'compartir' | null>(null);
  const [abierto, setAbierto] = useState(false);
  // Al terminar el video, una pregunta para responder (y no solo pasar al siguiente).
  const [alFinal, setAlFinal] = useState(false);
  useEffect(() => {
    if (!activo) setAlFinal(false);
  }, [activo]);
  // Cada doble toque suma uno y hace saltar la llama de Amén.
  const [senalAmen, setSenalAmen] = useState(0);

  // Sin cuenta se mira igual; reaccionar o responder lleva a crearla, como en el resto de Deslizar (PR #462).
  const entrar = () => (pasoEmbudo('pedir-cuenta'), navigate(() => router.push('/registro' as never), 'forward'));
  const reaccionar = (r: 'megusta' | 'amen', soloPoner = false) => {
    if (!usuario) return entrar();
    if (soloPoner && mia) return;
    const antes = mia;
    const nueva = mia === r ? null : r;
    setMia(nueva);
    like(post.id, nueva !== null, nueva === 'amen' ? 'amen' : undefined).catch(() => setMia(antes));
  };
  // Dos toques = Amén, nuestro «me gusta» (Mike, 2026-12-19). Solo pone, nunca quita; sin cuenta lleva a crearla.
  const dobleToque = () => {
    if (!conversa) return;
    if (!usuario) return entrar();
    if (!mia) reaccionar('amen', true);
    setSenalAmen((n) => n + 1);
  };

  const texto = post.texto ?? '';
  // «Varias personas dijeron Amén · la última hace 5 min»: vida sin número (src/lib/vidaComunidad.ts).
  const vida = lineaVida(post.amigosReaccion, post.presencia);
  const frase = texto.split(/(?<=[.?!…»])\s/)[0].slice(0, 120) || 'Un video de Zarza';
  const enlace = medio ? `${origenCompartir()}/video/${medio}` : (url ?? '');
  const arriba = marco ? 14 : insets.top + 10;

  const riel = (
    <View style={[styles.riel, marco ? styles.rielFuera : { right: 10, bottom: insets.bottom + 108 }]} testID="video-riel">
      {conversa ? (
        <>
          <BotonRiel
            label={tr('Me gusta')}
            on={mia === 'megusta'}
            fuera={marco}
            onPress={() => reaccionar('megusta')}
            testID="video-megusta"
            icono={(c) => <HeartIcon color={c} size={28} filled={mia === 'megusta'} />}
          />
          <BotonRiel
            label={tr('Amén')}
            on={mia === 'amen'}
            fuera={marco}
            onPress={() => reaccionar('amen')}
            testID="video-amen"
            icono={(c) => <FlameIcon color={c} size={28} filled={mia === 'amen'} />}
          />
          <BotonRiel
            label={comentarios ? String(comentarios) : tr('Comentar')}
            fuera={marco}
            onPress={() => setHoja('comentarios')}
            testID="video-comentar"
            icono={(c) => <CommentIcon color={c} size={28} />}
          />
        </>
      ) : null}
      {url && !historia ? (
        <BotonRiel label={tr('Compartir')} fuera={marco} onPress={() => setHoja('compartir')} testID="video-compartir" icono={(c) => <ShareIcon color={c} size={27} />} />
      ) : null}
      {historia && post.mia ? (
        <BotonRiel
          label={aviso === 'quitar' ? tr('¿Quitarla?') : aviso === 'quitada' ? tr('Quitada') : tr('Quitar')}
          on={aviso === 'quitar'}
          fuera={marco}
          onPress={() => {
            if (aviso === 'quitada') return;
            if (aviso !== 'quitar') return setAviso('quitar');
            setAviso('quitada');
            deletePost(post.id).catch(() => setAviso(null));
          }}
          testID="historia-quitar"
          icono={(c) => <TrashIcon color={c} size={26} />}
        />
      ) : historia ? (
        <BotonRiel
          label={aviso === 'reportar' ? tr('¿Reportar?') : aviso === 'reportada' ? tr('Reportada') : tr('Reportar')}
          on={aviso === 'reportar'}
          fuera={marco}
          onPress={() => {
            if (aviso === 'reportada') return;
            if (aviso !== 'reportar') return setAviso('reportar');
            setAviso('reportada');
            report(post.id).catch(() => setAviso(null));
          }}
          testID="historia-reportar"
          icono={(c) => <FlagIcon color={c} size={26} />}
        />
      ) : null}
    </View>
  );

  return (
    <View style={[styles.pantalla, { width: ancho, height: alto }, marco ? null : { backgroundColor: '#000' }]} testID="video-pantalla">
      <View style={[styles.marco, { width: w, height: h }, marco && styles.marcoRedondo]}>
        {url && cargar && foto ? (
          <FotoHistoria url={url} onDobleToque={dobleToque} />
        ) : url && cargar ? (
          <Reproductor
            url={url}
            activo={activo && !hoja}
            cubrir={(post.datos.forma ?? 'historia') === 'historia'}
            onDobleToque={dobleToque}
            arriba={arriba}
            onHito={(h) => {
              medirPublicacion(h, post);
              if (h === 'fin' && conversa && !historia) setAlFinal(true);
            }}
          />
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.centro]}>
            <Image
              source={require('../../../assets/icono/logo-512.png')}
              style={{ width: Math.min(w, h) * 0.6, height: Math.min(w, h) * 0.6, opacity: 0.5 }}
              accessibilityIgnoresInvertColors
            />
          </View>
        )}

        {/* La llama de Amén que salta con dos toques. */}
        <AmenQueSalta senal={senalAmen} tam={Math.min(116, w * 0.28)} />

        {alFinal && !hoja ? (
          <View style={styles.cierre} testID="video-pregunta">
            <View style={{ width: '100%', maxWidth: 340 }}>
              <MuroCandado
                muro={muroZarza(post.id)}
                colors={nocheCalida}
                pregunta={tr(PREGUNTA_ZARZA)}
                opciones={ENCUESTA_ZARZA}
                abierta=""
                soloEncuesta
                compacta
                testID="video-encuesta"
              />
            </View>
            <Text style={styles.cierreTexto}>{preguntaDelVideo(post.id)}</Text>
            <View style={styles.cierreBotones}>
              <Pressable
                onPress={() => (usuario ? setHoja('comentarios') : entrar())}
                style={({ pressed }) => [styles.cierreResponder, pressed && { opacity: 0.8 }]}
                accessibilityRole="button"
                testID="video-pregunta-responder"
              >
                <Text style={styles.cierreResponderTexto}>{tr('Responder')}</Text>
              </Pressable>
              <Pressable onPress={() => setAlFinal(false)} style={styles.cierreSeguir} accessibilityRole="button">
                <Text style={styles.cierreSeguirTexto}>{tr('Seguir viendo')}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* Abajo: quién lo publica y su texto, sobre una sombra para que se lea en cualquier video. */}
        <Sombra abajo alto={Math.min(320, h * 0.45)} />
        <View style={[styles.pie, { paddingBottom: (marco ? 18 : insets.bottom + 22), paddingRight: marco ? 18 : 84 }]} pointerEvents="box-none">
          {historia ? (
            <View style={styles.autor} testID="historia-autor">
              <Avatar name={post.autor} foto={post.autorFoto} size={36} racha={post.autorRacha} />
              <View style={{ flexShrink: 1 }}>
                <Text style={styles.nombre} numberOfLines={1}>
                  {post.mia ? tr('Tu historia') : post.autor}
                </Text>
                <Text style={styles.queda}>{quedaHistoria(post.creado)}</Text>
              </View>
            </View>
          ) : (
            <View style={styles.autor}>
              <AvatarZarza size={36} />
              <Text style={styles.nombre}>{tr('Zarza')}</Text>
              <SelloOficial />
            </View>
          )}
          {texto ? (
            <Pressable onPress={() => setAbierto((a) => !a)} accessibilityRole="button" accessibilityLabel={abierto ? tr('Ver menos') : tr('Ver todo el texto')}>
              <Text style={styles.texto} numberOfLines={abierto ? 12 : 2}>
                {texto}
              </Text>
              {!abierto && texto.length > 90 ? <Text style={styles.mas}>{tr('más')}</Text> : null}
            </Pressable>
          ) : null}
          {vida ? (
            <Text style={styles.vida} numberOfLines={1} testID="video-vida">
              {vida}
            </Text>
          ) : null}
          {abajo}
        </View>

        {marco ? null : riel}
      </View>
      {marco ? riel : null}

      {conversa ? (
        <ComentariosHoja visible={hoja === 'comentarios'} onClose={() => setHoja(null)} postId={post.id} onCuantos={setComentarios} />
      ) : null}
      {url && !historia ? (
        <CompartirHoja
          visible={hoja === 'compartir'}
          onClose={() => setHoja(null)}
          video={url}
          enlace={enlace}
          texto={frase}
          nombre={`zarza-${medio ?? 'video'}`}
          onCompartir={() => medirPublicacion('compartir', post)}
        />
      ) : null}
    </View>
  );
});

/** La foto de una historia: entera sobre negro (cualquier proporción), dos toques es «Amén». */
function FotoHistoria({ url, onDobleToque }: { url: string; onDobleToque: () => void }) {
  const ultimo = useRef(0);
  const tocar = () => {
    const ahora = Date.now();
    if (ahora - ultimo.current < 280) onDobleToque();
    ultimo.current = ahora;
  };
  return (
    <Pressable onPress={tocar} style={StyleSheet.absoluteFill} accessibilityLabel={tr('Foto de la historia')} testID="historia-foto">
      <Image source={{ uri: url }} style={StyleSheet.absoluteFill} resizeMode="contain" accessibilityIgnoresInvertColors />
    </Pressable>
  );
}

/**
 * El reproductor: se crea cuando el video está cerca (para que arranque al instante) y suena solo cuando está a la
 * vista. Tocar pausa o sigue; dos toques es «Amén».
 */
function Reproductor({
  url,
  activo,
  cubrir,
  onDobleToque,
  arriba,
  onHito,
}: {
  url: string;
  activo: boolean;
  cubrir: boolean;
  onDobleToque: () => void;
  arriba: number;
  /** Se vio la mitad o el video entero (una vez por cada vez que llega a la vista). */
  onHito?: (hito: 'mitad' | 'fin') => void;
}) {
  const [sonido, ponerSonido] = useSonidoVideos();
  // El navegador no dejó sonar: sigue en silencio hasta un toque.
  const [frenado, setFrenado] = useState(false);
  const [pausado, setPausado] = useState(false);
  const player = useVideoPlayer(url, (p) => {
    p.loop = true;
    p.muted = true;
    p.timeUpdateEventInterval = 0.25;
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });

  // Llega a la vista: suena desde donde quedó; se va: se pausa y vuelve al principio, como en las redes.
  useEffect(() => {
    if (!activo) {
      player.pause();
      player.currentTime = 0;
      setPausado(false);
      return;
    }
    if (pausado) return player.pause();
    const mudo = !sonido || frenado || !puedeSonarSolo();
    if (sonido && !frenado && mudo) setFrenado(true);
    player.muted = mudo;
    player.play();
  }, [activo, pausado]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    player.muted = !sonido || frenado;
  }, [sonido, frenado, player]);

  // En la web, si el navegador frenó el video con sonido (ya cargado y no avanza), sigue en silencio.
  useEffect(() => {
    if (Platform.OS !== 'web' || !activo || pausado || player.muted) return;
    let vueltas = 0;
    const t = setInterval(() => {
      if (++vueltas > 16) return clearInterval(t);
      if (player.status === 'readyToPlay' && !player.playing) {
        clearInterval(t);
        setFrenado(true);
        player.muted = true;
        player.play();
      }
    }, 500);
    return () => clearInterval(t);
  }, [activo, pausado, sonido, frenado, player]);

  const activarSonido = () => {
    setFrenado(false);
    ponerSonido(true);
    // Dentro del toque, para que el navegador lo permita.
    player.muted = false;
    if (!pausado) player.play();
  };
  const alternarSonido = () => (frenado || !sonido ? activarSonido() : ponerSonido(false));

  // Un toque pausa (o activa el sonido si estaba frenado); dos toques seguidos, «Amén».
  const ultimo = useRef(0);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tocar = () => {
    const ahora = Date.now();
    if (ahora - ultimo.current < 280) {
      if (espera.current) clearTimeout(espera.current);
      espera.current = null;
      ultimo.current = 0;
      onDobleToque();
      return;
    }
    ultimo.current = ahora;
    if (frenado) return activarSonido();
    espera.current = setTimeout(() => {
      espera.current = null;
      setPausado((p) => !p);
    }, 260);
  };
  useEffect(() => () => void (espera.current && clearTimeout(espera.current)), []);

  // En el computador: M silencia, K pausa.
  useEffect(() => {
    if (Platform.OS !== 'web' || !activo || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea')) return;
      if (e.key === 'm' || e.key === 'M') alternarSonido();
      else if (e.key === 'k' || e.key === 'K') setPausado((p) => !p);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const cargando = activo && !pausado && (status === 'loading' || (status === 'idle' && !isPlaying));
  // El video no se pudo traer o este teléfono/navegador no lo puede reproducir: se dice, con un botón para reintentar,
  // en vez de dejar la rueda girando para siempre.
  const fallo = activo && status === 'error';
  const reintentar = () => {
    player.replace(url);
    player.play();
  };

  return (
    <>
      <VideoView
        player={player}
        // Con medidas explícitas: sin ellas, en la web el <video> se queda en su tamaño natural (720 × 1280) y se ve recortado.
        style={styles.video}
        contentFit={cubrir ? 'cover' : 'contain'}
        nativeControls={false}
        playsInline
        allowsPictureInPicture={false}
      />
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={tocar}
        accessibilityRole="button"
        accessibilityLabel={pausado ? tr('Reproducir') : tr('Pausar')}
        testID="video-tocar"
      />
      <Sombra alto={140} />
      {pausado ? (
        <View style={[StyleSheet.absoluteFill, styles.centro]} pointerEvents="none" testID="video-pausado">
          <View style={styles.grande}>
            <PlayIcon color="#FFFFFF" size={40} />
          </View>
        </View>
      ) : fallo ? (
        <View style={[StyleSheet.absoluteFill, styles.centro, { gap: 14, padding: 32 }]} pointerEvents="box-none" testID="video-fallo">
          <Text style={{ color: '#FFFFFF', fontSize: 15.5, fontWeight: '700', textAlign: 'center' }}>{tr('No se pudo reproducir este video.')}</Text>
          <Boton label={tr('Intentar otra vez')} variante="secundario" tamano="chico" onPress={reintentar} />
        </View>
      ) : cargando ? (
        <View style={[StyleSheet.absoluteFill, styles.centro]} pointerEvents="none">
          <ActivityIndicator color="#FFFFFF" size="large" />
        </View>
      ) : null}

      {/* Arriba a la derecha, el sonido; si el navegador lo frenó, una pastilla que invita a activarlo. */}
      <Pressable
        onPress={alternarSonido}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={sonido && !frenado ? tr('Silenciar') : tr('Activar el sonido')}
        testID="video-sonido"
        style={[styles.sonido, { top: arriba }]}
      >
        {sonido && !frenado ? <BocinaIcon color="#FFFFFF" size={20} /> : <BocinaMudaIcon color="#FFFFFF" size={20} />}
      </Pressable>
      {frenado && activo ? (
        <View style={[styles.filaFrenado, { top: arriba + 52 }]} pointerEvents="box-none">
          <Pressable onPress={activarSonido} accessibilityRole="button" style={styles.frenado} testID="video-activar-sonido">
            <BocinaMudaIcon color="#111111" size={17} />
            <Text style={{ color: '#111111', fontWeight: '800', fontSize: 13.5 }}>{tr('Toca para activar el sonido')}</Text>
          </Pressable>
        </View>
      ) : null}

      <Avance player={player} activo={activo} onHito={onHito} />
    </>
  );
}

/**
 * La rayita de avance, aparte: el tiempo del video llega cuatro veces por segundo y, si lo escuchara el reproductor,
 * cada vez se volvía a dibujar todo (sombras, botones, el video) mientras se desliza.
 */
function Avance({
  player,
  activo,
  onHito,
}: {
  player: ReturnType<typeof useVideoPlayer>;
  activo: boolean;
  onHito?: (hito: 'mitad' | 'fin') => void;
}) {
  const { currentTime } = useEvent(player, 'timeUpdate', { currentTime: 0, currentLiveTimestamp: null, currentOffsetFromLive: null, bufferedPosition: 0 });
  const duracion = player.duration || 0;
  const avance = duracion ? Math.min(1, currentTime / duracion) : 0;
  // Hasta dónde se vio (para saber qué videos se terminan). El video da vueltas: «fin» es pasar del 92 %.
  const hitos = useRef({ mitad: false, fin: false });
  useEffect(() => {
    if (!activo) hitos.current = { mitad: false, fin: false };
  }, [activo]);
  useEffect(() => {
    if (!activo || !onHito) return;
    if (avance >= 0.5 && !hitos.current.mitad) {
      hitos.current.mitad = true;
      onHito('mitad');
    }
    if (avance >= 0.92 && !hitos.current.fin) {
      hitos.current.fin = true;
      onHito('fin');
    }
  }, [avance, activo, onHito]);
  return (
    <View style={styles.barra} pointerEvents="none">
      <View style={[styles.avance, { width: `${avance * 100}%` }]} />
    </View>
  );
}

function BotonRiel({
  label,
  icono,
  onPress,
  on = false,
  fuera,
  testID,
}: {
  label: string;
  icono: (color: string) => ReactNode;
  onPress: () => void;
  on?: boolean;
  /** Fuera del video (computador): sobre el fondo de la app en vez de sobre la imagen. */
  fuera: boolean;
  testID?: string;
}) {
  const colors = useColors();
  const color = on ? '#F0A040' : fuera ? colors.text : '#FFFFFF';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-selected={on}
      testID={testID}
      style={({ pressed }) => [styles.boton, pressed && { transform: [{ scale: 0.9 }] }]}
    >
      <View style={[styles.circulo, fuera ? { backgroundColor: on ? colors.warmSoft : colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border } : null]}>
        {icono(on && fuera ? colors.warm : color)}
      </View>
      <Text style={[styles.etiqueta, fuera ? { color: colors.muted } : sombra]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Una sombra degradada arriba (o abajo) del video para que se lean el texto y los botones. */
const Sombra = memo(function Sombra({ alto, abajo = false }: { alto: number; abajo?: boolean }) {
  const id = abajo ? 'sombraAbajo' : 'sombraArriba';
  return (
    <View pointerEvents="none" style={[styles.sombra, abajo ? { bottom: 0 } : { top: 0 }, { height: alto }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1={abajo ? '0' : '1'} x2="0" y2={abajo ? '1' : '0'}>
            <Stop offset="0" stopColor="#000" stopOpacity={0} />
            <Stop offset="1" stopColor="#000" stopOpacity={abajo ? 0.72 : 0.45} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
});

const BocinaIcon = (p: IconProps) => (
  <Line {...p}>
    <Path d="M4.5 9.5h3l4-3.5v12l-4-3.5h-3z" />
    <Path d="M15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11" />
  </Line>
);
const BocinaMudaIcon = (p: IconProps) => (
  <Line {...p}>
    <Path d="M4.5 9.5h3l4-3.5v12l-4-3.5h-3z" />
    <Path d="m15.5 9.5 5 5M20.5 9.5l-5 5" />
  </Line>
);

const sombra = { textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } };

const styles = StyleSheet.create({
  cierre: {
    position: 'absolute',
    left: 20,
    right: 20,
    top: '22%',
    backgroundColor: 'rgba(20,18,16,0.82)',
    borderRadius: 20,
    padding: 20,
    gap: 14,
  },
  cierreTexto: { color: '#FFFFFF', fontFamily: serif, fontSize: 22, lineHeight: 29, textAlign: 'center' },
  cierreBotones: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  cierreResponder: { backgroundColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: 20, paddingVertical: 11 },
  cierreResponderTexto: { color: '#111', fontWeight: '700', fontSize: 15 },
  cierreSeguir: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 11, borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)' },
  cierreSeguirTexto: { color: '#FFFFFF', fontWeight: '600', fontSize: 15 },
  video: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  pantalla: { alignItems: 'center', justifyContent: 'center', flexDirection: 'row' },
  marco: { overflow: 'hidden', backgroundColor: '#000' },
  marcoRedondo: { borderRadius: 18 },
  centro: { alignItems: 'center', justifyContent: 'center' },
  sombra: { position: 'absolute', left: 0, right: 0 },
  pie: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingLeft: 16, gap: 8 },
  autor: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nombre: { color: '#FFFFFF', fontWeight: '800', fontSize: 15.5, ...sombra },
  queda: { color: 'rgba(255,255,255,0.78)', fontSize: 12.5, fontWeight: '600', marginTop: 1, ...sombra },
  texto: { color: '#FFFFFF', fontSize: 14.5, lineHeight: 20, ...sombra },
  vida: { color: 'rgba(255,255,255,0.85)', fontSize: 13, marginTop: 6, ...sombra },
  mas: { color: 'rgba(255,255,255,0.8)', fontWeight: '800', fontSize: 13.5, marginTop: 1 },
  riel: { position: 'absolute', alignItems: 'center', gap: 16 },
  rielFuera: { position: 'relative', marginLeft: 16, alignSelf: 'flex-end', marginBottom: 40 },
  boton: { alignItems: 'center', gap: 4, minWidth: 56 },
  circulo: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.22)' },
  etiqueta: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  grande: { width: 84, height: 84, borderRadius: 42, backgroundColor: 'rgba(0,0,0,0.38)', alignItems: 'center', justifyContent: 'center', paddingLeft: 5 },
  sonido: {
    position: 'absolute',
    right: 14,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filaFrenado: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  frenado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  barra: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, backgroundColor: 'rgba(255,255,255,0.22)' },
  avance: { height: 3, backgroundColor: '#FFFFFF' },
});

