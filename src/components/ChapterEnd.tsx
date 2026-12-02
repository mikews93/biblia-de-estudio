import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconText } from '@/components/comunidad/ui';
import SermonesCapitulo from '@/components/SermonesCapitulo';
import { CheckIcon } from '@/components/icons';
import { useAccount } from '@/lib/comunidad';
import { concordanceHref } from '@/lib/concordancia';
import { Book, Rara, getBooks, getPlaces, getRaras } from '@/lib/data';
import { formatRef } from '@/lib/refs';
import { planDef, plansWaitingFor, todayKey, usePlans } from '@/lib/planes';
import { questionFor, seasonTint } from '@/lib/retos';
import { WEEKLY_GOAL, markChapterRead, useProgress, weekDays } from '@/lib/progress';
import { pedirResenaSiToca } from '@/lib/resena';
import { BOOK_SLUGS, chapterHref } from '@/lib/routes';
import { Colors, serif } from '@/lib/theme';
import { navigate } from '@/lib/transition';

type Props = { book: Book; chapter: number; next: string | null; colors: Colors; onNext: () => void };

/** Cierre del capítulo: marcarlo como leído, la semana con su meta flexible y el avance del libro. */
export default function ChapterEnd({ book, chapter, next, colors, onNext }: Props) {
  const progress = useProgress();
  const readInBook = progress.chapters[book.id] ?? [];
  const plans = usePlans();
  // Un capítulo ya leído antes vuelve a ofrecer el botón si un plan lo tiene pendiente
  const done = readInBook.includes(chapter) && plansWaitingFor(plans, book.id, chapter).length === 0;
  const [books, setBooks] = useState<Book[]>([]);
  useEffect(() => {
    getBooks().then(setBooks).catch(() => {});
  }, []);
  const name = (id: string) => books.find((b) => b.id === id)?.name ?? '';
  // Planes en curso con este capítulo, y los que se terminaron hoy
  const myPlans = plans.filter(
    (p) => (!p.finished || p.finished === todayKey()) && p.started <= todayKey() && p.readings.some(([b, c]) => b === book.id && c === chapter),
  );
  const week = weekDays(progress.days);
  const daysThisWeek = week.filter((d) => d.read).length;
  const { grupos } = useAccount();
  const [places, setPlaces] = useState(0);

  useEffect(() => {
    getPlaces(book.id, chapter).then((p) => setPlaces(p.length));
  }, [book, chapter]);
  const [rara, setRara] = useState<Rara | null>(null);
  useEffect(() => {
    setRara(null);
    getRaras(book.id, chapter).then((r) => setRara(r[0] ?? null)).catch(() => {});
  }, [book, chapter]);

  return (
    <View style={styles.wrap}>
      <View style={[styles.ornament, { backgroundColor: colors.border }]} />

      {done ? (
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <IconText icon={CheckIcon} color={colors.accent} size={18}>
            <Text style={[styles.doneTitle, { color: colors.accent }]}>Capítulo leído</Text>
          </IconText>
          <View style={styles.week}>
            {week.map((d, i) => (
              <View key={i} style={styles.day}>
                <View
                  style={[
                    styles.dot,
                    { borderColor: d.isToday ? colors.accent : colors.border },
                    d.read && { backgroundColor: colors.accent, borderColor: colors.accent },
                  ]}
                />
                <Text style={{ color: colors.muted, fontSize: 11, marginTop: 4 }}>{d.label}</Text>
              </View>
            ))}
          </View>
          <Text style={[styles.caption, { color: colors.text }]}>
            {daysThisWeek >= WEEKLY_GOAL
              ? `¡Meta de la semana cumplida! ${daysThisWeek} días con la Palabra.`
              : `${daysThisWeek} de ${WEEKLY_GOAL} días esta semana. Si un día no puedes, no pasa nada.`}
          </Text>
          <View style={[styles.bar, { backgroundColor: colors.accentSoft }]}>
            <View
              style={[
                styles.barFill,
                { backgroundColor: colors.accent, width: `${(readInBook.length / book.chapters) * 100}%` },
              ]}
            />
          </View>
          <Text style={[styles.small, { color: colors.muted }]}>
            {readInBook.length === book.chapters
              ? `Terminaste ${book.name}.`
              : `${readInBook.length} de ${book.chapters} capítulos de ${book.name}`}
          </Text>
          {myPlans.map((p) => {
            const next = p.readings.findIndex((_, i) => !p.done[i]);
            const [nb, nc] = next === -1 ? ['', 0] : p.readings[next];
            return (
              <Pressable
                key={p.id}
                onPress={() =>
                  navigate(
                    () => router.push(next === -1 || (nb === book.id && nc === chapter + 1) ? `/planes/${p.def}` : chapterHref(nb, nc)),
                    'forward',
                  )
                }
                style={[styles.group, { borderColor: colors.border }]}
              >
                <Text style={{ color: colors.text, fontSize: 13, textAlign: 'center' }}>
                  {p.finished
                    ? `¡Terminaste el plan «${p.title}»! Ver tu recorrido ›`
                    : `${p.title}: ${Object.keys(p.done).length} de ${p.readings.length}` +
                      (nb === book.id && nc === chapter + 1 ? ' · ver el plan ›' : ` · Sigue con ${name(nb)} ${nc} ›`)}
                </Text>
              </Pressable>
            );
          })}
          {/* En un reto de temporada, la pregunta del día invita a quedarse un momento con lo leído */}
          {myPlans.map((p) => {
            const def = planDef(p.def, books);
            const q = def && questionFor(p, def, book.id, chapter);
            if (!def?.season || !q) return null;
            const tint = seasonTint(def.season, colors);
            return (
              <View key={`q-${p.id}`} style={[styles.think, { backgroundColor: tint.soft }]}>
                <Text style={{ color: tint.accent, fontSize: 11, fontWeight: '800', letterSpacing: 0.8 }}>
                  PARA PENSAR · RETO DE {tint.name.toUpperCase()}
                </Text>
                <Text style={{ color: colors.text, fontFamily: serif, fontSize: 17, lineHeight: 25, marginTop: 6 }}>{q.question}</Text>
                <Pressable
                  onPress={() => navigate(() => router.push(`/planes/${p.def}?dia=${q.index + 1}` as never), 'forward')}
                  accessibilityRole="link"
                >
                  <Text style={{ color: tint.accent, fontWeight: '700', marginTop: 10 }}>
                    {q.answered ? 'Ver mi respuesta ›' : 'Escribir mi respuesta ›'}
                  </Text>
                </Pressable>
              </View>
            );
          })}
          {grupos?.map((g) => (
            <Pressable
              key={g.id}
              onPress={() => navigate(() => router.push(`/grupos/${g.id}`), 'forward')}
              style={[styles.group, { borderColor: colors.border }]}
            >
              <Text style={{ color: colors.text, fontSize: 13 }}>
                {g.nombre}: {g.leyeronHoy} de {g.miembros} leyeron hoy ›
              </Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <Pressable
          onPress={() => markChapterRead(book.id, chapter).then(pedirResenaSiToca)}
          style={[styles.markButton, { borderColor: colors.accent }]}
          accessibilityRole="button"
        >
          <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 15 }}>Terminé este capítulo</Text>
        </Pressable>
      )}

      {rara && books.length > 0 && <CasiNadieNota rara={rara} book={book} chapter={chapter} books={books} colors={colors} />}

      {places > 0 && (
        <Pressable
          onPress={() => navigate(() => router.push(`/mapa/${BOOK_SLUGS[book.id] ?? book.id}/${chapter}` as never), 'forward')}
          accessibilityRole="link"
        >
          <Text style={{ color: colors.accent, fontWeight: '600', fontSize: 15 }}>
            Ver en el mapa {places === 1 ? 'el lugar' : `los ${places} lugares`} de este capítulo ›
          </Text>
        </Pressable>
      )}

      <Pressable
        onPress={() => navigate(() => router.push(`/tarjetas/${BOOK_SLUGS[book.id] ?? book.id}/${chapter}` as never), 'forward')}
        accessibilityRole="link"
      >
        <Text style={{ color: colors.accent, fontWeight: '600', fontSize: 15 }}>Crear tarjetas para recordar este capítulo ›</Text>
      </Pressable>

      <SermonesCapitulo book={book} chapter={chapter} colors={colors} />

      {next && (
        <Pressable onPress={onNext} style={[styles.next, { backgroundColor: colors.accentSoft }]}>
          <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 }}>SIGUIENTE</Text>
          <Text style={{ color: colors.text, fontSize: 18, fontFamily: serif, marginTop: 2 }}>{next} ›</Text>
        </Pressable>
      )}
    </View>
  );
}

/**
 * «Lo que casi nadie nota»: una palabra del original de este capítulo que sale solo 2 o 3 veces en toda la Biblia,
 * y dónde más. Lleva a la concordancia, con el versículo de aquí marcado.
 */
function CasiNadieNota({ rara, book, chapter, books, colors }: { rara: Rara; book: Book; chapter: number; books: Book[]; colors: Colors }) {
  const aqui = `${book.id}.${chapter}.${rara.v}`;
  const veces = rara.otros.length + 1;
  const otros = rara.otros.map((r) => formatRef(r, books));
  const lista = otros.length === 1 ? otros[0] : `${otros.slice(0, -1).join(', ')} y ${otros[otros.length - 1]}`;
  return (
    <Pressable
      onPress={() => navigate(() => router.push(concordanceHref(rara.s, aqui) as never), 'forward')}
      accessibilityRole="link"
      accessibilityLabel={`Lo que casi nadie nota: ${rara.l}, «${rara.g}», sale solo ${veces} veces en la Biblia. Ver dónde`}
      style={({ pressed }) => [styles.rara, { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.85 : 1 }]}
    >
      <Text style={[styles.raraKicker, { color: colors.accent }]}>LO QUE CASI NADIE NOTA</Text>
      <Text style={[styles.raraLema, { color: colors.text }]}>{rara.l}</Text>
      <Text style={{ color: colors.text, fontSize: 15, lineHeight: 22, textAlign: 'center' }}>
        «{rara.g}», en el versículo {rara.v}, sale solo <Text style={{ fontWeight: '700' }}>{veces} veces</Text> en toda la Biblia. También en {lista}.
      </Text>
      <Text style={{ color: colors.accent, fontWeight: '600', fontSize: 14, marginTop: 10 }}>Ver dónde y compararlos ›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  rara: { alignSelf: 'stretch', borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 18, paddingHorizontal: 20, alignItems: 'center' },
  raraKicker: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  raraLema: { fontSize: 30, fontFamily: serif, marginVertical: 6 },
  think: { alignSelf: 'stretch', borderRadius: 14, padding: 14, marginTop: 12 },
  wrap: { alignItems: 'center', marginTop: 40, gap: 16 },
  ornament: { width: 48, height: 2, borderRadius: 1, marginBottom: 8 },
  markButton: { borderWidth: 1.5, borderRadius: 24, paddingHorizontal: 22, paddingVertical: 12 },
  card: { alignSelf: 'stretch', borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 18, alignItems: 'center' },
  doneTitle: { fontSize: 16, fontWeight: '700' },
  week: { flexDirection: 'row', gap: 12, marginTop: 14 },
  day: { alignItems: 'center' },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 1.5 },
  caption: { fontSize: 14, textAlign: 'center', marginTop: 12 },
  bar: { height: 6, borderRadius: 3, alignSelf: 'stretch', marginTop: 16, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },
  small: { fontSize: 12, marginTop: 6 },
  group: { alignSelf: 'stretch', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, marginTop: 12, alignItems: 'center' },
  next: { borderRadius: 14, paddingVertical: 14, paddingHorizontal: 22, alignItems: 'center' },
});
