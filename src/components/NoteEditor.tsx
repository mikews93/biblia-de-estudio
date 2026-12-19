import { ComponentRef, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CheckIcon, MicIcon } from '@/components/icons';
import { setNote, useNotes, noteKey } from '@/lib/notas';
import { serif, useColors } from '@/lib/theme';
import { tocar } from '@/lib/toques';
import { listen, voiceSupported } from '@/lib/voz';

import { t } from '@/lib/i18n';
type Props = {
  book: string;
  chapter: number;
  verse: number;
  reference: string;
  text: string;
  onClose: () => void;
  /** Abrir ya escuchando (se tocó el micrófono de la hoja del versículo). */
  dictar?: boolean;
};

/**
 * Comienzos de un toque (Mike, 2026-12-18: «¿Qué te llamó la atención?»). Salen encima del teclado solo cuando ya
 * se abrió la escritura, no antes: escriben el comienzo y se sigue con las propias palabras. Una sola, sin nada más,
 * también se guarda como nota.
 */
export const COMIENZOS = ['Me consuela', 'Me confronta', 'Una promesa', 'No lo entiendo', 'Para memorizar', 'Para predicar'];

/** Lo que queda al tocar un comienzo: se suma al final, en su propia línea si ya había algo escrito. */
export function conComienzo(texto: string, comienzo: string): string {
  const limpio = texto.trimEnd();
  if (!limpio) return `${comienzo} `;
  return `${limpio}\n${comienzo} `;
}

/** Nota personal de un versículo, a pantalla completa: el versículo arriba, la pregunta y espacio para escribir. */
export default function NoteEditor({ book, chapter, verse, reference, text, onClose, dictar }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const existing = useNotes()[noteKey(book, chapter, verse)];
  const [draft, setDraft] = useState(existing?.text ?? '');
  const [usados, setUsados] = useState<string[]>([]);
  const [oyendo, setOyendo] = useState<string | null>(null);
  const [problema, setProblema] = useState('');
  // Las burbujas solo salen mientras se escribe (Mike, 2026-12-18): con un respiro al perder el foco para que el toque
  // en una burbuja alcance a llegar.
  const [enfocado, setEnfocado] = useState(false);
  // La caja crece con lo escrito (en la web el textarea no crece solo).
  const [alto, setAlto] = useState(0);
  const soltar = useRef<ReturnType<typeof setTimeout> | null>(null);
  const parar = useRef<(() => void) | null>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const puedeDictar = voiceSupported();

  const escuchar = () => {
    if (parar.current) {
      parar.current();
      return;
    }
    tocar('versiculo', 'atencion-dictar');
    setProblema('');
    setOyendo('');
    parar.current = listen({
      onPartial: setOyendo,
      onFinal: ([dicho]) => {
        if (dicho) setDraft((d) => `${d}${d && !/\s$/.test(d) ? ' ' : ''}${dicho.charAt(0).toUpperCase()}${dicho.slice(1)}`);
      },
      onError: setProblema,
      onEnd: () => {
        parar.current = null;
        setOyendo(null);
      },
    });
  };

  useEffect(() => {
    if (dictar && puedeDictar) escuchar();
    return () => parar.current?.();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const save = () => {
    parar.current?.();
    if (draft.trim() || existing) tocar('versiculo', 'atencion-guardar');
    setNote(book, chapter, verse, draft);
    onClose();
  };
  const remove = () => {
    setNote(book, chapter, verse, '');
    onClose();
  };
  const comenzar = (c: string) => {
    tocar('versiculo', 'atencion-burbuja');
    setDraft((d) => conComienzo(d, c));
    setUsados((u) => (u.includes(c) ? u : [...u, c]));
    input.current?.focus();
  };
  const hayAlgo = !!draft.trim();

  return (
    <Modal animationType="slide" visible onRequestClose={save} statusBarTranslucent>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={[styles.pantalla, { backgroundColor: colors.surface, paddingTop: insets.top }]}
        testID="nota-pantalla"
      >
        <View style={[styles.head, { borderBottomColor: colors.border }]}>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" style={styles.headLado}>
            <Text style={{ color: colors.muted, fontSize: 15 }}>{t('Cancelar')}</Text>
          </Pressable>
          <Text style={[styles.ref, { color: colors.warm }]} numberOfLines={1}>
            {reference}
          </Text>
          <View style={[styles.headLado, { alignItems: 'flex-end' }]}>
            <Pressable
              onPress={save}
              disabled={!hayAlgo && !existing}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.guardar,
                { backgroundColor: hayAlgo || existing ? colors.warm : colors.accentSoft },
                pressed && { opacity: 0.8 },
              ]}
              testID="nota-guardar"
            >
              <Text style={{ color: hayAlgo || existing ? '#FFFFFF' : colors.muted, fontWeight: '700', fontSize: 14 }}>{t('Guardar')}</Text>
            </Pressable>
          </View>
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.cuerpo} keyboardShouldPersistTaps="handled">
          <View style={[styles.cita, { borderLeftColor: '#E2B13C' }]}>
            <Text style={[styles.verse, { color: colors.muted, fontFamily: serif }]} numberOfLines={4}>
              {text}
            </Text>
          </View>
          <View style={styles.kickerFila}>
            <Text style={[styles.kicker, { color: colors.warm }]}>{t('¿Qué te llamó la atención?')}</Text>
            {puedeDictar && (
              <Pressable
                onPress={escuchar}
                accessibilityRole="button"
                accessibilityLabel={oyendo !== null ? t('Dejar de dictar') : t('Dictar')}
                hitSlop={8}
                style={({ pressed }) => [styles.mic, { backgroundColor: oyendo !== null ? colors.warm : colors.warmSoft }, pressed && { opacity: 0.8 }]}
              >
                <MicIcon color={oyendo !== null ? '#FFFFFF' : colors.warm} size={17} />
              </Pressable>
            )}
          </View>
          <TextInput
            ref={input}
            value={draft}
            onChangeText={setDraft}
            multiline
            autoFocus={!dictar}
            placeholder={t('Escríbelo con tus palabras…')}
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.text, fontFamily: serif, borderBottomColor: enfocado ? colors.warm : colors.border, height: Math.max(120, alto) }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
            accessibilityLabel={t('Texto de la nota')}
            testID="nota-texto"
            onContentSizeChange={(e) => {
              const h = Math.ceil(e.nativeEvent.contentSize.height);
              setAlto((a) => (Math.abs(a - h) > 1 ? h : a));
            }}
            onFocus={() => {
              if (soltar.current) clearTimeout(soltar.current);
              setEnfocado(true);
            }}
            onBlur={() => {
              soltar.current = setTimeout(() => setEnfocado(false), 250);
            }}
          />
          {/* Comienzos pequeños bajo el texto, solo mientras se escribe y antes de que haya mucho escrito. */}
          {enfocado && draft.trim().length < 60 && (
            <View style={{ gap: 8 }}>
              <Text style={[styles.empieza, { color: colors.muted }]}>{t('Empieza con:')}</Text>
              <View style={styles.chips} accessibilityLabel={t('Empieza con…')}>
              {COMIENZOS.map((c) => {
                const usado = usados.includes(c);
                return (
                  <Pressable
                    key={c}
                    onPress={() => comenzar(c)}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.chip, { backgroundColor: usado ? colors.warm : colors.warmSoft }, pressed && { opacity: 0.75 }]}
                  >
                    <Text style={{ color: usado ? '#FFFFFF' : colors.warm, fontWeight: '600', fontSize: 12.5 }}>{t(c)}</Text>
                    {usado && <CheckIcon color="#FFFFFF" size={11} />}
                  </Pressable>
                );
              })}
              </View>
            </View>
          )}
          {oyendo !== null && <Text style={[styles.oyendo, { color: colors.muted }]}>{oyendo || t('Te escucho…')}</Text>}
          {!!problema && <Text style={[styles.oyendo, { color: colors.muted }]}>{problema}</Text>}
          {existing && (
            <Pressable onPress={remove} hitSlop={8} accessibilityRole="button" style={{ alignSelf: 'flex-start', marginTop: 20 }}>
              <Text style={{ color: colors.muted, fontSize: 14, textDecorationLine: 'underline' }}>{t('Borrar la nota')}</Text>
            </Pressable>
          )}
        </ScrollView>

      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1 },
  head: { height: 60, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, borderBottomWidth: StyleSheet.hairlineWidth, maxWidth: 760, width: '100%', alignSelf: 'center' },
  headLado: { width: 96 },
  ref: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  guardar: { height: 36, paddingHorizontal: 16, borderRadius: 18, justifyContent: 'center' },
  cuerpo: { padding: 22, paddingTop: 18, gap: 14, maxWidth: 760, width: '100%', alignSelf: 'center' },
  cita: { borderLeftWidth: 3, paddingLeft: 14, paddingVertical: 2 },
  verse: { fontSize: 16, lineHeight: 25 },
  kicker: { fontSize: 12, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase', marginTop: 4 },
  input: { fontSize: 21, lineHeight: 32, minHeight: 120, textAlignVertical: 'top', padding: 0, paddingBottom: 10, borderBottomWidth: 1.5 },
  empieza: { fontSize: 12.5 },
  oyendo: { fontSize: 14, fontStyle: 'italic' },
  kickerFila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  mic: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 28, paddingHorizontal: 10, borderRadius: 14 },
});
