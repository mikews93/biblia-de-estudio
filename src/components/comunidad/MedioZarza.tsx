import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { Image, type NativeScrollEvent, type NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FlameIcon } from '@/components/icons';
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
  historia,
}: {
  post: Publicacion;
  ancho: number;
  /** Alto máximo (en «Deslizar», lo que queda de pantalla): el medio se achica para caber. */
  alto?: number;
  activo?: boolean;
  /** En «Deslizar», como historia: el video no se repite, avisa cuánto lleva y cuándo acaba, y se detiene en pausa. */
  historia?: Historia;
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
  return post.tipo === 'video' ? <Video url={medios[0]} w={w} h={h} activo={activo} portada={portada} historia={historia} /> : <Carrusel urls={medios} w={w} h={h} />;
}

export type Historia = { pausado: boolean; onAvance: (fraccion: number) => void; onFin: () => void };

function Video({ url, w, h, activo, portada, historia }: { url: string; w: number; h: number; activo: boolean; portada: string; historia?: Historia }) {
  const colors = useColors();
  // El video pesa: no se carga nada hasta que se toca (o, en «Deslizar», hasta que su pantalla está a la vista).
  const [tocado, setTocado] = useState(false);
  if (tocado || activo) return <Reproductor url={url} w={w} h={h} conSonido={tocado} historia={activo ? historia : undefined} />;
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

function Reproductor({ url, w, h, conSonido, historia }: { url: string; w: number; h: number; conSonido: boolean; historia?: Historia }) {
  const player = useVideoPlayer(url, (p) => {
    // Como historia no se repite: al acabar, pasa a la siguiente.
    p.loop = !historia;
    // En «Deslizar» arranca solo y sin sonido; tocado, con sonido.
    p.muted = !conSonido;
  });
  useEffect(() => {
    player.play();
    return () => player.pause();
  }, [player]);
  const ultima = useRef(historia);
  useEffect(() => {
    ultima.current = historia;
  });
  const pausado = !!historia?.pausado;
  useEffect(() => {
    if (!ultima.current) return;
    if (pausado) player.pause();
    else player.play();
  }, [player, pausado]);
  useEffect(() => {
    if (!ultima.current) return;
    const fin = player.addListener('playToEnd', () => ultima.current?.onFin());
    const reloj = setInterval(() => {
      const d = player.duration;
      if (d > 0) ultima.current?.onAvance(Math.min(1, player.currentTime / d));
    }, 200);
    return () => {
      fin.remove();
      clearInterval(reloj);
    };
  }, [player]);
  return (
    <View style={[styles.marco, { width: w, height: h, backgroundColor: '#000' }]} testID="zarza-video-sonando">
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls fullscreenOptions={{ enable: true }} />
    </View>
  );
}

function Carrusel({ urls, w, h }: { urls: string[]; w: number; h: number }) {
  const colors = useColors();
  const [actual, setActual] = useState(0);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setActual(Math.round(e.nativeEvent.contentOffset.x / w));
  return (
    <View style={{ width: w, gap: 8, alignSelf: 'center' }} testID="zarza-carrusel">
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={32}
        style={[styles.marco, { width: w, height: h, backgroundColor: colors.accentSoft }]}
      >
        {urls.map((u, i) => (
          <Image
            key={u}
            source={{ uri: u }}
            style={{ width: w, height: h }}
            resizeMode="cover"
            accessibilityLabel={urls.length > 1 ? `Imagen ${i + 1} de ${urls.length}` : 'Imagen de Zarza'}
          />
        ))}
      </ScrollView>
      {urls.length > 1 && (
        <View style={styles.puntos}>
          {urls.map((u, i) => (
            <View key={u} style={[styles.punto, { backgroundColor: i === actual ? colors.warm : colors.border }]} />
          ))}
        </View>
      )}
    </View>
  );
}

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
