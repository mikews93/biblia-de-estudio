import { router } from 'expo-router';
import { useEffect, useId, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { ArrowRightIcon } from '@/components/icons';
import { useDiario } from '@/lib/diario';
import { idsUnicos } from '@/lib/fondos';
import { useAllHighlights } from '@/lib/highlights';
import { t } from '@/lib/i18n';
import { hayAlgo, resumenDelAño } from '@/lib/miAno';
import { FONDO_AÑO, type Tarjeta, cifras, tarjetaDe } from '@/lib/miAnoImagen';
import { useNotes } from '@/lib/notas';
import { useOraciones } from '@/lib/oraciones';
import { useProgress } from '@/lib/progress';
import { useSellos } from '@/lib/sellos';
import { añoDeTemporada } from '@/lib/temporadaAno';
import { sans, serif, useSettings } from '@/lib/theme';
import { tocar } from '@/lib/toques';
import { navigate } from '@/lib/transition';

// El mismo cielo de estrellas de la imagen que se comparte (src/lib/miAnoImagen.ts): la tarjeta es su portada.
const F = FONDO_AÑO;

/**
 * «Mi año con la Palabra» en «Hoy en Zarza» del 20 de diciembre al 10 de enero (Mike, 2026-12-18: tenía 0 visitas
 * porque solo se llegaba desde Todo, y pidió que fuera «mucho más espectacular»). Usa el fondo de la imagen del año,
 * el número de días en grande y el versículo del año para llenar la altura que le da el carrusel. Solo sale si la
 * persona tiene algo de su año.
 */
export default function MiAnoHoy({ estilo }: { estilo?: object }) {
  const año = añoDeTemporada();
  const { settings } = useSettings();
  const progreso = useProgress();
  const sellos = useSellos();
  const resaltados = useAllHighlights();
  const notas = useNotes();
  const diario = useDiario();
  const oraciones = useOraciones();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [tam, setTam] = useState({ w: 0, h: 0 });
  const xml = useMemo(() => (tam.w ? idsUnicos(F.svg!(tam.w, tam.h), `h${id}`) : null), [tam.w, tam.h, id]);
  const r = año === null ? null : resumenDelAño({ progreso, sellos, resaltados, notas, diario, oraciones }, año);
  const visible = !!r && hayAlgo(r) && r.dias >= 1;
  const [tarjeta, setTarjeta] = useState<Tarjeta | null>(null);
  const clave = visible ? JSON.stringify(r) : '';

  useEffect(() => {
    if (!visible || !r) return;
    let vivo = true;
    tarjetaDe(r, settings.version).then((x) => vivo && setTarjeta(x));
    return () => {
      vivo = false;
    };
  }, [clave, settings.version]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!visible || !r || año === null) return null;
  const href = año === new Date().getFullYear() ? '/mi-ano' : `/mi-ano?ano=${año}`;
  const otras = cifras(r).filter((c) => c.n > 0).slice(0, 3);
  const sombra = { textShadowColor: F.sombra ?? 'transparent', textShadowRadius: 10 };

  return (
    <Pressable
      onPress={() => {
        tocar('hoy', 'mi-ano');
        navigate(() => router.push(href as never), 'forward');
      }}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (Math.abs(width - tam.w) > 1 || Math.abs(height - tam.h) > 1) setTam({ w: Math.round(width), h: Math.round(height) });
      }}
      style={({ pressed }) => [s.card, estilo, pressed && { transform: [{ scale: 0.99 }] }]}
      accessibilityRole="link"
      accessibilityLabel={t('Tu {ano} con la Palabra: {dias} días. Ver y compartir', { ano: año, dias: r.dias })}
      testID="hoy-mi-ano"
    >
      {xml && <SvgXml xml={xml} width={tam.w} height={tam.h} style={StyleSheet.absoluteFill} />}

      <Text style={[s.kicker, sombra]}>{t('Tu {ano} con la Palabra', { ano: año })}</Text>

      {/* El centro crece con la altura que da el carrusel: el número, el versículo del año y las cifras quedan juntos. */}
      <View style={s.centro}>
        <Text style={[s.dias, sombra, { fontFamily: serif }]}>{r.dias}</Text>
        <Text style={[s.diasTexto, sombra]}>{r.dias === 1 ? t('día con la Palabra') : t('días con la Palabra')}</Text>
        {tarjeta?.versiculo && (
          <View style={s.versiculo}>
            <Text style={[s.versiculoTexto, sombra, { fontFamily: serif }]} numberOfLines={3}>
              «{tarjeta.versiculo.texto}»
            </Text>
            <Text style={[s.versiculoRef, sombra]}>{tarjeta.versiculo.referencia}</Text>
          </View>
        )}
        {otras.length > 0 && (
          <View style={s.cifras}>
            {otras.map((c, i) => (
              <View key={c.label} style={[s.cifra, i > 0 && s.cifraLinea]}>
                <Text style={[s.cifraN, sombra, { fontFamily: serif }]}>{c.n}</Text>
                <Text style={[s.cifraLabel, sombra]} numberOfLines={2}>
                  {t(c.label)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>

      <View style={s.boton}>
        <Text style={s.botonTexto}>{t('Míralo y compártelo')}</Text>
        <ArrowRightIcon color={F.background} size={16} />
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: 22,
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 20,
    backgroundColor: F.background,
    overflow: 'hidden',
    minHeight: 420,
  },
  centro: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 12 },
  kicker: {
    textAlign: 'center',
    fontFamily: sans,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 2,
    color: F.accent,
  },
  dias: { fontSize: 120, lineHeight: 132, color: F.accent, marginTop: 6 },
  diasTexto: { fontFamily: sans, fontSize: 16, fontWeight: '500', color: F.text, marginTop: -4 },
  versiculo: { alignItems: 'center', marginTop: 22, gap: 8 },
  versiculoTexto: { fontSize: 17, lineHeight: 25, fontStyle: 'italic', color: F.text, textAlign: 'center' },
  versiculoRef: { fontFamily: sans, fontSize: 12, fontWeight: '700', letterSpacing: 1, color: F.accent, textTransform: 'uppercase' },
  cifras: { flexDirection: 'row', alignSelf: 'stretch', marginTop: 30 },
  cifra: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  cifraLinea: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: 'rgba(244,239,227,0.25)' },
  cifraN: { fontSize: 28, lineHeight: 32, color: F.text },
  cifraLabel: { fontFamily: sans, fontSize: 11.5, lineHeight: 15, color: F.muted, textAlign: 'center' },
  boton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    alignSelf: 'stretch',
    minHeight: 48,
    borderRadius: 24,
    backgroundColor: F.accent,
  },
  botonTexto: { fontFamily: sans, fontSize: 15.5, fontWeight: '800', color: F.background },
});
