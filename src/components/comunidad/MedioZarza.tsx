import { useVideoPlayer, VideoView } from 'expo-video';
import { memo, useEffect, useRef, useState } from 'react';
import { Image, type NativeScrollEvent, type NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FlameIcon } from '@/components/icons';
import { imagenLigera } from '@/lib/imagenLigera';
import { medirPublicacion } from '@/lib/medirComunidad';
import type { FormaMedio, Publicacion } from '@/lib/social';
import { serif, useColors } from '@/lib/theme';

const PROPORCION: Record<FormaMedio, number> = {
  historia: 9 / 16,
  vertical: 4 / 5,
  cuadrado: 1,
};

/**
 * El video, la historia o el carrusel que Zarza subió a sus redes (api/_zarza.ts), dentro de una publicación.
 * El video no arranca solo en el muro; en «Deslizar» arranca sin sonido cuando su pantalla está a la vista.
 */
export default function MedioZarza({
  post,
  ancho,
  alto,
  activo = false,
  enEspera = false,
}: {
  post: Publicacion;
  ancho: number;
  /** Alto máximo (en «Deslizar», lo que queda de pantalla): el medio se achica para caber. */
  alto?: number;
  activo?: boolean;
  /** En «Deslizar», una pantalla vecina que aún no está a la vista: del carrusel solo se carga la portada. */
  enEspera?: boolean;
}) {
  const medios = post.datos.medios ?? [];
  const forma = post.datos.forma ?? (post.tipo === 'video' ? 'historia' : 'vertical');
  let w = ancho;
  let h = w / PROPORCION[forma];
  if (alto && h > alto) {
    h = alto;
    w = h * PROPORCION[forma];
  }
  if (!medios.length) return null;
  // En la portada del video, la primera frase de su texto (el de las redes es largo).
  const portada = (post.texto ?? '').split(/(?<=[.?!…])\s/)[0].slice(0, 140);
  return post.tipo === 'video' ? <Video url={medios[0]} w={w} h={h} activo={activo} portada={portada} /> : (
    <Carrusel urls={medios} w={w} h={h} enEspera={enEspera} onHito={(hito) => medirPublicacion(hito, post)} />
  );
}

function Video({ url, w, h, activo, portada }: { url: string; w: number; h: number; activo: boolean; portada: string }) {
  const colors = useColors();
  // El video pesa: no se carga nada hasta que se toca (o, en «Deslizar», hasta que su pantalla está a la vista).
  const [tocado, setTocado] = useState(false);
  if (tocado || activo) return <Reproductor url={url} w={w} h={h} conSonido={tocado} />;
  return (
    <Pressable
      onPress={() => setTocado(true)}
      style={({ pressed }) => [styles.marco, styles.centro, { width: w, height: h, backgroundColor: colors.warm }, pressed && { opacity: 0.9 }]}
      accessibilityRole="button"
      accessibilityLabel="Ver el video"
      testID="zarza-video"
    >
      <View style={[StyleSheet.absoluteFill, styles.velo]} />
      <FlameIcon color="rgba(255,255,255,0.16)" size={w * 0.9} filled />
      <View style={[StyleSheet.absoluteFill, styles.portada]}>
        {portada ? (
          <Text style={styles.portadaTexto} numberOfLines={5}>
            {portada}
          </Text>
        ) : null}
        <View style={[styles.play, { backgroundColor: '#FFFFFF' }]}>
          <Text style={[styles.triangulo, { color: colors.warm }]}>▶</Text>
        </View>
      </View>
      <View style={styles.sello}>
        <FlameIcon color="#FFFFFF" size={13} filled />
        <Text style={styles.selloTexto}>Video de Zarza</Text>
      </View>
    </Pressable>
  );
}

function Reproductor({ url, w, h, conSonido }: { url: string; w: number; h: number; conSonido: boolean }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = true;
    // En «Deslizar» arranca solo y sin sonido; tocado, con sonido.
    p.muted = !conSonido;
  });
  useEffect(() => {
    player.play();
    return () => player.pause();
  }, [player]);
  return (
    <View style={[styles.marco, { width: w, height: h, backgroundColor: '#000' }]} testID="zarza-video-sonando">
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls fullscreenOptions={{ enable: true }} />
    </View>
  );
}

/** Cuántas imágenes a cada lado de la que está a la vista se dejan montadas (las demás son un hueco del mismo tamaño). */
const VECINAS = 1;

/**
 * Un carrusel de Rvela trae hasta 10 imágenes de 1080×1350. Antes se montaban y decodificaban todas a la vez, y en
 * «Deslizar» también las de los carruseles de las pantallas vecinas: el teléfono se trababa al llegar a uno. Ahora:
 * - Solo se montan la imagen a la vista y su vecina de cada lado; el resto es un hueco del mismo tamaño.
 * - En una pantalla que aún no está a la vista (`enEspera`), solo la portada.
 * - Cada imagen se pide achicada al ancho en pantalla (src/lib/imagenLigera.ts) y, si eso falla, la original.
 * - Los puntos cambian solo al pasar de imagen, no en cada evento del scroll.
 */
const Carrusel = memo(function Carrusel({
  urls,
  w,
  h,
  enEspera,
  onHito,
}: {
  urls: string[];
  w: number;
  h: number;
  enEspera: boolean;
  /** Se pasó de la portada (mitad) o se llegó a la última imagen (fin), para medir sin saber quién. */
  onHito?: (hito: 'mitad' | 'fin') => void;
}) {
  const colors = useColors();
  const [actual, setActual] = useState(0);
  const actualRef = useRef(0);
  const ir = (x: number) => {
    const i = Math.max(0, Math.min(urls.length - 1, Math.round(x / w)));
    if (i === actualRef.current) return;
    actualRef.current = i;
    setActual(i);
    if (i >= 1) onHito?.('mitad');
    if (urls.length > 1 && i === urls.length - 1) onHito?.('fin');
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => ir(e.nativeEvent.contentOffset.x);
  const montada = (i: number) => (enEspera ? i === actual : Math.abs(i - actual) <= VECINAS);
  return (
    <View style={{ width: w, gap: 8, alignSelf: 'center' }} testID="zarza-carrusel">
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        onMomentumScrollEnd={onScroll}
        scrollEventThrottle={64}
        style={[styles.marco, { width: w, height: h, backgroundColor: colors.accentSoft }]}
      >
        {urls.map((u, i) =>
          montada(i) ? (
            <Imagen
              key={u}
              url={u}
              w={w}
              h={h}
              etiqueta={urls.length > 1 ? `Imagen ${i + 1} de ${urls.length}` : 'Imagen de Zarza'}
            />
          ) : (
            <View key={u} style={{ width: w, height: h }} testID="zarza-carrusel-hueco" />
          ),
        )}
      </ScrollView>
      {urls.length > 1 && <Puntos total={urls.length} actual={actual} />}
    </View>
  );
});

const Imagen = memo(function Imagen({ url, w, h, etiqueta }: { url: string; w: number; h: number; etiqueta: string }) {
  const ligera = imagenLigera(url, w);
  // Si la optimización de imágenes no responde, la original (más pesada, pero se ve).
  const [fallo, setFallo] = useState(false);
  return (
    <Image
      source={{ uri: fallo ? url : ligera }}
      style={{ width: w, height: h }}
      resizeMode="cover"
      // Android: decodifica al tamaño en pantalla y no a 1080×1350.
      resizeMethod="resize"
      onError={() => ligera !== url && setFallo(true)}
      accessibilityLabel={etiqueta}
      testID="zarza-carrusel-imagen"
    />
  );
});

const Puntos = memo(function Puntos({ total, actual }: { total: number; actual: number }) {
  const colors = useColors();
  return (
    <View style={styles.puntos}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[styles.punto, { backgroundColor: i === actual ? colors.warm : colors.border }]} />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  marco: { borderRadius: 16, overflow: 'hidden', alignSelf: 'center' },
  centro: { alignItems: 'center', justifyContent: 'center' },
  velo: { backgroundColor: 'rgba(0,0,0,0.18)' },
  portada: { alignItems: 'center', justifyContent: 'center', gap: 18, padding: 22 },
  portadaTexto: { color: '#FFFFFF', fontFamily: serif, fontSize: 19, lineHeight: 26, fontWeight: '700', textAlign: 'center' },
  play: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 4,
  },
  triangulo: { color: '#FFFFFF', fontSize: 26 },
  sello: {
    position: 'absolute',
    left: 12,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  selloTexto: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  puntos: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  punto: { width: 7, height: 7, borderRadius: 4 },
});
