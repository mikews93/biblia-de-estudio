// /personajes: las personas de la Biblia. Primero las que tienen «Lecciones de su vida» (virtudes, caídas y qué
// aprender, pipeline/personajes), después las más nombradas; el buscador encuentra a cualquiera de las 3.000 fichas.
import { Stack, router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';

import Appear from '@/components/Appear';
import { Icono } from '@/components/FichaChips';
import { ChevronRightIcon, SearchIcon } from '@/components/icons';
import Retrato, { Cara } from '@/components/Retrato';
import { FUENTE_FICHAS, IndiceRow, PersonajeRow, Tipo, buscarFichas, fichaHref, getIndice, getPersonajes } from '@/lib/fichas';
import { Colors, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t as tr } from '@/lib/i18n';
type Filtro = 'todos' | 'm' | 'f';
const FILTROS: [Filtro, string][] = [
  ['todos', 'Todos'],
  ['f', 'Mujeres'],
  ['m', 'Hombres'],
];
const PAGINA = 40;

export default function PersonajesScreen() {
  const colors = useColors();
  const { width } = useWindowDimensions();
  const columnas = width >= 900 ? 3 : width >= 560 ? 2 : 1;
  const [lista, setLista] = useState<PersonajeRow[] | null>(null);
  const [indice, setIndice] = useState<IndiceRow[] | null>(null);
  const [error, setError] = useState(false);
  const [q, setQ] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [mostrar, setMostrar] = useState(PAGINA);

  useEffect(() => {
    getPersonajes().then(setLista, () => setError(true));
  }, []);
  // El índice completo (3.900 filas) solo hace falta al buscar
  useEffect(() => {
    if (q.trim().length >= 2 && !indice) getIndice().then(setIndice, () => {});
  }, [q, indice]);

  const pasa = (tipo: Tipo) => filtro === 'todos' || tipo === filtro;
  const conLecciones = useMemo(() => (lista ?? []).filter((r) => r[5] && pasa(r[2])), [lista, filtro]); // eslint-disable-line react-hooks/exhaustive-deps
  const otros = useMemo(() => (lista ?? []).filter((r) => !r[5] && pasa(r[2])), [lista, filtro]); // eslint-disable-line react-hooks/exhaustive-deps
  const resultados = useMemo(
    () => (indice && q.trim() ? buscarFichas(indice.filter((r) => r[2] === 'm' || r[2] === 'f'), q, 30).filter((r) => pasa(r[2])) : []),
    [indice, q, filtro], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const abrir = (r: { 0: string; 1: string }) => navigate(() => router.push(fichaHref({ id: r[0], nombre: r[1] }) as never), 'forward');

  // Todo va en una lista virtual: con cientos de retratos montados a la vez la app de Android se ponía lenta
  // (2026-12-16). Solo se pintan las filas cerca de la pantalla.
  const items = useMemo<Item[]>(() => {
    const out: Item[] = [];
    if (error) return [{ k: 'msg', key: 'error', t: 'No se pudieron cargar los personajes. Revisa la conexión.' }];
    if (q.trim().length > 0) {
      if (q.trim().length < 2) out.push({ k: 'msg', key: 'corta', t: 'Escribe al menos dos letras.' });
      else if (!indice) out.push({ k: 'spin', key: 'spin' });
      else if (!resultados.length) out.push({ k: 'msg', key: 'nadie', t: tr('No hay nadie con «{q}».', { q: q.trim() }) });
      else resultados.forEach((r, i) => out.push({ k: 'fila', key: r[0], r, n: undefined, primera: i === 0, retrato: !!r[6] }));
      return out;
    }
    if (!lista) return [{ k: 'spin', key: 'spin' }];
    if (conLecciones.length) {
      out.push({ k: 'sec', key: 'sec-lecciones', t: tr('Con lecciones de su vida · {length}', { length: conLecciones.length }) });
      for (let i = 0; i < conLecciones.length; i += columnas) {
        out.push({ k: 'tarjetas', key: `t-${conLecciones[i][0]}`, rs: conLecciones.slice(i, i + columnas) });
      }
    }
    if (otros.length) {
      out.push({ k: 'sec', key: 'sec-otros', t: 'Más personajes', aparte: conLecciones.length > 0 });
      otros.slice(0, mostrar).forEach((r) => out.push({ k: 'fila', key: r[0], r, n: r[4], retrato: !!r[6] }));
      if (otros.length > mostrar) out.push({ k: 'mas', key: 'mas', n: otros.length - mostrar });
    }
    return out;
  }, [error, q, indice, resultados, lista, conLecciones, otros, mostrar, columnas]);

  const pintar = ({ item }: { item: Item }) => {
    switch (item.k) {
      case 'msg':
        return <Text style={[styles.vacio, { color: colors.muted }]}>{item.t}</Text>;
      case 'spin':
        return <ActivityIndicator color={colors.accent} style={{ marginTop: 30 }} />;
      case 'sec':
        return <Text style={[styles.seccion, { color: colors.muted }, item.aparte && { marginTop: 30 }]}>{item.t}</Text>;
      case 'tarjetas':
        return (
          <View style={styles.grid}>
            {item.rs.map((r) => (
              <Tarjeta key={r[0]} r={r} colors={colors} onPress={() => abrir(r)} />
            ))}
            {/* Huecos para que la última fila no estire sus tarjetas */}
            {Array.from({ length: columnas - item.rs.length }, (_, i) => (
              <View key={`hueco-${i}`} style={{ flex: 1 }} />
            ))}
          </View>
        );
      case 'fila':
        return (
          <View style={item.primera && { marginTop: 18 }}>
            <Fila id={item.r[0]} nombre={item.r[1]} tipo={item.r[2]} breve={item.r[3]} n={item.n} retrato={item.retrato} colors={colors} onPress={() => abrir(item.r)} />
          </View>
        );
      case 'mas':
        return (
          <Pressable
            onPress={() => setMostrar((m) => m + PAGINA)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.mas, { borderColor: colors.border }, pressed && { opacity: 0.7 }]}
          >
            <Text style={{ color: colors.text, fontWeight: '700' }}>Ver más ({item.n})</Text>
          </Pressable>
        );
    }
  };

  const cabecera = (
    <Appear>
      <Text style={[styles.overline, { color: colors.warm }]}>{tr('Quién fue quién')}</Text>
      <Text style={[styles.title, { color: colors.text }]}>{tr('Personajes de la Biblia')}</Text>
      <Text style={[styles.intro, { color: colors.muted }]}>
        {tr('Quién fue cada uno, su familia, dónde vivió y dónde aparece. En los principales, también sus virtudes, sus caídas y lo que enseña su vida, con el versículo que lo cuenta.')}
      </Text>
      <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <SearchIcon color={colors.muted} />
        <TextInput
          value={q}
          onChangeText={(t) => {
            setQ(t);
            setMostrar(PAGINA);
          }}
          placeholder={tr('Busca: Rut, Nicodemo, Jezabel…')}
          placeholderTextColor={colors.muted}
          style={[styles.input, { color: colors.text }]}
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel={tr('Buscar un personaje')}
        />
      </View>
      <View style={styles.filtros} accessibilityRole="tablist">
        {FILTROS.map(([f, t]) => (
          <Pressable
            key={f}
            onPress={() => setFiltro(f)}
            accessibilityRole="tab"
            aria-selected={filtro === f}
            style={({ pressed }) => [
              styles.filtro,
              { borderColor: colors.border },
              filtro === f && { backgroundColor: colors.text, borderColor: colors.text },
              pressed && { opacity: 0.7 },
            ]}
          >
            <Text style={{ color: filtro === f ? colors.background : colors.text, fontWeight: '700', fontSize: 14 }}>{t}</Text>
          </Pressable>
        ))}
      </View>
    </Appear>
  );

  return (
    <>
      <Stack.Screen options={{ title: tr('Personajes de la Biblia') }} />
      <FlatList
        data={items}
        renderItem={pintar}
        keyExtractor={(it) => it.key}
        ListHeaderComponent={cabecera}
        ListFooterComponent={<Text style={[styles.credit, { color: colors.muted }]}>{FUENTE_FICHAS} Lecciones escritas por Zarza con la Reina-Valera 1909.</Text>}
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={[styles.content, columnas > 1 && { maxWidth: 1040 }]}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        maxToRenderPerBatch={8}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
      />
    </>
  );
}

type Fila3 = { 0: string; 1: string; 2: Tipo; 3: string };
type Item =
  | { k: 'msg'; key: string; t: string }
  | { k: 'spin'; key: string }
  | { k: 'sec'; key: string; t: string; aparte?: boolean }
  | { k: 'tarjetas'; key: string; rs: PersonajeRow[] }
  | { k: 'fila'; key: string; r: Fila3; n?: number; primera?: boolean; retrato?: boolean }
  | { k: 'mas'; key: string; n: number };

function Tarjeta({ r, colors, onPress }: { r: PersonajeRow; colors: Colors; onPress: () => void }) {
  const [nombre] = r[1].split(' (');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={`${nombre}: ${r[3]}`}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.tarjeta,
        { borderColor: colors.border, backgroundColor: colors.surface },
        (pressed || hovered) && { borderColor: colors.accent },
      ]}
    >
      {r[6] ? <Retrato id={r[0]} tipo={r[2]} nombre={nombre} colors={colors} size={60} /> : <Icono tipo={r[2]} nombre={nombre} colors={colors} size={44} />}
      <View style={{ flex: 1 }}>
        <Text style={[styles.tarjetaNombre, { color: colors.text }]} numberOfLines={1}>
          {nombre}
        </Text>
        <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 18 }} numberOfLines={2}>
          {r[3]}
        </Text>
      </View>
    </Pressable>
  );
}

function Fila({ id, nombre, tipo, breve, n, retrato, colors, onPress }: { id: string; nombre: string; tipo: Tipo; breve: string; n?: number; retrato?: boolean; colors: Colors; onPress: () => void }) {
  return (
    <Pressable
      key={id}
      onPress={onPress}
      accessibilityRole="link"
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.fila,
        { borderColor: colors.border },
        (pressed || hovered) && { backgroundColor: colors.accentSoft },
      ]}
    >
      <Cara id={id} retrato={retrato} tipo={tipo} nombre={nombre} colors={colors} size={32} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.filaTitulo, { color: colors.text }]}>{nombre}</Text>
        <Text style={{ color: colors.muted, fontSize: 13 }} numberOfLines={1}>
          {breve}
          {n ? ` · ${n} versículos` : ''}
        </Text>
      </View>
      <ChevronRightIcon color={colors.muted} size={16} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 64, maxWidth: 680, width: '100%', alignSelf: 'center' },
  overline: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 8 },
  title: { fontFamily: serif, fontSize: 32, lineHeight: 38, marginTop: 4 },
  intro: { fontSize: 16, lineHeight: 24, marginTop: 10, maxWidth: 640 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, marginTop: 18, maxWidth: 640 },
  input: { flex: 1, fontSize: 17, paddingVertical: 13, outlineStyle: 'none' } as object,
  filtros: { flexDirection: 'row', gap: 8, marginTop: 14 },
  filtro: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 },
  seccion: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 26, marginBottom: 10 },
  grid: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  tarjeta: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 14 },
  tarjetaNombre: { fontFamily: serif, fontSize: 18, fontWeight: '600' },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    marginHorizontal: -8,
    borderRadius: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  filaTitulo: { fontFamily: serif, fontSize: 17 },
  mas: { borderWidth: 1, borderRadius: 24, paddingVertical: 10, alignItems: 'center', marginTop: 12 },
  vacio: { fontSize: 15, textAlign: 'center', marginTop: 20 },
  credit: { fontSize: 12, lineHeight: 18, marginTop: 32 },
});
