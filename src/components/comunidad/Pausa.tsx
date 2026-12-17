import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PAUSA, suenaAspero } from '@/lib/cercaTexto';
import { serif, useColors } from '@/lib/theme';

import { t } from '@/lib/i18n';
/**
 * Pausa antes de publicar (doc «Comunidad sana en Zarza», idea 10): si un comentario suena áspero, en vez de enviarlo
 * se muestra Santiago 1:19 con «Editar» y «Publicar así». No se bloquea nada ni se avisa a nadie.
 */
export function usePausa() {
  const [pendiente, setPendiente] = useState<null | (() => void)>(null);

  /** Publica, o primero ofrece la pausa si el texto suena áspero. */
  const intentar = (texto: string, publicar: () => void) => {
    if (suenaAspero(texto)) setPendiente(() => publicar);
    else publicar();
  };

  const pausa = pendiente ? (
    <Pausa
      onEditar={() => setPendiente(null)}
      onPublicar={() => {
        const f = pendiente;
        setPendiente(null);
        f();
      }}
    />
  ) : null;

  return { intentar, pausa };
}

function Pausa({ onEditar, onPublicar }: { onEditar: () => void; onPublicar: () => void }) {
  const colors = useColors();
  return (
    <View style={[styles.caja, { backgroundColor: colors.warmSoft, borderColor: colors.warm }]} testID="pausa">
      <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>{PAUSA.titulo}</Text>
      <Text style={{ color: colors.text, fontFamily: serif, fontSize: 16, lineHeight: 23 }}>
        «{PAUSA.cita}» <Text style={{ color: colors.warm, fontWeight: '700', fontFamily: undefined, fontSize: 13 }}>{PAUSA.ref}</Text>
      </Text>
      <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 18 }}>
        {t('Del otro lado hay una persona que también busca a Dios. Puedes decir lo mismo con cariño.')}
      </Text>
      <View style={styles.botones}>
        <Pressable onPress={onEditar} accessibilityRole="button" style={[styles.boton, { backgroundColor: colors.warm }]} testID="pausa-editar">
          <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>{t('Editar')}</Text>
        </Pressable>
        <Pressable onPress={onPublicar} accessibilityRole="button" hitSlop={8} testID="pausa-publicar">
          <Text style={{ color: colors.muted, fontWeight: '700' }}>{t('Publicar así')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  caja: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 8 },
  botones: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 4 },
  boton: { borderRadius: 999, paddingHorizontal: 18, paddingVertical: 9 },
});
