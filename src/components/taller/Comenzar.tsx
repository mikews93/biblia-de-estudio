// Antes de crear un mensaje del Taller, elegir con qué pasaje (Mike, 2026-12-28, «Arranque nuevo completo»). El mensaje
// solo nace al elegirlo: tocar «+» y salir ya no deja borradores vacíos. Sugerencias de un toque, el buscador de
// siempre (cita o idea) y, para quien tiene un tema y no un pasaje, «Preparar un mensaje» con la IA.
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ChevronRightIcon, SparkIcon } from '@/components/icons';
import BuscarPasaje from '@/components/taller/BuscarPasaje';
import { Sheet } from '@/components/vivo/piezas';
import type { Book } from '@/lib/data';
import { type Pasaje, type Tipo, pasajeLabel, tipoInfo } from '@/lib/taller';
import { sugerencias } from '@/lib/tallerComenzar';
import { serif, useColors, useLastRead } from '@/lib/theme';
import { tocar } from '@/lib/toques';
import { navigate } from '@/lib/transition';

import { t as tr } from '@/lib/i18n';

type Props = { tipo: Tipo; books: Book[]; onElegir: (p: Pasaje) => void; onClose: () => void };

export default function Comenzar({ tipo, books, onElegir, onClose }: Props) {
  const colors = useColors();
  const ultima = useLastRead();
  const lista = useMemo(() => sugerencias(tipo, ultima), [tipo, ultima]);
  const info = tipoInfo(tipo);

  return (
    <Sheet kicker={tr(info.nombre).toUpperCase()} title={tr('¿Desde qué pasaje?')} onClose={onClose}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 560 }} contentContainerStyle={{ paddingBottom: 8 }}>
        <Text style={{ color: colors.muted, fontSize: 14.5, lineHeight: 21, marginBottom: 12 }}>
          {tr('Todo sale del texto. Elige uno para empezar; lo puedes cambiar después.')}
        </Text>
        {books.length > 0 && (
          <View style={[styles.grupo, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {lista.map((s, i) => (
              <Pressable
                key={`${s.pasaje.book}-${s.pasaje.chapter}-${s.pasaje.from ?? ''}`}
                onPress={() => {
                  tocar('taller', 'elegir-sugerido');
                  onElegir(s.pasaje);
                }}
                accessibilityRole="button"
                accessibilityHint={tr('Empieza el mensaje con este pasaje')}
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                  styles.fila,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                  (pressed || hovered) && { backgroundColor: colors.accentSoft },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontFamily: serif, fontSize: 18, fontWeight: '700' }}>{pasajeLabel(s.pasaje, books)}</Text>
                  <Text style={{ color: colors.muted, fontSize: 13, marginTop: 1 }}>{tr(s.motivo)}</Text>
                </View>
                <ChevronRightIcon color={colors.accent} size={18} />
              </Pressable>
            ))}
          </View>
        )}

        <View style={{ height: 20 }} />
        <BuscarPasaje
          books={books}
          pasaje={null}
          onElegir={(p) => {
            tocar('taller', 'elegir-buscado');
            onElegir(p);
          }}
        />

        <Pressable
          onPress={() => {
            tocar('taller', 'comenzar-preparar');
            onClose();
            navigate(() => router.push('/taller/preparar'), 'forward');
          }}
          accessibilityRole="link"
          style={({ pressed }) => [styles.preparar, { borderColor: colors.accent, backgroundColor: colors.accentSoft }, pressed && { opacity: 0.8 }]}
        >
          <SparkIcon color={colors.accent} size={18} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{tr('¿Tienes un tema y no el pasaje?')}</Text>
            <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2, lineHeight: 18 }}>
              {tr('Cuéntaselo a la IA: busca los pasajes y te escribe un borrador para revisar.')}
            </Text>
          </View>
          <ChevronRightIcon color={colors.accent} size={18} />
        </Pressable>
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  grupo: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  preparar: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, borderWidth: 1, padding: 14, marginTop: 20 },
});
