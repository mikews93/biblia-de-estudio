import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Barras, Deslizador } from '@/components/Ambiente';
import Appear from '@/components/Appear';
import Caratula from '@/components/Caratula';
import { CheckIcon, CloseIcon, HeartIcon, MusicIcon, PauseIcon, PlayIcon, ShuffleIcon } from '@/components/icons';
import {
  PISTAS,
  PISTAS_DIARIAS,
  otraAlAzar,
  pistaDelDia,
  playAmbiente,
  saveVolumen,
  setAuto,
  setFija,
  setVolumen,
  stopAmbiente,
  useAmbiente,
} from '@/lib/ambiente';
import { fechaLocal } from '@/lib/rachaTexto';
import { Colors, serif } from '@/lib/theme';

import { t } from '@/lib/i18n';

/**
 * La música del devocional en una pastilla: carátula pequeña, nombre y las barras que respiran. Al tocarla se abre la
 * hoja con carátulas (MusicaHoja). Apagada dice «Música» con su ícono.
 */
export function MusicaPildora({ colors, claro }: { colors: Colors; claro?: boolean }) {
  const { sonando, elegida } = useAmbiente();
  const [open, setOpen] = useState(false);
  const pista = PISTAS.find((p) => p.id === sonando);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={pista ? t('Música: {nombre}. Cambiar o apagar', { nombre: pista.nombre }) : t('Poner música')}
        style={({ pressed }) => [
          styles.pill,
          { backgroundColor: claro ? 'rgba(255,255,255,0.14)' : colors.surface, borderColor: claro ? 'transparent' : colors.border },
          pressed && { opacity: 0.75 },
        ]}
      >
        {pista ? <Caratula id={pista.id} size={28} radius={7} /> : <MusicIcon color={colors.muted} size={16} />}
        <View>
          <Text style={[styles.pillText, { color: pista ? colors.text : colors.muted }]} numberOfLines={1}>
            {pista ? pista.nombre : t('Música')}
          </Text>
          {pista && <Text style={[styles.pillSub, { color: colors.muted }]}>{t('Música de hoy')}</Text>}
        </View>
        {pista && <Barras color={colors.warm} size={12} />}
      </Pressable>
      {open && <MusicaHoja colors={colors} onClose={() => setOpen(false)} ultima={elegida} />}
    </>
  );
}

/** La música de hoy: carátula grande, otra al azar, pausa, dejarla fija, volumen y las demás en fila. */
export function MusicaHoja({ colors, onClose, ultima }: { colors: Colors; onClose: () => void; ultima?: string }) {
  const { sonando, volumen, auto, fija } = useAmbiente();
  const delDia = pistaDelDia(fechaLocal());
  const actual = PISTAS.find((p) => p.id === (sonando ?? fija ?? ultima)) ?? delDia;
  const esDelDia = actual.id === delDia.id && !fija;
  const favorita = fija === actual.id;

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('Cerrar música')} />
      <Appear style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.head}>
          <Text style={[styles.kicker, { color: colors.muted }]}>{esDelDia ? t('La música de hoy') : t('Música')}</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Cerrar')}>
            <CloseIcon color={colors.muted} size={20} />
          </Pressable>
        </View>

        <View style={styles.now}>
          <Caratula id={actual.id} size={112} radius={18} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
              {actual.nombre}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 18 }} numberOfLines={2}>
              {actual.detalle}
            </Text>
            <View style={styles.controls}>
              <Redondo
                label={t('Otra al azar')}
                onPress={() => playAmbiente(otraAlAzar(actual.id).id)}
                colors={colors}
              >
                <ShuffleIcon color={colors.text} size={18} />
              </Redondo>
              <Redondo
                label={sonando ? t('Pausar') : t('Sonar')}
                onPress={() => (sonando ? stopAmbiente() : playAmbiente(actual.id))}
                colors={colors}
                grande
              >
                {sonando ? <PauseIcon color={colors.background} size={20} /> : <PlayIcon color={colors.background} size={20} />}
              </Redondo>
              <Redondo
                label={favorita ? t('Quitar como fija') : t('Dejar siempre esta')}
                onPress={() => setFija(favorita ? null : actual.id)}
                colors={colors}
                activo={favorita}
              >
                <HeartIcon color={favorita ? colors.warm : colors.text} filled={favorita} size={18} />
              </Redondo>
            </View>
          </View>
        </View>

        <View style={[styles.volRow, { opacity: sonando ? 1 : 0.55 }]}>
          <Text style={[styles.small, { color: colors.muted }]}>{t('Volumen')}</Text>
          <Deslizador value={volumen} onChange={setVolumen} onEnd={saveVolumen} colors={colors} />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {PISTAS_DIARIAS.map((p) => {
            const on = sonando === p.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => (on ? stopAmbiente() : playAmbiente(p.id))}
                accessibilityRole="button"
                aria-selected={on}
                accessibilityLabel={`${p.nombre}${on ? '. Sonando' : ''}`}
                style={({ pressed }) => [styles.tile, pressed && { opacity: 0.75 }]}
              >
                <View style={[styles.cover, on && { borderColor: colors.warm }]}>
                  <Caratula id={p.id} size={76} radius={14} />
                  {on && (
                    <View style={styles.playing}>
                      <Barras color="#fff" size={18} />
                    </View>
                  )}
                  {p.nueva && !on && (
                    <View style={[styles.badge, { backgroundColor: colors.warm }]}>
                      <Text style={[styles.badgeText, { color: colors.background }]}>{t('NUEVA')}</Text>
                    </View>
                  )}
                </View>
                <Text style={[styles.tileName, { color: on ? colors.warm : colors.text }]} numberOfLines={1}>
                  {p.nombre}
                </Text>
                {p.id === delDia.id && <Text style={[styles.tileHint, { color: colors.muted }]}>{t('De hoy')}</Text>}
              </Pressable>
            );
          })}
        </ScrollView>

        <Pressable
          onPress={() => setAuto(!auto)}
          accessibilityRole="checkbox"
          aria-checked={auto}
          style={({ pressed }) => [styles.check, pressed && { opacity: 0.7 }]}
        >
          <View style={[styles.box, { borderColor: auto ? colors.warm : colors.border, backgroundColor: auto ? colors.warm : 'transparent' }]}>
            {auto && <CheckIcon color={colors.background} size={13} strokeWidth={2.6} />}
          </View>
          <Text style={{ color: colors.text, fontSize: 14, flex: 1 }}>{t('Empezar sola al abrir el devocional')}</Text>
        </Pressable>
        <Text style={[styles.small, { color: colors.muted, lineHeight: 17 }]}>
          {fija
            ? t('Siempre suena {nombre}. Quita el corazón para volver a una distinta cada día.', { nombre: PISTAS.find((p) => p.id === fija)?.nombre ?? '' })
            : t('Cada día suena una distinta. Toca el corazón para dejar siempre la misma.')}
        </Text>
      </Appear>
    </Modal>
  );
}

function Redondo({
  children,
  label,
  onPress,
  colors,
  grande,
  activo,
}: {
  children: React.ReactNode;
  label: string;
  onPress: () => void;
  colors: Colors;
  grande?: boolean;
  activo?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [
        styles.round,
        grande
          ? { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.warm }
          : { borderColor: activo ? colors.warm : colors.border, borderWidth: 1, backgroundColor: activo ? colors.warmSoft : 'transparent' },
        pressed && { opacity: 0.7 },
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pillSub: { fontSize: 10.5, marginTop: -1 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    height: 32,
    paddingLeft: 5,
    paddingRight: 11,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: 190,
  },
  pillText: { fontSize: 12.5, fontWeight: '700', flexShrink: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    position: 'absolute',
    bottom: 24,
    alignSelf: 'center',
    width: 460,
    maxWidth: '94%',
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 14,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kicker: { fontSize: 11.5, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  now: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  name: { fontFamily: serif, fontSize: 22, fontWeight: '700' },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  round: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  volRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  small: { fontSize: 12.5, fontWeight: '600' },
  row: { gap: 12, paddingRight: 4 },
  tile: { width: 80, gap: 5 },
  cover: { borderRadius: 16, borderWidth: 2, borderColor: 'transparent', padding: 0, overflow: 'hidden' },
  playing: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 5, left: 5, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
  badgeText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.6 },
  tileName: { fontSize: 12, fontWeight: '700' },
  tileHint: { fontSize: 10.5, marginTop: -3 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  box: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
