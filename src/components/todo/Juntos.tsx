import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ChevronRightIcon } from '@/components/icons';
import { ICONOS } from '@/components/iconosFuncion';
import { t } from '@/lib/i18n';
import type { Colors } from '@/lib/theme';
import { isDark, serif } from '@/lib/theme';
import type { Funcion } from '@/lib/todo';

/**
 * El grupo «Juntos» de Todo en Zarza. Las cuatro funciones más abiertas van en tarjetas con el ícono grande en un
 * círculo ámbar (Mike, 2026-12-18: mejor íconos cuidados que las acuarelas); las que necesitan a otra persona y casi nadie encontraba
 * (pareja, solteros, hombres, iglesia anfitriona) van juntas en un cajón «Para grupos e iglesias». Lo demás, en filas.
 */
const TARJETAS: Record<string, { corto: string }> = {
  comunidad: { corto: 'Lo que leen tus amigos' },
  grupos: { corto: 'El mismo camino, juntos' },
  invitar: { corto: 'Que lleguen contigo' },
  ocasiones: { corto: 'Un versículo para una ocasión' },
};
export const CAJON = new Set(['pareja', 'circulo', 'hombres', 'iglesia']);

type Props = {
  funciones: Funcion[];
  colors: Colors;
  abrir: (f: Funcion) => void;
};

export default function Juntos({ funciones, colors, abrir }: Props) {
  const [abierto, setAbierto] = useState(false);
  const tarjetas = funciones.filter((f) => TARJETAS[f.id]);
  const cajon = funciones.filter((f) => CAJON.has(f.id));
  const resto = funciones.filter((f) => !TARJETAS[f.id] && !CAJON.has(f.id));
  const sombra = !isDark(colors) && s.sombra;

  return (
    <View style={{ gap: 12 }}>
      <View style={s.rejilla}>
        {tarjetas.map((f) => (
          <Pressable
            key={f.id}
            onPress={() => abrir(f)}
            accessibilityRole="link"
            accessibilityLabel={`${f.titulo}. ${f.detalle}`}
            style={({ pressed }) => [
              s.tarjeta,
              { backgroundColor: colors.surface, borderColor: colors.border },
              sombra,
              pressed && { opacity: 0.85 },
            ]}
            testID={`juntos-${f.id}`}
          >
            <Medalla f={f} colors={colors} />
            <View style={s.texto}>
              <Text style={[s.titulo, { color: colors.text }]} numberOfLines={1}>
                {t(f.titulo)}
              </Text>
              <Text style={[s.detalle, { color: colors.muted }]} numberOfLines={2}>
                {t(TARJETAS[f.id].corto)}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>

      {cajon.length > 0 && (
        <View style={[s.cajon, { backgroundColor: colors.surface, borderColor: colors.border }, sombra]}>
          <Pressable
            onPress={() => setAbierto((a) => !a)}
            accessibilityRole="button"
            accessibilityState={{ expanded: abierto }}
            accessibilityLabel={t('Para grupos e iglesias')}
            style={({ pressed }) => [s.cajonCabeza, pressed && { opacity: 0.85 }]}
            testID="juntos-cajon"
          >
            <View style={s.pila}>
              {cajon.slice(0, 4).map((f, i) => {
                const Icon = ICONOS[f.icono];
                return (
                  <View
                    key={f.id}
                    style={[s.pilaIcono, { backgroundColor: colors.warmSoft, borderColor: colors.surface, left: (i % 2) * 22, top: Math.floor(i / 2) * 22 }]}
                  >
                    <Icon color={colors.warm} size={16} />
                  </View>
                );
              })}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.cajonTitulo, { color: colors.text, fontFamily: serif }]}>{t('Para grupos e iglesias')}</Text>
              <Text style={[s.detalle, { color: colors.muted }]}>{cajon.map((f) => t(f.titulo)).join(', ')}</Text>
            </View>
            <View style={{ transform: [{ rotate: abierto ? '90deg' : '0deg' }] }}>
              <ChevronRightIcon color={colors.muted} size={18} />
            </View>
          </Pressable>
          {abierto && cajon.map((f) => <Fila key={f.id} f={f} colors={colors} abrir={abrir} />)}
        </View>
      )}

      {resto.length > 0 && (
        <View style={[s.lista, { backgroundColor: colors.surface, borderColor: colors.border }, sombra]}>
          {resto.map((f, i) => (
            <Fila key={f.id} f={f} colors={colors} abrir={abrir} sinLinea={i === 0} />
          ))}
        </View>
      )}
    </View>
  );
}

// El ícono de una tarjeta: grande, en un círculo ámbar suave con un anillo, para que se lea de lejos.
function Medalla({ f, colors }: { f: Funcion; colors: Colors }) {
  const Icon = ICONOS[f.icono];
  return (
    <View style={[s.medallaAnillo, { borderColor: colors.warmSoft }]}>
      <View style={[s.medalla, { backgroundColor: colors.warmSoft }]}>
        <Icon color={colors.warm} size={26} />
      </View>
    </View>
  );
}

function Fila({ f, colors, abrir, sinLinea }: { f: Funcion; colors: Colors; abrir: (f: Funcion) => void; sinLinea?: boolean }) {
  const Icon = ICONOS[f.icono];
  return (
    <Pressable
      onPress={() => abrir(f)}
      accessibilityRole="link"
      accessibilityLabel={`${f.titulo}. ${f.detalle}`}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        s.fila,
        !sinLinea && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.border,
        },
        (pressed || hovered) && { backgroundColor: colors.accentSoft },
      ]}
    >
      <View style={[s.icono, { backgroundColor: colors.warmSoft }]}>
        <Icon color={colors.warm} size={20} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[s.filaTitulo, { color: colors.text }]}>{t(f.titulo)}</Text>
        <Text style={[s.detalle, { color: colors.muted }]}>{t(f.detalle)}</Text>
      </View>
      <ChevronRightIcon color={colors.muted} size={18} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tarjeta: {
    flexBasis: '47%',
    flexGrow: 1,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    padding: 16,
    paddingBottom: 18,
  },
  medallaAnillo: { width: 64, height: 64, borderRadius: 32, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  medalla: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  texto: { gap: 2, marginTop: 14 },
  titulo: { fontSize: 15.5, fontWeight: '700' },
  detalle: { fontSize: 13, lineHeight: 18 },
  sombra: {
    boxShadow: '0 1px 2px rgba(60, 40, 20, 0.05), 0 6px 20px rgba(60, 40, 20, 0.05)',
  } as never,
  cajon: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  cajonCabeza: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    paddingRight: 16,
  },
  pila: { width: 52, height: 52 },
  pilaIcono: { position: 'absolute', width: 30, height: 30, borderRadius: 15, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  cajonTitulo: { fontSize: 18 },
  lista: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 13,
    minHeight: 64,
  },
  icono: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filaTitulo: { fontSize: 16, fontWeight: '700' },
});
