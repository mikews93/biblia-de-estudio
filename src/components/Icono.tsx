// Icono de una ficha sin retrato: inicial (personas), figura (pueblos) o alfiler (lugares). Aparte de FichaChips para
// que Retrato lo use sin importarse en círculo.
import { Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { PinIcon } from '@/components/icons';
import type { Tipo } from '@/lib/fichas';
import { Colors, serif } from '@/lib/theme';

/** Inicial (personas), figura (pueblos) o alfiler (lugares). */
export function Icono({ tipo, nombre, colors, size = 36 }: { tipo: Tipo; nombre: string; colors: Colors; size?: number }) {
  if (tipo === 'm' || tipo === 'f') return <Avatar persona={{ nombre, sexo: tipo }} colors={colors} size={size} solid={size > 40} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: size > 40 ? colors.accent : colors.accentSoft }}>
      {tipo === 'l' ? (
        <PinIcon color={size > 40 ? colors.surface : colors.accent} size={size * 0.5} />
      ) : (
        <Text style={{ color: size > 40 ? colors.surface : colors.accent, fontFamily: serif, fontSize: size * 0.46, fontWeight: '700' }}>{nombre.charAt(0)}</Text>
      )}
    </View>
  );
}

