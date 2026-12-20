// «Qué significa su nombre»: se abre al tocar el nombre hebreo o griego de una ficha (אֵלִיָּה, Ἠλίας). Muestra el
// nombre grande, cómo se lee y lo que significa, del léxico de STEPBible o de Hitchcock (pipeline/nombres.py).
// Usa la Ventana del design system.
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Ventana, espacio, radio } from "@/components/ds";
import type { Ficha } from "@/lib/fichas";
import { serif, useColors } from "@/lib/theme";

import { t } from "@/lib/i18n";
const HEBREO = /[\u0590-\u05FF]/;

const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** La forma original sin variantes de escritura («Ἠλίας, Ἠλείας» → «Ἠλίας»). */
export const formaCorta = (o: string) => o.split(",")[0].trim();

type Props = {
  ficha: Ficha;
  /** La forma que se tocó (la primera si no se sabe). */
  forma: string;
  nombre: string;
  onClose: () => void;
};

export default function SignificadoNombre({
  ficha,
  forma,
  nombre,
  onClose,
}: Props) {
  const colors = useColors();
  // Las otras formas del nombre se pueden tocar para ver la suya (Ἰησοῦς → Χριστός: «ungido»)
  const [actual, setActual] = useState(forma);
  const elegida =
    ficha.original.find((o) => o[0] === actual) ?? ficha.original[0];
  if (!elegida) return null;
  const [original, , strong, translit, significa] = elegida;
  const hebreo = HEBREO.test(original);
  const otras = ficha.original.filter(
    (o) => o !== elegida && formaCorta(o[0]) !== formaCorta(original),
  );
  // Un nombre griego que viene del hebreo (Ἰησοῦς ← יְהוֹשׁוּעַ) toma el significado del hebreo: se dice
  const raizHebrea = !hebreo ? significa?.de : undefined;
  const [principal, ...tambien] = significa?.es ?? [];

  return (
    <Ventana onClose={onClose}>
      <Text style={[styles.kicker, { color: colors.warm }]}>
        {t("QUÉ SIGNIFICA SU NOMBRE")}
      </Text>
      <Text
        style={[
          styles.original,
          { color: colors.greek, writingDirection: hebreo ? "rtl" : "ltr" },
        ]}
      >
        {formaCorta(original)}
      </Text>
      {!!translit && (
        <Text style={[styles.translit, { color: colors.muted }]}>
          {translit}
        </Text>
      )}
      <Text style={[styles.nombre, { color: colors.text }]}>
        {nombre}
        <Text
          style={{ color: colors.muted, fontSize: 13 }}
        >{`  ·  ${hebreo ? t("hebreo") : t("griego")}`}</Text>
      </Text>

      <View style={[styles.regla, { backgroundColor: colors.border }]} />

      {principal ? (
        <>
          <Text
            style={[styles.significa, { color: colors.text }]}
            accessibilityRole="header"
          >
            «{mayuscula(principal)}»
          </Text>
          {tambien.length > 0 && (
            <Text style={[styles.tambien, { color: colors.muted }]}>
              {t("También se entiende como {otros}.", {
                otros: tambien.map((s) => `«${s}»`).join(t(" o ")),
              })}
            </Text>
          )}
        </>
      ) : (
        <Text style={[styles.tambien, { color: colors.muted }]}>
          {t("No tenemos el significado de este nombre.")}
        </Text>
      )}

      {raizHebrea && (
        <Text style={[styles.nota, { color: colors.text }]}>
          {t("Es la forma griega del nombre hebreo")}{" "}
          <Text style={{ color: colors.greek, fontSize: 19 }}>
            {raizHebrea[0]}
          </Text>
          {raizHebrea[1] ? (
            <Text
              style={{ color: colors.muted, fontStyle: "italic" }}
            >{` (${raizHebrea[1]})`}</Text>
          ) : null}
          {t(", y lleva su mismo significado.")}
        </Text>
      )}
      {otras.length > 0 && (
        <View style={styles.otras}>
          {otras.map((o) => (
            <Pressable
              key={o[0]}
              onPress={o[4] ? () => setActual(o[0]) : undefined}
              disabled={!o[4]}
              style={({ pressed }) => [
                styles.otra,
                { borderColor: colors.border },
                pressed && { opacity: 0.6 },
              ]}
              accessibilityRole="button"
              accessibilityLabel={t("Qué significa {forma}", {
                forma: formaCorta(o[0]),
              })}
            >
              <Text style={{ color: colors.greek, fontSize: 18 }}>
                {formaCorta(o[0])}
              </Text>
              {!!o[3] && (
                <Text
                  style={{
                    color: colors.muted,
                    fontSize: 12.5,
                    fontStyle: "italic",
                  }}
                >
                  {o[3]}
                </Text>
              )}
              {!!o[4] && (
                <Text
                  style={{ color: colors.text, fontSize: 12.5, marginTop: 2 }}
                >
                  «{o[4].es[0]}»
                </Text>
              )}
            </Pressable>
          ))}
        </View>
      )}

      {significa && (
        <Text style={[styles.fuente, { color: colors.muted }]}>
          {significa.f === "lexico"
            ? t(
                "Según el léxico hebreo de Brown, Driver y Briggs (STEPBible, Tyndale House).",
              )
            : t(
                "Según el diccionario de nombres bíblicos de Hitchcock (1869). Algunos significados antiguos son discutidos.",
              )}
          {strong ? ` Strong ${strong.replace(/^([GH])0*/, "$1")}.` : ""}
        </Text>
      )}
    </Ventana>
  );
}

const styles = StyleSheet.create({
  kicker: { fontSize: 11, fontWeight: "800", letterSpacing: 2.2 },
  original: { fontFamily: serif, fontSize: 46, lineHeight: 62, marginTop: 10 },
  translit: { fontStyle: "italic", fontSize: 16 },
  nombre: { fontFamily: serif, fontSize: 17, marginTop: 6 },
  regla: {
    height: StyleSheet.hairlineWidth,
    alignSelf: "stretch",
    marginVertical: espacio.l,
  },
  significa: {
    fontFamily: serif,
    fontStyle: "italic",
    fontSize: 28,
    lineHeight: 36,
    textAlign: "center",
  },
  tambien: {
    fontSize: 14.5,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 8,
  },
  nota: { fontSize: 14.5, lineHeight: 22, textAlign: "center", marginTop: 16 },
  otras: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginTop: 16,
  },
  otra: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radio.chico + 2,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: "center",
  },
  fuente: { fontSize: 12, lineHeight: 17, textAlign: "center", marginTop: 18 },
});
