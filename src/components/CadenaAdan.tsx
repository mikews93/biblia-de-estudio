// La cadena de años de Adán a Jesús (src/lib/desdeAdan.ts): un riel vertical, con el espacio entre pasos según los
// años que pasan, cada salto con sus versículos y un aviso donde la cuenta se discute. Cada paso lleva a su época en
// la línea de tiempo (/historia?periodo=…).
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ChevronRightIcon } from '@/components/icons';
import { type Paso, añoHistoria, reyesDeJuda } from '@/lib/desdeAdan';
import { type Colors, serif } from '@/lib/theme';
import { navigate } from '@/lib/transition';

const fmt = (n: number) => n.toLocaleString('es');
const ac = (y: number) => (y < 0 ? `${fmt(-y)} a.C.` : `${fmt(y)} d.C.`);

export default function CadenaAdan({
  pasos,
  colors,
  etiqueta,
  abrir,
  ancho,
}: {
  pasos: Paso[];
  colors: Colors;
  etiqueta: (ref: string) => string;
  abrir: (ref: string) => void;
  ancho: boolean;
}) {
  const [reyes, setReyes] = useState(false);
  const irA = (periodo: string) => navigate(() => router.push(`/historia?periodo=${periodo}` as never), 'forward');
  return (
    <View>
      {pasos.map((p, i) => {
        const antes = pasos[i - 1];
        const años = antes ? p.adan - antes.adan : 0;
        const hueco = antes ? Math.min(130, 14 + años * 0.07) : 0;
        const fecha = p.adan >= 1948 ? `${p.historia ? '' : 'c. '}${ac(añoHistoria(p.adan))}` : undefined;
        return (
          <View key={p.id}>
            {antes && (
              <View style={[styles.hueco, { height: hueco }]}>
                <View style={[styles.riel, { backgroundColor: p.historia ? colors.border : `${colors.warm}80` }, p.historia && styles.rielPunteado]} />
                <View style={[styles.saltoPill, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <Text style={[styles.saltoTxt, { color: colors.muted }]}>+{fmt(años)} años</Text>
                </View>
              </View>
            )}
            <View style={styles.paso}>
              {pasos.length > 1 && (
                <View
                  style={[
                    styles.riel,
                    { backgroundColor: pasos[i + 1]?.historia ? colors.border : `${colors.warm}80` },
                    i === 0 && { top: 22 },
                    i === pasos.length - 1 && { bottom: undefined, height: 22, backgroundColor: colors.border },
                  ]}
                />
              )}
              <View style={styles.columnaPunto}>
                <View
                  style={[
                    styles.punto,
                    p.historia
                      ? { borderColor: colors.muted, backgroundColor: colors.background }
                      : { borderColor: colors.warm, backgroundColor: colors.warm },
                  ]}
                />
              </View>
              <View style={[styles.tarjeta, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.cabeza}>
                  <Text style={[styles.año, { color: p.historia ? colors.text : colors.warm }, ancho && { fontSize: 22 }]}>
                    Año {fmt(p.adan)}
                  </Text>
                  {!!fecha && <Text style={[styles.fecha, { color: colors.muted }]}>{fecha}</Text>}
                </View>
                <Text style={[styles.titulo, { color: colors.text }]}>{p.titulo}</Text>
                <Text style={[styles.salto, { color: colors.muted }]}>{p.salto}</Text>
                <View style={styles.citas}>
                  {p.citas.map((c) => (
                    <Pressable
                      key={c.ref}
                      onPress={() => abrir(c.ref)}
                      style={({ pressed }) => [styles.cita, { borderColor: colors.border }, pressed && { opacity: 0.7 }]}
                    >
                      <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '600' }}>{etiqueta(c.ref)} ›</Text>
                    </Pressable>
                  ))}
                </View>
                {p.id === 'caida' && (
                  <>
                    <Pressable onPress={() => setReyes(!reyes)} hitSlop={6} style={{ marginTop: 10 }}>
                      <Text style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }}>
                        {reyes ? 'Ocultar los reyes' : `Ver los ${reyesDeJuda().length} reyes de Judá ›`}
                      </Text>
                    </Pressable>
                    {reyes && (
                      <View style={styles.reyes}>
                        {reyesDeJuda().map((r) => (
                          <Pressable
                            key={r.nombre}
                            onPress={() => abrir(r.cita.ref)}
                            style={({ pressed }) => [styles.rey, { borderColor: colors.border, backgroundColor: colors.background }, pressed && { opacity: 0.7 }]}
                          >
                            <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{r.nombre}</Text>
                            <Text style={{ color: colors.muted, fontSize: 12, marginLeft: 5 }}>
                              {r.años < 1 ? '3 meses' : `${r.años} ${r.años === 1 ? 'año' : 'años'}`}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    )}
                  </>
                )}
                {!!p.aviso && (
                  <View style={[styles.aviso, { backgroundColor: colors.warmSoft }]}>
                    <Text style={[styles.avisoKicker, { color: colors.warm }]}>SE DISCUTE</Text>
                    <Text style={{ color: colors.text, fontSize: 13.5, lineHeight: 19 }}>{p.aviso}</Text>
                  </View>
                )}
                {!!p.periodo && p.periodo !== 'origenes' && (
                  <Pressable onPress={() => irA(p.periodo!)} style={({ pressed }) => [styles.linea, pressed && { opacity: 0.7 }]} hitSlop={4}>
                    <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '600' }}>Ver en la línea de tiempo</Text>
                    <ChevronRightIcon color={colors.muted} size={15} />
                  </Pressable>
                )}
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const PUNTO = 14;
const COL = 26;

const styles = StyleSheet.create({
  hueco: { marginLeft: 0, justifyContent: 'center' },
  riel: { position: 'absolute', left: COL / 2 - 1, top: 0, bottom: 0, width: 2, borderRadius: 1 },
  rielPunteado: { opacity: 0.9 },
  saltoPill: { marginLeft: COL + 10, alignSelf: 'flex-start', borderWidth: 1, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  saltoTxt: { fontSize: 11.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  paso: { flexDirection: 'row', alignItems: 'flex-start' },
  columnaPunto: { width: COL, alignItems: 'center', paddingTop: 16 },
  punto: { width: PUNTO, height: PUNTO, borderRadius: PUNTO / 2, borderWidth: 2.5 },
  tarjeta: { flex: 1, borderWidth: 1, borderRadius: 16, padding: 14, marginLeft: 10 },
  cabeza: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 10 },
  año: { fontSize: 19, fontWeight: '800', fontVariant: ['tabular-nums'] },
  fecha: { fontSize: 13, fontWeight: '600' },
  titulo: { fontSize: 17, fontFamily: serif, fontWeight: '600', marginTop: 2 },
  salto: { fontSize: 14, lineHeight: 20, marginTop: 4 },
  citas: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  cita: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4 },
  reyes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  rey: { flexDirection: 'row', alignItems: 'baseline', borderWidth: 1, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 5 },
  aviso: { borderRadius: 12, padding: 11, marginTop: 10 },
  avisoKicker: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2, marginBottom: 3 },
  linea: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 10, alignSelf: 'flex-start' },
});
