import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import Appear from '@/components/Appear';
import { Boton, BotonIcono, Etiqueta, Tarjeta } from '@/components/ds';
import { CloseIcon, OpenBookIcon } from '@/components/icons';
import { PremiosLinea } from '@/components/reto/PremiosDelPlan';
import { ANIO_NUEVO, anioNuevoEnHoy, momentoAnioNuevo } from '@/lib/anioNuevo';
import { espacio, tipo } from '@/lib/diseno';
import { t } from '@/lib/i18n';
import { usePlans } from '@/lib/planes';
import { usePropositos } from '@/lib/propositos';
import { seasonTint } from '@/lib/retos';
import { ColoresForzados, historia as noche } from '@/lib/theme';
import { tocar } from '@/lib/toques';
import { navigate } from '@/lib/transition';

/** Se guarda el año que se cerró: la ✕ la quita hasta el año nuevo siguiente. */
const CERRADA = 'anio-nuevo-cerrada';

/**
 * La tarjeta de Año Nuevo de Hoy (Mike, 2026-12-24), del 26 de diciembre al 7 de enero, debajo del buscador, en el
 * mismo lugar que la de Navidad (NavidadHoy). Desea feliz año, trae Isaías 43:19 e invita a dos cosas: empezar «La
 * Biblia en un año, juntos» (arranca el 1 de enero) y escribir los propósitos del año (/propositos). La ✕ la cierra.
 *
 * Es la noche cálida de las pantallas «como historias» (historia, src/lib/theme.ts), como la de Navidad, pero la luz
 * sube desde abajo: el amanecer del primer día.
 */
export function AnioNuevoHoy() {
  const año = anioNuevoEnHoy();
  const [cerrada, setCerrada] = useState<boolean | null>(null);
  const plans = usePlans();
  const { propositos } = usePropositos();

  useEffect(() => {
    if (!año) return;
    AsyncStorage.getItem(CERRADA)
      .then((v) => setCerrada(v === String(año)))
      .catch(() => setCerrada(false));
  }, [año]);

  if (!año || cerrada !== false) return null;

  const enElPlan = plans.some((p) => p.id === `${ANIO_NUEVO.plan}-${año}` && !p.finished);
  const tienePropositos = propositos.some((p) => p.ano === año);
  const momento = momentoAnioNuevo();
  const saludo =
    momento === 'vispera' ? t('Ya casi es {ano}', { ano: año }) : momento === 'empezado' ? t('Feliz {ano}', { ano: año }) : t('Feliz año nuevo');
  const cerrar = () => {
    tocar('hoy', 'anio-nuevo-cerrar');
    setCerrada(true);
    AsyncStorage.setItem(CERRADA, String(año)).catch(() => {});
  };

  return (
    <Appear delay={30}>
      <ColoresForzados colors={noche}>
        <Tarjeta elevada style={[styles.tarjeta, { backgroundColor: noche.background, borderColor: noche.border }]} testID="anio-nuevo-hoy">
          {/* La luz va en una capa que llena la tarjeta y el dibujo se estira a ella (viewBox + «none», como CieloHoy): con
              width/height en % el Svg nativo se quedaba con la medida de la primera pasada y la luz salía como un
              rectángulo corto que no llegaba al borde (Mike, 2026-12-26). */}
          <View style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden>
            <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
              <Defs>
                <RadialGradient id="anio-nuevo-luz" cx="50%" cy="100%" rx="90%" ry="75%" fx="50%" fy="100%">
                  <Stop offset="0" stopColor={noche.warm} stopOpacity={0.36} />
                  <Stop offset="0.55" stopColor={noche.warm} stopOpacity={0.08} />
                  <Stop offset="1" stopColor={noche.warm} stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Rect x="0" y="0" width="100" height="100" fill="url(#anio-nuevo-luz)" />
            </Svg>
          </View>
          <View style={styles.arriba}>
            <Etiqueta tono="calida">{`${año - 1}  →  ${año}`}</Etiqueta>
            <BotonIcono icono={CloseIcon} variante="nada" onPress={cerrar} accessibilityLabel={t('Cerrar el saludo de Año Nuevo')} style={styles.cerrar} />
          </View>
          <Text style={[tipo.display, { color: noche.text }]}>{saludo}</Text>
          <Text style={[tipo.versiculo, styles.versiculo]}>«{t(ANIO_NUEVO.versiculo)}»</Text>
          <Text style={[tipo.sobretitulo, { color: noche.warm }]}>
            {ANIO_NUEVO.cita} · {ANIO_NUEVO.version}
          </Text>
          <Text style={[tipo.cuerpo, styles.invitacion]}>
            {enElPlan
              ? t('Ya estás en «La Biblia en un año, juntos». Sigue un día a la vez y encomienda a Dios tus propósitos para {ano}.', { ano: año })
              : t('Empieza {ano} leyendo toda la Biblia, juntos, desde el 1 de enero, y encomienda a Dios tus propósitos del año. En el camino hay regalos:', { ano: año })}
          </Text>
          {!enElPlan && <PremiosLinea tint={seasonTint('biblia-anio', noche)} colors={noche} />}
          <View style={styles.botones}>
            <Boton
              tono="calido"
              rol="link"
              icono={OpenBookIcon}
              label={enElPlan ? t('Seguir la Biblia en un año') : t('Empezar la Biblia en un año')}
              onPress={() => {
                tocar('hoy', 'anio-nuevo-plan');
                navigate(() => router.push(`/planes/${ANIO_NUEVO.plan}` as never), 'forward');
              }}
              testID="anio-nuevo-plan"
            />
            <Boton
              variante="quieto"
              tono="calido"
              rol="link"
              label={tienePropositos ? t('Mis propósitos') : t('Escribir mis propósitos')}
              onPress={() => {
                tocar('hoy', 'anio-nuevo-propositos');
                navigate(() => router.push(`/propositos?ano=${año}` as never), 'forward');
              }}
              testID="anio-nuevo-propositos"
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
  invitacion: { color: noche.text, marginTop: espacio.s },
  botones: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espacio.s, marginTop: espacio.m },
});
