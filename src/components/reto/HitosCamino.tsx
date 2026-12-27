// Los hitos de un reto como un camino (Mike, 2026-12-27: «a la parte de los hitos se le puede dar más cariño»). Cada
// hito es un sello sobre una línea que baja: lo ganado queda encendido con su fecha, el siguiente se destaca con lo
// que falta y su arco, y lo que viene espera en línea punteada. En La Biblia en un año cada hito es una etapa de la
// historia con su sello (src/lib/sellosBibliaAnio.ts); en los demás retos, el primer paso, la semana, la mitad y el final.
import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import Sello from '@/components/Sello';
import { Aparecer, Boton, Tarjeta, espacio, radio, tipo } from '@/components/ds';
import type { Tint } from '@/lib/retos';
import type { Dibujo, Sello as SelloDef } from '@/lib/sellos';
import { type Colors, serif } from '@/lib/theme';

export type Hito = {
  /** Días (o lecturas) para alcanzarlo. */
  at: number;
  titulo: string;
  /** Dónde queda: «Génesis 50», «7 lecturas». */
  lugar: string;
  dibujo: Dibujo;
  logro?: string;
  versiculo?: SelloDef['versiculo'];
  /** Fecha en que se ganó el sello («AAAA-MM-DD»), si se sabe. */
  fecha?: string;
  /** Lo que regala esta etapa (src/lib/premiosBibliaAnio.ts). */
  regalo?: string;
};

/** Cuántos de los que vienen se ven sin abrir el camino entero. */
const A_LA_VISTA = 2;

const fechaCorta = (f: string) => {
  const [y, m, d] = f.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es', { day: 'numeric', month: 'long' });
};

export default function HitosCamino({
  hitos,
  hechos,
  unidad,
  tint,
  colors,
  conSellos,
  alTerminar,
}: {
  hitos: Hito[];
  /** Días (o lecturas) hechos. */
  hechos: number;
  /** «día» o «lectura», para «Te faltan 3 días». */
  unidad: 'día' | 'lectura';
  tint: Tint;
  colors: Colors;
  /** Los hitos son sellos de «Mis sellos»: se puede ir a verlos. */
  conSellos?: boolean;
  /** Lo que se ofrece al terminar, bajo el sello final (el certificado). */
  alTerminar?: ReactNode;
}) {
  const [todo, setTodo] = useState(false);
  const ganados = hitos.filter((h) => hechos >= h.at).length;
  const siguiente = hitos.findIndex((h) => hechos < h.at);
  const completo = ganados === hitos.length;
  const meta = hitos.at(-1);
  // Con el camino completo, el final se celebra arriba y las filas solo recuerdan cuándo
  const ultimo = completo ? -1 : ganados - 1;
  // El sello en el color del reto, para que el camino sea uno con el calendario
  const tinta = { ...colors, warm: tint.accent, warmSoft: tint.soft };
  const corte = siguiente === -1 ? hitos.length : siguiente + 1 + A_LA_VISTA;
  const visibles = todo ? hitos : hitos.slice(0, corte);
  const escondidos = hitos.length - visibles.length;
  const plural = (n: number) => (unidad === 'día' ? (n === 1 ? 'día' : 'días') : n === 1 ? 'lectura' : 'lecturas');

  return (
    <Tarjeta style={styles.tarjeta}>
      <View style={styles.cabeza}>
        <Text style={[tipo.nota, { color: colors.muted, flex: 1 }]}>
          {ganados === hitos.length
            ? '¡Todos los sellos del camino!'
            : ganados === 0
              ? `${hitos.length} sellos en el camino`
              : `${ganados} de ${hitos.length} sellos`}
        </Text>
        <View style={styles.puntos} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {hitos.map((h, i) => (
            <View
              key={h.at}
              style={[styles.punto, { backgroundColor: i < ganados ? tint.accent : i === siguiente ? tint.soft : colors.border }]}
            />
          ))}
        </View>
      </View>

      {completo && meta && (
        <Aparecer style={[styles.final, { backgroundColor: tint.soft }]}>
          <Sello dibujo={meta.dibujo} colors={tinta} size={104} ganado />
          <Text style={[tipo.sobretitulo, { color: tint.accent, marginTop: espacio.xs }]}>
            {meta.fecha ? `Terminado el ${fechaCorta(meta.fecha)}` : 'Camino completo'}
          </Text>
          <Text style={[tipo.titulo, { color: colors.text, textAlign: 'center' }]}>{meta.titulo}</Text>
          {meta.logro && <Text style={[tipo.cuerpo, { color: colors.text, textAlign: 'center' }]}>{meta.logro}</Text>}
          {meta.versiculo && (
            <Text style={[styles.citaFinal, { color: colors.text }]}>
              «{meta.versiculo.texto}»{'\n'}
              <Text style={[tipo.nota, { color: colors.muted, fontStyle: 'normal' }]}>{meta.versiculo.ref}</Text>
            </Text>
          )}
          {alTerminar}
        </Aparecer>
      )}

      {visibles.map((h, i) => {
        const ganado = hechos >= h.at;
        const esSiguiente = i === siguiente;
        const antes = i === 0 ? 0 : hitos[i - 1].at;
        const parte = esSiguiente ? Math.max(0, (hechos - antes) / (h.at - antes)) : 0;
        const faltan = h.at - hechos;
        const final = i === visibles.length - 1;
        const tramoLleno = hechos >= (hitos[i + 1]?.at ?? Infinity);
        return (
          <Aparecer key={h.at} retraso={Math.min(i, 6) * 40}>
            <View
              style={[styles.fila, esSiguiente && { backgroundColor: tint.soft, borderRadius: radio.campo }]}
              accessible
              accessibilityLabel={`${h.titulo}. ${h.lugar}. ${
                ganado ? `Ganado${h.fecha ? ` el ${fechaCorta(h.fecha)}` : ''}` : `Faltan ${faltan} ${plural(faltan)}`
              }`}
            >
              <View style={styles.riel}>
                <Sello dibujo={h.dibujo} colors={tinta} size={esSiguiente || h.at === hitos.at(-1)?.at ? 58 : 50} ganado={ganado} parte={parte} />
                {!final && (
                  <View
                    style={[
                      styles.tramo,
                      tramoLleno
                        ? { backgroundColor: tint.accent }
                        : { borderLeftWidth: 2, borderStyle: 'dashed', borderColor: ganado ? tint.accent : colors.border },
                    ]}
                  />
                )}
              </View>
              <View style={styles.texto}>
                <Text style={[tipo.sobretitulo, { color: ganado || esSiguiente ? tint.accent : colors.muted }]}>
                  {unidad === 'día' ? `Día ${h.at} · ${h.lugar}` : h.lugar}
                </Text>
                <Text
                  style={{
                    fontFamily: serif,
                    fontSize: esSiguiente ? 19 : 17,
                    lineHeight: esSiguiente ? 25 : 23,
                    fontWeight: '700',
                    color: ganado || esSiguiente ? colors.text : colors.muted,
                  }}
                >
                  {h.titulo}
                </Text>
                {ganado && (
                  <Text style={[tipo.nota, { color: colors.muted }]}>
                    {/* El último ganado cuenta lo que se logró; los de antes, solo cuándo, para que el camino no se alargue */}
                    {i === ultimo ? (h.logro ?? 'Alcanzado') : h.fecha ? '' : 'Alcanzado'}
                    {h.fecha ? `${i === ultimo ? ' · ' : ''}${fechaCorta(h.fecha)}` : ''}
                  </Text>
                )}
                {ganado && i === ultimo && h.versiculo && (
                  <Text style={[styles.cita, { color: colors.text, borderColor: tint.accent }]}>
                    «{h.versiculo.texto}» <Text style={[tipo.nota, { color: colors.muted, fontStyle: 'normal' }]}>{h.versiculo.ref}</Text>
                  </Text>
                )}
                {h.regalo && (!ganado || i === ultimo) && (
                  <Text
                    style={[tipo.nota, styles.regalo, { color: ganado || esSiguiente ? tint.accent : colors.muted }]}
                    numberOfLines={ganado || esSiguiente ? undefined : 2}
                  >
                    {ganado ? 'Ganaste: ' : 'Regalo: '}
                    <Text style={{ color: ganado || esSiguiente ? colors.text : colors.muted, fontWeight: '500' }}>{h.regalo}</Text>
                  </Text>
                )}
                {esSiguiente && (
                  <>
                    <Text style={[tipo.nota, { color: colors.text }]}>
                      {hechos === 0 ? 'Tu primer sello, con la primera lectura' : `Te ${faltan === 1 ? 'falta' : 'faltan'} ${faltan} ${plural(faltan)}`}
                    </Text>
                    <View style={[styles.barra, { backgroundColor: colors.border }]}>
                      <View style={[styles.lleno, { backgroundColor: tint.accent, width: `${Math.round(parte * 100)}%` }]} />
                    </View>
                  </>
                )}
              </View>
            </View>
          </Aparecer>
        );
      })}

      {(escondidos > 0 || todo || conSellos) && (
        <View style={styles.pie}>
          {(escondidos > 0 || todo) && (
            <Boton
              label={todo ? 'Ver menos' : `Ver el camino entero (${escondidos} más)`}
              variante="quieto"
              tamano="chico"
              onPress={() => setTodo((x) => !x)}
            />
          )}
          {conSellos && <Boton label="Mis sellos" variante="quieto" tamano="chico" rol="link" onPress={() => router.push('/sellos')} />}
        </View>
      )}
    </Tarjeta>
  );
}

const styles = StyleSheet.create({
  regalo: { fontWeight: '700' },
  tarjeta: { paddingHorizontal: espacio.s, paddingVertical: espacio.m, gap: 0 },
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, paddingHorizontal: espacio.xs, marginBottom: espacio.s },
  puntos: { flexDirection: 'row', gap: 3, flexWrap: 'wrap', justifyContent: 'flex-end', maxWidth: 140 },
  punto: { width: 7, height: 7, borderRadius: 4 },
  fila: { flexDirection: 'row', gap: espacio.s, paddingHorizontal: espacio.xs, paddingTop: espacio.xs },
  riel: { width: 58, alignItems: 'center' },
  tramo: { width: 2, flex: 1, minHeight: 14, marginVertical: 2 },
  texto: { flex: 1, gap: 3, paddingTop: 6, paddingBottom: espacio.m },
  final: { alignItems: 'center', gap: 4, borderRadius: radio.campo, padding: espacio.l, marginBottom: espacio.m, marginHorizontal: espacio.xxs },
  citaFinal: { fontFamily: serif, fontStyle: 'italic', fontSize: 17, lineHeight: 25, textAlign: 'center', marginTop: espacio.xs },
  cita: { fontFamily: serif, fontStyle: 'italic', fontSize: 15, lineHeight: 22, marginTop: 6, paddingLeft: 10, borderLeftWidth: 2 },
  barra: { height: 4, borderRadius: 2, overflow: 'hidden', marginTop: 6, maxWidth: 220 },
  lleno: { height: 4, borderRadius: 2 },
  pie: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.xs, justifyContent: 'center', marginTop: espacio.xs },
});
