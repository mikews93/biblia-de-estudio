// Lo que comparten el devocional y el estudio profundo cuando se abren a pantalla completa (Mike, 2026-12-18): la
// conversación con la IA, lo que se muestra si falla, la caja de preguntas fija abajo y la hoja con «Tus preguntas».
import { router, useLocalSearchParams } from "expo-router";
import { ComponentRef, ReactNode, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import Appear from "@/components/Appear";
import AskBar from "@/components/AskBar";
import Welcome from "@/components/comunidad/Welcome";
import { CloseIcon } from "@/components/icons";
import Investigacion from "@/components/Investigacion";
import SembrarTope from "@/components/SembrarTope";
import { NeedsConnection } from "@/components/SinConexion";
import { Markdown, Sources } from "@/components/StudyText";
import { NEEDS_ACCOUNT } from "@/lib/comunidad";
import { NEEDS_CONNECTION } from "@/lib/conexion";
import { useConversations } from "@/lib/conversaciones";
import { Book, Version, getBooks, getVersions } from "@/lib/data";
import { hrefDeCita } from "@/lib/destinoFuente";
import { Enfoque, Source, askStudy, esTope } from "@/lib/estudio";
import { licensedById } from "@/lib/licenciadas";
import {
  conversationKey,
  forgetConversation,
  saveConversation,
  savedConversation,
} from "@/lib/misPreguntas";
import { bookIdFromParam } from "@/lib/routes";
import {
  useTecladoAbierto,
  useTecladoPanel,
  useTecladoPantalla,
} from "@/lib/teclado";
import { Colors, useColors, useSettings } from "@/lib/theme";
import { tocar } from "@/lib/toques";
import { navigate } from "@/lib/transition";

import { t } from "@/lib/i18n";

/** El pasaje de la ruta: /devocional/juan/15?v=1&h=8. */
export function usePasajeDeRuta() {
  const p = useLocalSearchParams<{
    book: string;
    chapter: string;
    v?: string;
    h?: string;
    pensar?: string;
    pt?: string;
  }>();
  const bookId = bookIdFromParam(p.book ?? "");
  const chapter = Number(p.chapter) || 1;
  const verse = p.v ? Number(p.v) || undefined : undefined;
  const hasta = verse && p.h && Number(p.h) > verse ? Number(p.h) : undefined;
  const [book, setBook] = useState<Book | null>(null);
  const [noExiste, setNoExiste] = useState(false);
  useEffect(() => {
    getBooks()
      .then((bs) => {
        const b = bs.find((x) => x.id === bookId) ?? null;
        setBook(b);
        setNoExiste(!b);
      })
      .catch(() => {});
  }, [bookId]);
  return {
    book,
    noExiste,
    chapter,
    verse,
    hasta,
    pensar: p.pensar === "1",
    paraTi: p.pt,
  };
}

/** Cierra la pantalla: atrás si se llegó desde la app, a Hoy si se abrió con un enlace. */
export function cerrarPantalla() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

/** La conversación de un estudio (devocional o profundo) a pantalla completa, como en src/components/StudyPanel.tsx. */
export function useEstudio(
  book: Book | null,
  chapter: number,
  verse: number | undefined,
  hasta: number | undefined,
  enfoque: Enfoque,
) {
  const { settings } = useSettings();
  const version = settings.version;
  const [versions, setVersions] = useState<Version[]>([]);
  useEffect(() => {
    getVersions().then(setVersions, () => {});
  }, []);
  const current = versions.find((v) => v.id === version);
  // La IA cita la versión que se lee; con una versión con derechos, la RV1909 (su texto no se le puede pasar a la IA).
  const aiVersion =
    licensedById(version) || !current
      ? { id: "rv1909", abbr: "RV1909" }
      : { id: current.id, abbr: current.abbr };
  const tramo = hasta ? `${verse}-${hasta}` : verse;
  const storeKey = book
    ? conversationKey(enfoque, book.id, chapter, tramo) +
      (version === "rv1909" ? "" : `:${version}`)
    : "";

  const convs = useConversations<Enfoque>(
    (e, history, onUpdate, signal) =>
      askStudy(
        {
          book: book!.id,
          chapter,
          verse,
          ...(hasta && { hasta }),
          messages: history,
          enfoque: e,
          version,
        },
        onUpdate,
        signal,
      ),
    (_e, done) => {
      if (storeKey && done.some((x) => x.role === "user"))
        saveConversation(storeKey, done);
    },
  );
  const { turns, busy, error } = convs.get(enfoque);
  const started = useRef("");
  useEffect(() => {
    if (!book) return;
    const id = `${storeKey}`;
    if (started.current === id) return;
    started.current = id;
    convs.reset();
    savedConversation(storeKey).then((saved) => {
      if (started.current !== id) return;
      if (saved) convs.set(enfoque, saved);
      else convs.run(enfoque, []);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book?.id, storeKey]);

  const ask = (q: string) => {
    const text = q.trim();
    if (!text || busy) return;
    tocar("estudio", "pregunta");
    convs.ask(enfoque, text);
  };
  const clearMine = () => {
    forgetConversation(storeKey);
    convs.set(enfoque, turns.slice(0, 1));
  };
  return {
    turns,
    busy,
    error,
    ask,
    retry: () => convs.retry(enfoque),
    stop: () => convs.stop(enfoque),
    clearMine,
    aiVersion,
  };
}

/** Abre la cita de una fuente sin cerrar la pantalla: al volver atrás sigue donde estaba. */
export function abrirCita(ref: string) {
  tocar("estudio", "fuente");
  navigate(() => router.push(hrefDeCita(ref) as never), "forward");
}

/** Lo que se ve si la IA no pudo responder: sin conexión, sin cuenta, el tope del día o un error con «Reintentar». */
export function Problema({
  error,
  retry,
  colors,
  devocional,
}: {
  error: string | null;
  retry: () => void;
  colors: Colors;
  devocional?: boolean;
}) {
  if (!error) return null;
  if (error === NEEDS_CONNECTION)
    return (
      <View style={styles.problem}>
        <NeedsConnection
          title={t("Estudiar con IA necesita internet")}
          intro={t(
            "La IA prepara el estudio en el servidor. Sin conexión puedes seguir leyendo, ver el texto original y las referencias que descargaste.",
          )}
        />
      </View>
    );
  if (error === NEEDS_ACCOUNT)
    return (
      <View style={styles.problem}>
        <Welcome
          kind="ia"
          title={devocional ? "Devocional guiado" : "Estudia con IA"}
          intro={
            devocional
              ? t(
                  "Te ayuda a meditar el pasaje con preguntas, pistas para orar y un paso para hoy, sacados del texto. Solo necesitas una cuenta gratuita.",
                )
              : t(
                  "Te explica el pasaje con el texto original y las referencias, y responde tus preguntas. Solo necesitas una cuenta gratuita.",
                )
          }
          onReady={retry}
        />
      </View>
    );
  return (
    <View style={styles.problem}>
      <Text style={{ color: colors.text, textAlign: "center" }}>{error}</Text>
      {esTope(error) ? (
        <SembrarTope error={error} colors={colors} />
      ) : (
        <Pressable
          onPress={retry}
          style={[styles.retry, { borderColor: colors.accent }]}
          accessibilityRole="button"
        >
          <Text style={{ color: colors.accent, fontWeight: "700" }}>
            {t("Reintentar")}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

type Turn = {
  role: "user" | "assistant";
  text: string;
  sources?: Source[];
  pasos?: unknown[];
};

/**
 * Abajo de la pantalla: la caja de preguntas, siempre a mano, y encima una pestaña «Tus preguntas» que se desliza hacia
 * arriba (o se toca) para ver las respuestas sin salir del paso.
 */
export function PreguntasAbajo({
  turns,
  busy,
  onAsk,
  onStop,
  onClear,
  placeholder,
  disabled,
  colors,
}: {
  turns: Turn[];
  busy: boolean;
  onAsk: (q: string) => void;
  onStop: () => void;
  onClear: () => void;
  placeholder: string;
  disabled?: boolean;
  colors: Colors;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const tecladoAbierto = useTecladoAbierto();
  const preguntas = turns.filter((x, i) => i > 0 && x.role === "user").length;
  const send = () => {
    if (!q.trim()) return;
    onAsk(q);
    setQ("");
    setOpen(true);
  };
  // Deslizar hacia arriba sobre la pestaña la abre.
  const y0 = useRef(0);
  // «Tus preguntas»: un botón redondo junto a la caja, con el número de preguntas, en vez de una pestaña encima (Mike,
  // 2026-12-19: la pestaña y la franja de la caja no se veían integradas con el fondo de las historias).
  const boton =
    preguntas > 0 ? (
      <Pressable
        onPress={() => setOpen(true)}
        onTouchStart={(e) => (y0.current = e.nativeEvent.pageY)}
        onTouchEnd={(e) => {
          if (y0.current - e.nativeEvent.pageY > 24) setOpen(true);
        }}
        accessibilityRole="button"
        accessibilityLabel={
          preguntas === 1
            ? t("Tu pregunta")
            : t("Tus {n} preguntas", { n: preguntas })
        }
        testID="tus-preguntas"
        style={({ pressed }) => [
          styles.boton,
          { borderColor: colors.border, backgroundColor: colors.surface },
          pressed && { opacity: 0.8 },
        ]}
      >
        {busy ? (
          <ActivityIndicator size="small" color={colors.accent} />
        ) : (
          <BurbujaIcon color={colors.accent} />
        )}
        <View
          style={[
            styles.cuenta,
            { backgroundColor: colors.accent, borderColor: colors.background },
          ]}
        >
          <Text style={[styles.cuentaTexto, { color: colors.background }]}>
            {preguntas}
          </Text>
        </View>
      </Pressable>
    ) : undefined;
  return (
    <View
      style={{
        paddingBottom: tecladoAbierto ? 0 : Math.max(0, insets.bottom - 6),
      }}
    >
      <AskBar
        value={q}
        onChange={setQ}
        onSend={send}
        placeholder={placeholder}
        busy={busy}
        onStop={preguntas > 0 ? onStop : undefined}
        disabled={disabled}
        colors={colors}
        flotante
        antes={boton}
      />
      {open && (
        <PreguntasHoja
          turns={turns}
          busy={busy}
          onClose={() => setOpen(false)}
          onClear={onClear}
          colors={colors}
          onAsk={onAsk}
          placeholder={placeholder}
          onStop={onStop}
        />
      )}
    </View>
  );
}

function PreguntasHoja({
  turns,
  busy,
  onClose,
  onClear,
  onAsk,
  onStop,
  placeholder,
  colors,
}: {
  turns: Turn[];
  busy: boolean;
  onClose: () => void;
  onClear: () => void;
  onAsk: (q: string) => void;
  onStop: () => void;
  placeholder: string;
  colors: Colors;
}) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [q, setQ] = useState("");
  const [clearing, setClearing] = useState(false);
  const insets = useSafeAreaInsets();
  // El teclado: en Android y en la web KeyboardAvoidingView no basta dentro de un Modal (src/lib/teclado.ts).
  const teclado = useTecladoPanel();
  // Al llegar una respuesta no se persigue el texto mientras se escribe (Mike, 2026-12-19: «no me deja empezar a
  // leer»): la hoja se coloca una sola vez con la última pregunta arriba y la respuesta debajo, y de ahí se lee.
  const ultima = turns.reduce(
    (n, x, i) => (i > 0 && x.role === "user" ? i : n),
    -1,
  );
  const colocada = useRef(-1);
  const colocar = (i: number, y: number) => {
    if (i !== ultima || colocada.current === ultima) return;
    colocada.current = ultima;
    scroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
  };
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityLabel={t("Cerrar tus preguntas")}
      />
      <View
        style={[
          styles.sheet,
          {
            backgroundColor: colors.background,
            borderColor: colors.border,
            paddingBottom: insets.bottom,
          },
        ]}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={{
            flex: 1,
            paddingBottom: teclado ? Math.max(0, teclado - insets.bottom) : 0,
          }}
        >
          <View style={styles.sheetHead}>
            <View style={[styles.grip, { backgroundColor: colors.border }]} />
            <View style={styles.sheetRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.kicker, { color: colors.accent }]}>
                  {t("TUS PREGUNTAS")}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 12.5 }}>
                  {t("Se guardan en este dispositivo: solo tú las ves.")}
                </Text>
              </View>
              {!busy &&
                (clearing ? (
                  <Pressable
                    onPress={() => (onClear(), setClearing(false), onClose())}
                    hitSlop={8}
                    accessibilityRole="button"
                  >
                    <Text
                      style={{
                        color: colors.accent,
                        fontWeight: "700",
                        fontSize: 13,
                      }}
                    >
                      {t("Sí, borrar")}
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={() => setClearing(true)}
                    hitSlop={8}
                    accessibilityRole="button"
                  >
                    <Text
                      style={{
                        color: colors.muted,
                        fontWeight: "600",
                        fontSize: 13,
                      }}
                    >
                      {t("Borrar")}
                    </Text>
                  </Pressable>
                ))}
              <Pressable
                onPress={onClose}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={t("Cerrar")}
              >
                <CloseIcon color={colors.muted} size={20} />
              </Pressable>
            </View>
          </View>
          <ScrollView
            ref={scroll}
            contentContainerStyle={styles.sheetBody}
            keyboardShouldPersistTaps="handled"
          >
            {turns.slice(1).map((turn, j) => {
              const i = j + 1;
              return turn.role === "user" ? (
                <Appear
                  key={i}
                  style={[
                    styles.question,
                    { backgroundColor: colors.accentSoft },
                  ]}
                  onLayout={(e: { nativeEvent: { layout: { y: number } } }) =>
                    colocar(i, e.nativeEvent.layout.y)
                  }
                >
                  <Text style={{ color: colors.text, fontSize: 15 }}>
                    {turn.text}
                  </Text>
                </Appear>
              ) : (
                <View key={i}>
                  {!!turn.pasos?.length && (
                    <Investigacion
                      pasos={turn.pasos as never}
                      working={!turn.text && busy && i === turns.length - 1}
                      colors={colors}
                    />
                  )}
                  {turn.text ? (
                    <Markdown
                      text={turn.text}
                      colors={colors}
                      escribiendo={busy && i === turns.length - 1}
                      sources={turn.sources}
                      onOpenRef={abrirCita}
                    />
                  ) : (
                    !turn.pasos?.length && (
                      <ActivityIndicator
                        color={colors.accent}
                        style={{ marginVertical: 18 }}
                      />
                    )
                  )}
                  {!!turn.text && (busy ? i < turns.length - 1 : true) && (
                    <Sources
                      sources={turn.sources ?? []}
                      text={turn.text}
                      colors={colors}
                      onOpen={abrirCita}
                    />
                  )}
                </View>
              );
            })}
          </ScrollView>
          <AskBar
            value={q}
            onChange={setQ}
            onSend={() => {
              onAsk(q);
              setQ("");
            }}
            placeholder={placeholder}
            busy={busy}
            onStop={onStop}
            colors={colors}
          />
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

/** Dos globos de conversación: las preguntas hechas. */
function BurbujaIcon({ color }: { color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 5.5A2.5 2.5 0 0 1 6.5 3h8A2.5 2.5 0 0 1 17 5.5v5a2.5 2.5 0 0 1-2.5 2.5H9l-3.5 3v-3A2.5 2.5 0 0 1 4 10.5z"
        stroke={color}
        strokeWidth={1.7}
        strokeLinejoin="round"
      />
      <Path
        d="M19.5 8.5A2 2 0 0 1 21 10.4v4.1a2.5 2.5 0 0 1-2.5 2.5v2.5L15.5 17H12"
        stroke={color}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Botón redondo de la barra de arriba (cerrar). */
export function BotonCerrar({
  colors,
  label,
}: {
  colors: Colors;
  label: string;
}) {
  return (
    <Pressable
      onPress={cerrarPantalla}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.close,
        { backgroundColor: colors.surface, borderColor: colors.border },
        pressed && { opacity: 0.7 },
      ]}
    >
      <CloseIcon color={colors.text} size={18} />
    </Pressable>
  );
}

/** El marco de la pantalla: fondo, zona segura arriba y teclado. */
export function Marco({ children }: { children: ReactNode }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  // Sin KeyboardAvoidingView: solo actuaba en iPhone y en Android el teclado tapaba la caja de preguntas (Mike,
  // 2026-12-19). Se deja debajo lo que de verdad tapa el teclado, como en Pregúntale a la Biblia.
  const teclado = useTecladoPantalla();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.background,
        paddingTop: insets.top,
        paddingBottom: teclado,
      }}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  problem: { alignItems: "center", paddingVertical: 28, gap: 14 },
  retry: {
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
  boton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  cuenta: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  cuentaTexto: { fontSize: 11, fontWeight: "800" },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)" },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: "82%",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignSelf: "center",
    maxWidth: 760,
    width: "100%",
    overflow: "hidden",
  },
  sheetHead: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 8,
    gap: 10,
  },
  grip: { alignSelf: "center", width: 40, height: 4, borderRadius: 2 },
  sheetRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  kicker: { fontSize: 11.5, fontWeight: "800", letterSpacing: 0.8 },
  sheetBody: { paddingHorizontal: 18, paddingBottom: 24, gap: 12 },
  question: {
    alignSelf: "flex-end",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    maxWidth: "88%",
  },
  close: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
});
