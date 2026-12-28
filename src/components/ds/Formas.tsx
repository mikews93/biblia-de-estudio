// Superficies, campos y selección del design system de Zarza (src/lib/diseno.ts). La guía está en /diseno.
// Todo lo tocable se hunde al tocarlo (useHundir) y lo elegido se enciende con el ámbar solo si es un acento activo.
import { ReactNode, useEffect, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';

import { useHundir } from './Boton';
import { CheckIcon, ChevronRightIcon, FlameIcon, type IconProps } from '@/components/icons';
import { useCrecer } from '@/lib/crecer';
import { alto, espacio, movimiento, nativo, radio, sombra, tipo, useMenosMovimiento } from '@/lib/diseno';
import { type Colors, isDark, useColors } from '@/lib/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/* ───────────── Superficies ───────────── */

/**
 * La tarjeta: superficie con borde fino y esquinas de 16. Con onPress se hunde al tocarla. «elevada» le pone la sombra
 * suave de las tarjetas que flotan sobre Hoy.
 */
export function Tarjeta({
  children,
  onPress,
  elevada,
  suave,
  style,
  accessibilityLabel,
  testID,
}: {
  children: ReactNode;
  onPress?: () => void;
  elevada?: boolean;
  /** Fondo suave (accentSoft) sin borde: para agrupar dentro de otra tarjeta. */
  suave?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const colors = useColors();
  const { escala, onPressIn, onPressOut } = useHundir(0.985);
  const pintura = suave
    ? { backgroundColor: colors.accentSoft, borderColor: 'transparent' }
    : { backgroundColor: colors.surface, borderColor: colors.border };
  const base = [styles.tarjeta, pintura, elevada && sombra.tarjeta, style];
  if (!onPress) return <View style={base} testID={testID}>{children}</View>;
  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[...base, { transform: [{ scale: escala }] }]}
    >
      {children}
    </AnimatedPressable>
  );
}

/** Título pequeño en mayúsculas sobre un bloque («TUS GRUPOS»). */
export function TituloSeccion({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  return (
    <View style={[styles.tituloSeccion, style]}>
      <Text style={[tipo.sobretitulo, { color: colors.muted }]} accessibilityRole="header">
        {children}
      </Text>
    </View>
  );
}

/** Una línea fina entre partes. */
export function Separador({ style }: { style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, alignSelf: 'stretch' }, style]} />;
}

/**
 * Pastilla pequeña: «Nuevo», «Oficial», «3 días». «calida» solo para lo vivo o lo nuevo. «grande» es para los datos de
 * una portada («21 días», «Unos 5 min al día»), que se leen como texto y no como sello.
 */
export function Etiqueta({
  children,
  tono = 'neutra',
  grande,
}: {
  children: string;
  tono?: 'neutra' | 'calida' | 'contorno';
  grande?: boolean;
}) {
  const colors = useColors();
  const pint =
    tono === 'calida'
      ? { backgroundColor: colors.warmSoft, color: colors.warm, borderColor: colors.warmSoft }
      : tono === 'contorno'
        ? { backgroundColor: 'transparent', color: colors.muted, borderColor: colors.border }
        : { backgroundColor: colors.accentSoft, color: colors.text, borderColor: colors.accentSoft };
  return (
    <View style={[styles.etiqueta, grande && styles.etiquetaGrande, { backgroundColor: pint.backgroundColor, borderColor: pint.borderColor }]}>
      <Text style={[styles.etiquetaTexto, grande && styles.etiquetaTextoGrande, { color: grande && tono === 'contorno' ? colors.text : pint.color }]}>
        {children}
      </Text>
    </View>
  );
}

const TONOS_AVISO = {
  claro: { exito: ['#E6F0E4', '#2F5E2A'], atencion: ['#F5E9D8', '#7A4712'], error: ['#F6E1DD', '#8E2F24'] },
  oscuro: { exito: ['#1E2B1C', '#A8D19F'], atencion: ['#36291B', '#E8B57A'], error: ['#3A1E1A', '#EFA196'] },
} as const;

/**
 * Un aviso dentro de la pantalla (no una ventana): entra suave y no grita. «info» es neutro; «exito», «atencion» y
 * «error» llevan su color apagado, nunca un rojo de alarma (Zarza es tecnología calmada).
 */
export function Aviso({
  tono = 'info',
  titulo,
  children,
  icono: Icono,
  accion,
  style,
}: {
  tono?: 'info' | 'exito' | 'atencion' | 'error';
  titulo?: string;
  children?: ReactNode;
  icono?: (p: IconProps) => ReactNode;
  accion?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  const [fondo, tinta] =
    tono === 'info' ? [colors.accentSoft, colors.text] : TONOS_AVISO[isDark(colors) ? 'oscuro' : 'claro'][tono];
  const Ic = Icono ?? (tono === 'exito' ? CheckIcon : tono === 'info' ? null : FlameIcon);
  return (
    <Aparecer style={[styles.aviso, { backgroundColor: fondo }, style]}>
      <View style={{ flexDirection: 'row', gap: espacio.s, alignItems: 'flex-start' }} accessibilityRole={tono === 'error' ? 'alert' : undefined}>
        {Ic && (
          <View style={{ paddingTop: 1 }}>
            <Ic color={tinta} size={19} strokeWidth={2} />
          </View>
        )}
        <View style={{ flex: 1, gap: 3 }}>
          {titulo && <Text style={[tipo.cuerpo, { color: tinta, fontWeight: '700' }]}>{titulo}</Text>}
          {typeof children === 'string' ? <Text style={[tipo.cuerpo, { color: tinta }]}>{children}</Text> : children}
        </View>
      </View>
      {accion && <View style={{ marginTop: espacio.s, alignSelf: 'flex-start' }}>{accion}</View>}
    </Aparecer>
  );
}

/** Pantalla o bloque sin nada todavía: un ícono en círculo, una frase amable y, si hay, la acción para empezar. */
export function Vacio({
  icono: Icono,
  titulo,
  texto,
  accion,
}: {
  icono: (p: IconProps) => ReactNode;
  titulo: string;
  texto?: string;
  accion?: ReactNode;
}) {
  const colors = useColors();
  return (
    <Aparecer style={styles.vacio}>
      <View style={[styles.vacioIcono, { backgroundColor: colors.accentSoft }]}>
        <Icono color={colors.text} size={26} />
      </View>
      <Text style={[tipo.encabezado, { color: colors.text, textAlign: 'center' }]}>{titulo}</Text>
      {texto && <Text style={[tipo.cuerpo, { color: colors.muted, textAlign: 'center', maxWidth: 360 }]}>{texto}</Text>}
      {accion && <View style={{ marginTop: espacio.xs }}>{accion}</View>}
    </Aparecer>
  );
}

/* ───────────── Campos ───────────── */

/**
 * El campo de texto: etiqueta en mayúsculas encima, borde que se oscurece y un halo suave al escribir. Los de varias
 * líneas crecen con lo que se escribe.
 */
export function Campo({
  label,
  trailing,
  ayuda,
  error,
  ...props
}: TextInputProps & {
  label?: string;
  /** Algo a la derecha dentro del campo, como «Mostrar». */
  trailing?: ReactNode;
  /** Una línea de ayuda debajo. */
  ayuda?: string;
  /** El error de este campo: pinta el borde y reemplaza la ayuda. */
  error?: string | null;
}) {
  const colors = useColors();
  const [focused, setFocused] = useState(false);
  const crecer = useCrecer(typeof props.value === 'string' ? props.value : undefined, !!props.multiline);
  const rojo = colors.danger;
  return (
    <View style={{ alignSelf: 'stretch' }}>
      {label && <Text style={[styles.campoLabel, { color: focused ? colors.accent : colors.muted }]}>{label}</Text>}
      <View>
        <TextInput
          placeholderTextColor={colors.muted}
          {...props}
          ref={props.multiline ? (crecer.ref as never) : undefined}
          onLayout={(e) => {
            crecer.onLayout?.();
            props.onLayout?.(e);
          }}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          aria-invalid={!!error}
          style={[
            styles.input,
            { color: colors.text, borderColor: error ? rojo : focused ? colors.accent : colors.border, backgroundColor: colors.surface },
            Platform.OS === 'web' && ({ outlineStyle: 'none' } as object),
            focused && { boxShadow: `0 0 0 3px ${colors.accentSoft}` },
            props.multiline && { minHeight: 80, textAlignVertical: 'top' },
            trailing ? { paddingRight: 84 } : null,
            props.style,
          ]}
        />
        {trailing && <View style={styles.trailing}>{trailing}</View>}
      </View>
      {(error || ayuda) && <Text style={[tipo.nota, { color: error ? rojo : colors.muted, marginTop: 6 }]}>{error || ayuda}</Text>}
    </View>
  );
}

/** El texto de un error de una acción (debajo de un botón). */
export function TextoError({ children }: { children: ReactNode }) {
  const colors = useColors();
  if (!children) return null;
  return <Text style={{ color: colors.danger, marginTop: 8 }}>{children}</Text>;
}

/* ───────────── Selección ───────────── */

/** Una opción para elegir. Elegida: borde grafito y fondo suave, con un pequeño latido. */
export function Chip({
  label,
  elegido,
  onPress,
  icono: Icono,
  rol = 'radio',
  testID,
}: {
  label: string;
  elegido?: boolean;
  onPress: () => void;
  icono?: (p: IconProps) => ReactNode;
  /** «radio» si se elige una sola; «checkbox» si varias. */
  rol?: 'radio' | 'checkbox';
  testID?: string;
}) {
  const colors = useColors();
  const { escala, onPressIn, onPressOut } = useHundir(0.94);
  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole={rol}
      aria-checked={!!elegido}
      accessibilityState={{ checked: !!elegido }}
      testID={testID}
      style={[
        styles.chip,
        { borderColor: elegido ? colors.accent : colors.border, backgroundColor: elegido ? colors.accentSoft : 'transparent' },
        { transform: [{ scale: escala }] },
      ]}
    >
      {Icono && <Icono color={elegido ? colors.accent : colors.muted} size={15} strokeWidth={2} />}
      <Text style={{ color: elegido ? colors.accent : colors.text, fontWeight: elegido ? '700' : '500', fontSize: 14 }}>{label}</Text>
    </AnimatedPressable>
  );
}

/** Varias opciones de las que se elige una. */
export function Chips<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.chips} accessibilityRole="radiogroup">
      {options.map((o) => (
        <Chip key={String(o.value)} label={o.label} elegido={o.value === value} onPress={() => onChange(o.value)} />
      ))}
    </View>
  );
}

/**
 * Segmentos: dos a cuatro vistas de lo mismo («Devocional · Profundo»). La marca elegida se desliza de una a otra.
 */
export function Segmentos<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const colors = useColors();
  const quieto = useMenosMovimiento();
  const [ancho, setAncho] = useState(0);
  const i = Math.max(0, options.findIndex((o) => o.value === value));
  const [x] = useState(() => new Animated.Value(i));
  useEffect(() => {
    if (quieto) x.setValue(i);
    else Animated.spring(x, { toValue: i, ...movimiento.resorte, useNativeDriver: nativo }).start();
  }, [i, quieto, x]);
  const cada = ancho / options.length;
  return (
    <View
      style={[styles.segmentos, { backgroundColor: colors.accentSoft }]}
      onLayout={(e) => setAncho(e.nativeEvent.layout.width - 8)}
      accessibilityRole="tablist"
    >
      {ancho > 0 && (
        <Animated.View
          style={[
            styles.segmentoMarca,
            { width: cada, backgroundColor: colors.surface, transform: [{ translateX: Animated.multiply(x, cada) }] },
            sombra.flota,
          ]}
        />
      )}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            aria-selected={on}
            accessibilityState={{ selected: on }}
            style={styles.segmento}
          >
            <Text style={{ color: on ? colors.text : colors.muted, fontWeight: on ? '700' : '600', fontSize: 14 }} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Una elección grande, de las que se elige una (la bienvenida, «Zarza para ti»): ícono en su cuadro, título, una
 * línea que explica y el chulo a la derecha. Elegida: borde grafito y el chulo lleno; el ícono se enciende en ámbar,
 * porque es lo activo. Se hunde al tocarla.
 */
export function Eleccion({
  titulo,
  detalle,
  sigla,
  icono: Icono,
  elegido,
  compacta,
  onPress,
  testID,
}: {
  titulo: string;
  detalle?: string;
  /** Más baja y sin borde, para listas dentro de un menú (la foto de perfil en Hoy). */
  compacta?: boolean;
  /** En vez de ícono, unas letras (la sigla de una versión). */
  sigla?: string;
  icono?: (p: IconProps) => ReactNode;
  elegido?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const colors = useColors();
  const { escala, onPressIn, onPressOut } = useHundir(0.985);
  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="radio"
      aria-checked={!!elegido}
      accessibilityState={{ checked: !!elegido }}
      accessibilityLabel={detalle ? `${titulo}. ${detalle}` : titulo}
      testID={testID}
      style={[
        styles.eleccion,
        compacta
          ? [styles.eleccionCompacta, { backgroundColor: elegido ? colors.accentSoft : 'transparent' }]
          : { backgroundColor: colors.surface, borderColor: elegido ? colors.accent : colors.border, borderWidth: elegido ? 1.5 : StyleSheet.hairlineWidth },
        { transform: [{ scale: escala }] },
      ]}
    >
      {Icono ? (
        <View style={[styles.eleccionIcono, compacta && styles.eleccionIconoCompacto, { backgroundColor: elegido ? colors.warmSoft : colors.accentSoft }]}>
          <Icono color={elegido ? colors.warm : colors.accent} size={compacta ? 17 : 20} />
        </View>
      ) : sigla ? (
        <View style={[styles.eleccionSigla, { backgroundColor: elegido ? colors.accent : colors.accentSoft }]}>
          <Text style={{ color: elegido ? colors.background : colors.accent, fontSize: 12, fontWeight: '800', letterSpacing: 0.5 }}>{sigla}</Text>
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontSize: compacta ? 15 : 16, fontWeight: '700' }}>{titulo}</Text>
        {!!detalle && <Text style={[tipo.nota, { color: colors.muted, marginTop: 2 }]}>{detalle}</Text>}
      </View>
      <View style={[styles.eleccionCheck, { borderColor: elegido ? colors.accent : colors.border, backgroundColor: elegido ? colors.accent : 'transparent' }]}>
        {elegido && <CheckIcon color={colors.background} size={14} />}
      </View>
    </AnimatedPressable>
  );
}

/**
 * El interruptor de Zarza: encendido es un acento activo, así que se enciende en ámbar. La bolita se desliza con el
 * resorte de la casa. Se lee como «switch» con su nombre (accessibilityLabel).
 */
export function Interruptor({
  value,
  onValueChange,
  disabled,
  accessibilityLabel,
  testID,
}: {
  value: boolean;
  onValueChange: (v: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const colors = useColors();
  const quieto = useMenosMovimiento();
  const [v] = useState(() => new Animated.Value(value ? 1 : 0));
  useEffect(() => {
    if (quieto) v.setValue(value ? 1 : 0);
    else Animated.spring(v, { toValue: value ? 1 : 0, ...movimiento.resorte, useNativeDriver: false }).start();
  }, [value, quieto, v]);
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="switch"
      aria-checked={value}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={{ opacity: disabled ? 0.45 : 1 }}
    >
      <Animated.View
        style={[
          styles.pista,
          { backgroundColor: v.interpolate({ inputRange: [0, 1], outputRange: [colors.border, colors.warm] }) },
        ]}
      >
        <Animated.View
          style={[
            styles.bolita,
            { transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }] },
          ]}
        />
      </Animated.View>
    </Pressable>
  );
}

/** Una fila con texto a la izquierda y un interruptor a la derecha (ajustes). */
export function FilaInterruptor({
  titulo,
  detalle,
  value,
  onValueChange,
  disabled,
}: {
  titulo: string;
  detalle?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const colors = useColors();
  return (
    <View style={styles.filaInterruptor}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[tipo.cuerpo, { color: colors.text, fontWeight: '600' }]}>{titulo}</Text>
        {detalle && <Text style={[tipo.nota, { color: colors.muted }]}>{detalle}</Text>}
      </View>
      <Interruptor value={value} onValueChange={onValueChange} disabled={disabled} accessibilityLabel={titulo} />
    </View>
  );
}

/**
 * Una fila que lleva a otra pantalla: ícono opcional, título, detalle y la flecha. Va en una lista dentro de una
 * Tarjeta (sin relleno) o suelta; «separada» le pone la línea fina arriba. Se hunde al tocarla y se aclara al pasar
 * el ratón.
 */
export function FilaEnlace({
  titulo,
  detalle,
  icono: Icono,
  onPress,
  separada,
  accessibilityLabel,
}: {
  titulo: string;
  detalle?: string;
  icono?: (p: IconProps) => ReactNode;
  onPress: () => void;
  separada?: boolean;
  accessibilityLabel?: string;
}) {
  const colors = useColors();
  const { escala, onPressIn, onPressOut } = useHundir(0.985);
  return (
    <Pressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel ?? (detalle ? `${titulo}. ${detalle}` : titulo)}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        separada && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
        (pressed || hovered) && { backgroundColor: colors.accentSoft },
      ]}
    >
      <Animated.View style={[styles.filaEnlace, { transform: [{ scale: escala }] }]}>
        {Icono && <Icono color={colors.warm} size={18} />}
        <View style={{ flex: 1, gap: 1 }}>
          <Text style={[tipo.cuerpo, { color: colors.text, fontWeight: '600', fontSize: 15, lineHeight: 21 }]}>{titulo}</Text>
          {detalle && <Text style={[tipo.nota, { color: colors.muted }]}>{detalle}</Text>}
        </View>
        <ChevronRightIcon color={colors.muted} size={15} strokeWidth={2} />
      </Animated.View>
    </Pressable>
  );
}

/* ───────────── Movimiento ───────────── */

/** Entra suave: aparece y sube unos píxeles con la curva de la casa. Quieto con «reducir movimiento». */
export function Aparecer({ children, retraso = 0, style }: { children: ReactNode; retraso?: number; style?: StyleProp<ViewStyle> }) {
  const quieto = useMenosMovimiento();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (quieto) v.setValue(1);
    else Animated.timing(v, { toValue: 1, duration: movimiento.normal, delay: retraso, easing: movimiento.curva, useNativeDriver: nativo }).start();
  }, [quieto, retraso, v]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** Lo que ocupa el lugar de algo que carga: un bloque que respira despacio, como una brasa. */
export function Esqueleto({ alto: h = 16, ancho = '100%', redondo, style }: { alto?: number; ancho?: number | `${number}%`; redondo?: boolean; style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  const quieto = useMenosMovimiento();
  const [v] = useState(() => new Animated.Value(0.55));
  useEffect(() => {
    if (quieto) return;
    const bucle = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 900, easing: movimiento.curva, useNativeDriver: nativo }),
        Animated.timing(v, { toValue: 0.55, duration: 900, easing: movimiento.curva, useNativeDriver: nativo }),
      ]),
    );
    bucle.start();
    return () => bucle.stop();
  }, [quieto, v]);
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ height: h, width: ancho, borderRadius: redondo ? h / 2 : radio.chico, backgroundColor: colors.accentSoft, opacity: v }, style]}
    />
  );
}

export type { Colors };

const styles = StyleSheet.create({
  tarjeta: { borderRadius: radio.tarjeta, borderWidth: StyleSheet.hairlineWidth, padding: espacio.m },
  tituloSeccion: { marginTop: espacio.xxl - 4, marginBottom: espacio.s - 2 },
  etiqueta: { borderRadius: radio.redondo, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' },
  etiquetaTexto: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4 },
  etiquetaGrande: { paddingHorizontal: espacio.s, paddingVertical: 6 },
  etiquetaTextoGrande: { fontSize: 13, fontWeight: '600', letterSpacing: 0 },
  aviso: { borderRadius: radio.tarjeta, padding: espacio.m },
  vacio: { alignItems: 'center', gap: espacio.xs, paddingVertical: espacio.xxl, paddingHorizontal: espacio.l },
  vacioIcono: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', marginBottom: espacio.xs },
  campoLabel: { fontSize: 12, fontWeight: '700', letterSpacing: 0.5, marginBottom: 6, textTransform: 'uppercase' },
  input: { borderWidth: 1, borderRadius: radio.campo, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
  trailing: { position: 'absolute', right: 6, top: 0, bottom: 0, justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.xs },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, minHeight: alto.botonChico },
  segmentos: { flexDirection: 'row', borderRadius: radio.redondo, padding: 4, alignSelf: 'stretch' },
  segmentoMarca: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: radio.redondo },
  segmento: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: alto.botonChico },
  pista: { width: 48, height: 28, borderRadius: 14, padding: 3, justifyContent: 'center' },
  bolita: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF', boxShadow: '0 1px 3px rgba(0,0,0,0.25)' },
  filaEnlace: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, paddingVertical: espacio.s, paddingHorizontal: espacio.m },
  eleccion: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: radio.campo + 2, paddingHorizontal: espacio.m, paddingVertical: 14 },
  eleccionCompacta: { gap: espacio.s, paddingHorizontal: espacio.s, paddingVertical: espacio.xs, borderRadius: radio.campo },
  eleccionIconoCompacto: { width: 34, height: 34, borderRadius: 11 },
  eleccionIcono: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  eleccionSigla: { minWidth: 52, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  eleccionCheck: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  filaInterruptor: { flexDirection: 'row', alignItems: 'center', gap: espacio.m, paddingVertical: espacio.s, minHeight: alto.icono },
});
