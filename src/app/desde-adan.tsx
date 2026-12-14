// /desde-adan?p=matusalen: las vidas de Adán a José en una misma regla de años contados desde Adán (Génesis 5 y 11,
// texto masorético). Se abre desde «Los orígenes» de la línea de tiempo (/historia). Cada barra es una vida; tocarla
// marca con quién coincidió, y cada cifra lleva a su versículo. Pensada también para verse bien en vertical.
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import CadenaAdan from '@/components/CadenaAdan';
import { ChevronRightIcon } from '@/components/icons';
import { type Book, formatRef, getBooks, load } from '@/lib/data';
import {
  DILUVIO,
  DILUVIO_REF,
  FUENTE_ANNO,
  NOTA_ABRAHAM,
  type Vida,
  cadenaDesdeAdan,
  coinciden,
  contemporaneos,
  hallazgosDesdeAdan,
  nacidoHoy,
  vidasDesdeAdan,
} from '@/lib/desdeAdan';
import type { Edades } from '@/lib/patrones';
import { verseHref } from '@/lib/routes';
import { type Colors, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

const MARCAS = [0, 500, 1000, 1500, 2000];

export default function DesdeAdan() {
  const colors = useColors();
  const params = useLocalSearchParams<{ p?: string; ver?: string }>();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [cadenaY, setCadenaY] = useState(0);
  const { width } = useWindowDimensions();
  const ancho = width >= 760;
  const lado = width >= 1180;
  const [vidas, setVidas] = useState<Vida[] | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [fallo, setFallo] = useState(false);
  const [sel, setSel] = useState<string | undefined>(params.p ?? 'matusalen');
  const [chartW, setChartW] = useState(0);

  useEffect(() => {
    load<Edades>('descubrir/edades.json').then(
      (d) => setVidas(vidasDesdeAdan(d)),
      () => setFallo(true),
    );
    getBooks().then(setBooks, () => {});
  }, []);

  const elegida = vidas?.find((v) => v.id === sel);
  const conocio = useMemo(() => (elegida && vidas ? contemporaneos(elegida, vidas) : []), [elegida, vidas]);
  const hallazgos = useMemo(() => (vidas ? hallazgosDesdeAdan(vidas) : []), [vidas]);
  const pasos = useMemo(() => (vidas ? cadenaDesdeAdan(vidas) : []), [vidas]);

  // /desde-adan?ver=cadena: abre en la cadena de Adán a Jesús
  useEffect(() => {
    if (params.ver === 'cadena' && cadenaY) scroll.current?.scrollTo({ y: cadenaY - 12, animated: false });
  }, [params.ver, cadenaY]);

  const etiqueta = (ref: string) => (books.length ? formatRef(ref, books) : ref);
  const abrir = (ref: string) => {
    const [b, c, v] = ref.split('.');
    navigate(() => router.push(verseHref(b, Number(c), Number(v)) as never), 'forward');
  };

  // Medidas de la gráfica
  const NOMBRE = ancho ? 108 : 80;
  const DERECHA = ancho ? 44 : 36;
  const FILA = ancho ? 30 : 25;
  const fin = vidas ? Math.max(...vidas.map((v) => v.muere)) : 2400;
  const util = Math.max(1, chartW - NOMBRE - DERECHA);
  const X = (año: number) => NOMBRE + (año / fin) * util;

  const estado = (v: Vida) => (!elegida ? 'normal' : v === elegida ? 'elegida' : coinciden(v, elegida) > 0 ? 'conocio' : 'lejos');

  return (
    <ScrollView ref={scroll} style={{ backgroundColor: colors.background }} contentContainerStyle={[styles.content, ancho && styles.contentAncho]}>
      <Stack.Screen options={{ title: 'Desde Adán' }} />

      <Text style={[styles.kicker, { color: colors.warm }]}>LOS ORÍGENES · GÉNESIS 5 Y 11</Text>
      <Text style={[styles.titulo, { color: colors.text }, ancho && { fontSize: 32, lineHeight: 38 }]}>Vidas que se cruzan, de Adán a José</Text>
      <Text style={[styles.sub, { color: colors.muted }]}>
        Cada barra es una vida, en años contados desde Adán. Toca un nombre para ver a quién alcanzó a conocer.
      </Text>

      <View style={lado && styles.columnas}>
        <View
          onLayout={(e) => setChartW(e.nativeEvent.layout.width)}
          style={[lado && { flex: 1 }, styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          {!vidas || !chartW ? (
            <View
              style={{
                height: 320,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {fallo ? <Text style={{ color: colors.muted }}>No se pudieron cargar las edades.</Text> : <ActivityIndicator color={colors.muted} />}
            </View>
          ) : (
            <View style={{ height: 34 + vidas.length * FILA + 10 }}>
              {/* Eje: años desde Adán */}
              {MARCAS.map((m) => (
                <View key={m} pointerEvents="none" style={[styles.linea, { left: X(m), top: 22, backgroundColor: colors.border }]} />
              ))}
              {MARCAS.filter((m) => Math.abs(X(m) - X(DILUVIO)) > 52).map((m) => (
                <Text key={`t${m}`} style={[styles.marca, { left: X(m) - 30, color: colors.muted }]}>
                  {m === 0 ? 'Año 0' : m.toLocaleString('es')}
                </Text>
              ))}
              {/* La vida elegida, de arriba abajo */}
              {elegida && (
                <View
                  pointerEvents="none"
                  style={[
                    styles.banda,
                    {
                      left: X(elegida.nace),
                      width: X(elegida.muere) - X(elegida.nace),
                      top: 22,
                      backgroundColor: `${colors.warm}14`,
                      borderColor: `${colors.warm}66`,
                    },
                  ]}
                />
              )}
              {/* El diluvio */}
              <Pressable onPress={() => abrir(DILUVIO_REF)} style={[styles.diluvio, { left: X(DILUVIO) - 30 }]} hitSlop={6}>
                <Text style={[styles.diluvioTxt, { color: colors.warm }]}>Diluvio</Text>
              </Pressable>
              <View
                pointerEvents="none"
                style={[
                  styles.diluvioLinea,
                  {
                    left: X(DILUVIO) - 0.75,
                    top: 22,
                    borderColor: colors.warm,
                  },
                ]}
              />

              {vidas.map((v, i) => {
                const e = estado(v);
                const top = 34 + i * FILA;
                const alto = FILA - (ancho ? 12 : 10);
                const fondo =
                  e === 'elegida'
                    ? colors.warm
                    : e === 'conocio'
                      ? `${colors.warm}66`
                      : e === 'lejos'
                        ? `${colors.muted}30`
                        : v.antes
                          ? `${colors.accent}B0`
                          : `${colors.accent}70`;
                return (
                  <Pressable
                    key={v.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${v.nombre}, ${v.años} años`}
                    onPress={() => setSel(sel === v.id ? undefined : v.id)}
                    style={({ pressed }) => [styles.fila, { top, height: FILA }, pressed && { opacity: 0.7 }]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.nombre,
                        {
                          width: NOMBRE - 8,
                          lineHeight: FILA,
                          color: e === 'lejos' ? colors.muted : colors.text,
                          fontSize: ancho ? 14 : 12.5,
                        },
                        e === 'elegida' && {
                          color: colors.warm,
                          fontWeight: '800',
                        },
                      ]}
                    >
                      {v.nombre}
                    </Text>
                    <View
                      style={[
                        styles.barra,
                        {
                          left: X(v.nace),
                          width: Math.max(3, X(v.muere) - X(v.nace)),
                          height: alto,
                          top: (FILA - alto) / 2,
                          backgroundColor: fondo,
                          borderRadius: alto / 2,
                        },
                        v.llevado && {
                          borderTopRightRadius: 0,
                          borderBottomRightRadius: 0,
                        },
                      ]}
                    />
                    {v.llevado && (
                      <Text
                        style={[
                          styles.llevado,
                          {
                            left: X(v.muere) + 2,
                            top: (FILA - 14) / 2,
                            color: e === 'lejos' ? colors.muted : colors.warm,
                          },
                        ]}
                      >
                        ↑
                      </Text>
                    )}
                    <Text
                      style={[
                        styles.años,
                        {
                          left: X(v.muere) + (v.llevado ? 12 : 4),
                          lineHeight: FILA,
                          color: e === 'elegida' ? colors.warm : colors.muted,
                          fontSize: ancho ? 12 : 10.5,
                        },
                        e === 'elegida' && { fontWeight: '800' },
                      ]}
                    >
                      {v.años}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          {vidas && !!chartW && (
            <View style={styles.leyenda}>
              <Punto color={colors.warm} />
              <Text style={[styles.leyendaTxt, { color: colors.muted }]}>{elegida ? elegida.nombre : 'Elegida'}</Text>
              <Punto color={`${colors.warm}66`} />
              <Text style={[styles.leyendaTxt, { color: colors.muted }]}>Vivieron a la vez</Text>
              <Punto color={`${colors.muted}30`} />
              <Text style={[styles.leyendaTxt, { color: colors.muted }]}>No se conocieron</Text>
            </View>
          )}
        </View>

        {elegida && vidas && (
          <View style={lado && styles.lado}>
            <Ficha v={elegida} conocio={conocio} colors={colors} etiqueta={etiqueta} abrir={abrir} elegir={setSel} />
          </View>
        )}
      </View>

      {hallazgos.length > 0 && (
        <>
          <Text style={[styles.seccion, { color: colors.muted }]}>¿TE DISTE CUENTA?</Text>
          <View style={[styles.hallazgos, ancho && { flexDirection: 'row', flexWrap: 'wrap' }]}>
            {hallazgos.map((h) => {
              const on = sel === h.personas[0];
              return (
                <Pressable
                  key={h.id}
                  onPress={() => setSel(h.personas[0])}
                  style={({ pressed }) => [
                    styles.hallazgo,
                    {
                      backgroundColor: on ? colors.warmSoft : colors.surface,
                      borderColor: on ? colors.warm : colors.border,
                    },
                    ancho && { width: '48.8%' },
                    pressed && { opacity: 0.75 },
                  ]}
                >
                  <Text style={[styles.hallazgoTitulo, { color: colors.text }]}>{h.titulo}</Text>
                  <Text
                    style={{
                      color: colors.muted,
                      fontSize: 14,
                      lineHeight: 20,
                      marginTop: 4,
                    }}
                  >
                    {h.texto}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}

      {pasos.length > 0 && (
        <View onLayout={(e) => setCadenaY(e.nativeEvent.layout.y)} style={{ marginTop: 30 }}>
          <Text style={[styles.kicker, { color: colors.warm }]}>LA CUENTA SIGUE · DE ADÁN A JESÚS</Text>
          <Text style={[styles.titulo, { color: colors.text, fontSize: ancho ? 27 : 22, lineHeight: ancho ? 33 : 28 }]}>
            {`${pasos.at(-1)!.adan.toLocaleString('es')} años, salto por salto`}
          </Text>
          <Text style={[styles.sub, { color: colors.muted, marginBottom: 16 }]}>
            Hasta el templo de Salomón, cada salto es una cifra del texto. Desde ahí la cuenta sigue con las fechas de la historia, las mismas de la línea de tiempo.
          </Text>
          <View style={ancho && { maxWidth: 720 }}>
            <CadenaAdan pasos={pasos} colors={colors} etiqueta={etiqueta} abrir={abrir} ancho={ancho} />
          </View>
        </View>
      )}

      <Pressable
        onPress={() => navigate(() => router.push('/historia?libro=gen&cap=5' as never), 'forward')}
        style={({ pressed }) => [styles.volver, { borderColor: colors.border, backgroundColor: colors.surface }, pressed && { opacity: 0.75 }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>Ver en la línea de tiempo</Text>
          <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>Lo que vino después, siglo a siglo, junto a la historia del mundo</Text>
        </View>
        <ChevronRightIcon color={colors.muted} size={18} />
      </Pressable>

      <Text style={[styles.pie, { color: colors.muted }]}>{FUENTE_ANNO}</Text>
      <Text style={[styles.pie, { color: colors.muted, marginTop: 8 }]}>{NOTA_ABRAHAM}</Text>
    </ScrollView>
  );
}

function Punto({ color }: { color: string }) {
  return (
    <View
      style={{
        width: 14,
        height: 8,
        borderRadius: 4,
        backgroundColor: color,
        marginRight: 6,
      }}
    />
  );
}

function Ficha({
  v,
  conocio,
  colors,
  etiqueta,
  abrir,
  elegir,
}: {
  v: Vida;
  conocio: { vida: Vida; años: number }[];
  colors: Colors;
  etiqueta: (ref: string) => string;
  abrir: (ref: string) => void;
  elegir: (id: string) => void;
}) {
  return (
    <View style={[styles.ficha, { backgroundColor: colors.surface, borderColor: colors.warm }]}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
        <Text style={[styles.fichaNombre, { color: colors.text }]}>{v.nombre}</Text>
        <Text style={[styles.fichaAños, { color: colors.warm }]}>{v.años} años</Text>
      </View>
      <Text style={{ color: colors.muted, fontSize: 13.5, marginTop: 2 }}>
        {v.padre ? `Hijo de ${v.padre} · ` : ''}Del año {v.nace.toLocaleString('es')} al {v.muere.toLocaleString('es')} desde Adán{v.llevado ? ', cuando Dios se lo llevó' : ''}
      </Text>

      <View style={styles.dato}>
        <Text style={[styles.datoTxt, { color: colors.text }]}>
          {v.vidaRefs.length > 1 ? `${v.años} años: lo que vivió antes y después de tener al hijo` : `Vivió ${v.años} años`}
        </Text>
        <Citas refs={v.vidaRefs} colors={colors} etiqueta={etiqueta} abrir={abrir} />
      </View>
      {v.naceTexto && v.naceRef && (
        <View style={styles.dato}>
          <Text style={[styles.datoTxt, { color: colors.text }]}>
            Nació en el año {v.nace.toLocaleString('es')}. {v.naceTexto}.</Text>
          <Citas refs={[v.naceRef]} colors={colors} etiqueta={etiqueta} abrir={abrir} />
        </View>
      )}
      {!!v.nota && (
        <Text
          style={{
            color: colors.text,
            fontSize: 14,
            lineHeight: 20,
            marginTop: 10,
            fontStyle: 'italic',
          }}
        >
          {v.nota}
        </Text>
      )}
      {v.años > 200 && (
        <View style={[styles.escala, { backgroundColor: colors.warmSoft }]}>
          <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20 }}>
            Para dimensionarlo: si alguien hubiera vivido {v.años} años hasta hoy, habría nacido en el año {nacidoHoy(v.años)}
            {nacidoHoy(v.años) < 1492 ? ', antes de que Colón llegara a América' : ''}. Son {Math.round(v.años / 80)} vidas de 80 años.
          </Text>
        </View>
      )}

      <Text style={[styles.seccion, { color: colors.muted, marginTop: 14 }]}>
        {conocio.length ? `VIVIÓ A LA VEZ QUE ${conocio.length} DE ESTA LÍNEA` : 'NO COINCIDIÓ CON NADIE DE ESTA LÍNEA'}
      </Text>
      <View style={styles.conocio}>
        {conocio.map(({ vida, años }) => (
          <Pressable
            key={vida.id}
            onPress={() => elegir(vida.id)}
            style={({ pressed }) => [
              styles.persona,
              {
                borderColor: colors.border,
                backgroundColor: colors.background,
              },
              pressed && { opacity: 0.7 },
            ]}
          >
            <Text style={{ color: colors.text, fontSize: 13.5, fontWeight: '700' }}>{vida.nombre}</Text>
            <Text style={{ color: colors.muted, fontSize: 12.5, marginLeft: 6 }}>{años} años</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function Citas({ refs, colors, etiqueta, abrir }: { refs: string[]; colors: Colors; etiqueta: (ref: string) => string; abrir: (ref: string) => void }) {
  return (
    <View style={styles.citas}>
      {refs.map((r) => (
        <Pressable key={r} onPress={() => abrir(r)} style={({ pressed }) => [styles.cita, { borderColor: colors.border }, pressed && { opacity: 0.7 }]}>
          <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '600' }}>{etiqueta(r)} ›</Text>
        </Pressable>
      ))}
    </View>
  );
}


const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48 },
  contentAncho: {
    maxWidth: 1140,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 24,
    paddingTop: 28,
  },
  columnas: { flexDirection: 'row', alignItems: 'flex-start', gap: 20 },
  lado: { width: 360 },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.4 },
  titulo: {
    fontSize: 25,
    lineHeight: 31,
    fontFamily: serif,
    fontWeight: '600',
    marginTop: 6,
  },
  sub: { fontSize: 14.5, lineHeight: 21, marginTop: 6 },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 10,
    paddingTop: 12,
    paddingBottom: 10,
    marginTop: 16,
  },
  linea: { position: 'absolute', bottom: 0, width: StyleSheet.hairlineWidth },
  marca: {
    position: 'absolute',
    top: 2,
    width: 60,
    textAlign: 'center',
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
  },
  banda: {
    position: 'absolute',
    bottom: 0,
    borderLeftWidth: 1,
    borderRightWidth: 1,
  },
  diluvio: {
    position: 'absolute',
    top: 2,
    width: 60,
    alignItems: 'center',
    zIndex: 2,
  },
  diluvioTxt: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.4 },
  diluvioLinea: {
    position: 'absolute',
    bottom: 0,
    width: 0,
    borderLeftWidth: 1.5,
    borderStyle: 'dashed',
  },
  fila: { position: 'absolute', left: 0, right: 0 },
  nombre: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    textAlignVertical: 'center',
    lineHeight: 25,
    fontWeight: '600',
  },
  barra: { position: 'absolute' },
  llevado: {
    position: 'absolute',
    fontSize: 12,
    fontWeight: '800',
    lineHeight: 14,
  },
  años: {
    position: 'absolute',
    top: 0,
    lineHeight: 25,
    fontVariant: ['tabular-nums'],
  },
  leyenda: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    rowGap: 4,
    marginTop: 4,
    paddingLeft: 2,
  },
  leyendaTxt: { fontSize: 11.5, marginRight: 12 },
  ficha: { borderWidth: 1.5, borderRadius: 18, padding: 16, marginTop: 14 },
  fichaNombre: { fontSize: 24, fontFamily: serif, fontWeight: '600' },
  fichaAños: { fontSize: 15, fontWeight: '800' },
  dato: { marginTop: 10 },
  datoTxt: { fontSize: 14.5, lineHeight: 20 },
  citas: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  cita: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  escala: { borderRadius: 12, padding: 12, marginTop: 12 },
  seccion: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.3,
    marginTop: 22,
    marginBottom: 8,
  },
  conocio: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  persona: {
    flexDirection: 'row',
    alignItems: 'baseline',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  hallazgos: { gap: 10, justifyContent: 'space-between' },
  hallazgo: { borderWidth: 1, borderRadius: 16, padding: 14 },
  hallazgoTitulo: {
    fontSize: 16.5,
    lineHeight: 22,
    fontFamily: serif,
    fontWeight: '600',
  },
  volver: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    marginTop: 22,
  },
  pie: { fontSize: 12, lineHeight: 17, marginTop: 18 },
});
