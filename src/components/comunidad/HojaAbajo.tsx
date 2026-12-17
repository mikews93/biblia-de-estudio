import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CloseIcon } from '@/components/icons';
import { useColors } from '@/lib/theme';

import { t } from '@/lib/i18n';
/**
 * Una hoja que sube desde abajo sobre el video (comentarios, compartir), como en las apps de videos: el video sigue
 * a la vista arriba, tocar fuera la cierra. En el computador queda centrada y de ancho limitado.
 */
export default function HojaAbajo({
  visible,
  onClose,
  titulo,
  alto,
  children,
  testID,
}: {
  visible: boolean;
  onClose: () => void;
  titulo: string;
  /** Fracción de la pantalla que ocupa (los comentarios necesitan más que compartir). */
  alto?: number;
  children: ReactNode;
  testID?: string;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.fondo} onPress={onClose} accessibilityLabel={t('Cerrar')} accessibilityRole="button" />
        <View
          style={[
            styles.hoja,
            { backgroundColor: colors.background, borderColor: colors.border, paddingBottom: insets.bottom + 12 },
            alto ? { height: `${Math.round(alto * 100)}%` } : null,
          ]}
          testID={testID}
          accessibilityViewIsModal
        >
          <View style={[styles.asa, { backgroundColor: colors.border }]} />
          <View style={styles.cabeza}>
            <Text style={{ color: colors.text, fontWeight: '800', fontSize: 16, flex: 1, textAlign: 'center', marginLeft: 36 }}>{titulo}</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Cerrar')} style={styles.cerrar}>
              <CloseIcon color={colors.muted} size={18} />
            </Pressable>
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  hoja: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
    paddingTop: 8,
  },
  asa: { width: 38, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 6 },
  cabeza: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingBottom: 8 },
  cerrar: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
});
