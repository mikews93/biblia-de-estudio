import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { type Seccion, type UsoClaves, secciones, sinUso, usoPorClave } from '@/lib/funcionesUso';
import { Colors, isDark, serif } from '@/lib/theme';

const n = (x: number) => x.toLocaleString('es');
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fecha = (iso: string) => {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MESES[m - 1]}`;
};
const VISIBLES = 8;
/** Cuántas cosas sin uso se ven por sección antes de «+N más». */
const CHIPS = 10;

/**
 * /cuidar → Uso: cada función, botón y pantalla de más a menos usada, con lo que nadie tocó marcado, para decidir
 * qué reacomodar o quitar. Personas al día, sin nombres y sin quienes cuidan (src/lib/funcionesUso.ts).
 */
export default function FuncionesCuidar({ colors }: { colors: Colors }) {
  const [dias, setDias] = useState<7 | 30>(30);
  const [data, setData] = useState<UsoClaves | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [verNadie, setVerNadie] = useState(false);
  useEffect(() => {
    usoPorClave(dias)
      .then((d) => (setData(d), setError(null)))
      .catch((e: Error) => setError(e.message || 'No se pudo cargar'));
  }, [dias]);

  const card = [styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, !isDark(colors) && styles.sombra];
  if (!data || data.dias !== dias) {
    return (
      <View style={card}>
        {error ? <Text style={{ color: colors.muted }}>{error}</Text> : <ActivityIndicator color={colors.accent} style={{ alignSelf: 'flex-start' }} />}
      </View>
    );
  }

  const secs = secciones(data);
  const nadie = sinUso(secs);
  const total = nadie.reduce((t, g) => t + g.filas.length, 0);
  const funciones = secs.find((s) => s.id === 'funciones');
  const top = funciones?.filas.filter((f) => f.n > 0).slice(0, 5) ?? [];

  return (
    <View style={{ gap: 14 }} testID="cuidar-funciones">
      <View style={styles.cabeza}>
        <View style={{ flex: 1, minWidth: 200 }}>
          <Text style={[styles.titulo, { color: colors.text }]}>Qué se usa en Zarza</Text>
          <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 18, marginTop: 2 }}>
            Personas al día, sin nombres y sin quienes cuidan.{data.desde ? ` Cuenta desde el ${fecha(data.desde)}.` : ''}
          </Text>
        </View>
        <View style={[styles.selector, { backgroundColor: colors.surface, borderColor: colors.border }]} accessibilityRole="tablist">
          {([7, 30] as const).map((d) => (
            <Pressable key={d} onPress={() => setDias(d)} accessibilityRole="tab" aria-selected={d === dias} style={[styles.opcion, d === dias && { backgroundColor: colors.accent }]}>
              <Text style={{ color: d === dias ? colors.surface : colors.text, fontWeight: '700', fontSize: 13 }}>{d} días</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={[card, { backgroundColor: colors.warmSoft, borderColor: colors.warm }]} testID="funciones-decidir">
        <Text style={[styles.kicker, { color: colors.text }]}>PARA DECIDIR</Text>
        {top.length > 0 && (
          <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20, marginTop: 10 }}>
            <Text style={{ fontWeight: '700' }}>Lo más usado: </Text>
            {top.map((f) => `${f.label} (${n(f.n)})`).join(', ')}.
          </Text>
        )}
        <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20, marginTop: 8 }}>
          {total
            ? `${total} ${total === 1 ? 'cosa no la usó' : 'cosas no las usó'} nadie en ${dias} días. Son candidatas a esconder, mover o quitar:`
            : 'Todo lo que ya se cuenta lo usó alguien en este tiempo.'}
        </Text>
        {nadie.map((g) => (
          <View key={g.seccion} style={{ marginTop: 10 }}>
            <Text style={[styles.kicker, { color: colors.muted }]}>{g.seccion.toUpperCase()}</Text>
            <View style={styles.chips}>
              {(verNadie ? g.filas : g.filas.slice(0, CHIPS)).map((f) => (
                <View key={f.clave} style={[styles.chip, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Text style={{ color: colors.text, fontSize: 12.5 }}>{f.label}</Text>
                </View>
              ))}
              {!verNadie && g.filas.length > CHIPS && (
                <Pressable onPress={() => setVerNadie(true)} accessibilityRole="button" style={[styles.chip, { borderColor: colors.warm }]}>
                  <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '700' }}>+{g.filas.length - CHIPS} más</Text>
                </Pressable>
              )}
            </View>
          </View>
        ))}
        <Text style={[styles.nota, { color: colors.muted, marginTop: 10 }]}>
          Una sección con todo en 0 aún no se cuenta: empieza al publicar la versión que la mide.
        </Text>
      </View>

      {secs.map((s) => (
        <SeccionCard key={s.id} s={s} dias={dias} colors={colors} card={card} />
      ))}
    </View>
  );
}

function SeccionCard({ s, dias, colors, card }: { s: Seccion; dias: number; colors: Colors; card: StyleProp<ViewStyle> }) {
  const [todas, setTodas] = useState(false);
  const max = Math.max(1, ...s.filas.map((f) => f.n));
  const filas = todas ? s.filas : s.filas.slice(0, VISIBLES);
  return (
    <View style={card} testID={`funciones-${s.id}`}>
      <Text style={[styles.kicker, { color: colors.muted }]}>{s.titulo.toUpperCase()}</Text>
      <Text style={[styles.nota, { color: colors.muted }]}>{s.detalle}</Text>
      {s.total === 0 ? (
        <Text style={{ color: colors.muted, fontSize: 13.5, marginTop: 12 }}>Aún sin datos: se empieza a contar al publicar.</Text>
      ) : (
        <View style={{ gap: 9, marginTop: 12 }}>
          {filas.map((f) => {
            const cambio = f.antes ? Math.round(((f.n - f.antes) / f.antes) * 100) : null;
            return (
              <View key={f.clave} accessibilityLabel={`${f.label}: ${f.n}`}>
                <View style={styles.fila}>
                  <Text style={{ color: f.n ? colors.text : colors.muted, fontSize: 13.5, flex: 1 }} numberOfLines={1}>
                    {f.label}
                  </Text>
                  <Text style={{ color: f.n ? colors.text : colors.muted, fontWeight: '700', fontSize: 13.5 }}>{f.n ? n(f.n) : 'nadie'}</Text>
                  <Text style={{ color: cambio === null ? colors.muted : cambio >= 0 ? colors.accent : colors.warm, fontSize: 12, width: 52, textAlign: 'right' }}>
                    {cambio === null ? '' : `${cambio >= 0 ? '+' : ''}${cambio} %`}
                  </Text>
                </View>
                <View style={[styles.pista, { backgroundColor: colors.accentSoft }]}>
                  <View style={[styles.barra, { width: `${f.n ? Math.max(2, (f.n / max) * 100) : 0}%`, backgroundColor: colors.accent }]} />
                </View>
              </View>
            );
          })}
          {s.filas.length > VISIBLES && (
            <Pressable onPress={() => setTodas(!todas)} accessibilityRole="button" style={{ alignSelf: 'flex-start', marginTop: 4 }}>
              <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13.5 }}>{todas ? 'Ver menos' : `Ver las ${s.filas.length}`}</Text>
            </Pressable>
          )}
          <Text style={[styles.nota, { color: colors.muted }]}>El % compara con los {dias} días de antes.</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 18 },
  sombra: { boxShadow: '0 1px 2px rgba(60, 40, 20, 0.05), 0 6px 20px rgba(60, 40, 20, 0.05)' },
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 4 },
  titulo: { fontFamily: serif, fontSize: 22, fontWeight: '700' },
  selector: { flexDirection: 'row', borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 3, gap: 3 },
  opcion: { borderRadius: 15, paddingHorizontal: 12, paddingVertical: 6 },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.3 },
  nota: { fontSize: 12.5, lineHeight: 17, marginTop: 4 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pista: { height: 7, borderRadius: 4, overflow: 'hidden', marginTop: 4 },
  barra: { height: '100%', borderRadius: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  chip: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 10, paddingVertical: 5 },
});
