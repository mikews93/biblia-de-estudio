// Un hallazgo de toda la Biblia (src/lib/patrones.ts) dentro de lo que la app ya tiene: una fila corta (lector, línea
// de tiempo) o una tarjeta con su gráfica (genealogías). Al tocarlo se pregunta a fondo y la IA lo explica con la
// gráfica y «Quién ya lo notó».
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { ArrowRightIcon, ChevronDownIcon, CloseIcon } from "@/components/icons";
import Patron from "@/components/Patron";
import { openRef, preguntarHref } from "@/components/Preguntar";
import type { Hallazgo } from "@/lib/patrones";
import { Colors, serif } from "@/lib/theme";
import { navigate } from "@/lib/transition";

import { t } from '@/lib/i18n';
const preguntar = (h: Hallazgo) =>
  navigate(
    () => router.push(preguntarHref(h.pregunta, "fondo") as never),
    "forward",
  );

const ROTULO = {
  patron: "¿Te diste cuenta?",
  figura: "Lo que vieron los Padres",
  concilio: "Se debatió en los concilios",
  numero: "¿Te diste cuenta?",
} as const;

export function HallazgoFila({
  h,
  colors,
  onCerrar,
  rotulo,
}: {
  h: Hallazgo;
  colors: Colors;
  onCerrar?: () => void;
  rotulo?: string;
}) {
  // Con cita de un Padre, el primer toque abre la cita ahí mismo; desde ella se puede preguntar a fondo.
  const [abierta, setAbierta] = useState(false);
  const conCita = !!h.cita;
  // Los demás que lo notaron, sin repetir al autor de la cita.
  const autor = h.cita?.quien.split(/[ ,]/)[0];
  const otros = (h.notado ?? [])
    .map((n) => n.quien)
    .filter((q) => q.split(" ")[0] !== autor);
  return (
    <View
      style={[
        styles.filaCaja,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={styles.fila}>
        <Pressable
          onPress={() => (conCita ? setAbierta((a) => !a) : preguntar(h))}
          accessibilityRole="button"
          accessibilityState={conCita ? { expanded: abierta } : undefined}
          accessibilityHint={
            conCita
              ? "Muestra lo que dijo un padre de la Iglesia"
              : "Pregunta a fondo"
          }
          style={styles.toque}
        >
          <Text style={[styles.cifraFila, { color: colors.warm }]}>
            {h.cifra}
          </Text>
          <View style={{ flex: 1 }}>
            <Text style={[styles.overline, { color: colors.muted }]}>
              {rotulo ?? ROTULO[h.clase ?? "patron"]}
            </Text>
            <Text
              style={[styles.tituloFila, { color: colors.text }]}
              numberOfLines={abierta ? undefined : 2}
            >
              {h.titulo}
            </Text>
          </View>
          {conCita && (
            <View
              style={{ transform: [{ rotate: abierta ? "180deg" : "0deg" }] }}
            >
              <ChevronDownIcon size={15} color={colors.muted} />
            </View>
          )}
        </Pressable>
        {onCerrar ? (
          <Pressable
            onPress={onCerrar}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('No mostrar más')}
          >
            <CloseIcon size={14} color={colors.muted} />
          </Pressable>
        ) : (
          !conCita && <ArrowRightIcon size={14} color={colors.muted} />
        )}
      </View>
      {abierta && h.cita && (
        <View style={styles.abierta}>
          <View
            style={[styles.cita, { borderColor: colors.warm, marginTop: 0 }]}
          >
            <Text style={[styles.citaTexto, { color: colors.text }]}>
              «{h.cita.texto}»
            </Text>
            <Text style={[styles.citaQuien, { color: colors.muted }]}>
              {h.cita.quien}
            </Text>
          </View>
          {otros.length > 0 && (
            <Text style={[styles.tambien, { color: colors.muted }]}>
              También lo notaron{" "}
              {otros.join(", ").replace(/, ([^,]*)$/, " y $1")}.
            </Text>
          )}
          <Pressable
            onPress={() => preguntar(h)}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.boton,
              {
                backgroundColor: colors.accentSoft,
                opacity: pressed ? 0.85 : 1,
                marginTop: 12,
              },
            ]}
          >
            <Text style={[styles.botonTexto, { color: colors.text }]}>
              {t('Preguntar a fondo')}
            </Text>
            <ArrowRightIcon size={16} color={colors.text} />
          </Pressable>
        </View>
      )}
    </View>
  );
}

export function HallazgoTarjeta({
  h,
  colors,
}: {
  h: Hallazgo;
  colors: Colors;
}) {
  return (
    <View
      style={[
        styles.tarjeta,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <Text style={[styles.cifra, { color: colors.warm }]}>{h.cifra}</Text>
      <Text style={[styles.titulo, { color: colors.text }]}>{h.titulo}</Text>
      <Text style={[styles.texto, { color: colors.text }]}>{h.texto}</Text>
      {h.grafica && (
        <View style={{ marginTop: 12 }}>
          <Patron grafica={h.grafica} colors={colors} onOpenRef={openRef} />
        </View>
      )}
      {h.cita && (
        <View style={[styles.cita, { borderColor: colors.warm }]}>
          <Text style={[styles.citaTexto, { color: colors.text }]}>
            «{h.cita.texto}»
          </Text>
          <Text style={[styles.citaQuien, { color: colors.muted }]}>
            {h.cita.quien}
          </Text>
        </View>
      )}
      {!!h.notado?.length && (
        <View style={[styles.notado, { borderColor: colors.border }]}>
          <Text style={[styles.overline, { color: colors.muted }]}>
            {t('Quién ya lo notó')}
          </Text>
          {h.notado.map((n) => (
            <Text
              key={n.quien}
              style={[styles.notadoLinea, { color: colors.text }]}
            >
              <Text style={{ fontWeight: "700" }}>{n.quien}</Text>
              <Text style={{ color: colors.muted }}> · {n.donde}</Text>
            </Text>
          ))}
        </View>
      )}
      <Pressable
        onPress={() => preguntar(h)}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.boton,
          { backgroundColor: colors.accentSoft, opacity: pressed ? 0.85 : 1 },
        ]}
      >
        <Text
          style={[styles.botonTexto, { color: colors.text }]}
          numberOfLines={2}
        >
          Preguntar a fondo: {h.pregunta}
        </Text>
        <ArrowRightIcon size={16} color={colors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  filaCaja: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    alignSelf: "stretch",
  },
  fila: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 12,
  },
  abierta: { paddingHorizontal: 14, paddingBottom: 14, paddingTop: 2 },
  tambien: { fontSize: 13, lineHeight: 18, marginTop: 10 },
  toque: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  cifraFila: { fontFamily: serif, fontSize: 18, lineHeight: 22 },
  overline: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.7,
  },
  tituloFila: { fontSize: 14, lineHeight: 19, marginTop: 1 },
  tarjeta: {
    padding: 16,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 10,
  },
  cifra: { fontFamily: serif, fontSize: 26, lineHeight: 32 },
  titulo: { fontFamily: serif, fontSize: 18, lineHeight: 24, marginTop: 2 },
  texto: { fontSize: 14.5, lineHeight: 21, marginTop: 6 },
  notado: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 14,
    paddingTop: 12,
    gap: 4,
  },
  notadoLinea: { fontSize: 14, lineHeight: 20 },
  cita: { borderLeftWidth: 2, paddingLeft: 12, marginTop: 14, gap: 4 },
  citaTexto: { fontFamily: serif, fontSize: 15.5, lineHeight: 23 },
  citaQuien: { fontSize: 12.5 },
  boton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 14,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  botonTexto: { flex: 1, fontSize: 14, fontWeight: "600", lineHeight: 19 },
});
