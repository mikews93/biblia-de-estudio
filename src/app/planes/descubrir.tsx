import { Stack, router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, Platform } from 'react-native';

import PlanIcon from '@/components/PlanIcon';
import PortadaPlan, { conPortada } from '@/components/PortadaPlan';
import { BookmarkIcon, ChevronRightIcon, CloseIcon, PlusIcon, SearchIcon } from '@/components/icons';
import { type Book, getBooks } from '@/lib/data';
import { type Filtro, type PlanDescubrir, deComunidad, deZarza, duracionTexto, filtrar, ordenar, porqueTerminaste } from '@/lib/descubrirPlanes';
import { useEnPlanes } from '@/lib/enPlanes';
import { PLANS, usePlans } from '@/lib/planes';
import { type Categoria, type Duracion, CATEGORIAS, DURACIONES } from '@/lib/planUsuario';
import { useGuardados, usePlanesDescubrir } from '@/lib/planesComunidad';
import { type Colors, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
/**
 * Descubrir planes, como en YouVersion: los de Zarza y los que publicó la comunidad (revisados antes), por tema,
 * duración o buscando. Sin filtros se ve por filas: destacados, «Porque terminaste…», guardados y lo nuevo.
 */
export default function Descubrir() {
  const colors = useColors();
  const mios = usePlans();
  const guardados = useGuardados();
  const enPlanes = useEnPlanes();
  const { planes: comunidad, error } = usePlanesDescubrir();
  const [books, setBooks] = useState<Book[]>([]);
  const [filtro, setFiltro] = useState<Filtro>({ texto: '', categoria: null, duracion: null });
  useEffect(() => {
    getBooks().then(setBooks).catch(() => {});
  }, []);

  const todos = useMemo(() => {
    const caps = (id: string) => books.find((b) => b.id === id)?.chapters ?? 1;
    const zarza = PLANS.map((d) => deZarza(d, caps, enPlanes[d.id] ?? 0));
    return [...zarza, ...(comunidad ?? []).map(deComunidad)];
  }, [books, comunidad, enPlanes]);

  const filtrando = !!(filtro.texto.trim() || filtro.categoria || filtro.duracion);
  const resultados = filtrando ? ordenar(filtrar(todos, filtro)) : [];
  const deLaComunidad = todos.filter((p) => !p.deZarza);
  const destacados = ordenar(todos.filter((p) => p.destacado));
  const porque = porqueTerminaste(mios, todos);
  const misGuardados = todos.filter((p) => guardados[p.id]).sort((a, b) => guardados[b.id].localeCompare(guardados[a.id]));
  const open = (id: string) => navigate(() => router.push(`/planes/${id}` as never), 'forward');
  const empezados = new Set(mios.map((p) => p.def));

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: t('Descubrir planes') }} />

      <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <SearchIcon color={colors.muted} size={18} />
        <TextInput
          value={filtro.texto}
          onChangeText={(texto) => setFiltro({ ...filtro, texto })}
          placeholder={t('Buscar: perdón, matrimonio, Juan…')}
          placeholderTextColor={colors.muted}
          style={[styles.searchInput, { color: colors.text }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
          returnKeyType="search"
          testID="descubrir-buscar"
        />
        {filtro.texto ? (
          <Pressable onPress={() => setFiltro({ ...filtro, texto: '' })} hitSlop={8} accessibilityLabel={t('Borrar búsqueda')}>
            <CloseIcon color={colors.muted} size={16} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow} style={styles.chipsScroll}>
        {CATEGORIAS.map((c) => (
          <Chip
            key={c.id}
            label={c.nombre}
            on={filtro.categoria === c.id}
            onPress={() => setFiltro({ ...filtro, categoria: filtro.categoria === c.id ? null : (c.id as Categoria) })}
            colors={colors}
          />
        ))}
      </ScrollView>
      <View style={styles.duraciones}>
        {DURACIONES.map((d) => (
          <Chip
            key={d.id}
            label={d.nombre}
            quiet
            on={filtro.duracion === d.id}
            onPress={() => setFiltro({ ...filtro, duracion: filtro.duracion === d.id ? null : (d.id as Duracion) })}
            colors={colors}
          />
        ))}
      </View>

      {filtrando ? (
        <>
          <Text style={[styles.count, { color: colors.muted }]}>
            {resultados.length === 0 ? 'Ningún plan coincide.' : resultados.length === 1 ? '1 plan' : `${resultados.length} planes`}
          </Text>
          <View style={{ gap: 10 }}>
            {resultados.map((p) => (
              <Fila key={p.id} plan={p} empezado={empezados.has(p.id)} colors={colors} onPress={() => open(p.id)} />
            ))}
          </View>
          {resultados.length === 0 && <CrearTuyo colors={colors} texto={t('¿No encuentras lo que buscas? Escríbelo tú.')} />}
        </>
      ) : (
        <>
          {destacados.length > 0 && (
            <>
              <Titulo colors={colors}>{t('Destacados')}</Titulo>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 20 }} style={styles.carrusel}>
                {destacados.map((p) => (
                  <Grande key={p.id} plan={p} colors={colors} onPress={() => open(p.id)} />
                ))}
              </ScrollView>
            </>
          )}

          {porque && (
            <>
              <Titulo colors={colors}>Porque terminaste «{porque.de}»</Titulo>
              <View style={{ gap: 10 }}>
                {porque.planes.slice(0, 3).map((p) => (
                  <Fila key={p.id} plan={p} empezado={false} colors={colors} onPress={() => open(p.id)} />
                ))}
              </View>
            </>
          )}

          {misGuardados.length > 0 && (
            <>
              <Titulo colors={colors}>{t('Guardados para después')}</Titulo>
              <View style={{ gap: 10 }}>
                {misGuardados.map((p) => (
                  <Fila key={p.id} plan={p} empezado={empezados.has(p.id)} colors={colors} onPress={() => open(p.id)} />
                ))}
              </View>
            </>
          )}

          <Titulo colors={colors}>{t('De la comunidad')}</Titulo>
          {comunidad === null ? (
            <ActivityIndicator color={colors.accent} style={{ alignSelf: 'flex-start', marginVertical: 12 }} />
          ) : deLaComunidad.length ? (
            <View style={{ gap: 10 }}>
              {deLaComunidad.slice(0, 20).map((p) => (
                <Fila key={p.id} plan={p} empezado={empezados.has(p.id)} colors={colors} onPress={() => open(p.id)} />
              ))}
            </View>
          ) : (
            <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>
              {error ?? t('Todavía no hay planes de la comunidad. El tuyo puede ser el primero.')}
            </Text>
          )}
          <CrearTuyo colors={colors} texto={t('¿Dios te ha hablado por un camino en su Palabra? Conviértelo en un plan para otros.')} />

          <Titulo colors={colors}>{t('Por tema')}</Titulo>
          <View style={styles.temas}>
            {CATEGORIAS.map((c) => {
              const n = todos.filter((p) => p.categorias.includes(c.id)).length;
              if (!n) return null;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setFiltro({ texto: '', duracion: null, categoria: c.id })}
                  style={({ pressed }) => [styles.tema, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && { opacity: 0.7 }]}
                >
                  <Text style={{ color: colors.text, fontFamily: serif, fontSize: 16 }}>{c.nombre}</Text>
                  <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{n === 1 ? '1 plan' : `${n} planes`}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </ScrollView>
  );
}

function Titulo({ children, colors }: { children: React.ReactNode; colors: Colors }) {
  return <Text style={[styles.titulo, { color: colors.text }]}>{children}</Text>;
}

function Chip({ label, on, quiet, onPress, colors }: { label: string; on: boolean; quiet?: boolean; onPress: () => void; colors: Colors }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [
        styles.chip,
        quiet && styles.chipQuiet,
        { borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accent : quiet ? 'transparent' : colors.surface },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Text style={{ color: on ? colors.surface : colors.text, fontSize: quiet ? 12 : 13, fontWeight: on ? '700' : '500' }}>{label}</Text>
    </Pressable>
  );
}

/** «7 días · Por Ana · 12 leyendo» */
const detalle = (p: PlanDescubrir) =>
  [duracionTexto(p), p.autor ? `Por ${p.autor}` : 'De Zarza', p.leyendo >= 3 ? `${p.leyendo} leyendo` : ''].filter(Boolean).join(' · ');

function Fila({ plan, empezado, colors, onPress }: { plan: PlanDescubrir; empezado: boolean; colors: Colors; onPress: () => void }) {
  const guardados = useGuardados();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.fila, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && { opacity: 0.8 }]}
      testID={`descubrir-${plan.id}`}
    >
      <PortadaPlan
        id={plan.id}
        portada={plan.deZarza ? undefined : (plan.portada ?? null)}
        mini
        colors={colors}
        style={[conPortada(plan.id, plan.deZarza ? undefined : (plan.portada ?? null)) ? styles.thumb : styles.icono, { backgroundColor: colors.accentSoft }]}
      >
        <View style={[styles.icono, { backgroundColor: colors.accentSoft }]}>
          <PlanIcon icono={plan.icono} color={colors.accent} size={24} />
        </View>
      </PortadaPlan>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600' }} numberOfLines={2}>
          {plan.titulo}
        </Text>
        <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }} numberOfLines={2}>
          {plan.descripcion}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 5 }}>
          {empezado && <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '700' }}>{t('Lo estás leyendo ·')}</Text>}
          <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>
            {detalle(plan)}
          </Text>
          {guardados[plan.id] && <BookmarkIcon color={colors.accent} size={13} lleno />}
        </View>
      </View>
      <ChevronRightIcon color={colors.muted} size={18} />
    </Pressable>
  );
}

function Grande({ plan, colors, onPress }: { plan: PlanDescubrir; colors: Colors; onPress: () => void }) {
  const portada = plan.deZarza ? undefined : (plan.portada ?? null);
  const con = conPortada(plan.id, portada);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.grande, con && styles.grandeCon, { backgroundColor: colors.accentSoft }, pressed && { opacity: 0.85 }]}
      testID={`destacado-${plan.id}`}
    >
      {con ? (
        <PortadaPlan id={plan.id} portada={portada} mini colors={colors} style={[styles.grandePortada, { backgroundColor: colors.accentSoft }]} />
      ) : (
        <View style={styles.grandeGlyph} aria-hidden>
          <PlanIcon icono={plan.icono} color={colors.accent} size={110} strokeWidth={1.2} />
        </View>
      )}
      <View style={con ? styles.grandeTexto : { flex: 1 }}>
        <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 0.8 }}>
          {(plan.deZarza ? t('DE ZARZA') : t('DE LA COMUNIDAD')) + ` · ${duracionTexto(plan).toUpperCase()}`}
        </Text>
        <Text style={{ color: colors.text, fontFamily: serif, fontSize: 21, lineHeight: 26, marginTop: 8 }} numberOfLines={2}>
          {plan.titulo}
        </Text>
        <Text style={{ color: colors.text, opacity: 0.75, fontSize: 13, lineHeight: 18, marginTop: 6 }} numberOfLines={con ? 2 : 3}>
          {plan.descripcion}
        </Text>
        {plan.autor && <Text style={{ color: colors.muted, fontSize: 12, marginTop: 'auto', paddingTop: 10 }}>Por {plan.autor}</Text>}
      </View>
    </Pressable>
  );
}

function CrearTuyo({ colors, texto }: { colors: Colors; texto: string }) {
  return (
    <Pressable
      onPress={() => navigate(() => router.push('/planes/crear' as never), 'forward')}
      accessibilityRole="button"
      style={({ pressed }) => [styles.crear, { borderColor: colors.border }, pressed && { opacity: 0.7 }]}
      testID="descubrir-crear"
    >
      <View style={[styles.crearIcon, { backgroundColor: colors.accent }]}>
        <PlusIcon color={colors.surface} size={18} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{t('Crear un plan')}</Text>
        <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>{texto}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 64, maxWidth: 760, width: '100%', alignSelf: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, height: 48 },
  searchInput: { flex: 1, fontSize: 16, height: '100%' },
  chipsScroll: { marginTop: 14, marginHorizontal: -20 },
  chipsRow: { gap: 8, paddingHorizontal: 20 },
  duraciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 13, paddingVertical: 7 },
  chipQuiet: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14 },
  count: { fontSize: 13, marginTop: 20, marginBottom: 10 },
  titulo: { fontFamily: serif, fontSize: 21, marginTop: 28, marginBottom: 12 },
  carrusel: { marginHorizontal: -20, paddingHorizontal: 20 },
  grande: { width: 260, minHeight: 190, borderRadius: 22, padding: 18, overflow: 'hidden' },
  grandeGlyph: { position: 'absolute', right: -14, bottom: -18, opacity: 0.13 },
  grandeCon: { padding: 0 },
  grandePortada: { width: '100%', height: 140 },
  grandeTexto: { flex: 1, padding: 16, paddingTop: 12 },
  thumb: { width: 68, height: 46, borderRadius: 12 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 14 },
  icono: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  crear: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', padding: 14, marginTop: 14 },
  crearIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  temas: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tema: { flexGrow: 1, flexBasis: '30%', minWidth: 140, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 14 },
});
