// La gráfica de una marca ⦅…⦆ de «Descubrir» (src/lib/patrones.ts) dentro de una respuesta de la IA o en /descubrir.
// Las cifras salen de los datos de la app (edades y números de la RV1909, o el conteo de /api/buscar?contar=), las
// mismas que recibió la IA. Cada barra, dígito o parada se toca para ver su cifra y abrir el versículo.
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ChevronRightIcon } from '@/components/icons';
import { type Book, getBooks, load } from '@/lib/data';
import {
  type Barra,
  type Edades,
  type Grafica,
  type Numero,
  cifrasDelTramo,
  porLibro,
  serieEdades,
  terminaciones,
} from '@/lib/patrones';
import { Colors, serif } from '@/lib/theme';

import { t } from '@/lib/i18n';
const API = process.env.EXPO_PUBLIC_API_URL ?? '';
const ALTO = 132;

type Datos = { barras: Barra[]; cortes?: { antes: number; texto: string }[]; resumen: string } | { digitos: number[]; cifras: Numero[]; resumen: string };

const etiquetaRef = (ref: string, books: Book[]) => {
  const [b, c, v] = ref.split('.');
  const name = books.find((x) => x.id === b)?.name ?? b;
  return `${name} ${c}${v ? `:${v}` : ''}`;
};

async function cargar(g: Grafica): Promise<Datos | null> {
  const books = await getBooks();
  const orden = books.map((b) => b.id);
  if (g.tipo === 'edades') {
    const d = await load<Edades>('descubrir/edades.json');
    const barras = serieEdades(d, g.grupos, g.medida).map((b) => ({ ...b, detalle: `${b.detalle} · ${etiquetaRef(b.ref, books)}` }));
    // Dónde cambia de grupo: el diluvio se marca con su nombre.
    const grupoDe = new Map(d.personas.map((p) => [p.nombre, p.grupo]));
    const cortes: { antes: number; texto: string }[] = [];
    barras.forEach((b, i) => {
      if (i && grupoDe.get(barras[i - 1].etiqueta) !== grupoDe.get(b.etiqueta))
        cortes.push({ antes: i, texto: grupoDe.get(barras[i - 1].etiqueta) === 'antes' ? 'Diluvio' : '' });
    });
    const max = barras.reduce((m, b) => (b.valor > m.valor ? b : m), barras[0]);
    const ultima = barras.at(-1);
    return {
      barras,
      cortes,
      resumen: g.medida === 'vida' ? `De ${max?.valor} años (${max?.etiqueta}) a ${ultima?.valor} (${ultima?.etiqueta})` : 'Edad al tener al hijo de la línea',
    };
  }
  if (g.tipo === 'numero') {
    const numeros = await load<Numero[]>('descubrir/numeros.json');
    const filas = numeros.filter(([, v]) => v === g.valor);
    const libros = porLibro(filas.map(([r]) => r), orden);
    return {
      barras: libros.map((l) => ({ etiqueta: books.find((b) => b.id === l.libro)?.abbr ?? l.libro, valor: l.n, ref: l.primera, detalle: `${l.n} ${l.n === 1 ? 'vez' : 'veces'} en ${books.find((b) => b.id === l.libro)?.name}` })),
      resumen: t('{length} veces en {length2} libros', { length: filas.length, length2: libros.length }),
    };
  }
  if (g.tipo === 'contar') {
    const res = await fetch(`${API}/api/buscar?contar=${encodeURIComponent(g.palabras)}`);
    if (!res.ok) return null;
    const r = (await res.json()) as { total: number; libros: [string, number, string][] };
    return {
      barras: r.libros.map(([libro, n, primera]) => ({ etiqueta: books.find((b) => b.id === libro)?.abbr ?? libro, valor: n, ref: primera, detalle: `${n} ${n === 1 ? 'versículo' : 'versículos'} en ${books.find((b) => b.id === libro)?.name}` })),
      resumen: t('{total} versículos en {length} libros', { total: r.total, length: r.libros.length }),
    };
  }
  if (g.tipo === 'terminaciones') {
    const numeros = await load<Numero[]>('descubrir/numeros.json');
    const cifras = cifrasDelTramo(numeros, g.desde, g.hasta);
    return { digitos: terminaciones(cifras), cifras, resumen: `${cifras.length} cifras` };
  }
  return null;
}

const TITULO: Record<Grafica['tipo'], (g: Grafica) => string> = {
  edades: (g) => (g.tipo === 'edades' && g.medida === 'hijo' ? 'Edad al tener al hijo' : 'Cuánto vivieron'),
  contar: (g) => (g.tipo === 'contar' ? `«${g.palabras.replace(/["«»“”]/g, '')}» en toda la Biblia` : ''),
  numero: (g) => (g.tipo === 'numero' ? `El ${g.valor} en toda la Biblia` : ''),
  terminaciones: () => 'En qué terminan las cifras',
  recorrido: (g) => (g.tipo === 'recorrido' ? g.tema : ''),
};

export default function Patron({ grafica, colors, onOpenRef }: { grafica: Grafica; colors: Colors; onOpenRef?: (ref: string) => void }) {
  const clave = JSON.stringify(grafica);
  // Los datos van con la gráfica que los pidió: si cambia la marca, se ve «cargando» sin borrar nada en el efecto.
  const [cargado, setCargado] = useState<{ clave: string; datos: Datos | 'error' } | null>(null);
  const datos = cargado?.clave === clave ? cargado.datos : null;
  const [books, setBooks] = useState<Book[]>([]);
  const [elegida, setElegida] = useState(-1);

  useEffect(() => {
    let vivo = true;
    getBooks()
      .then((b) => vivo && setBooks(b))
      .catch(() => {});
    if (grafica.tipo === 'recorrido') return;
    cargar(grafica)
      .then((d) => vivo && setCargado({ clave, datos: d ?? 'error' }))
      .catch(() => vivo && setCargado({ clave, datos: 'error' }));
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);

  const titulo = TITULO[grafica.tipo](grafica);
  const caja = [styles.caja, { backgroundColor: colors.surface, borderColor: colors.border }];

  if (grafica.tipo === 'recorrido') {
    return (
      <View style={caja} accessibilityLabel={`Recorrido: ${grafica.tema}`}>
        <Text style={[styles.etiqueta, { color: colors.warm }]}>{t('De Génesis a Apocalipsis')}</Text>
        <Text style={[styles.titulo, { color: colors.text }]}>{titulo}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.paradas}>
          <View style={[styles.linea, { backgroundColor: colors.border }]} />
          {grafica.paradas.map((p, i) => (
            <Pressable
              key={p.ref + i}
              onPress={() => onOpenRef?.(p.ref)}
              accessibilityRole="link"
              accessibilityLabel={`${books.length ? etiquetaRef(p.ref, books) : p.ref}: ${p.nota}. Leer en su capítulo`}
              style={({ pressed }) => [styles.parada, pressed && { opacity: 0.6 }]}
            >
              <Text style={[styles.paradaCita, { color: colors.text }]} numberOfLines={1}>
                {books.length ? etiquetaRef(p.ref, books) : ' '}
              </Text>
              <View style={[styles.punto, { backgroundColor: i === grafica.paradas.length - 1 ? colors.warm : colors.accent, borderColor: colors.surface }]} />
              <Text style={[styles.paradaNota, { color: colors.muted }]} numberOfLines={3}>
                {p.nota}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
        <Text style={[styles.pie, { color: colors.muted }]}>{t('Toca una parada para leerla en su capítulo.')}</Text>
      </View>
    );
  }

  if (datos === null || datos === 'error') {
    return (
      <View style={[caja, styles.cargando]}>
        <Text style={[styles.etiqueta, { color: colors.warm }]}>{titulo}</Text>
        {datos === null ? (
          <ActivityIndicator color={colors.muted} />
        ) : (
          <Text style={[styles.pie, { color: colors.muted }]}>{t('No se pudo cargar la gráfica. Revisa la conexión.')}</Text>
        )}
      </View>
    );
  }

  if ('digitos' in datos) {
    const max = Math.max(1, ...datos.digitos);
    const sel = elegida >= 0 ? elegida : -1;
    const deEse = sel >= 0 ? datos.cifras.filter(([, v]) => v % 10 === sel) : [];
    return (
      <View style={caja}>
        <Text style={[styles.etiqueta, { color: colors.warm }]}>{datos.resumen} · contadas por la app</Text>
        <Text style={[styles.titulo, { color: colors.text }]}>{titulo}</Text>
        <View style={styles.digitos}>
          {datos.digitos.map((n, d) => (
            <Pressable
              key={d}
              onPress={() => setElegida(d === elegida ? -1 : d)}
              disabled={!n}
              accessibilityRole="button"
              accessibilityLabel={`${n} ${n === 1 ? 'cifra termina' : 'cifras terminan'} en ${d}`}
              style={styles.digito}
            >
              <Text style={[styles.digitoN, { color: colors.muted }]}>{n || '·'}</Text>
              <View
                style={{
                  width: '100%',
                  height: n ? Math.max(6, Math.round((n / max) * 64)) : 3,
                  borderRadius: 4,
                  backgroundColor: n ? (d === sel ? colors.accent : colors.warm) : colors.border,
                }}
              />
              <Text style={[styles.digitoD, { color: n ? colors.text : colors.muted, fontWeight: n ? '700' : '400' }]}>{d}</Text>
            </Pressable>
          ))}
        </View>
        {deEse.length > 0 ? (
          <View style={styles.lista}>
            {deEse.slice(0, 12).map(([ref, v, w], i) => (
              <Pressable key={ref + i} onPress={() => onOpenRef?.(ref)} accessibilityRole="link" style={[styles.chip, { borderColor: colors.border }]}>
                <Text style={{ color: colors.text, fontSize: 13 }}>
                  <Text style={{ fontWeight: '700' }}>{v}</Text>
                  {w ? ` ${w}` : ''} · {books.length ? etiquetaRef(ref, books) : ref}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <Text style={[styles.pie, { color: colors.muted }]}>{t('Toca un dígito para ver las cifras que terminan en él.')}</Text>
        )}
      </View>
    );
  }

  return <Barras datos={datos} titulo={titulo} colors={colors} onOpenRef={onOpenRef} elegida={elegida} setElegida={setElegida} caja={caja} />;
}

function Barras({
  datos,
  titulo,
  colors,
  onOpenRef,
  elegida,
  setElegida,
  caja,
}: {
  datos: { barras: Barra[]; cortes?: { antes: number; texto: string }[]; resumen: string };
  titulo: string;
  colors: Colors;
  onOpenRef?: (ref: string) => void;
  elegida: number;
  setElegida: (n: number) => void;
  caja: object[];
}) {
  const { barras, cortes = [] } = datos;
  const max = Math.max(1, ...barras.map((b) => b.valor));
  // Sin elegir, se enseña la más alta.
  const sel = elegida >= 0 && elegida < barras.length ? elegida : barras.reduce((m, b, i) => (b.valor > barras[m].valor ? i : m), 0);
  const b = barras[sel];
  const muchas = barras.length > 30;
  const nombres = useMemo(() => {
    if (barras.length <= 1) return barras.map((x) => x.etiqueta);
    const idx = [...new Set([0, Math.round((barras.length - 1) / 3), Math.round(((barras.length - 1) * 2) / 3), barras.length - 1])];
    return idx.map((i) => barras[i].etiqueta);
  }, [barras]);
  const corte = new Map(cortes.map((c) => [c.antes, c.texto]));

  return (
    <View style={caja}>
      <Text style={[styles.etiqueta, { color: colors.warm }]}>{datos.resumen}</Text>
      <Text style={[styles.titulo, { color: colors.text }]}>{titulo}</Text>
      <View style={[styles.barras, { gap: muchas ? 1 : 2 }]}>
        {barras.map((x, i) => (
          <View key={i} style={styles.columna}>
            {corte.has(i) && (
              <View style={styles.corte} pointerEvents="none">
                {!!corte.get(i) && <Text style={[styles.corteTexto, { color: colors.warm }]}>{corte.get(i)}</Text>}
                <View style={[styles.corteLinea, { backgroundColor: corte.get(i) ? colors.warm : colors.border }]} />
              </View>
            )}
            <Pressable
              onPress={() => setElegida(i)}
              accessibilityRole="button"
              accessibilityLabel={`${x.etiqueta}: ${x.detalle}`}
              hitSlop={{ top: 8, bottom: 8 }}
              style={styles.barraToque}
            >
              <View
                style={{
                  height: Math.max(3, Math.round((x.valor / max) * ALTO)),
                  borderTopLeftRadius: 3,
                  borderTopRightRadius: 3,
                  backgroundColor: i === sel ? colors.warm : x.tenue ? colors.border : colors.accent,
                }}
              />
            </Pressable>
          </View>
        ))}
      </View>
      <View style={[styles.eje, { borderTopColor: colors.border }]}>
        {nombres.map((n, i) => (
          <Text key={i} style={[styles.ejeTexto, { color: colors.muted }]} numberOfLines={1}>
            {n}
          </Text>
        ))}
      </View>
      {b && (
        <Pressable
          onPress={() => onOpenRef?.(b.ref)}
          accessibilityRole="link"
          accessibilityLabel={t('{etiqueta}, {detalle}. Leer el versículo', { etiqueta: b.etiqueta, detalle: b.detalle })}
          style={({ pressed }) => [styles.elegida, { backgroundColor: colors.highlight }, pressed && { opacity: 0.7 }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.elegidaNombre, { color: colors.text }]}>{b.etiqueta}</Text>
            <Text style={[styles.elegidaDetalle, { color: colors.text }]}>{b.detalle}</Text>
            {!!b.nota && <Text style={[styles.elegidaDetalle, { color: colors.muted, marginTop: 2 }]}>{b.nota}</Text>}
          </View>
          <ChevronRightIcon color={colors.muted} size={16} />
        </Pressable>
      )}
      <Text style={[styles.pie, { color: colors.muted }]}>{t('Contado por la app en la Reina-Valera 1909. Toca una barra.')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  caja: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 12, marginTop: 4, marginBottom: 14, gap: 10 },
  cargando: { minHeight: 120, alignItems: 'center', justifyContent: 'center' },
  etiqueta: { fontSize: 12.5, fontWeight: '700' },
  titulo: { fontFamily: serif, fontSize: 19, lineHeight: 24, fontWeight: '600', marginTop: -4 },
  barras: { flexDirection: 'row', alignItems: 'flex-end', height: ALTO + 20, paddingTop: 20 },
  columna: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  barraToque: { justifyContent: 'flex-end' },
  corte: { position: 'absolute', left: -2, top: -20, bottom: 0, alignItems: 'flex-start' },
  corteTexto: { fontSize: 11.5, fontWeight: '700', marginLeft: 4, width: 60 },
  corteLinea: { position: 'absolute', left: 0, top: 18, bottom: 0, width: 2 },
  eje: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, paddingTop: 6, marginTop: -6 },
  ejeTexto: { fontSize: 11.5, maxWidth: '25%' },
  elegida: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  elegidaNombre: { fontSize: 15, fontWeight: '700' },
  elegidaDetalle: { fontSize: 13.5, lineHeight: 19 },
  pie: { fontSize: 12.5, lineHeight: 17 },
  digitos: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 112 },
  digito: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4, height: '100%' },
  digitoN: { fontSize: 12 },
  digitoD: { fontSize: 15 },
  lista: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  paradas: { paddingTop: 4, paddingBottom: 2, paddingRight: 8 },
  linea: { position: 'absolute', left: 8, right: 8, top: 33, height: 2 },
  parada: { width: 118, gap: 8, paddingRight: 10 },
  paradaCita: { fontFamily: serif, fontSize: 15, fontWeight: '700', height: 20 },
  punto: { width: 16, height: 16, borderRadius: 8, borderWidth: 3 },
  paradaNota: { fontSize: 13, lineHeight: 17 },
});
