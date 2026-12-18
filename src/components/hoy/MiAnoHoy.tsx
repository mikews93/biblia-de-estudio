import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ArrowRightIcon } from '@/components/icons';
import { useDiario } from '@/lib/diario';
import { useAllHighlights } from '@/lib/highlights';
import { t } from '@/lib/i18n';
import { hayAlgo, resumenDelAño } from '@/lib/miAno';
import { cifras } from '@/lib/miAnoImagen';
import { useNotes } from '@/lib/notas';
import { useOraciones } from '@/lib/oraciones';
import { useProgress } from '@/lib/progress';
import { useSellos } from '@/lib/sellos';
import { añoDeTemporada } from '@/lib/temporadaAno';
import { serif } from '@/lib/theme';
import { tocar } from '@/lib/toques';
import { navigate } from '@/lib/transition';

// Los tonos de la tarjeta de «Mi año» (noche y ámbar), los mismos en claro y oscuro: es la portada de algo especial.
const NOCHE = '#1F1C19';
const TINTA = '#F4EFE8';
const AMBAR = '#E2A868';
const SUAVE = '#B8AFA3';

/**
 * «Mi año con la Palabra» en «Hoy en Zarza» del 20 de diciembre al 10 de enero (Mike, 2026-12-18: tenía 0 visitas
 * porque solo se llegaba desde Todo). Solo sale si la persona tiene algo de su año; si no, no ocupa lugar.
 */
export default function MiAnoHoy({ estilo }: { estilo?: object }) {
  const año = añoDeTemporada();
  const progreso = useProgress();
  const sellos = useSellos();
  const resaltados = useAllHighlights();
  const notas = useNotes();
  const diario = useDiario();
  const oraciones = useOraciones();
  if (año === null) return null;
  const r = resumenDelAño({ progreso, sellos, resaltados, notas, diario, oraciones }, año);
  if (!hayAlgo(r) || r.dias < 1) return null;
  const href = año === new Date().getFullYear() ? '/mi-ano' : `/mi-ano?ano=${año}`;
  return (
    <Pressable
      onPress={() => {
        tocar('hoy', 'mi-ano');
        navigate(() => router.push(href as never), 'forward');
      }}
      style={({ pressed }) => [s.card, estilo, pressed && { opacity: 0.88 }]}
      accessibilityRole="link"
      accessibilityLabel={t('Tu {año} con la Palabra: {dias} días. Ver y compartir', { año, dias: r.dias })}
      testID="hoy-mi-ano"
    >
      <Text style={s.kicker}>{t('Mi año con la Palabra')}</Text>
      <View style={s.fila}>
        <Text style={[s.año, { fontFamily: serif }]}>{año}</Text>
        <View style={{ flex: 1 }}>
          <Text style={[s.dias, { fontFamily: serif }]}>{r.dias}</Text>
          <Text style={s.diasTexto}>{r.dias === 1 ? t('día con la Palabra') : t('días con la Palabra')}</Text>
        </View>
      </View>
      {/* Lo demás del año, como en la imagen: llena la tarjeta cuando el carrusel la estira. */}
      <View style={s.cifras}>
        {cifras(r)
          .filter((c) => c.n > 0)
          .map((c) => (
            <View key={c.label} style={s.cifra}>
              <Text style={[s.cifraN, { fontFamily: serif }]}>{c.n}</Text>
              <Text style={s.cifraLabel}>{t(c.label)}</Text>
            </View>
          ))}
      </View>
      <View style={s.pie}>
        <Text style={s.pieTexto}>{t('Míralo y compártelo')}</Text>
        <ArrowRightIcon color={AMBAR} size={16} />
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: 22,
    padding: 20,
    backgroundColor: NOCHE,
    overflow: 'hidden',
  },
  kicker: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    color: AMBAR,
  },
  fila: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 18,
    marginTop: 10,
  },
  año: { fontSize: 56, lineHeight: 62, color: TINTA },
  dias: { fontSize: 40, lineHeight: 46, color: AMBAR },
  diasTexto: { fontSize: 13, color: SUAVE },
  // Al estirarse a la altura de las otras tarjetas del carrusel, el enlace baja al pie.
  cifras: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, marginTop: 18, flexGrow: 1, alignContent: 'center' },
  cifra: { width: '50%' },
  cifraN: { fontSize: 26, lineHeight: 30, color: TINTA },
  cifraLabel: { fontSize: 12.5, color: SUAVE },
  pie: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 16 },
  pieTexto: { fontSize: 15, fontWeight: '700', color: TINTA },
});
