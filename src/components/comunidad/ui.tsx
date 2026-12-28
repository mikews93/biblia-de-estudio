// Piezas comunes de las pantallas de comunidades, con los colores del tema.
import { ReactNode, useState } from 'react';
import { Image, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { Boton } from '@/components/ds/Boton';
import { LuzDeLaFoto } from '@/components/comunidad/AroDeLuz';
import type { IconProps } from '@/components/iconLine';
import { initials } from '@/lib/comunidad';
import { resplandorDe } from '@/lib/resplandor';
import { nivelDe } from '@/lib/servicio';
import { Colors, sans, serif, useColors } from '@/lib/theme';
import { useTranquila } from '@/lib/tranquila';

import { t } from '@/lib/i18n';
/** Un ícono de línea delante de un texto corto (títulos pequeños, enlaces): mismo color, centrados. */
export function IconText({
  icon: Icon,
  color,
  size = 14,
  gap = 6,
  style,
  children,
}: {
  icon: (p: IconProps) => ReactNode;
  color: string;
  size?: number;
  gap?: number;
  style?: ViewStyle;
  children: ReactNode;
}) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>
      <Icon color={color} size={size} strokeWidth={2} />
      {children}
    </View>
  );
}

/**
 * El botón de siempre de comunidad: ahora es el del design system (src/components/ds/Boton.tsx), con los nombres
 * viejos de las variantes. Para código nuevo, usar `Boton` directamente.
 */
export function Button({
  label,
  icon,
  iconAfter,
  onPress,
  kind = 'primary',
  busy,
  disabled,
  style,
  testID,
}: {
  label: string;
  /** Ícono de línea (src/components/icons.tsx) junto al texto; con «iconAfter», a la derecha. */
  icon?: (p: IconProps) => ReactNode;
  iconAfter?: boolean;
  onPress: () => void;
  kind?: 'primary' | 'outline' | 'quiet' | 'soft';
  busy?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  testID?: string;
}) {
  const variante = kind === 'outline' ? 'contorno' : kind === 'quiet' ? 'quieto' : kind === 'soft' ? 'secundario' : 'primario';
  return (
    <Boton
      label={label}
      icono={icon}
      iconoDespues={iconAfter}
      onPress={onPress}
      variante={variante}
      ocupado={busy}
      disabled={disabled}
      style={style}
      testID={testID}
    />
  );
}

/** La foto de la persona o, sin foto, sus iniciales en un círculo. */
export function Avatar({
  name,
  foto,
  filled,
  size = 40,
  racha = 0,
  servicio = 0,
  camino = 0,
}: {
  name: string;
  foto?: string | null;
  filled?: boolean;
  size?: number;
  /** Racha devocional viva: desde 3 días, un aro de luz que crece con la racha (src/lib/resplandor.ts). */
  racha?: number;
  /** Veces que ha servido: desde el primer nivel, una corona de estrellas sobre la foto (src/lib/servicio.ts). */
  servicio?: number;
  /** Sellos del camino de La Biblia en un año (0 a 12): un aro de doce tramos que se cierra al terminar. */
  camino?: number;
}) {
  const colors = useColors();
  const [broken, setBroken] = useState<string | null>(null);
  const round = { width: size, height: size, borderRadius: size / 2 };
  const foto_ =
    foto && broken !== foto ? (
      <Image
        source={{ uri: foto }}
        onError={() => setBroken(foto)}
        accessibilityIgnoresInvertColors
        style={[round, { backgroundColor: colors.accentSoft }, filled && { borderWidth: 2, borderColor: colors.accent }]}
      />
    ) : (
      <View
        style={[
          styles.avatar,
          round,
          { borderColor: filled ? colors.accent : colors.border },
          filled && { backgroundColor: colors.accent },
        ]}
      >
        <Text style={{ color: filled ? colors.surface : colors.muted, fontWeight: '700', fontSize: size * 0.36 }}>
          {initials(name)}
        </Text>
      </View>
    );
  const luz = resplandorDe(racha)?.intensidad ?? 0;
  const estrellas = nivelDe(servicio)?.nivel ?? 0;
  if (!luz && !estrellas && !camino) return foto_;
  return (
    <LuzDeLaFoto size={size} racha={racha} intensidad={luz} servicio={estrellas} camino={camino}>
      {foto_}
    </LuzDeLaFoto>
  );
}

/** Las piezas que pasaron al design system (src/components/ds): se siguen importando desde aquí con su nombre viejo. */
export { Campo as Field, Tarjeta as Card, Chips, TituloSeccion as SectionTitle, TextoError as ErrorText } from '@/components/ds/Formas';

/** Ejecuta una acción con indicador de carga y guarda el mensaje de error, si lo hay. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run, setError };
}

/** Barra de la meta compartida. */
export function Meter({ value, max, colors }: { value: number; max: number; colors: Colors }) {
  // En «Lectura tranquila» no hay barras de avance
  if (useTranquila()) return null;
  return (
    <View style={[styles.bar, { backgroundColor: colors.accentSoft }]}>
      <View style={[styles.barFill, { backgroundColor: colors.accent, width: `${max ? Math.min(100, (value / max) * 100) : 0}%` }]} />
    </View>
  );
}

export const text = StyleSheet.create({
  title: { fontFamily: serif, fontSize: 26, fontWeight: '700' },
  body: { fontFamily: sans, fontSize: 15, lineHeight: 22 },
  small: { fontSize: 13 },
});

const styles = StyleSheet.create({
  avatar: { borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden', alignSelf: 'stretch' },
  barFill: { height: 8, borderRadius: 4 },
});

/**
 * La firma de la cuenta oficial de Zarza (src/lib/zarzaOficial.ts): el logo de la app (la llama de hojas sobre la
 * Biblia abierta, assets/icon.png recortado en assets/icono/avatar-zarza.png), para que nadie la confunda con la foto
 * de una persona.
 */
export function AvatarZarza({ size = 40 }: { size?: number }) {
  return (
    <Image
      source={require('../../../assets/icono/avatar-zarza.png')}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#1A1210' }}
      accessibilityLabel={t('Zarza')}
      accessibilityIgnoresInvertColors
      testID="avatar-zarza"
    />
  );
}

/** «Oficial», la pastilla junto al nombre de Zarza. */
export function SelloOficial() {
  const colors = useColors();
  return (
    <View style={{ backgroundColor: colors.warmSoft, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1, marginLeft: 6 }}>
      <Text style={{ color: colors.warm, fontSize: 10, fontWeight: '800', letterSpacing: 0.5 }}>{t('OFICIAL')}</Text>
    </View>
  );
}
