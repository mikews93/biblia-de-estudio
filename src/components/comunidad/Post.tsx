import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { CommentIcon } from '@/components/icons';
import VerseArt from '@/components/VerseArt';
import { lookDeDatos } from '@/lib/compartir';
import { ago, chapterHref } from '@/lib/comunidad';
import { colorDe } from '@/lib/highlights';
import { Publicacion, chaptersLabel, deletePost, postReference, report } from '@/lib/social';
import { HAY_SOSTENER } from '@/lib/sostener';
import { serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { confirm } from './confirm';
import MedioZarza from './MedioZarza';
import SembrarRapido from '@/components/SembrarRapido';
import { useCitaZarza } from '@/lib/citaZarza';
import Reacciones from './Reacciones';
import { lineaVida } from '@/lib/vidaComunidad';
import { Avatar, AvatarZarza, Card, SelloOficial, text } from './ui';

import MuroCandado from '@/components/MuroCandado';
import { ENCUESTA_ZARZA, PREGUNTA_ZARZA, muroZarza } from '@/lib/muroTexto';

import { t } from '@/lib/i18n';
type Props = {
  post: Publicacion;
  /** En el detalle no hace falta el enlace a los comentarios. */
  detail?: boolean;
  onRemoved?: () => void;
};

const KIND: Record<Publicacion['tipo'], string> = {
  lectura: 'leyó hoy',
  resaltado: 'resaltó un versículo',
  imagen: 'compartió una imagen',
  pregunta: 'pregunta a la comunidad',
  reflexion: 'compartió lo que aprendió',
  video: 'compartió un video',
  carrusel: 'compartió imágenes',
  historia: 'compartió una historia',
};

/** Una publicación del muro de Comunidad, con «me gusta» y comentarios. */
export default function Post({ post: original, detail, onRemoved }: Props) {
  // Las de Zarza traen el versículo en la RV1909: se muestra en la versión que lee cada quien.
  const post = { ...original, ...useCitaZarza(original) };
  const colors = useColors();
  const { width: screen } = useWindowDimensions();
  const [hidden, setHidden] = useState(false);
  const reference = postReference(post);
  const inner = Math.min(screen, 640) - 40 - 34;

  const go = (href: string) => navigate(() => router.push(href as never), 'forward');
  const openPost = () => !detail && go(`/comunidades/publicacion/${post.id}`);

  const oficial = !!post.autorOficial;
  // Vida sin número: quién de tus amigos reaccionó, o «alguien oró hace 5 min» (src/lib/vidaComunidad.ts).
  const vida = lineaVida(post.amigosReaccion, post.presencia);

  const more = async () => {
    if (oficial) {
      const ok = await confirm(
        t('¿Ocultar esta publicación?'),
        t('Zarza comparte versículos, preguntas y videos mientras la comunidad crece. Dejarás de ver esta.'),
        t('Ocultar'),
      );
      if (!ok) return;
      await report(post.id).catch(() => {});
    } else if (post.mia) {
      if (!(await confirm(t('¿Borrar esta publicación?'), t('Se borra con sus comentarios.'), t('Borrar')))) return;
      await deletePost(post.id).catch(() => {});
    } else {
      const ok = await confirm(
        t('¿Reportar esta publicación?'),
        t('Dejarás de verla. Si varias personas la reportan, se oculta para toda la comunidad. Si quien la publicó te molesta, puedes bloquearlo desde su perfil.'),
        t('Reportar'),
      );
      if (!ok) return;
      await report(post.id).catch(() => {});
    }
    setHidden(true);
    onRemoved?.();
  };

  const fijado = oficial && !!post.datos.fijado;
  // «Ahora no»: lo oculta para esta persona sin preguntar nada (igual que ocultar una de Zarza).
  const ahoraNo = async () => {
    setHidden(true);
    onRemoved?.();
    await report(post.id).catch(() => {});
  };

  if (hidden) return null;
  // Donde no hay cómo sembrar (iPhone) el aviso no sale.
  if (fijado && post.datos.enlace === '/sostener' && !HAY_SOSTENER) return null;

  const verseLink = () => post.libro && post.capitulo && go(chapterHref(post.libro, post.capitulo, post.versiculo ?? undefined));
  const caption = `${reference ?? ''}${post.version ? ` (${post.version})` : ''}`;

  return (
    <Card style={oficial ? { gap: 12, borderColor: colors.warm, borderWidth: 1 } : { gap: 12 }}>
      {oficial ? (
        <View style={styles.head} testID="post-zarza">
          <AvatarZarza size={38} />
          <View style={{ flex: 1 }}>
            <View style={styles.nombre}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>{t('Zarza')}</Text>
              <SelloOficial />
            </View>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
              {post.datos.etiqueta ?? KIND[post.tipo]} · {fijado ? t('Fijado') : ago(post.actualizado)}
            </Text>
          </View>
          <Pressable onPress={more} hitSlop={10} accessibilityLabel={t('Ocultar publicación')}>
            <Text style={{ color: colors.muted, fontSize: 18 }}>⋯</Text>
          </Pressable>
        </View>
      ) : (
      <View style={styles.head}>
        <Pressable onPress={() => go(`/comunidades/persona/${post.autorId}`)} accessibilityRole="link">
          <Avatar name={post.autor} foto={post.autorFoto} racha={post.autorRacha} servicio={post.autorServicio} size={38} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text }} numberOfLines={2}>
            <Text style={{ fontWeight: '700' }} onPress={() => go(`/comunidades/persona/${post.autorId}`)}>
              {post.autor}
            </Text>{' '}
            <Text style={{ color: colors.muted }}>{KIND[post.tipo]}</Text>
          </Text>
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>
            {ago(post.actualizado)} · {post.audiencia === 'todos' ? 'Toda la comunidad' : 'Amigos'}
          </Text>
        </View>
        <Pressable onPress={more} hitSlop={10} accessibilityLabel={post.mia ? t('Borrar publicación') : t('Reportar publicación')}>
          <Text style={{ color: colors.muted, fontSize: 18 }}>⋯</Text>
        </Pressable>
      </View>
      )}

      {(post.tipo === 'video' || post.tipo === 'carrusel') && (
        <MedioZarza post={post} ancho={Math.min(inner, post.datos.forma === 'cuadrado' ? 420 : 300)} />
      )}

      {post.tipo === 'lectura' && (
        <Pressable
          onPress={() => post.libro && go(chapterHref(post.libro, post.datos.capitulos?.at(-1) ?? 1))}
          style={[styles.reading, { backgroundColor: colors.accentSoft }]}
          accessibilityRole="link"
        >
          <Text style={{ color: colors.accent, fontSize: 20 }}>¶</Text>
          <Text style={[styles.readingText, { color: colors.text }]}>{chaptersLabel(post)}</Text>
        </Pressable>
      )}

      {post.texto ? (
        <Pressable onPress={openPost} disabled={detail}>
          <Text
            style={[
              post.tipo === 'pregunta' ? styles.question : text.body,
              { color: colors.text },
            ]}
            numberOfLines={detail ? undefined : 8}
          >
            {post.texto}
          </Text>
        </Pressable>
      ) : null}

      {fijado && post.datos.enlace === '/sostener' ? (
        <View style={{ gap: 10 }}>
          <SembrarRapido colors={colors} onVerMas={() => go('/sostener')} />
          <Pressable
            onPress={ahoraNo}
            style={[styles.boton, { borderColor: colors.border, borderWidth: 1 }]}
            accessibilityRole="button"
            testID="aviso-ahora-no"
          >
            <Text style={[styles.botonTexto, { color: colors.text }]}>{t('Ahora no')}</Text>
          </Pressable>
        </View>
      ) : fijado && post.datos.enlace ? (
        <View style={styles.botones}>
          <Pressable
            onPress={() => go(post.datos.enlace!)}
            style={[styles.boton, { backgroundColor: colors.accent }]}
            accessibilityRole="link"
            testID="aviso-sembrar"
          >
            <Text style={[styles.botonTexto, { color: colors.background }]}>{post.datos.enlaceTexto ?? 'Abrir'}</Text>
          </Pressable>
          <Pressable
            onPress={ahoraNo}
            style={[styles.boton, { borderColor: colors.border, borderWidth: 1 }]}
            accessibilityRole="button"
            testID="aviso-ahora-no"
          >
            <Text style={[styles.botonTexto, { color: colors.text }]}>{t('Ahora no')}</Text>
          </Pressable>
        </View>
      ) : null}

      {post.tipo === 'imagen' && post.cita && (
        <Pressable onPress={verseLink} style={{ alignSelf: 'center' }} accessibilityRole="link">
          <VerseArt
            text={post.cita}
            caption={caption}
            format={post.datos.formato ?? 'cuadrado'}
            look={lookDeDatos(post.datos)}
            width={post.datos.formato === 'historia' ? Math.min(inner * 0.62, 260) : Math.min(inner, 420)}
          />
        </Pressable>
      )}

      {post.tipo !== 'imagen' && post.cita && (
        <Pressable
          onPress={verseLink}
          style={[
            styles.quote,
            { borderColor: colors.accent },
            post.tipo === 'resaltado' && { backgroundColor: colorDe(post.datos.color ?? 'amarillo') },
          ]}
          accessibilityRole="link"
        >
          <Text style={[styles.quoteText, { color: colors.text }]} numberOfLines={detail ? undefined : 6}>
            «{post.cita}»
          </Text>
          <Text style={{ color: colors.accent, fontWeight: '700', marginTop: 6 }}>{caption}</Text>
        </Pressable>
      )}

      {oficial && !fijado && (post.tipo === 'resaltado' || post.tipo === 'reflexion') && (
        <MuroCandado
          muro={muroZarza(post.id)}
          colors={colors}
          pregunta={t(PREGUNTA_ZARZA)}
          opciones={ENCUESTA_ZARZA}
          abierta=""
          soloEncuesta
          compacta
          testID="zarza-encuesta"
        />
      )}

      {!detail && post.respuesta && (
        <Pressable onPress={openPost} accessibilityRole="link" style={[styles.respuesta, { backgroundColor: colors.accentSoft }]} testID="respuesta-destacada">
          <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20 }} numberOfLines={2}>
            <Text
              style={{ fontWeight: '700' }}
              onPress={post.respuesta.id ? () => go(`/comunidades/persona/${post.respuesta!.id}`) : undefined}
              accessibilityRole={post.respuesta.id ? 'link' : undefined}
              testID="respuesta-autor"
            >
              {post.respuesta.autor}:{' '}
            </Text>
            {post.respuesta.texto}
          </Text>
          {post.comentarios > 1 && (
            <Text style={{ color: colors.muted, fontSize: 12.5, marginTop: 3 }}>{t('Ver las respuestas ›')}</Text>
          )}
        </Pressable>
      )}

      {!post.mia && vida && (
        <View style={styles.vida} testID="linea-vida">
          <View style={[styles.punto, { backgroundColor: colors.warm }]} />
          <Text style={{ color: colors.muted, fontSize: 13, flex: 1 }} numberOfLines={1}>
            {vida}
          </Text>
        </View>
      )}

      <View style={[styles.foot, { borderColor: colors.border }]}>
        <Reacciones
          post={post}
          extra={
            <Pressable
              onPress={openPost}
              disabled={detail}
              hitSlop={8}
              style={[styles.footItem, { marginLeft: 'auto' }]}
              accessibilityRole="button"
              accessibilityLabel={post.comentarios ? `${post.comentarios} ${post.comentarios === 1 ? 'comentario' : 'comentarios'}` : 'Comentar'}
            >
              <CommentIcon color={colors.muted} size={19} />
              {post.comentarios ? <Text style={{ color: colors.muted, fontWeight: '600' }}>{post.comentarios}</Text> : null}
            </Pressable>
          }
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nombre: { flexDirection: 'row', alignItems: 'center' },
  reading: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 },
  readingText: { fontFamily: serif, fontSize: 18, fontWeight: '700' },
  question: { fontFamily: serif, fontSize: 19, lineHeight: 27, fontWeight: '600' },
  quote: { borderLeftWidth: 3, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 10 },
  quoteText: { fontFamily: serif, fontSize: 16, lineHeight: 24 },
  respuesta: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9 },
  vida: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  punto: { width: 6, height: 6, borderRadius: 3 },
  foot: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
  footItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  botones: { flexDirection: 'row', gap: 10 },
  boton: { flex: 1, minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  botonTexto: { fontSize: 15, fontWeight: '700' },
});
