import { useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Chips } from '@/components/comunidad/ui';
import { CloseIcon } from '@/components/icons';
import { APERTURA_LABEL, DINAMICAS, Dinamica, MOMENTOS, Momento, dinamica, pasosDe } from '@/lib/dinamicas';
import { dinamicaAlLlegar, dinamicaSugerida } from '@/lib/guion';
import { type Mensaje, type Seccion, actualizarSeccion } from '@/lib/taller';
import { serif, useColors } from '@/lib/theme';

import { t } from '@/lib/i18n';
/** Una dinámica con sus pasos. Compacta muestra solo el nombre y el resumen hasta que se abre. */
export function DinamicaCard({ d, compact, action }: { d: Dinamica; compact?: boolean; action?: { label: string; onPress: () => void } }) {
  const colors = useColors();
  const [open, setOpen] = useState(!compact);
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" aria-expanded={open}>
        <View style={styles.cardHead}>
          <Text style={[styles.name, { color: colors.text }]}>{d.nombre}</Text>
          <Text style={{ color: colors.muted }}>{open ? '−' : '+'}</Text>
        </View>
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>
          {d.minutos} min · {APERTURA_LABEL[d.apertura]} · {d.grupo}
        </Text>
        <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20, marginTop: 6 }}>{d.objetivo}</Text>
      </Pressable>
      {open && (
        <View style={{ marginTop: 8 }}>
          {d.pasos.map((p, i) => (
            <View key={i} style={styles.step}>
              <Text style={{ color: colors.accent, fontWeight: '700', width: 18 }}>{i + 1}</Text>
              <Text style={{ color: colors.text, flex: 1, fontSize: 14, lineHeight: 20 }}>{p}</Text>
            </View>
          ))}
          {d.encaja && <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 6 }}>Encaja con: {d.encaja}</Text>}
          {d.fuente && (
            <Pressable onPress={() => d.fuente?.url && Linking.openURL(d.fuente.url)} disabled={!d.fuente.url}>
              <Text style={{ color: d.fuente.url ? colors.accent : colors.muted, fontSize: 12, marginTop: 6 }}>
                Idea de: {d.fuente.nombre}
                {d.fuente.url ? ' ↗' : ''}
              </Text>
            </Pressable>
          )}
        </View>
      )}
      {action && (
        <Pressable onPress={action.onPress} style={[styles.use, { borderColor: colors.accent }]} accessibilityRole="button">
          <Text style={{ color: colors.accent, fontWeight: '700' }}>{action.label}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** El catálogo filtrado por momento del encuentro. */
export function Catalogo({ onPick, initial }: { onPick?: (d: Dinamica) => void; initial?: Momento }) {
  const [momento, setMomento] = useState<Momento | 'todas'>(initial ?? 'todas');
  const list = momento === 'todas' ? DINAMICAS : DINAMICAS.filter((d) => d.momento === momento);
  return (
    <View style={{ gap: 12 }}>
      <Chips
        options={[{ value: 'todas' as const, label: `Todas (${DINAMICAS.length})` }, ...MOMENTOS.map((m) => ({ value: m.momento, label: m.label }))]}
        value={momento}
        onChange={setMomento}
      />
      {list.map((d) => (
        <DinamicaCard key={d.id} d={d} compact action={onPick ? { label: 'Usar esta', onPress: () => onPick(d) } : undefined} />
      ))}
    </View>
  );
}

/** Elegir una dinámica para una parte: queda elegida (sale sola al llegar) con los pasos del catálogo. */
export function elegirDinamica(m: Pick<Mensaje, 'id' | 'tipo'>, s: Seccion, d: Dinamica) {
  actualizarSeccion(m.id, s.id, {
    dinamica: d.id,
    dinamicaElegida: true,
    // Los pasos que escribió la IA son de la dinámica que sugirió: con otra, los del catálogo.
    dinamicaPasos: d.id === s.dinamica ? s.dinamicaPasos : undefined,
    // En un encuentro la parte dura al menos lo que la dinámica; en un sermón los minutos son los de lo escrito.
    ...(m.tipo === 'encuentro' && { minutos: Math.max(s.minutos, d.minutos) }),
  });
}

/** Quitar la dinámica de una parte: ya no sale ni se sugiere. */
export function quitarDinamica(m: Pick<Mensaje, 'id'>, s: Seccion) {
  actualizarSeccion(m.id, s.id, { dinamica: undefined, dinamicaPasos: undefined, dinamicaElegida: undefined });
}

/**
 * La dinámica de una parte, en el Taller: cuál es, si la eligió la persona o la sugirió la IA (y entonces no sale sola
 * al presentar) y los botones para usarla, cambiarla o quitarla. Sin dinámica, un botón discreto para añadir una.
 */
export function DinamicaDeParte({ m, s, momento }: { m: Pick<Mensaje, 'id' | 'tipo'>; s: Seccion; momento?: Momento }) {
  const colors = useColors();
  const [eligiendo, setEligiendo] = useState(false);
  const [abierta, setAbierta] = useState(false);
  const d = dinamica(s.dinamica);
  const picker = eligiendo && (
    <DinamicaPicker
      initial={momento}
      onPick={(n) => {
        elegirDinamica(m, s, n);
        setEligiendo(false);
      }}
      onClear={d ? () => (quitarDinamica(m, s), setEligiendo(false)) : undefined}
      onClose={() => setEligiendo(false)}
    />
  );
  if (!d) {
    return (
      <>
        <Pressable
          onPress={() => setEligiendo(true)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.anadir, { borderColor: colors.border }, pressed && { opacity: 0.7 }]}
        >
          <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 14 }}>{t('+ Añadir dinámica')}</Text>
          {m.tipo !== 'encuentro' && <Text style={{ color: colors.muted, fontSize: 13 }}>opcional</Text>}
        </Pressable>
        {picker}
      </>
    );
  }
  const sale = dinamicaAlLlegar(m, s);
  const sugerida = dinamicaSugerida(m, s);
  const pasos = pasosDe(s) ?? [];
  return (
    <View style={[styles.parte, { borderColor: sugerida ? colors.border : colors.accent, backgroundColor: sale ? colors.accentSoft : colors.surface }]}>
      <View style={styles.parteHead}>
        <Text style={[styles.kicker, { color: colors.muted }]}>DINÁMICA · {d.minutos} MIN</Text>
        <View style={[styles.estado, { backgroundColor: sale ? colors.accent : colors.background, borderColor: sale ? colors.accent : colors.border }]}>
          <Text style={{ color: sale ? colors.background : colors.muted, fontSize: 11.5, fontWeight: '700' }}>
            {sale ? t('Sale sola al llegar') : sugerida ? t('Sugerida por la IA') : t('Solo si la muestras')}
          </Text>
        </View>
      </View>
      <Pressable onPress={() => setAbierta(!abierta)} accessibilityRole="button" aria-expanded={abierta}>
        <Text style={[styles.name, { color: colors.text, marginTop: 6 }]}>{d.nombre}</Text>
        <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20, marginTop: 4 }}>{d.objetivo}</Text>
        <Text style={{ color: colors.accent, fontSize: 13, fontWeight: '700', marginTop: 6 }}>
          {abierta ? t('Ocultar los pasos') : t('Ver los {length} pasos', { length: pasos.length })}
        </Text>
      </Pressable>
      {abierta &&
        pasos.map((p, i) => (
          <View key={i} style={styles.step}>
            <Text style={{ color: colors.accent, fontWeight: '700', width: 18 }}>{i + 1}</Text>
            <Text style={{ color: colors.text, flex: 1, fontSize: 14, lineHeight: 20 }}>{p}</Text>
          </View>
        ))}
      {!sale && (
        <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 8 }}>
          {sugerida
            ? t('La IA la propuso para esta parte. No aparece en las pantallas de nadie a menos que la elijas aquí o la muestres tú al presentar.')
            : t('Al presentar la verás en tus notas y sale en las pantallas solo cuando la muestres.')}
        </Text>
      )}
      <View style={styles.botones}>
        {!sale && (
          <Pressable
            onPress={() => elegirDinamica(m, s, d)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.boton, { backgroundColor: colors.accent, borderColor: colors.accent }, pressed && { opacity: 0.85 }]}
          >
            <Text style={{ color: colors.background, fontWeight: '700', fontSize: 13.5 }}>{t('Usar esta')}</Text>
          </Pressable>
        )}
        <Pressable
          onPress={() => setEligiendo(true)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.boton, { borderColor: colors.accent }, pressed && { opacity: 0.7 }]}
        >
          <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13.5 }}>{t('Cambiar')}</Text>
        </Pressable>
        <Pressable
          onPress={() => quitarDinamica(m, s)}
          accessibilityRole="button"
          accessibilityLabel={t('Quitar la dinámica {nombre}', { nombre: d.nombre })}
          style={({ pressed }) => [styles.boton, { borderColor: colors.border }, pressed && { opacity: 0.7 }]}
        >
          <Text style={{ color: colors.muted, fontWeight: '700', fontSize: 13.5 }}>{t('Quitar')}</Text>
        </Pressable>
      </View>
      {picker}
    </View>
  );
}

/** Ventana para elegir la dinámica de una parte del encuentro. */
export function DinamicaPicker({ onPick, onClear, onClose, initial }: { onPick: (d: Dinamica) => void; onClear?: () => void; onClose: () => void; initial?: Momento }) {
  const colors = useColors();
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={{ height: '8%', minHeight: 32 }} onPress={onClose} accessibilityLabel={t('Cerrar')} />
        <View style={[styles.sheet, { backgroundColor: colors.background, borderColor: colors.border }]}>
          <View style={styles.sheetHead}>
            <Text style={[styles.sheetTitle, { color: colors.text }]}>{t('Elegir dinámica')}</Text>
            {onClear && (
              <Pressable onPress={onClear} hitSlop={8} style={{ marginRight: 16 }}>
                <Text style={{ color: colors.muted }}>{t('Sin dinámica')}</Text>
              </Pressable>
            )}
            <Pressable onPress={onClose} hitSlop={12} accessibilityLabel={t('Cerrar')}>
              <CloseIcon color={colors.muted} size={22} />
            </Pressable>
          </View>
          <Text style={{ color: colors.muted, paddingHorizontal: 20, marginBottom: 8 }}>{t('Todas se hacen sin materiales.')}</Text>
          <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: 40 }}>
            <Catalogo onPick={onPick} initial={initial} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontFamily: serif, fontSize: 18, fontWeight: '700', flex: 1 },
  step: { flexDirection: 'row', gap: 6, marginTop: 6 },
  parte: { borderRadius: 14, borderWidth: 1, padding: 14 },
  parteHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  estado: { borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 8, paddingVertical: 3 },
  botones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  boton: { borderWidth: 1.5, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 7 },
  anadir: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  use: { alignSelf: 'flex-start', borderWidth: 1.5, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 6, marginTop: 10 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    flex: 1,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
    overflow: 'hidden',
  },
  sheetHead: { flexDirection: 'row', alignItems: 'center', padding: 20, paddingBottom: 6 },
  sheetTitle: { fontFamily: serif, fontSize: 22, fontWeight: '700', flex: 1 },
});
