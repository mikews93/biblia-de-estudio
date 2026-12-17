import { useEffect, useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { CheckIcon, ChevronDownIcon, ChevronRightIcon, ExternalIcon, ShieldIcon } from '@/components/icons';
import { getBooks, getChapter } from '@/lib/data';
import { claseDeFuente, destinoDeFuente } from '@/lib/destinoFuente';
import type { Source } from '@/lib/estudio';
import { licensedById } from '@/lib/licenciadas';
import { Colors, sans, serif, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';
import {
  buscarCitas,
  esPasaje,
  esAviso,
  esProblema,
  mismoPasaje,
  pasajeDeFuente,
  refDe,
  type Revision,
  revisarCitas,
} from '@/lib/verificarCitas';

import { t } from '@/lib/i18n';
const sigla = (v: string) => licensedById(v)?.abbr ?? v.toUpperCase();

/** De varias revisiones de un mismo pasaje, la que más importa: un aviso antes que un «dice eso». */
const peso = (r: Revision) => (esProblema(r) ? 2 : r.estado === 'bien' ? 1 : 0);
const peor = (rs: Revision[]) => rs.reduce<Revision | undefined>((a, r) => (!a || peso(r) > peso(a) ? r : a), undefined);

// Sin fuentes, siempre la misma lista vacía: un `[]` nuevo en cada pintada volvía a lanzar la revisión de citas, que
// vuelve a pintar, y así sin parar. En Android la app se ponía lenta y se cerraba (Mike, 2026-12-14, Apocalipsis 21).
const SIN_FUENTES: Source[] = [];

/**
 * Plegadas por defecto: bajo la respuesta solo queda una fila («Fuentes · 3 · 2 citas revisadas ⌄») que se abre con
 * un toque. Los números ⟦n⟧ del texto siguen abriendo su fuente sin desplegar la lista. Si alguna cita no cuadra, la
 * lista se abre sola para que el aviso se vea.
 *
 * Las fuentes de una respuesta de la IA y, con `text`, la revisión de sus citas con el texto de la Biblia, en una
 * sola lista: cada pasaje lleva su marca (✓ o !) y lo que no cuadra se explica en su propia fila. Las citas escritas
 * en la respuesta que no son una fuente van al final. Sin `text` es solo la lista de fuentes.
 */
export default function Fuentes({
  sources = SIN_FUENTES,
  text,
  colors,
  onOpen,
  abierta: abiertaInicial = false,
}: {
  sources?: Source[];
  text?: string;
  colors: Colors;
  /** Empieza desplegada (por ejemplo cuando ya se tocó un «ver fuentes» antes). */
  abierta?: boolean;
  /** Recibe una cita («jhn.3.16») o una dirección de la app («/diccionario/123»): ver hrefDeCita. */
  onOpen?: (refOHref: string) => void;
}) {
  const { settings } = useSettings();
  const [revision, setRevision] = useState<Revision[] | null>(null);
  const [pasajes, setPasajes] = useState<Set<number>>(new Set());
  // Lo que eligió quien la tocó manda; si nadie la ha tocado, se abre sola cuando hay una cita para mirar.
  const [elegida, setElegida] = useState<boolean | null>(null);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const books = await getBooks();
      if (vivo) setPasajes(new Set(sources.filter((s) => esPasaje(s, books)).map((s) => s.n)));
      if (!text) return [];
      const citas = buscarCitas(text, books, sources);
      if (!citas.length) return [];
      const versiones = [...new Set([settings.version, 'rv1909'])];
      const nombre = (id: string) => books.find((b) => b.id === id)?.name ?? id;
      // Las comillas junto a una fuente ⟦n⟧ que no cuadran no se enseñan: lo citado puede ser otra cosa.
      return (await revisarCitas(citas, getChapter, versiones, nombre)).filter((r) => !esProblema(r) || esAviso(r));
    })()
      .catch(() => [])
      .then((r) => vivo && setRevision(r));
    return () => {
      vivo = false;
    };
  }, [text, sources, settings.version]);

  // Cada revisión va con su fuente (por número o por ser el mismo pasaje); las que no tienen fuente, aparte.
  const { porFuente, sueltas } = useMemo(() => {
    const porFuente = new Map<number, Revision[]>();
    const usadas = new Set<Revision>();
    for (const s of sources) {
      if (!pasajes.has(s.n) || !s.ref) continue;
      const p = pasajeDeFuente(s.ref);
      const suyas = (revision ?? []).filter((r) => r.cita.fuente === s.n || (p && mismoPasaje(r.cita.pasaje, p)));
      suyas.forEach((r) => usadas.add(r));
      if (suyas.length) porFuente.set(s.n, suyas);
    }
    const sueltas = (revision ?? []).filter((r) => !usadas.has(r));
    return { porFuente, sueltas: [...sueltas.filter(esProblema), ...sueltas.filter((r) => !esProblema(r))] };
  }, [sources, revision, pasajes]);

  const abierta = elegida ?? (abiertaInicial || !!revision?.some(esProblema));

  if (!sources.length && !sueltas.length) return null;

  const todas = revision ?? [];
  const problemas = todas.filter(esProblema).length;
  const n = todas.length;
  const resumen = !n
    ? null
    : problemas
      ? `${problemas === 1 ? 'Una cita' : `${problemas} citas`} para mirar de ${n}`
      : n === 1
        ? t('Revisamos la cita con el texto de la Biblia')
        : t('Revisamos las {n} citas con el texto de la Biblia', { n });

  const titulo = sources.length ? 'Fuentes' : 'Citas';
  const cuantas = sources.length || sueltas.length;
  // En la fila plegada, el sello corto: «2 citas revisadas» o «1 cita para mirar».
  const sello = !n
    ? null
    : problemas
      ? `${problemas === 1 ? '1 cita' : `${problemas} citas`} para mirar`
      : `${n === 1 ? '1 cita revisada' : `${n} citas revisadas`}`;
  const alternar = () => setElegida(!abierta);

  return (
    <View testID="fuentes" style={[styles.box, { borderColor: colors.border }]}>
      <Pressable
        testID="fuentes-plegar"
        onPress={alternar}
        accessibilityRole="button"
        accessibilityState={{ expanded: abierta }}
        accessibilityLabel={`${titulo}, ${cuantas}${sello ? `, ${sello}` : ''}: ${abierta ? 'ocultar' : 'mostrar'}`}
        hitSlop={6}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
          styles.head,
          (pressed || hovered) && { backgroundColor: colors.accentSoft },
        ]}
      >
        <Text style={[styles.title, { color: colors.muted }]}>{titulo.toUpperCase()}</Text>
        <View style={[styles.count, { backgroundColor: colors.accentSoft }]}>
          <Text style={[styles.countText, { color: colors.text }]}>{cuantas}</Text>
        </View>
        <View style={styles.headSpacer} />
        {!!sello && (
          <View style={[styles.sello, problemas ? { backgroundColor: colors.warmSoft } : null]}>
            {problemas ? (
              <View style={[styles.markSmall, { backgroundColor: colors.warm }]}>
                <Text style={[styles.bangSmall, { color: colors.background }]}>!</Text>
              </View>
            ) : (
              <ShieldIcon color={colors.muted} size={13} />
            )}
            <Text style={[styles.selloText, { color: problemas ? colors.text : colors.muted }]} numberOfLines={1}>
              {sello}
            </Text>
          </View>
        )}
        <View style={{ transform: [{ rotate: abierta ? '180deg' : '0deg' }] }}>
          <ChevronDownIcon color={colors.muted} size={16} />
        </View>
      </Pressable>
      {abierta && (
        <View style={styles.body}>
          {resumen && (
            <View
              testID="citas-resumen"
              style={[styles.summary, problemas ? [styles.summaryMal, { backgroundColor: colors.warmSoft }] : null]}
              accessibilityRole="summary"
            >
              <ShieldIcon color={problemas ? colors.warm : colors.muted} size={15} />
              <Text style={[styles.summaryText, { color: problemas ? colors.text : colors.muted }]}>{resumen}</Text>
            </View>
          )}
          {sources.map((s) => (
            <Fila
              key={s.n}
              numero={String(s.n)}
              label={s.label}
              r={peor(porFuente.get(s.n) ?? [])}
              clase={pasajes.has(s.n) ? null : claseDeFuente(s)}
              ref_={s.ref}
              fuente={s}
              colors={colors}
              onOpen={onOpen}
            />
          ))}
          {!!sueltas.length && (
            <>
              {!!sources.length && <Text style={[styles.sub, { color: colors.muted }]}>{t('CITADAS EN EL TEXTO')}</Text>}
              {sueltas.map((r, i) => (
                <Fila key={`c${i}`} numero="·" label={r.cita.texto} r={r} ref_={refDe(r.cita.pasaje)} colors={colors} onOpen={onOpen} />
              ))}
            </>
          )}
        </View>
      )}
    </View>
  );
}

function Fila({
  numero,
  label,
  r,
  clase,
  ref_,
  fuente,
  colors,
  onOpen,
}: {
  numero: string;
  label: string;
  r?: Revision;
  /** «comentario», «diccionario», «obra»…: la etiqueta junto al nombre. */
  clase?: string | null;
  ref_?: string;
  fuente?: Source;
  colors: Colors;
  onOpen?: (refOHref: string) => void;
}) {
  const mal = !!r && esProblema(r);
  // La que está en otro versículo abre ese versículo; la que no existe no abre nada.
  const ref =
    r?.estado === 'otro-versiculo'
      ? refDe({ ...r.cita.pasaje, verse: r.verso, verseEnd: r.verso })
      : r?.estado === 'no-existe'
        ? undefined
        : ref_;
  // Adónde lleva: el versículo (o el que de verdad dice esas palabras), el comentario en su obra, el artículo…
  const destino =
    r?.estado === 'no-existe' ? null : destinoDeFuente(fuente ? { ...fuente, ref: fuente.ref && ref } : { label, ref });
  let detalle: string | null = null;
  switch (r?.estado) {
    case 'no-existe':
      detalle = t('Este pasaje no existe: {detalle}', { detalle: r.detalle });
      break;
    case 'otro-versiculo':
      detalle = t('Esas palabras están en el versículo {verso}, no en el que se cita.', { verso: r.verso });
      break;
    case 'no-coincide':
      detalle = t('El versículo no dice eso. En la {sigla} dice:', { sigla: sigla(r.version) });
      break;
  }
  const marca = !r ? null : mal ? (
    <View style={[styles.mark, { backgroundColor: colors.warm }]}>
      <Text style={[styles.bang, { color: colors.background }]}>!</Text>
    </View>
  ) : (
    <View style={[styles.mark, { backgroundColor: colors.accentSoft }]}>
      <CheckIcon color={colors.text} size={11} strokeWidth={2.4} />
    </View>
  );
  // Lo que está bien solo lleva la marca; quien no ve la pantalla lo oye en la etiqueta.
  const estado = !r ? '' : mal ? 'cita para mirar' : r.estado === 'bien' ? `dice eso en la ${sigla(r.version)}` : 'el pasaje existe';

  const cuerpo = (
    <>
      <Text style={[styles.number, { color: mal ? colors.warm : colors.muted }]}>{numero}</Text>
      <View style={styles.main}>
        <View style={styles.line}>
          <Text style={[styles.label, { color: colors.text }, mal && styles.labelMal]}>{label}</Text>
          {!!clase && <Text style={[styles.tag, { color: colors.muted, borderColor: colors.border }]}>{clase}</Text>}
        </View>
        {mal && !!r?.cita.frase && (
          <Text style={[styles.frase, { color: colors.muted }]} numberOfLines={3}>
            «{r.cita.frase}»
          </Text>
        )}
        {!!detalle && <Text style={[styles.detail, { color: mal ? colors.text : colors.muted }]}>{detalle}</Text>}
        {r?.estado === 'no-coincide' && (
          <Text style={[styles.real, { color: colors.text }]} numberOfLines={4}>
            «{r.texto}»
          </Text>
        )}
      </View>
      {marca}
      {destino?.tipo === 'web' ? (
        <ExternalIcon color={colors.muted} size={14} />
      ) : destino ? (
        <ChevronRightIcon color={colors.muted} size={15} />
      ) : (
        <View style={{ width: 15 }} />
      )}
    </>
  );
  const fila = [styles.row, mal && [styles.rowMal, { backgroundColor: colors.warmSoft }]];
  const accion = !destino
    ? null
    : destino.tipo === 'web'
      ? () => Linking.openURL(destino.url)
      : () => {
          const a = destino.tipo === 'pasaje' ? destino.ref : destino.href;
          if (onOpen) onOpen(a);
          else navigate(() => router.push(destino.href as never), 'forward');
        };
  if (!accion) return <View style={fila}>{cuerpo}</View>;
  return (
    <Pressable
      onPress={accion}
      accessibilityRole="link"
      accessibilityLabel={
        destino?.tipo === 'pasaje' ? `${label}${estado ? `, ${estado}` : ''}: leer en su capítulo` : `${label}: ${destino?.accion.toLowerCase()}`
      }
      style={({ pressed }) => [fila, pressed && { opacity: 0.6 }]}
    >
      {cuerpo}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 14, paddingTop: 6 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 40,
    paddingHorizontal: 8,
    marginHorizontal: -8,
    borderRadius: 12,
  },
  title: { fontFamily: sans, fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  count: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  countText: { fontFamily: sans, fontSize: 11.5, fontWeight: '700' },
  headSpacer: { flex: 1 },
  sello: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, borderRadius: 10, paddingVertical: 3, paddingHorizontal: 6 },
  selloText: { fontFamily: sans, fontSize: 12.5, fontWeight: '600', flexShrink: 1 },
  markSmall: { width: 15, height: 15, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  bangSmall: { fontFamily: sans, fontSize: 10, fontWeight: '800', lineHeight: 12 },
  body: { gap: 2, paddingTop: 4 },
  sub: { fontFamily: sans, fontSize: 10.5, fontWeight: '700', letterSpacing: 1.1, marginTop: 12, marginBottom: 2 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, paddingVertical: 6, marginBottom: 2 },
  summaryMal: { paddingVertical: 9, paddingHorizontal: 10, marginHorizontal: -10, marginBottom: 6 },
  summaryText: { flex: 1, fontFamily: sans, fontSize: 13, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8, borderRadius: 12 },
  rowMal: { paddingHorizontal: 10, marginHorizontal: -10, marginVertical: 4 },
  number: { fontFamily: sans, fontWeight: '700', fontSize: 14, width: 20, textAlign: 'right', lineHeight: 21 },
  main: { flex: 1, gap: 3 },
  line: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  label: { fontFamily: sans, fontSize: 15, lineHeight: 21 },
  labelMal: { fontWeight: '700' },
  tag: {
    fontFamily: sans,
    fontSize: 10.5,
    fontWeight: '600',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 1,
    overflow: 'hidden',
  },
  mark: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  bang: { fontFamily: sans, fontSize: 11.5, fontWeight: '800', lineHeight: 14 },
  frase: { fontFamily: serif, fontSize: 14.5, fontStyle: 'italic', lineHeight: 21 },
  detail: { fontFamily: sans, fontSize: 13, lineHeight: 18 },
  real: { fontFamily: serif, fontSize: 15, lineHeight: 22 },
});
