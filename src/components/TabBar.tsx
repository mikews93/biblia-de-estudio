import { router, usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useObjetivo } from '@/components/ds';
import { HeartIcon, HomeIcon, LecternIcon, OpenBookIcon, PeopleIcon, PlansIcon, StarIcon } from '@/components/icons';
import { chrome, setChromeHidden } from '@/lib/chrome';
import { chapterHref, enLector } from '@/lib/routes';
import { Colors, getLastRead, useColors, useSettings } from '@/lib/theme';
import { useTecladoAbierto } from '@/lib/teclado';
import { tallerEnPestanas } from '@/lib/tipoPersona';
import { t as tr } from '@/lib/i18n';
import { fixedInTransition, navigate } from '@/lib/transition';

type Tab = { key: 'hoy' | 'leer' | 'planes' | 'taller' | 'misiones' | 'comunidad' | 'historias' | 'memoria'; label: string; icon: typeof HomeIcon };

const TABS: Tab[] = [
  { key: 'hoy', label: 'Hoy', icon: HomeIcon },
  { key: 'leer', label: 'Leer', icon: OpenBookIcon },
  { key: 'planes', label: 'Planes', icon: PlansIcon },
  { key: 'taller', label: 'Taller', icon: LecternIcon },
  { key: 'comunidad', label: 'Comunidad', icon: PeopleIcon },
];

// Quien solo lee o estudia (src/lib/tipoPersona.ts) no ve el Taller abajo: sigue en «Todo en Zarza».
const TABS_SIN_TALLER: Tab[] = TABS.filter((t) => t.key !== 'taller');

// En el Modo Jóvenes el Taller (preparar mensajes) deja su lugar a las misiones.
const TABS_JOVENES: Tab[] = TABS.map((t) => (t.key === 'taller' ? { key: 'misiones', label: 'Misiones', icon: (p) => <StarIcon {...p} /> } : t));

// En el Espacio Niños, solo lo suyo: las historias, el versículo de la semana y la Biblia. Sin planes ni comunidad.
const TABS_NINOS: Tab[] = [
  { key: 'hoy', label: 'Hoy', icon: HomeIcon },
  { key: 'historias', label: 'Historias', icon: (p) => <StarIcon {...p} /> },
  { key: 'memoria', label: 'Versículo', icon: HeartIcon },
  { key: 'leer', label: 'Biblia', icon: OpenBookIcon },
];

function current(path: string): Tab['key'] {
  if (path === '/' || path === '/todo' || path === '/exportar' || path === '/modo' || path === '/para-ti' || path === '/sellos' || path === '/notas' || path === '/diario' || path === '/propositos' || path === '/mi-ano' || path === '/repaso' || path === '/descargas' || path.startsWith('/semana') || path.startsWith('/pareja')) return 'hoy';
  if (/^\/(planes|grupos|unirse|vivo)(\/|$)/.test(path)) return 'planes';
  if (/^\/(comunidades|amigo|cuenta|eventos?)(\/|$)/.test(path)) return 'comunidad';
  if (path.startsWith('/taller')) return 'taller';
  if (path.startsWith('/jovenes')) return 'misiones';
  if (path === '/ninos/memoria') return 'memoria';
  if (path.startsWith('/ninos')) return 'historias';
  return 'leer';
}

/** Barra de abajo para saltar entre Hoy, la lectura, los planes, el Taller y la comunidad. */
export default function TabBar() {
  const colors = useColors();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const { modo, persona } = useSettings().settings;
  const active = current(path);
  const [height, setHeight] = useState(0);
  const teclado = useTecladoAbierto();
  // El recorrido de «Zarza para ti» ilumina la barra (src/components/ds/Guia.tsx).
  const objetivo = useObjetivo('pestanas');

  // Las barras ocultas al leer vuelven en cuanto se cambia de pantalla.
  useEffect(() => setChromeHidden(false), [path]);

  // Al presentar un mensaje (o proyectarlo en la iglesia) la pantalla es toda para el texto.
  if (path.endsWith('/presentar') || path.endsWith('/proyectar')) return null;
  // La lectura en vivo también: abajo van los mandos de quien guía.
  if (/^\/vivo\/[^/]+$/.test(path)) return null;
  // La mañana del despertador ocupa toda la pantalla.
  if (path === '/despertar') return null;
  // El devocional y el estudio profundo a pantalla completa (Mike, 2026-12-18): abajo va la caja de preguntas.
  if (path.startsWith('/devocional/') || path.startsWith('/profundo/')) return null;
  // Deslizar lo de hoy en Comunidad: una cosa por pantalla, de borde a borde.
  if (path === '/comunidades/deslizar' || path === '/comunidades/nueva-historia' || path.startsWith('/video/')) return null;

  const go = async (key: Tab['key']) => {
    if (key === active && key !== 'leer' && (key !== 'hoy' || path === '/')) return;
    if (key === 'hoy') navigate(() => router.dismissTo('/'), 'back');
    if (key === 'planes') navigate(() => router.push('/planes'), 'fade');
    if (key === 'comunidad') navigate(() => router.push('/comunidades' as never), 'fade');
    if (key === 'taller') navigate(() => router.push('/taller'), 'fade');
    if (key === 'misiones') navigate(() => router.push('/jovenes' as never), 'fade');
    if (key === 'historias') navigate(() => router.push('/ninos' as never), 'fade');
    if (key === 'memoria') navigate(() => router.push('/ninos/memoria' as never), 'fade');
    if (key === 'leer') {
      // Ya en el lector, no se mueve. Desde cualquier otra pantalla (también el pódcast, el buscador o un estudio, que
      // cuentan como «Leer»), abre el último capítulo: el que se leyó o se escuchó (src/lib/escuchado.ts).
      if (enLector(path)) return;
      const last = await getLastRead();
      navigate(() => router.push(chapterHref(last?.book ?? 'jhn', last?.chapter ?? 1)), 'forward');
    }
  };

  return (
    // Al bajar leyendo la barra se encoge hasta desaparecer (src/lib/chrome.ts) y el texto gana ese espacio.
    <Animated.View
      style={[
        styles.clip,
        height > 0 && { height: chrome.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) },
        fixedInTransition('pestanas'),
        // Mientras se escribe, el sitio es para la caja de texto y no para las pestañas.
        teclado && styles.oculta,
      ]}
    >
      <Animated.View
        ref={objetivo}
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          if (h > 0 && Math.abs(h - height) > 0.5) setHeight(h);
        }}
        style={[
          styles.bar,
          { backgroundColor: colors.surface, borderColor: colors.border, paddingBottom: Math.max(insets.bottom, 6) },
          { transform: [{ translateY: chrome.interpolate({ inputRange: [0, 1], outputRange: [0, 24] }) }] },
        ]}
        accessibilityRole="tablist"
      >
        {(modo === 'jovenes' ? TABS_JOVENES : modo === 'ninos' ? TABS_NINOS : tallerEnPestanas(persona) ? TABS : TABS_SIN_TALLER).map((t) => (
          <TabButton key={t.key} tab={t} on={t.key === active} colors={colors} onPress={() => go(t.key)} />
        ))}
      </Animated.View>
    </Animated.View>
  );
}

/** Una pestaña: el ícono se asienta sobre una píldora suave cuando está activa. */
function TabButton({ tab, on, colors, onPress }: { tab: Tab; on: boolean; colors: Colors; onPress: () => void }) {
  const t = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(t, { toValue: on ? 1 : 0, speed: 18, bounciness: 6, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [on, t]);
  const Icon = tab.icon;
  const color = on ? colors.accent : colors.muted;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.tab, pressed && { opacity: 0.6 }]}
      accessibilityRole="tab"
      aria-selected={on}
      accessibilityLabel={tr(tab.label)}
    >
      <View style={styles.iconSlot}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            styles.indicator,
            { backgroundColor: colors.accentSoft, opacity: t, transform: [{ scaleX: t.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }] },
          ]}
        />
        <View style={styles.icon}>
          <Icon color={color} size={22} />
        </View>
      </View>
      <Text style={[styles.label, { color, fontWeight: on ? '700' : '500' }]}>{tr(tab.label)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 6 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 2 },
  oculta: { display: 'none' },
  iconSlot: { width: 56, height: 30, alignItems: 'center', justifyContent: 'center' },
  indicator: { borderRadius: 15 },
  // Por encima de la píldora: en la web lo posicionado se pinta sobre lo que no lo está.
  icon: { position: 'relative', zIndex: 1 },
  label: { fontSize: 11, marginTop: 2, lineHeight: 14 },
});
