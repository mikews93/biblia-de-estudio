// Las palabras del griego y del hebreo dentro de un texto (respuestas de la IA, notas del sermón al presentar) que se
// pueden tocar para ver su ficha: la misma del interlineal del lector, con su significado, su Strong, cómo se traduce
// y todas las veces que sale en la Biblia. La búsqueda está en src/lib/originales.ts.

import { ReactNode, useEffect, useMemo, useState } from 'react';
import { Text } from 'react-native';

import WordCard from '@/components/WordCard';
import { type Book, type Word, getBooks, getConcordance, getInterlinear, load } from '@/lib/data';
import {
  type Candidata,
  type EnVerso,
  type Lugar,
  archivoIndice,
  buscarEnVersos,
  candidatas,
  hablaDelOriginal,
  lugarDeRef,
  lugaresEn,
  trozosOriginales,
  versosDe,
} from '@/lib/originales';
import type { Colors } from '@/lib/theme';

export type Hallazgo = { word: Word; reference: string; study?: { book: Book; chapter: number; verse: number; index: number } };

/** Cuántos capítulos del interlineal se leen como mucho para un texto. */
const MAX_CAPITULOS = 8;

const etiqueta = (v: EnVerso, books: Book[]) => `${books.find((b) => b.id === v.book)?.name ?? v.book} ${v.chapter}:${v.verse}`;

async function versosDeLugares(lugares: Lugar[]): Promise<EnVerso[]> {
  const caps: Lugar[] = [];
  for (const l of lugares) if (!caps.some((c) => c.book === l.book && c.chapter === l.chapter)) caps.push(l);
  const leidos = await Promise.all(
    caps.slice(0, MAX_CAPITULOS).map((c) =>
      getInterlinear(c.book, c.chapter)
        .then((cap) => [c, cap ?? {}] as const)
        .catch(() => [c, {}] as const),
    ),
  );
  const porCap = new Map(leidos.map(([c, cap]) => [`${c.book}.${c.chapter}`, cap]));
  // Primero los versículos citados, en su orden; luego el resto de sus capítulos (la IA cita un versículo y la
  // palabra está en el de al lado).
  const out: EnVerso[] = [];
  for (const l of lugares) {
    const cap = porCap.get(`${l.book}.${l.chapter}`);
    if (cap) out.push(...versosDe(l, cap));
  }
  for (const c of caps) {
    const cap = porCap.get(`${c.book}.${c.chapter}`);
    if (cap) out.push(...versosDe({ book: c.book, chapter: c.chapter }, cap));
  }
  return out;
}

/** Con el índice de toda la Biblia: el Strong de lo escrito y una aparición suya en el interlineal. */
async function porIndice(c: Candidata, versos: EnVerso[]): Promise<EnVerso | null> {
  const indice = await load<Record<string, string[]>>(archivoIndice(c.clave), true).catch(() => ({}) as Record<string, string[]>);
  const strongs = indice[c.clave];
  if (!strongs?.length) return null;
  const cerca = versos.find((v) => strongs.includes(v.word[6]));
  if (cerca) return cerca;
  const conc = await getConcordance(strongs[0]).catch(() => null);
  const uso = conc?.uses[0];
  const lugar = uso && lugarDeRef(uso[0]);
  if (!lugar) return null;
  const cap = await getInterlinear(lugar.book, lugar.chapter).catch(() => null);
  return cap ? (versosDe(lugar, cap).find((v) => v.word[6] === strongs[0]) ?? null) : null;
}

/**
 * Busca las palabras del original de un texto en el interlineal de los pasajes que cita (y, si el texto habla del
 * original, en el índice de toda la Biblia). Devuelve lo encontrado por clave; mientras busca, nada.
 */
export function useOriginales(
  texto: string,
  contexto: {
    /** Pasajes que el texto trata (el del mensaje, el del estudio), además de los que cita. */
    lugares?: Lugar[];
    /** Refs de las fuentes de la respuesta («act.17.3»): «Griego de Hechos 17:3» trae el versículo. */
    refs?: (string | undefined)[];
  } = {},
  activo = true,
): Map<string, Hallazgo> {
  const cands = useMemo(() => (activo ? candidatas(texto).filter((c) => c.clave) : []), [texto, activo]);
  const extra = [
    ...(contexto.refs ?? []).flatMap((r) => (r ? [lugarDeRef(r)].filter((l): l is Lugar => !!l) : [])),
    ...(contexto.lugares ?? []),
  ];
  const clave = `${cands.map((c) => c.clave).join('|')}#${extra.map((l) => `${l.book}.${l.chapter}.${l.from ?? ''}-${l.to ?? ''}`).join(',')}`;
  const [hallados, setHallados] = useState<{ clave: string; m: Map<string, Hallazgo> } | null>(null);
  useEffect(() => {
    if (!cands.length) return;
    let vivo = true;
    (async () => {
      const books = await getBooks();
      // Primero lo que cita el texto mismo, luego las fuentes y el pasaje.
      const versos = await versosDeLugares([...lugaresEn(texto, books), ...extra]);
      const m = new Map<string, Hallazgo>();
      const original = hablaDelOriginal(texto);
      for (const c of cands) {
        if (m.has(c.clave)) continue;
        let v = buscarEnVersos(c, versos);
        if (!v && c.escritura === 'latina' && c.clave.length >= 4 && original) v = await porIndice(c, versos);
        if (!v) continue;
        const book = books.find((b) => b.id === v.book);
        m.set(c.clave, {
          word: v.word,
          reference: etiqueta(v, books),
          ...(book && { study: { book, chapter: v.chapter, verse: v.verse, index: v.index } }),
        });
      }
      if (vivo) setHallados({ clave, m });
    })().catch(() => {});
    return () => {
      vivo = false;
    };
    // `clave` resume cands y lugares.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);
  return hallados?.clave === clave ? hallados.m : VACIO;
}

const VACIO = new Map<string, Hallazgo>();

/** La palabra encontrada, para tocarla: en el color del griego del lector, con un subrayado de puntos. */
export function PalabraOriginal({
  texto,
  hallazgo,
  cursiva,
  colors,
  onPress,
}: {
  texto: string;
  hallazgo?: Hallazgo;
  cursiva?: boolean;
  colors: Colors;
  onPress: (h: Hallazgo) => void;
}) {
  if (!hallazgo) return <Text style={cursiva ? { fontStyle: 'italic' } : undefined}>{texto}</Text>;
  return (
    <Text
      onPress={() => onPress(hallazgo)}
      // Como enlace y no botón: en la web un botón es un bloque en línea y el navegador parte la línea antes de él.
      role="link"
      accessibilityLabel={`${texto}: ver la palabra ${hallazgo.word[4]} en el original`}
      style={{
        fontStyle: cursiva ? 'italic' : 'normal',
        color: colors.greek,
        textDecorationLine: 'underline',
        textDecorationStyle: 'dotted',
        textDecorationColor: colors.greek,
      }}
    >
      {texto}
    </Text>
  );
}

/** Un texto sin asteriscos, con sus palabras del original tocables (las demás cursivas, solo en cursiva). */
export function conOriginales(texto: string, hallados: Map<string, Hallazgo>, colors: Colors, onPress: (h: Hallazgo) => void, clave = ''): ReactNode[] {
  const trozos = trozosOriginales(texto);
  return trozos.map((t, i) =>
    t.candidata ? (
      <PalabraOriginal
        key={`${clave}o${i}`}
        texto={t.texto}
        cursiva={t.candidata.cursiva}
        hallazgo={hallados.get(t.candidata.clave)}
        colors={colors}
        onPress={onPress}
      />
    ) : // «(» pegado a la palabra que sigue: sin esto el navegador puede dejarlo solo al final de la línea.
    trozos[i + 1]?.candidata && /[(«"“¡¿]$/.test(t.texto) ? (
      `${t.texto}\u2060`
    ) : (
      t.texto
    ),
  );
}

/** La ficha de la palabra tocada, la misma del lector. */
export function FichaOriginal({ hallazgo, onClose }: { hallazgo: Hallazgo | null; onClose: () => void }) {
  if (!hallazgo) return null;
  return <WordCard word={hallazgo.word} reference={hallazgo.reference} study={hallazgo.study} onClose={onClose} />;
}
