import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import Appear from '@/components/Appear';
import { Boton, BotonIcono, Tarjeta } from '@/components/ds';
import { CloseIcon, ListenIcon } from '@/components/icons';
import { espacio, tipo } from '@/lib/diseno';
import { t } from '@/lib/i18n';
import { NAVIDAD, navidadEnHoy } from '@/lib/navidad';
import { chapterHref } from '@/lib/routes';
import { ColoresForzados, historia as noche } from '@/lib/theme';
import { tocar } from '@/lib/toques';
import { navigate } from '@/lib/transition';

/** Se guarda el año que se cerró: la ✕ la quita hasta la Navidad siguiente. */
const CERRADA = 'navidad-cerrada';

/**
 * La tarjeta de Navidad de Hoy (Mike, 2026-12-23: «¿en la app podemos poner un banner?»): el 24 y el 25 de diciembre,
 * debajo del buscador. Lucas 2:11 y una invitación a leer Lucas 2 o escucharlo como pódcast. La ✕ la cierra.
 *
 * Es la misma portada oscura del correo y del post de redes, en claro y en oscuro: la noche cálida de las pantallas
 * «como historias» (historia, src/lib/theme.ts) con una luz ámbar que baja desde arriba.
 */
export function NavidadHoy() {
  const año = navidadEnHoy();
  const [cerrada, setCerrada] = useState<boolean | null>(null);

  useEffect(() => {
    if (!año) return;
    AsyncStorage.getItem(CERRADA)
      .then((v) => setCerrada(v === String(año)))
      .catch(() => setCerrada(false));
  }, [año]);

  if (!año || cerrada !== false) return null;

  const capitulo = chapterHref(NAVIDAD.libro, NAVIDAD.capitulo);
  const cerrar = () => {
    tocar('hoy', 'navidad-cerrar');
    setCerrada(true);
    AsyncStorage.setItem(CERRADA, String(año)).catch(() => {});
  };

  return (
    <Appear delay={30}>
      <ColoresForzados colors={noche}>
        <Tarjeta elevada style={[styles.tarjeta, { backgroundColor: noche.background, borderColor: noche.border }]} testID="navidad-hoy">
          {/* La luz va en una capa que llena la tarjeta y el dibujo se estira a ella (viewBox + «none», como CieloHoy): con
              width/height en % el Svg nativo se quedaba con la medida de la primera pasada y la luz salía como un
              rectángulo corto que no llegaba al borde (Mike, 2026-12-26). */}
          <View style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden>
            <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
              <Defs>
                <RadialGradient id="navidad-luz" cx="50%" cy="0%" rx="80%" ry="70%" fx="50%" fy="0%">
                  <Stop offset="0" stopColor={noche.warm} stopOpacity={0.34} />
                  <Stop offset="0.5" stopColor={noche.warm} stopOpacity={0.08} />
                  <Stop offset="1" stopColor={noche.warm} stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Rect x="0" y="0" width="100" height="100" fill="url(#navidad-luz)" />
            </Svg>
          </View>
          <View style={styles.arriba}>
            <Text style={[tipo.sobretitulo, { color: noche.warm }]}>✦  {t('Navidad')}</Text>
            <BotonIcono icono={CloseIcon} variante="nada" onPress={cerrar} accessibilityLabel={t('Cerrar el saludo de Navidad')} style={styles.cerrar} />
          </View>
          <Text style={[tipo.display, { color: noche.text }]}>{t('Feliz Navidad')}</Text>
          <Text style={[tipo.versiculo, styles.versiculo]}>«{t(NAVIDAD.versiculo)}»</Text>
          <Text style={[tipo.sobretitulo, { color: noche.warm }]}>
            {NAVIDAD.cita} · {NAVIDAD.version}
          </Text>
          <View style={styles.botones}>
            <Boton
              tono="calido"
              rol="link"
              label={t('Leer Lucas 2')}
              onPress={() => {
                tocar('hoy', 'navidad-leer');
                navigate(() => router.push(capitulo), 'forward');
              }}
              testID="navidad-leer"
            />
            <Boton
              variante="quieto"
              tono="calido"
              rol="link"
              icono={ListenIcon}
              label={t('Escucharlo')}
              onPress={() => {
                tocar('hoy', 'navidad-escuchar');
                navigate(() => router.push(`/podcast${capitulo}` as never), 'forward');
              }}
            />
          </View>
        </Tarjeta>
      </ColoresForzados>
    </Appear>
  );
}

const styles = StyleSheet.create({
  tarjeta: { overflow: 'hidden', padding: espacio.l, gap: espacio.s },
  arriba: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cerrar: { marginRight: -espacio.s },
  versiculo: { color: noche.muted, fontStyle: 'italic', marginTop: espacio.xs },
  botones: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espacio.s, marginTop: espacio.m },
});
