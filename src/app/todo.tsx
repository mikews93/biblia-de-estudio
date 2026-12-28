import { Stack, router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';

import Appear from '@/components/Appear';
import {
  ChevronRightIcon,
  CloseIcon,
  SearchIcon,
} from '@/components/icons';
import { ICONOS } from '@/components/iconosFuncion';
import StudyPanel from '@/components/StudyPanel';
import Juntos from '@/components/todo/Juntos';
import { type Book, getBooks } from '@/lib/data';
import { catalogo, filtrar, type Funcion } from '@/lib/todo';
import { isDark, serif, useColors, useLastRead, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';
import { tallerEnPestanas } from '@/lib/tipoPersona';


import { t } from '@/lib/i18n';
/** Lo que tiene su propio botón fuera de «Todo en Zarza» (la barra de abajo y el buscador de Hoy). */
const EN_SU_BOTON = new Set(['planes', 'taller', 'comunidad', 'preguntar']);

/** «Todo en Zarza»: cada función en un solo lugar, por grupos, con un buscador (src/lib/todo.ts). */
export default function Todo() {
  const colors = useColors();
  const { settings } = useSettings();
  const last = useLastRead();
  const { width } = useWindowDimensions();
  const [q, setQ] = useState('');
  const dosColumnas = width >= 820;

  const grupos = useMemo(() => {
    const todos = catalogo(last ?? { book: 'jhn', chapter: 1 }).map((g) => ({
      ...g,
      funciones: g.funciones.filter((f) => !(f.soloAdultos && settings.modo === 'jovenes') && !(f.soloWeb && Platform.OS !== 'web')),
    }));
    // Sin buscar, no se repite lo que ya tiene su botón propio: las pestañas de abajo y el buscador de Hoy (que
    // también responde preguntas). Al buscar sí aparecen, para que nadie se pierda.
    // Comunidad sí sale en Juntos, como tarjeta con su acuarela (src/components/todo/Juntos.tsx).
    if (!q.trim())
      return todos
        .map((g) => ({ ...g, funciones: g.funciones.filter((f) => !EN_SU_BOTON.has(f.id) || (g.id === 'juntos' && f.id === 'comunidad') || (f.id === 'taller' && !tallerEnPestanas(settings.persona))) }))
        .filter((g) => g.funciones.length);
    return filtrar(todos, q);
  }, [last, q, settings.modo, settings.persona]);

  const [books, setBooks] = useState<Book[]>([]);
  const [estudio, setEstudio] = useState(false);
  useEffect(() => {
    getBooks().then(setBooks).catch(() => {});
  }, []);
  const ultimo = last ?? { book: 'jhn', chapter: 1 };
  const libro = books.find((b) => b.id === ultimo.book);
  // «Estudiar con IA» abre el estudio del capítulo que se está leyendo, no solo la lectura.
  const abrir = (f: Funcion) => (f.id === 'estudiar' && libro ? setEstudio(true) : navigate(() => router.push(f.href as never), 'forward'));

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={[styles.page, dosColumnas && { maxWidth: 980 }]} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: '' }} />
      <Appear>
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
          {t('Todo en Zarza')}
        </Text>
        <Text style={[styles.lead, { color: colors.muted }]}>{t('Cada parte de la app, ordenada por lo que quieres hacer.')}</Text>
      </Appear>

      <Appear delay={40}>
        <View style={[styles.search, { backgroundColor: colors.surface, borderColor: q ? colors.accent : colors.border }]}>
          <SearchIcon color={colors.muted} size={20} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={t('Buscar: mapa, oración, sermón…')}
            placeholderTextColor={colors.muted}
            style={[styles.searchInput, { color: colors.text }]}
            accessibilityLabel={t('Buscar una función')}
            returnKeyType="search"
            autoCorrect={false}
          />
          {!!q && (
            <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Borrar la búsqueda')}>
              <CloseIcon color={colors.muted} size={18} />
            </Pressable>
          )}
        </View>
      </Appear>

      {grupos.length === 0 && (
        <Appear style={[styles.empty, { borderColor: colors.border }]}>
          <Text style={{ color: colors.text, fontFamily: serif, fontSize: 19, fontWeight: '700', textAlign: 'center' }}>Nada con «{q.trim()}»</Text>
          <Text style={{ color: colors.muted, fontSize: 14.5, textAlign: 'center' }}>{t('Prueba con otra palabra, o busca en la Biblia desde Hoy.')}</Text>
        </Appear>
      )}

      <View style={dosColumnas ? styles.columnas : undefined}>
        {grupos.map((g, gi) => (
          <Appear key={g.id} delay={60 + gi * 30} style={[styles.grupo, dosColumnas && styles.grupoColumna]}>
            <Text style={[styles.kicker, { color: colors.accent }]} accessibilityRole="header">
              {g.titulo.toUpperCase()}
            </Text>
            <Text style={[styles.grupoDetalle, { color: colors.muted }]}>{g.detalle}</Text>
            {g.id === 'juntos' && !q.trim() ? (
              <Juntos funciones={g.funciones} colors={colors} abrir={abrir} />
            ) : (
            <View style={[styles.lista, { backgroundColor: colors.surface, borderColor: colors.border }, !isDark(colors) && styles.sombra]}>
              {g.funciones.map((f, i) => {
                const Icon = ICONOS[f.icono];
                return (
                  <Pressable
                    key={f.id}
                    onPress={() => abrir(f)}
                    accessibilityRole="link"
                    accessibilityLabel={`${f.titulo}. ${f.detalle}`}
                    style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                      styles.fila,
                      i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                      (pressed || hovered) && { backgroundColor: colors.accentSoft },
                    ]}
                  >
                    <View style={[styles.icono, { backgroundColor: colors.accentSoft }]}>
                      <Icon color={colors.accent} size={20} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.filaTitulo, { color: colors.text }]}>{f.titulo}</Text>
                      <Text style={[styles.filaDetalle, { color: colors.muted }]}>{f.detalle}</Text>
                    </View>
                    <ChevronRightIcon color={colors.muted} size={18} />
                  </Pressable>
                );
              })}
            </View>
            )}
          </Appear>
        ))}
      </View>
      {!q.trim() && (
        <Text style={{ color: colors.muted, fontSize: 13.5, textAlign: 'center', marginTop: 4 }}>
          Planes, Taller y Comunidad están en la barra de abajo; las preguntas, en el buscador de Hoy.
        </Text>
      )}
      {estudio && libro && <StudyPanel book={libro} chapter={ultimo.chapter} enfoque="profundo" onClose={() => setEstudio(false)} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 96, gap: 14, maxWidth: 680, width: '100%', alignSelf: 'center' },
  title: { fontFamily: serif, fontSize: 32, fontWeight: '700' },
  lead: { fontSize: 15.5, lineHeight: 22, marginTop: 4 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 18, paddingHorizontal: 16, minHeight: 52, marginTop: 4 },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: 12, outlineStyle: 'none' } as never,
  columnas: { flexDirection: 'row', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' },
  grupo: { gap: 4, marginTop: 10 },
  grupoColumna: { flexBasis: '46%', flexGrow: 1 },
  kicker: { fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  grupoDetalle: { fontSize: 13.5, lineHeight: 19, marginBottom: 8 },
  lista: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  sombra: { boxShadow: '0 1px 2px rgba(60, 40, 20, 0.05), 0 6px 20px rgba(60, 40, 20, 0.05)' } as never,
  fila: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 13, minHeight: 64 },
  icono: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  filaTitulo: { fontSize: 16, fontWeight: '700' },
  filaDetalle: { fontSize: 13.5, lineHeight: 18, marginTop: 2 },
  empty: { alignItems: 'center', gap: 8, borderWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed', borderRadius: 20, padding: 28, marginTop: 8 },
});
