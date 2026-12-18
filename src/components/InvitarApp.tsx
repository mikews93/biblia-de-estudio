import { router, usePathname } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Animated, Image, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Path } from 'react-native-svg';

import { ShareIcon } from '@/components/icons';
import { Line } from '@/components/iconLine';
import Qr from '@/components/Qr';
import { type Dispositivo, dispositivo, navegadorDentro } from '@/lib/apk';
import { ENLACE_QR, enlaceAbrirApp, enlaceSafari, type RecuerdoInvitar, recordar, tocaInvitar } from '@/lib/invitarApp';
import { contar, evento } from '@/lib/medir';
import { type Colors, serif, useColors, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t as tr } from '@/lib/i18n';
const KEY = 'invitar-app';
/** Se deja leer un momento antes de ofrecer nada: primero la página que la persona buscó. */
const ESPERA_MS = 4000;

const hoy = () => new Date().toISOString().slice(0, 10);
/** Al abrir la página en Safari desde Instagram se le pone #agregar: ahí la franja sale enseguida, con los pasos. */
const AGREGAR = '#agregar';

export function leer(): RecuerdoInvitar {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as RecuerdoInvitar;
  } catch {
    return {};
  }
}

export function guardar(r: RecuerdoInvitar) {
  try {
    localStorage.setItem(KEY, JSON.stringify(r));
  } catch {
    // Sin almacenamiento (modo privado estricto): solo se cierra por ahora.
  }
}

function instalada() {
  return (navigator as { standalone?: boolean }).standalone === true || !!window.matchMedia?.('(display-mode: standalone)').matches;
}

/** Qué invitación toca en este navegador y en esta ruta (o null). Solo en la web. */
export function invitacionAqui(ruta: string, ancho: number): Dispositivo | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  return tocaInvitar({ hoy: hoy(), ruta, recuerdo: leer(), instalada: instalada(), dispositivo: dispositivo(), dentro: navegadorDentro(), ancho });
}

export type Lugar = 'franja' | 'capitulo';

// Mientras la tarjeta del final del capítulo está en pantalla, la franja se esconde: no se invita dos veces a la vez.
let tarjetas = 0;
const oyentes = new Set<() => void>();
export function tarjetaEnPantalla(): () => void {
  tarjetas++;
  oyentes.forEach((f) => f());
  return () => {
    tarjetas--;
    oyentes.forEach((f) => f());
  };
}
const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => oyentes.delete(f);
};
const hayTarjeta = () => tarjetas > 0;

/** Se guarda y se mide lo que hizo la persona con la invitación, venga de la franja o del final del capítulo. */
export function anotar(accion: 'ver' | 'cerrar' | 'abrir' | 'safari', donde: Dispositivo, lugar: Lugar) {
  if (accion === 'cerrar' || accion === 'abrir') guardar(recordar(leer(), accion, hoy()));
  evento('Invitar app', { accion, donde, lugar, dentro: navegadorDentro() ?? 'no' });
  contar(`funcion:invitar-app-${accion === 'safari' ? 'abrir' : accion}`).catch(() => {});
}

/**
 * Lo que hace el botón principal: en Android abre la misma página en la app o, si no la tiene, Google Play; en el
 * iPhone dentro de Instagram la abre en Safari; en Safari lleva a /instalar (solo si no se enseñan los pasos ahí mismo).
 */
export function accionPrincipal(donde: Dispositivo, ruta: string, lugar: Lugar) {
  if (donde === 'android') {
    anotar('abrir', donde, lugar);
    window.location.href = enlaceAbrirApp(ruta, lugar === 'capitulo' ? 'web-capitulo' : 'web');
  } else if (donde === 'iphone' && navegadorDentro()) {
    anotar('safari', donde, lugar);
    window.location.href = enlaceSafari(`${window.location.origin}${ruta}${AGREGAR}`);
  } else {
    anotar('abrir', donde, lugar);
    navigate(() => router.push('/instalar' as never), 'forward');
  }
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
  const conTarjeta = useSyncExternalStore(suscribir, hayTarjeta, () => false);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const t = setTimeout(() => setListo(true), window.location.hash === AGREGAR ? 300 : ESPERA_MS);
    return () => clearTimeout(t);
  }, []);

  if (Platform.OS !== 'web' || !listo || cerrado || conTarjeta) return null;
  // No en las pantallas completas del devocional y del estudio profundo: abajo va la caja de preguntas.
  if (path.startsWith('/devocional/') || path.startsWith('/profundo/')) return null;
  const donde = invitacionAqui(path, width);
  if (!donde) return null;

  const cerrar = () => {
    anotar('cerrar', donde, 'franja');
    setCerrado(true);
  };

  return <Aviso key={donde} donde={donde} ruta={path} cerrar={cerrar} />;
}

function Aviso({ donde, ruta, cerrar }: { donde: Dispositivo; ruta: string; cerrar: () => void }) {
  const colors = useColors();
  const { modo } = useSettings().settings;
  const [entra] = useState(() => new Animated.Value(0));

  useEffect(() => {
    anotar('ver', donde, 'franja');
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
          <Cerrar colors={colors} onPress={cerrar} />
        </View>
      </Animated.View>
    );
  }

  const android = donde === 'android';
  const dentro = !android && !!navegadorDentro();

  return (
    <Animated.View style={[styles.franja, { backgroundColor: colors.surface, borderColor: colors.border }, aparecer]} testID="invitar-app" accessibilityRole="complementary">
      <Image source={require('../../assets/icon.png')} style={styles.icono} accessibilityIgnoresInvertColors />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.titulo, { color: colors.text }]} numberOfLines={1}>
          {android ? tr('Zarza · Biblia de estudio') : tr('Tenla en tu iPhone')}
        </Text>
        {android ? (
          <Text style={[styles.sub, { color: colors.muted }]} numberOfLines={1}>
            {tr('Gratis en Google Play')} <Text style={{ color: colors.warm, fontWeight: '700' }}>· {tr('sin anuncios')}</Text>
          </Text>
        ) : dentro ? (
          <Text style={[styles.sub, { color: colors.muted }]} numberOfLines={2}>
            {tr('Ábrela en Safari para dejarla en tu inicio')}
          </Text>
        ) : (
          <Text style={[styles.sub, { color: colors.muted }]} numberOfLines={2}>
            {tr('Toca')} <ShareIcon color={colors.muted} size={13} /> {tr('y «Agregar a inicio»')}
          </Text>
        )}
      </View>
      <Pressable
        onPress={() => accionPrincipal(donde, ruta, 'franja')}
        accessibilityRole={android || dentro ? 'link' : 'button'}
        testID="invitar-app-abrir"
        style={({ pressed }) => [styles.boton, { backgroundColor: colors.accent }, pressed && { opacity: 0.85 }]}
      >
        <Text style={[styles.botonTexto, { color: colors.background }]}>{android ? tr('Instalar') : dentro ? tr('Abrir en Safari') : tr('Ver cómo')}</Text>
      </Pressable>
      <Cerrar colors={colors} onPress={cerrar} />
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
