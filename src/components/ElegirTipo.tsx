import { View } from 'react-native';

import { Eleccion } from '@/components/ds';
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

/** Las cinco formas de usar Zarza, para elegir una: en la bienvenida y en «Zarza para ti» (/para-ti). */
export default function ElegirTipo({ valor, onChange }: { valor: TipoPersona | null; onChange: (p: TipoPersona) => void }) {
  return (
    <View style={{ gap: 10 }} accessibilityRole="radiogroup">
      {TIPOS_PERSONA.map((p) => (
        <Eleccion
          key={p.value}
          titulo={t(p.titulo)}
          detalle={t(p.detalle)}
          icono={ICONO_TIPO[p.value]}
          elegido={valor === p.value}
          onPress={() => onChange(p.value)}
          testID={`tipo-${p.value}`}
        />
      ))}
    </View>
  );
}
