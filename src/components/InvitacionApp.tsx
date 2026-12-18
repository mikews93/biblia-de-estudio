// Invitación a instalar Zarza al terminar un capítulo en la web (sugerencia «app» del final, src/lib/finCapitulo.ts).
// Mike, 2026-12-18: de quienes llegan por la web casi nadie instala (D1 web 1,4 % contra 42 % en Android) y la franja
// de abajo (InvitarApp.tsx) la tocaban 2 de cada 60 en Android. Aquí se ofrece en el mejor momento, cuando ya leyeron
// algo, diciendo qué ganan. Android: Google Play (o la app si ya la tiene). iPhone en Safari: los dos pasos para dejarla
// en el inicio, ahí mismo. iPhone dentro de Instagram: abrirla en Safari con un toque. Computador: un QR.
// Cerrarla cuenta igual que cerrar la franja (14 días; 60 desde la segunda).
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Path } from 'react-native-svg';

import { accionPrincipal, anotar, tarjetaEnPantalla } from '@/components/InvitarApp';
import { CloseIcon, ShareIcon, TiendaIcon } from '@/components/icons';
import { Line } from '@/components/iconLine';
import Qr from '@/components/Qr';
import { type Dispositivo, navegadorDentro } from '@/lib/apk';
import { t } from '@/lib/i18n';
import { ENLACE_QR } from '@/lib/invitarApp';
import { type Colors, serif } from '@/lib/theme';

const Visto = ({ color }: { color: string }) => (
  <Line color={color} size={16}>
    <Path d="M5 12.5l4.2 4.2L19 7" />
  </Line>
);

type Props = { colors: Colors; donde: Dispositivo; ruta: string; libro: string; capitulo: number; onCerrar: () => void };

export default function InvitacionApp({ colors, donde, ruta, libro, capitulo, onCerrar }: Props) {
  const [pasos, setPasos] = useState(false);
  const visto = useRef(false);
  useEffect(() => {
    if (visto.current) return;
    visto.current = true;
    anotar('ver', donde, 'capitulo');
  }, [donde]);
  // La franja de abajo se esconde solo mientras esta tarjeta se ve (en la web la View es un elemento del DOM).
  const caja = useRef<unknown>(null);
  useEffect(() => {
    const el = caja.current as Element | null;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    let soltar: (() => void) | null = null;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !soltar) soltar = tarjetaEnPantalla();
      else if (!e.isIntersecting && soltar) {
        soltar();
        soltar = null;
      }
    });
    io.observe(el);
    return () => {
      io.disconnect();
      soltar?.();
    };
  }, []);

  const android = donde === 'android';
  const computador = donde === 'computador';
  const dentro = donde === 'iphone' && !!navegadorDentro();

  const ventajas = android
    ? [t('Gratis y sin anuncios'), t('Lee y escucha sin internet, con la pantalla apagada'), t('Un aviso al día con tu siguiente lectura')]
    : [t('Gratis y sin anuncios'), t('Con su ícono en tu inicio, como cualquier app'), t('Sigue funcionando sin internet')];

  const cerrar = () => {
    anotar('cerrar', donde, 'capitulo');
    onCerrar();
  };
  const principal = () => {
    if (donde === 'iphone' && !dentro) {
      // En Safari los pasos se enseñan aquí mismo: no hace falta ir a otra página.
      if (!pasos) anotar('abrir', donde, 'capitulo');
      setPasos(true);
      return;
    }
    accionPrincipal(donde, ruta, 'capitulo');
  };

  return (
    <View ref={caja as never} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]} testID="invitacion-app">
      <View style={styles.cabeza}>
        <Image source={require('../../assets/icon.png')} style={styles.icono} accessibilityIgnoresInvertColors />
        <Text style={[styles.over, { color: colors.warm, flex: 1 }]}>{computador ? t('ZARZA EN TU TELÉFONO') : t('LA APP DE ZARZA')}</Text>
        <Pressable onPress={cerrar} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Ahora no')} testID="invitacion-app-cerrar">
          <CloseIcon color={colors.muted} size={16} />
        </Pressable>
      </View>

      <Text style={[styles.titulo, { color: colors.text }]}>{t('Sigue mañana donde quedaste')}</Text>
      <Text style={[styles.texto, { color: colors.muted }]}>
        {computador
          ? t('Terminaste {libro} {capitulo}. Llévate Zarza al teléfono y sigue leyendo donde estés.', { libro, capitulo })
          : t('Terminaste {libro} {capitulo}. Con la app vuelves con un toque, sin buscarla en Google.', { libro, capitulo })}
      </Text>

      {computador ? (
        <View style={[styles.qrFila, { borderColor: colors.border, backgroundColor: colors.background }]}>
          <View style={[styles.qr, { borderColor: colors.border }]}>
            <Qr value={ENLACE_QR} size={92} />
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{t('Escanéalo con la cámara')}</Text>
            <Text style={{ color: colors.muted, fontSize: 13.5, lineHeight: 19 }}>
              {t('En Android se abre Google Play; en iPhone, cómo dejarla en tu inicio. Gratis y sin anuncios.')}
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.ventajas}>
          {ventajas.map((v) => (
            <View key={v} style={styles.ventaja}>
              <View style={[styles.check, { backgroundColor: colors.warmSoft }]}>
                <Visto color={colors.warm} />
              </View>
              <Text style={{ color: colors.text, fontSize: 14, lineHeight: 19, flex: 1 }}>{v}</Text>
            </View>
          ))}
        </View>
      )}

      {pasos && (
        <View style={[styles.pasos, { backgroundColor: colors.background, borderColor: colors.border }]} testID="invitacion-app-pasos">
          <Paso colors={colors} n={1}>
            {t('Toca')} <ShareIcon color={colors.text} size={14} /> <Text style={{ fontWeight: '700' }}>{t('Compartir')}</Text>{' '}
            {t('abajo en Safari')}
          </Paso>
          <Paso colors={colors} n={2}>
            {t('Elige')} <Text style={{ fontWeight: '700' }}>{t('«Agregar a inicio»')}</Text>
          </Paso>
        </View>
      )}

      {dentro && (
        <Text style={[styles.nota, { color: colors.muted }]}>
          {t('Si no se abre, toca ••• arriba y elige «Abrir en el navegador externo».')}
        </Text>
      )}

      {!computador && !pasos && (
        <View style={styles.botones}>
          <Pressable
            onPress={principal}
            accessibilityRole={android || dentro ? 'link' : 'button'}
            testID="invitacion-app-instalar"
            style={({ pressed }) => [styles.boton, { backgroundColor: colors.accent, opacity: pressed ? 0.85 : 1 }]}
          >
            {android && <TiendaIcon color={colors.background} size={18} />}
            <Text style={{ color: colors.background, fontWeight: '700', fontSize: 15 }}>
              {android ? t('Instalar gratis') : dentro ? t('Abrir en Safari') : t('Agregar a inicio')}
            </Text>
          </Pressable>
          <Pressable onPress={cerrar} accessibilityRole="button" style={styles.secundario}>
            <Text style={{ color: colors.muted, fontWeight: '600', fontSize: 14 }}>{t('Ahora no')}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function Paso({ colors, n, children }: { colors: Colors; n: number; children: React.ReactNode }) {
  return (
    <View style={styles.paso}>
      <View style={[styles.numero, { backgroundColor: colors.accent }]}>
        <Text style={{ color: colors.background, fontWeight: '800', fontSize: 12 }}>{n}</Text>
      </View>
      <Text style={{ color: colors.text, fontSize: 14.5, lineHeight: 20, flex: 1 }}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 16 },
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icono: { width: 32, height: 32, borderRadius: 8 },
  over: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  titulo: { fontFamily: serif, fontSize: 21, fontWeight: '600', lineHeight: 27, marginTop: 12 },
  texto: { fontSize: 14, lineHeight: 20, marginTop: 4 },
  ventajas: { gap: 9, marginTop: 14 },
  ventaja: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  check: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  qrFila: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 14, padding: 12, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  qr: { borderRadius: 8, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  pasos: { gap: 10, marginTop: 14, padding: 12, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  paso: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  numero: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  nota: { fontSize: 12.5, lineHeight: 17, marginTop: 10 },
  botones: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 },
  boton: { flex: 1, minHeight: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, flexDirection: 'row', gap: 8 },
  secundario: { minHeight: 46, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
});
