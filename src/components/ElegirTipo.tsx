import { StyleSheet, View } from 'react-native';

import { portadaUrl } from '@/components/PortadaPlan';
import { Aparecer, Eleccion, EleccionPortada, espacio } from '@/components/ds';
import { GridIcon, LecternIcon, PeopleIcon, PlansIcon, SparkIcon, type IconProps } from '@/components/icons';
import { t } from '@/lib/i18n';
import { TIPOS_PERSONA, type TipoPersona } from '@/lib/tipoPersona';

/** El ícono de cada forma de usar Zarza (src/lib/tipoPersona.ts). */
export const ICONO_TIPO: Record<TipoPersona, (p: IconProps) => React.ReactNode> = {
  leer: PlansIcon,
  estudiar: SparkIcon,
  predicar: LecternIcon,
  guiar: PeopleIcon,
  todo: GridIcon,
};

/**
 * La acuarela de cada forma de usar Zarza, de las portadas de los planes (public/planes/): la lámpara y el rollo junto
 * a la ventana para leer, la mesa con rollos para estudiar, el púlpito para predicar, el pan y la copa para el grupo y
 * el camino por la tierra de la Biblia para «de todo un poco».
 */
export const PORTADA_TIPO: Record<TipoPersona, string> = {
  leer: 'juan',
  estudiar: 'biblia-anio',
  predicar: 'predicadores',
  guiar: 'galeria-8',
  todo: 'biblia',
};

type Props = {
  valor: TipoPersona | null;
  onChange: (p: TipoPersona) => void;
  /**
   * «portadas»: tarjetas grandes con su acuarela, dos por fila (la bienvenida). «compacta»: filas bajas para el menú de
   * la foto en Hoy. Por defecto, las elecciones de siempre («Zarza para ti»).
   */
  forma?: 'portadas' | 'compacta';
};

/** Las cinco formas de usar Zarza, para elegir una: en la bienvenida, en el menú de la foto y en «Zarza para ti». */
export default function ElegirTipo({ valor, onChange, forma }: Props) {
  if (forma === 'portadas') {
    return (
      <View style={styles.rejilla} accessibilityRole="radiogroup">
        {TIPOS_PERSONA.map((p, i) => (
          <Aparecer key={p.value} retraso={60 + i * 50} style={p.value === 'todo' ? styles.ancha : styles.mitad}>
            <EleccionPortada
              titulo={t(p.titulo)}
              detalle={t(p.detalle)}
              imagen={portadaUrl(PORTADA_TIPO[p.value])}
              elegido={valor === p.value}
              apagado={!!valor && valor !== p.value}
              ancha={p.value === 'todo'}
              alto={p.value === 'todo' ? 112 : 178}
              onPress={() => onChange(p.value)}
              testID={`tipo-${p.value}`}
            />
          </Aparecer>
        ))}
      </View>
    );
  }
  return (
    <View style={{ gap: forma === 'compacta' ? 2 : 10 }} accessibilityRole="radiogroup">
      {TIPOS_PERSONA.map((p) => (
        <Eleccion
          key={p.value}
          titulo={t(p.titulo)}
          detalle={forma === 'compacta' ? undefined : t(p.detalle)}
          icono={ICONO_TIPO[p.value]}
          elegido={valor === p.value}
          compacta={forma === 'compacta'}
          onPress={() => onChange(p.value)}
          testID={`tipo-${p.value}`}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s },
  mitad: { flexBasis: '46%', flexGrow: 1 },
  ancha: { flexBasis: '100%' },
});
