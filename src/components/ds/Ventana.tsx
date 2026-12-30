// La ventana centrada de Zarza: una tarjeta sobre la pantalla oscurecida, para mirar algo de cerca sin salir de donde
// se está (el significado de un nombre, una palabra del original). Se cierra tocando fuera, con «atrás» o con su botón.
import { useIsFocused } from "expo-router";
import { type ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { t } from "@/lib/i18n";
import { espacio, radio } from "@/lib/diseno";
import { useColors } from "@/lib/theme";

import { Boton } from "./Boton";

type Props = {
  onClose: () => void;
  children: ReactNode;
  /** Botón «Cerrar» al final (por defecto sí). */
  cerrar?: boolean;
  /** Hoja que sube desde abajo, con su asa, en vez de la tarjeta centrada (en el teléfono, para elegir de una lista). */
  abajo?: boolean;
};

export function Ventana({ onClose, children, cerrar = true, abajo = false }: Props) {
  const colors = useColors();
  // Al ir a otra pantalla desde dentro, la ventana se oculta para no taparla y vuelve al regresar
  const focused = useIsFocused();
  return (
    <Modal
      transparent
      animationType={abajo ? "slide" : "fade"}
      visible={focused}
      onRequestClose={onClose}
    >
      {/* El fondo va aparte y no envuelve la tarjeta: un Pressable alrededor del ScrollView le roba el gesto en
          Android y no se podía desplazar. */}
      <Pressable
        style={styles.fondo}
        onPress={onClose}
        accessibilityLabel={t("Cerrar")}
      />
      <View style={abajo ? styles.abajo : styles.centro} pointerEvents="box-none">
        <View
          style={[
            styles.tarjeta,
            abajo && styles.hoja,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {abajo && <View style={[styles.asa, { backgroundColor: colors.border }]} />}
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[styles.dentro, abajo && styles.dentroHoja]}
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled
          >
            {children}
            {cerrar && (
              <Boton
                label={t("Cerrar")}
                variante="contorno"
                tamano="chico"
                onPress={onClose}
                style={{ marginTop: espacio.m }}
              />
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fondo: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  centro: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: espacio.xl,
  },
  tarjeta: {
    width: "100%",
    maxWidth: 380,
    maxHeight: "88%",
    borderRadius: radio.tarjeta,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  abajo: { flex: 1, justifyContent: "flex-end", alignItems: "center" },
  hoja: {
    maxWidth: 560,
    maxHeight: "86%",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  asa: { width: 38, height: 4, borderRadius: 2, alignSelf: "center", marginTop: 10 },
  dentroHoja: { alignItems: "stretch", paddingHorizontal: espacio.l, paddingTop: espacio.m },
  // flexShrink: en React Native vale 0 por defecto, y sin él el ScrollView crecía a todo su contenido y la tarjeta
  // (con overflow hidden) lo cortaba sin dejarlo desplazar.
  scroll: { flexGrow: 0, flexShrink: 1 },
  dentro: {
    paddingHorizontal: espacio.xl,
    paddingTop: espacio.l + 2,
    paddingBottom: espacio.l,
    alignItems: "center",
  },
});
