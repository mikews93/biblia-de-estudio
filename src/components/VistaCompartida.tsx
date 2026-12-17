// Un estudio o una conversación con la IA para leer, sin caja de preguntar: lo que alguien compartió con un enlace
// (/e/<id>) o lo que la persona guardó en «Mis estudios guardados» (/guardados/<clave>).
import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import Appear from '@/components/Appear';
import { IconText } from '@/components/comunidad/ui';
import { ArrowRightIcon, HeartIcon, SparkIcon } from '@/components/icons';
import { openRef } from '@/components/Preguntar';
import { Markdown, SourcePeek, Sources } from '@/components/StudyText';
import type { Source } from '@/lib/estudio';
import { ETIQUETA, type PasajeCompartido, type TipoCompartido, type TurnoCompartido } from '@/lib/estudioCompartidoTexto';
import { chapterHref, verseHref } from '@/lib/routes';
import { type Colors, serif, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t as tr } from '@/lib/i18n';
export type Lectura = {
  tipo: TipoCompartido;
  titulo: string;
  forma: 'corto' | 'completo';
  pasaje?: PasajeCompartido | null;
  turnos: TurnoCompartido[];
  autor?: string | null;
  /** ISO o milisegundos. */
  fecha?: string | number;
};

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export function fechaLarga(f: string | number) {
  const d = new Date(f);
  return Number.isNaN(d.getTime()) ? '' : `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
}

export function hrefPasaje(p: PasajeCompartido) {
  return p.verse ? verseHref(p.book, p.chapter, p.verse) : chapterHref(p.book, p.chapter);
}

export default function VistaCompartida({ lectura, colors, acciones, pie }: { lectura: Lectura; colors: Colors; acciones?: ReactNode; pie?: ReactNode }) {
  const { settings } = useSettings();
  const [peek, setPeek] = useState<Source | null>(null);
  const { tipo, titulo, forma, pasaje, turnos, autor, fecha } = lectura;
  const meta = [autor ? `Compartido por ${autor}` : null, fecha ? fechaLarga(fecha) : null, forma === 'corto' ? 'En corto' : null].filter(Boolean).join(' · ');
  const Icono = tipo === 'devocional' ? HeartIcon : SparkIcon;
  // En «Pregúntale a la Biblia» la primera pregunta ya es el título: no se repite como burbuja.
  const vueltas = tipo === 'pregunta' && turnos[0]?.role === 'user' && turnos[0].text.trim() === titulo.trim() ? turnos.slice(1) : turnos;

  return (
    <View style={{ gap: 20 }}>
      <Appear style={{ gap: 8 }}>
        <IconText icon={Icono} color={colors.warm} size={13}>
          <Text style={[styles.kicker, { color: colors.warm }]}>{ETIQUETA[tipo].toUpperCase()}</Text>
        </IconText>
        <Text style={[styles.titulo, { color: colors.text, fontFamily: serif }]} accessibilityRole="header">
          {titulo}
        </Text>
        {!!meta && <Text style={{ color: colors.muted, fontSize: 13.5 }}>{meta}</Text>}
        {pasaje && (
          <Pressable
            onPress={() => navigate(() => router.push(hrefPasaje(pasaje) as never), 'forward')}
            accessibilityRole="link"
            style={({ pressed }) => [styles.pasaje, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.7 }]}
          >
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13.5 }}>{tr('Leer el pasaje')}</Text>
            <ArrowRightIcon color={colors.muted} size={15} />
          </Pressable>
        )}
        {!!acciones && <View style={styles.acciones}>{acciones}</View>}
      </Appear>

      <View style={[styles.linea, { backgroundColor: colors.border }]} />

      {vueltas.map((t, i) =>
        t.role === 'user' ? (
          <Appear key={i} delay={Math.min(i, 4) * 40} style={[styles.burbuja, { backgroundColor: colors.accentSoft }]}>
            <Text style={{ color: colors.text, fontSize: 16, lineHeight: 22 }}>{t.text}</Text>
          </Appear>
        ) : (
          <Appear key={i} delay={Math.min(i, 4) * 40} style={{ gap: 10 }}>
            <Markdown text={t.text} colors={colors} ornate sources={t.sources} onCite={setPeek} onOpenRef={openRef} />
            <Sources sources={t.sources} text={t.text} colors={colors} onOpen={openRef} />
          </Appear>
        ),
      )}

      <Text style={[styles.nota, { color: colors.muted }]}>
        {tr('Generado con IA a partir de la Biblia y las fuentes de Zarza: comentarios clásicos y teologías de dominio público. Puede equivocarse: toca los números para ver de dónde sale cada idea.')}
      </Text>
      {pie}
      {peek && <SourcePeek source={peek} version={settings.version} colors={colors} onOpen={openRef} onClose={() => setPeek(null)} />}
    </View>
  );
}

/** Un botón redondeado de la fila de acciones (Guardar, Compartir, Quitar). */
export function Accion({
  icono,
  texto,
  onPress,
  colors,
  activa,
  testID,
}: {
  icono: ReactNode;
  texto: string;
  onPress: () => void;
  colors: Colors;
  activa?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      testID={testID}
      style={({ pressed }) => [
        styles.accion,
        { borderColor: activa ? colors.warm : colors.border, backgroundColor: activa ? colors.warmSoft : colors.surface },
        pressed && { opacity: 0.7, transform: [{ scale: 0.97 }] },
      ]}
    >
      {icono}
      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13.5 }}>{texto}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  kicker: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.9 },
  titulo: { fontSize: 32, lineHeight: 39 },
  pasaje: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, marginTop: 4 },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  accion: { flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9, minHeight: 40 },
  linea: { height: StyleSheet.hairlineWidth },
  burbuja: { alignSelf: 'flex-end', maxWidth: '86%', borderRadius: 18, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 11 },
  nota: { fontSize: 12, lineHeight: 17, textAlign: 'center' },
});
