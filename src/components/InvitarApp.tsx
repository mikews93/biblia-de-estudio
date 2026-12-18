import { router, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Image, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Path } from 'react-native-svg';

import { ShareIcon } from '@/components/icons';
import { Line } from '@/components/iconLine';
import Qr from '@/components/Qr';
import { type Dispositivo, dispositivo, navegadorDentro } from '@/lib/apk';
import { ENLACE_QR, enlaceAbrirApp, type RecuerdoInvitar, recordar, tocaInvitar } from '@/lib/invitarApp';
import { contar, evento } from '@/lib/medir';
import { type Colors, serif, useColors, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t as tr } from '@/lib/i18n';
const KEY = 'invitar-app';
/** Se deja leer un momento antes de ofrecer nada: primero la página que la persona buscó. */
const ESPERA_MS = 4000;

const hoy = () => new Date().toISOString().slice(0, 10);

function leer(): RecuerdoInvitar {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as RecuerdoInvitar;
  } catch {
    return {};
  }
}

function guardar(r: RecuerdoInvitar) {
  try {
    localStorage.setItem(KEY, JSON.stringify(r));
  } catch {
    // Sin almacenamiento (modo privado estricto): solo se cierra por ahora.
  }
}

function instalada() {
  return (navigator as { standalone?: boolean }).standalone === true || !!window.matchMedia?.('(display-mode: standalone)').matches;
}

const CerrarIcon = ({ color, size = 18 }: { color: string; size?: number }) => (
  <Line color={color} size={size}>
    <Path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
  </Line>
);

/**
 * Invitación discreta a llevarse Zarza al teléfono para quien la lee en el navegador (src/lib/invitarApp.ts decide
 * cuándo). Android: «Abrir en la app» abre la misma página en la app o, si no la tiene, Google Play. iPhone: cómo
 * dejarla en la pantalla de inicio. Computador: un QR pequeño. Siempre en una franja sobre las pestañas, en su sitio y
 * no encima del texto. Se cierra y se recuerda en el navegador.
 */
export default function InvitarApp() {
  const path = usePathname();
  const { width } = useWindowDimensions();
  const [listo, setListo] = useState(false);
  const [cerrado, setCerrado] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const t = setTimeout(() => setListo(true), ESPERA_MS);
    return () => clearTimeout(t);
  }, []);

  if (Platform.OS !== 'web' || !listo || cerrado) return null;
  // No en las pantallas completas del devocional y del estudio profundo: abajo va la caja de preguntas.
  if (path.startsWith('/devocional/') || path.startsWith('/profundo/')) return null;
  const donde = tocaInvitar({
    hoy: hoy(),
    ruta: path,
    recuerdo: leer(),
    instalada: instalada(),
    dispositivo: dispositivo(),
    dentro: navegadorDentro(),
    ancho: width,
  });
  if (!donde) return null;

  const cerrar = (accion: 'cerrar' | 'abrir') => {
    guardar(recordar(leer(), accion, hoy()));
    evento('Invitar app', { accion, donde });
    contar(tr('funcion:invitar-app-{accion}', { accion })).catch(() => {});
    if (accion === 'cerrar') setCerrado(true);
  };

  return <Aviso key={donde} donde={donde} ruta={path} cerrar={cerrar} />;
}

function Aviso({ donde, ruta, cerrar }: { donde: Dispositivo; ruta: string; cerrar: (a: 'cerrar' | 'abrir') => void }) {
  const colors = useColors();
  const { modo } = useSettings().settings;
  const [entra] = useState(() => new Animated.Value(0));

  useEffect(() => {
    contar(tr('funcion:invitar-app-ver', {  })).catch(() => {});
    evento('Invitar app', { accion: 'ver', donde });
    Animated.spring(entra, { toValue: 1, speed: 14, bounciness: 4, useNativeDriver: false }).start();
  }, [donde, entra]);

  // En el Espacio Niños no se ofrece nada.
  if (modo === 'ninos') return null;

  const aparecer = {
    opacity: entra,
    transform: [{ translateY: entra.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
  };

  if (donde === 'computador') {
    return (
      <Animated.View style={[styles.franja, { backgroundColor: colors.surface, borderColor: colors.border }, aparecer]} testID="invitar-app" accessibilityRole="complementary">
        <View style={styles.centro}>
          <View style={[styles.qr, { borderColor: colors.border }]}>
            <Qr value={ENLACE_QR} size={64} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={[styles.tituloTarjeta, { color: colors.text }]}>{tr('Zarza en tu teléfono')}</Text>
            <Text style={[styles.sub, { color: colors.muted }]}>
              Escanea el código con la cámara: en Android se abre Google Play y en iPhone te enseña a dejarla en tu inicio.{' '}
              <Text style={{ color: colors.warm, fontWeight: '700' }}>{tr('Gratis, sin anuncios.')}</Text>
            </Text>
          </View>
          <Cerrar colors={colors} onPress={() => cerrar('cerrar')} />
        </View>
      </Animated.View>
    );
  }

  const android = donde === 'android';
  const abrir = () => {
    cerrar('abrir');
    if (android) window.location.href = enlaceAbrirApp(ruta);
    else navigate(() => router.push('/instalar' as never), 'forward');
  };

  return (
    <Animated.View style={[styles.franja, { backgroundColor: colors.surface, borderColor: colors.border }, aparecer]} testID="invitar-app" accessibilityRole="complementary">
      <Image source={require('../../assets/icon.png')} style={styles.icono} accessibilityIgnoresInvertColors />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.titulo, { color: colors.text }]} numberOfLines={1}>
          {android ? tr('Lee mejor en la app') : tr('Tenla en tu iPhone')}
        </Text>
        {android ? (
          <Text style={[styles.sub, { color: colors.muted }]} numberOfLines={1}>
            {tr('Gratis en Google Play')}
          </Text>
        ) : (
          <Text style={[styles.sub, { color: colors.muted }]} numberOfLines={2}>
            {tr('Toca')} <ShareIcon color={colors.muted} size={13} /> {tr('y «Agregar a inicio»')}
          </Text>
        )}
      </View>
      <Pressable
        onPress={abrir}
        accessibilityRole={android ? 'link' : 'button'}
        testID="invitar-app-abrir"
        style={({ pressed }) => [styles.boton, { backgroundColor: colors.accent }, pressed && { opacity: 0.85 }]}
      >
        <Text style={[styles.botonTexto, { color: colors.background }]}>{android ? tr('Abrir app') : tr('Ver cómo')}</Text>
      </Pressable>
      <Cerrar colors={colors} onPress={() => cerrar('cerrar')} />
    </Animated.View>
  );
}

function Cerrar({ colors, onPress, style }: { colors: Colors; onPress: () => void; style?: object }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={tr('Cerrar, ahora no')}
      testID="invitar-app-cerrar"
      style={({ pressed }) => [styles.cerrar, style, pressed && { opacity: 0.5 }]}
    >
      <CerrarIcon color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  franja: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  icono: { width: 36, height: 36, borderRadius: 9 },
  titulo: { fontSize: 14, fontWeight: '700' },
  sub: { fontSize: 12.5, lineHeight: 17 },
  boton: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  botonTexto: { fontSize: 13.5, fontWeight: '700' },
  cerrar: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
  centro: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, maxWidth: 680, marginHorizontal: 'auto' },
  qr: { borderRadius: 8, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  tituloTarjeta: { fontFamily: serif, fontSize: 17, fontWeight: '700' },
});
