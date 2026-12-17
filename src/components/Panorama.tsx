// La introducción del libro («De un vistazo»): la tarjeta corta que sale al empezar un libro o un plan,
// y las piezas de la página entera /panorama/<libro>. Los datos están en src/lib/panoramas.ts.
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ChevronRightIcon, CompassIcon } from '@/components/icons';
import type { Panorama, Parte } from '@/lib/panoramas';
import { panoramaHref } from '@/lib/routes';
import { Colors, serif } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
/** El tono de cada parte: el ámbar de acento con más o menos fuerza, alternando para que se distingan. */
const TONOS = [1, 0.45, 0.75, 0.3, 0.6];
export const tonoDe = (i: number) => TONOS[i % TONOS.length];

/** La barra que muestra cómo está armado el libro, cada parte en proporción a sus capítulos. */
export function BarraPartes({
  partes,
  colors,
  alto = 8,
  activa,
}: {
  partes: Parte[];
  colors: Colors;
  alto?: number;
  /** La parte que se está leyendo: las demás se apagan un poco. */
  activa?: number;
}) {
  return (
    <View style={[styles.barra, { height: alto, borderRadius: alto / 2 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {partes.map((p, i) => (
        <View
          key={i}
          style={{
            flex: p.peso,
            backgroundColor: colors.warm,
            opacity: activa === undefined || activa === i ? tonoDe(i) : tonoDe(i) * 0.35,
          }}
        />
      ))}
    </View>
  );
}

/**
 * La tarjeta «Antes de empezar»: el lema del libro, la barra de sus partes y la entrada a la introducción.
 * Sale arriba del capítulo 1 y en la página de un plan que lee el libro entero.
 */
export function TarjetaPanorama({
  panorama,
  nombre,
  colors,
  donde,
}: {
  panorama: Panorama;
  nombre: string;
  colors: Colors;
  donde: 'lector' | 'plan';
}) {
  const abrir = () => navigate(() => router.push(panoramaHref(panorama.book) as never), 'forward');
  return (
    <Pressable
      onPress={abrir}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.tarjeta,
        { backgroundColor: colors.surface, borderColor: hovered ? colors.warm : colors.border },
        pressed && { opacity: 0.85 },
      ]}
      accessibilityRole="button"
      accessibilityLabel={t('Antes de empezar: {nombre}, de un vistazo. {lema} Abrir la introducción del libro', { nombre, lema: panorama.lema })}
    >
      <View style={styles.kickerFila}>
        <CompassIcon color={colors.warm} size={14} strokeWidth={2} />
        <Text style={[styles.kicker, { color: colors.warm }]}>{donde === 'plan' ? 'ANTES DEL DÍA 1' : 'ANTES DE EMPEZAR'}</Text>
      </View>
      <Text style={[styles.titulo, { color: colors.text, fontFamily: serif }]}>
        {nombre}, <Text style={{ fontStyle: 'italic', color: colors.warm }}>{t('de un vistazo')}</Text>
      </Text>
      <Text style={[styles.lema, { color: colors.muted }]}>{panorama.lema}</Text>
      <BarraPartes partes={panorama.partes} colors={colors} />
      <View style={styles.partesMini}>
        {panorama.partes.map((p, i) => (
          <View key={i} style={styles.parteMini}>
            <View style={[styles.punto, { backgroundColor: colors.warm, opacity: tonoDe(i) }]} />
            <Text style={[styles.parteMiniTexto, { color: colors.muted }]} numberOfLines={1}>
              {p.titulo}
            </Text>
          </View>
        ))}
      </View>
      <View style={[styles.pie, { borderColor: colors.border }]}>
        <Text style={[styles.pieTexto, { color: colors.text }]}>
          {t('Autor, época, cómo está armado y lo que casi nadie nota')}
        </Text>
        <ChevronRightIcon color={colors.muted} size={16} strokeWidth={2.2} />
      </View>
    </Pressable>
  );
}

/** En el lector, fuera del capítulo 1: una línea que dice en qué parte del libro vas y abre la introducción. */
export function ParteActual({ panorama, chapter, colors }: { panorama: Panorama; chapter: number; colors: Colors }) {
  const i = parteDelCapitulo(panorama, chapter);
  const parte = panorama.partes[i];
  return (
    <Pressable
      onPress={() => navigate(() => router.push(panoramaHref(panorama.book) as never), 'forward')}
      style={({ pressed }) => [styles.parteActual, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
      accessibilityLabel={t('Parte {i} de {length}: {titulo}. Ver el libro de un vistazo', { i: i + 1, length: panorama.partes.length, titulo: parte.titulo })}
    >
      <View style={{ width: 64 }}>
        <BarraPartes partes={panorama.partes} colors={colors} alto={4} activa={i} />
      </View>
      <Text style={[styles.parteActualTexto, { color: colors.muted }]} numberOfLines={1}>
        Parte {i + 1} de {panorama.partes.length} · {parte.titulo}
      </Text>
    </Pressable>
  );
}

/** La última parte que empieza en o antes del capítulo. */
export function parteDelCapitulo(panorama: Panorama, chapter: number) {
  let i = 0;
  panorama.partes.forEach((p, j) => {
    if (p.desde <= chapter) i = j;
  });
  return i;
}

const styles = StyleSheet.create({
  barra: { flexDirection: 'row', overflow: 'hidden', gap: 2 },
  tarjeta: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 18, marginTop: 18 },
  kickerFila: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kicker: { fontSize: 11.5, fontWeight: '800', letterSpacing: 1.2 },
  titulo: { fontSize: 22, fontWeight: '600', marginTop: 8 },
  lema: { fontSize: 14.5, lineHeight: 21, marginTop: 6, marginBottom: 14 },
  partesMini: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6, marginTop: 10 },
  parteMini: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  punto: { width: 8, height: 8, borderRadius: 4 },
  parteMiniTexto: { fontSize: 12.5 },
  pie: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 14,
    paddingTop: 12,
  },
  pieTexto: { fontSize: 13.5, fontWeight: '600', flex: 1 },
  parteActual: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, alignSelf: 'center', paddingVertical: 4 },
  parteActualTexto: { fontSize: 12.5, fontWeight: '600', letterSpacing: 0.2 },
});
