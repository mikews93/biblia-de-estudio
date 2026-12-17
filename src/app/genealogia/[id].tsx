// /genealogia/994-david: árbol familiar de una persona, su linaje y su familia
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import FamilyTree from '@/components/FamilyTree';
import Retrato from '@/components/Retrato';
import { Book, formatRef, getBooks, parseRef } from '@/lib/data';
import {
  FUENTE_GENEALOGIA,
  JESUS,
  Persona,
  Personas,
  descripcion,
  getPersonas,
  hermanosDe,
  linaje,
  personaHref,
} from '@/lib/genealogia';
import { fichaHref, getFichaDeGenealogia, getPersonajes } from '@/lib/fichas';
import { verseHref } from '@/lib/routes';
import { Colors, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
/** Personas muy nombradas (Abraham, David): se destacan en el linaje. */
const NOTABLE = 100;

/** Generaciones del linaje que se muestran antes de «Ver todas». */
const LINAJE_CORTO = 8;

export default function Genealogia() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const pid = parseInt(String(id), 10);
  const colors = useColors();
  const [all, setAll] = useState<Personas | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [error, setError] = useState(false);
  const [entero, setEntero] = useState(false);
  const [fichas, setFichas] = useState<Record<string, string>>({});
  const [conRetrato, setConRetrato] = useState<Set<string>>(new Set());

  useEffect(() => {
    getPersonas().then(setAll, () => setError(true));
    getBooks().then(setBooks, () => {});
    getFichaDeGenealogia().then(setFichas, () => {});
    getPersonajes().then((rows) => setConRetrato(new Set(rows.filter((r) => r[6]).map((r) => r[0]))), () => {});
  }, []);
  useEffect(() => setEntero(false), [pid]);

  const persona = all?.get(pid);
  const select = (other: number) => {
    const p = all?.get(other);
    if (p) navigate(() => router.push(personaHref(p) as never), 'forward');
  };

  if (error) return <Message text="No se pudieron cargar las genealogías." colors={colors} />;
  if (!all) return <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />;
  if (!persona) return <Message text="No encontramos a esta persona." colors={colors} />;

  // La ficha con retrato en acuarela de cada persona del árbol, si la tiene
  const retrato = (gid: number) => (fichas[gid] && conRetrato.has(fichas[gid]) ? fichas[gid] : undefined);
  const line = linaje(persona, all);
  const shownLine = entero || line.length <= LINAJE_CORTO + 2 ? line : [...line.slice(0, LINAJE_CORTO), null, line[line.length - 1]];
  const { start } = parseRef(persona.cita);
  const sub = descripcion(persona, all);

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: t('Familia de {nombre}', { nombre: persona.nombre }) }} />
      <View style={styles.hero}>
        <View style={[styles.heroMedalla, { borderColor: colors.warm, backgroundColor: colors.background }]}>
          {retrato(persona.id) ? (
            <Retrato id={retrato(persona.id)!} tipo={persona.sexo === 'f' ? 'f' : 'm'} nombre={persona.nombre} colors={colors} size={92} radio={46} />
          ) : (
            <Avatar persona={persona} colors={colors} size={92} solid />
          )}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.kicker, { color: colors.warm }]}>{t('ÁRBOL FAMILIAR')}</Text>
          <Text style={[styles.title, { color: colors.text }]}>La familia de {persona.nombre}</Text>
          {!!sub && <Text style={{ color: colors.muted, fontFamily: serif, fontSize: 17, lineHeight: 24, marginTop: 2 }}>{sub.charAt(0).toUpperCase() + sub.slice(1)}.</Text>}
        </View>
      </View>
      <View style={[styles.ficheta, { borderColor: colors.text }]}>
        {[
          `${persona.versiculos.toLocaleString('es')} ${persona.versiculos === 1 ? 'versículo' : 'versículos'}`,
          `${persona.hijos.length} ${persona.hijos.length === 1 ? 'hijo' : 'hijos'}`,
          t('{line} generaciones atrás', { line: line.length - 1 }),
        ].map((d, i) => (
          <Text key={d} style={{ color: colors.muted, fontSize: 11.5, fontWeight: '700', letterSpacing: 1.1 }}>
            {i > 0 ? <Text style={{ color: colors.warm }}>{'  ✦  '}</Text> : null}
            {d.toUpperCase()}
          </Text>
        ))}
      </View>
      <View style={styles.citas}>
        <Pressable
          onPress={() => navigate(() => router.push(verseHref(start.book, start.chapter, start.verse)), 'forward')}
          style={({ pressed }) => [styles.cita, { backgroundColor: colors.accentSoft }, pressed && { opacity: 0.7 }]}
        >
          <Text style={{ color: colors.muted, fontSize: 12 }}>{t('Primera mención')}</Text>
          <Text style={{ color: colors.accent, fontWeight: '700' }}>
            {books.length ? formatRef(persona.cita, books) : persona.cita} ›
          </Text>
        </Pressable>
        {fichas[pid] && (
          <Pressable
            onPress={() => navigate(() => router.push(fichaHref({ id: fichas[pid], nombre: persona.nombre }) as never), 'forward')}
            style={({ pressed }) => [styles.cita, { backgroundColor: colors.accentSoft }, pressed && { opacity: 0.7 }]}
            accessibilityRole="link"
          >
            <Text style={{ color: colors.muted, fontSize: 12 }}>{t('Quién fue, mapa y época')}</Text>
            <Text style={{ color: colors.accent, fontWeight: '700' }}>{t('Ver la ficha ›')}</Text>
          </Pressable>
        )}
      </View>

      <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <FamilyTree persona={persona} all={all} colors={colors} onSelect={select} retrato={retrato} />
        <Text style={[styles.hint, { color: colors.muted }]}>{t('Toca a cualquier persona para ver su familia.')}</Text>
      </View>

      {line.length > 2 && (
        <View style={[styles.lineCard, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          <Text style={[styles.h2, { color: colors.text }]}>{t('Linaje')}</Text>
          <Text style={{ color: colors.muted, marginBottom: 12 }}>
            {line.length - 1} generaciones hasta {line[line.length - 1].nombre}, de padre a hijo según el texto bíblico.
            {persona.id === JESUS ? ' Sigue la genealogía de Mateo 1, por José; Lucas 3 da la línea por Natán.' : ''}
          </Text>
          {shownLine.map((p, i) =>
            p ? (
              <Pressable
                key={p.id}
                onPress={() => p.id !== persona.id && select(p.id)}
                style={styles.lineRow}
                accessibilityLabel={p.nombre}
              >
                <View style={styles.rail}>
                  <View style={[styles.railLine, { backgroundColor: colors.border }, i === 0 && { top: 14 }, i === shownLine.length - 1 && { bottom: 14 }]} />
  {retrato(p.id) ? (
                    <View style={[styles.mini, { borderColor: colors.warm, backgroundColor: colors.background }]}>
                      <Retrato id={retrato(p.id)!} tipo="m" nombre={p.nombre} colors={colors} size={30} radio={15} />
                    </View>
                  ) : (
                  <View
                    style={[
                      p.versiculos >= NOTABLE || i === 0 ? styles.dotBig : styles.dot,
                      {
                        borderColor: colors.accent,
                        backgroundColor: i === 0 || p.versiculos >= NOTABLE ? colors.accent : colors.surface,
                      },
                    ]}
                  />
                  )}
                </View>
                <Text
                  style={[
                    styles.lineName,
                    { color: colors.text, fontWeight: i === 0 || p.versiculos >= NOTABLE ? '700' : '400' },
                  ]}
                >
                  {p.nombre}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 12 }}>
                  {i === 0 ? '' : persona.id === JESUS && i === 1 ? 'padre legal' : generacion(line.indexOf(p))}
                </Text>
              </Pressable>
            ) : (
              <Pressable key="mas" onPress={() => setEntero(true)} style={styles.lineRow}>
                <View style={styles.rail}>
                  <View style={[styles.railLine, { backgroundColor: colors.border, opacity: 0.5 }]} />
                </View>
                <Text style={{ color: colors.accent, fontWeight: '600' }}>
                  Ver las {line.length - LINAJE_CORTO - 1} generaciones intermedias
                </Text>
              </Pressable>
            ),
          )}
        </View>
      )}

      <Group title={t('Padres')} ids={[...persona.padres, ...persona.madres]} all={all} colors={colors} onSelect={select} retrato={retrato} />
      <Group title={t('Cónyuges')} ids={persona.conyuges} all={all} colors={colors} onSelect={select} retrato={retrato} />
      <Group title={t('Hermanos')} ids={hermanosDe(persona, all)} all={all} colors={colors} onSelect={select} retrato={retrato} />
      <Group title={t('Hijos')} ids={persona.hijos} all={all} colors={colors} onSelect={select} retrato={retrato} />

      <Text style={[styles.source, { color: colors.muted }]}>
        {FUENTE_GENEALOGIA} Algunas personas con el mismo nombre pueden estar unidas o separadas de forma discutible.
      </Text>
    </ScrollView>
  );
}

function generacion(n: number) {
  if (n === 1) return 'padre';
  if (n === 2) return 'abuelo';
  return `${n} generaciones`;
}

function Group({
  title,
  ids,
  all,
  colors,
  onSelect,
  retrato,
}: {
  title: string;
  ids: number[];
  all: Personas;
  colors: Colors;
  onSelect: (id: number) => void;
  retrato: (id: number) => string | undefined;
}) {
  const people = ids.map((id) => all.get(id)).filter((p): p is Persona => !!p);
  if (!people.length) return null;
  return (
    <View style={{ marginTop: 24 }}>
      <Text style={[styles.h2, { color: colors.text }]}>
        {title} <Text style={{ color: colors.muted, fontSize: 15 }}>({people.length})</Text>
      </Text>
      <View style={styles.chips}>
        {people.map((p) => (
          <Pressable
            key={p.id}
            onPress={() => onSelect(p.id)}
            style={({ pressed }) => [
              styles.chip,
              { borderColor: colors.border, backgroundColor: colors.surface },
              pressed && { opacity: 0.7 },
            ]}
          >
            {retrato(p.id) ? (
              <Retrato id={retrato(p.id)!} tipo={p.sexo === 'f' ? 'f' : 'm'} nombre={p.nombre} colors={colors} size={28} radio={14} />
            ) : (
              <Avatar persona={p} colors={colors} size={28} />
            )}
            <Text style={{ color: colors.text, fontFamily: serif, fontSize: 15 }}>{p.nombre}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function Message({ text, colors }: { text: string; colors: Colors }) {
  return <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 40, padding: 16 }}>{text}</Text>;
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48, maxWidth: 760, width: '100%', alignSelf: 'center' },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  title: { fontSize: 30, lineHeight: 35, fontFamily: serif, fontWeight: '700', marginTop: 2, letterSpacing: -0.3 },
  heroMedalla: { width: 100, height: 100, borderRadius: 50, borderWidth: 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  ficheta: { flexDirection: 'row', flexWrap: 'wrap', borderTopWidth: 1.5, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10, marginTop: 18 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 4 },
  citas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, marginBottom: 18 },
  cita: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, flexGrow: 1 },
  lineCard: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, padding: 16, marginTop: 20 },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 24, paddingVertical: 18 },
  hint: { fontSize: 12, textAlign: 'center', marginTop: 8 },
  h2: { fontSize: 20, fontFamily: serif, fontWeight: '600', marginBottom: 6 },
  lineRow: { flexDirection: 'row', alignItems: 'center', minHeight: 40, gap: 12 },
  mini: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  rail: { width: 34, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  railLine: { position: 'absolute', top: 0, bottom: 0, width: 2 },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  dotBig: { width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  lineName: { fontFamily: serif, fontSize: 17, flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 20, paddingLeft: 4, paddingRight: 12, paddingVertical: 4 },
  source: { fontSize: 12, lineHeight: 17, marginTop: 32, textAlign: 'center' },
});
