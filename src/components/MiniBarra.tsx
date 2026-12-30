import { StyleSheet, Text, View } from 'react-native';

import { espacio, tipo } from '@/components/ds';
import { HomeIcon, LecternIcon, OpenBookIcon, PeopleIcon, PlansIcon, type IconProps } from '@/components/icons';
import { t } from '@/lib/i18n';
import { useColors } from '@/lib/theme';
import { tallerEnPestanas, type TipoPersona } from '@/lib/tipoPersona';

/**
 * La barra de abajo en pequeño, como quedará para cada forma de usar Zarza (src/lib/tipoPersona.ts): en «Zarza para
 * ti» y en la bienvenida. La pestaña que es «lo tuyo» (Planes para quien lee, Leer para quien estudia, el Taller para
 * quien predica, Planes para quien guía) va en ámbar.
 */
export default function MiniBarra({ tipo: persona, color }: { tipo: TipoPersona; color?: string }) {
  const colors = useColors();
  const tuya = { leer: 'Planes', estudiar: 'Leer', predicar: 'Taller', guiar: 'Planes', todo: '' }[persona];
  const pestanas: { label: string; icon: (p: IconProps) => React.ReactNode }[] = [
    { label: 'Hoy', icon: HomeIcon },
    { label: 'Leer', icon: OpenBookIcon },
    { label: 'Planes', icon: PlansIcon },
    ...(tallerEnPestanas(persona) ? [{ label: 'Taller', icon: LecternIcon }] : []),
    { label: 'Comunidad', icon: PeopleIcon },
  ];
  return (
    <View style={styles.barra} accessibilityLabel={t('La barra de abajo: {pestanas}', { pestanas: pestanas.map((p) => t(p.label)).join(', ') })} testID="mini-barra">
      {pestanas.map((p) => {
        const c = p.label === tuya ? colors.warm : (color ?? colors.muted);
        return (
          <View key={p.label} style={styles.pestana}>
            <p.icon color={c} size={20} />
            <Text style={[tipo.nota, { color: c, fontSize: 11.5 }]} numberOfLines={1}>
              {t(p.label)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  barra: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: espacio.xs },
  pestana: { alignItems: 'center', gap: 3, flex: 1 },
});
