import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CloseIcon, LecternIcon } from '@/components/icons';
import SermonFila from '@/components/SermonFila';
import type { Book } from '@/lib/data';
import { PREDICADORES, type SermonInfo, sermonesDe, useMarcas, useTitulosEs } from '@/lib/sermones';
import { Colors, serif } from '@/lib/theme';
import { navigate } from '@/lib/transition';


import { t } from '@/lib/i18n';
type Props = {
  book: Book;
  chapter: number;
  colors: Colors;
  /** En el panel del versículo: solo los sermones cuyo texto incluye este versículo. */
  versiculo?: number;
  /** Se llama antes de abrir un sermón (el panel del versículo se cierra). */
  onNavigate?: () => void;
  /** Cuántos sermones se ven antes de «Ver los N» (3; al final del capítulo, como sugerencia, 1). */
  mostrar?: number;
  /** Al final del capítulo: ✕ para cerrar la sugerencia. */
  onCerrar?: () => void;
};

/** Al final del capítulo o en el panel del versículo: los sermones clásicos que predican sobre él (src/lib/sermones.ts), si hay. */
export default function SermonesCapitulo({ book, chapter, colors, versiculo, onNavigate, mostrar = 3, onCerrar }: Props) {
  const [lista, setLista] = useState<SermonInfo[]>([]);
  const marcas = useMarcas();
  useEffect(() => {
    let alive = true;
    setLista([]);
    sermonesDe(book.id, chapter, versiculo)
      .then((l) => {
        if (!alive) return;
        // Primero los más conocidos (por predicador distinto), después el resto en orden de versículo
        const vistos = new Set<string>();
        const primero = l.filter((s) => (vistos.has(s.autor) ? false : (vistos.add(s.autor), true)));
        setLista([...primero, ...l.filter((s) => !primero.includes(s))]);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [book.id, chapter, versiculo]);
  const visibles = lista.slice(0, mostrar);
  useTitulosEs(visibles);
  if (!lista.length) return null;

  const autores = [...new Set(lista.map((s) => PREDICADORES[s.autor]?.corto))];
  const ir = (href: string) => {
    onNavigate?.();
    navigate(() => router.push(href as never), 'forward');
  };
  const donde = versiculo ? `${book.name} ${chapter}:${versiculo}` : `${book.name} ${chapter}`;
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.head}>
        <View style={[styles.icono, { backgroundColor: colors.warmSoft }]}>
          <LecternIcon color={colors.warm} size={18} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.over, { color: colors.warm }]}>{t('Sermones clásicos')}</Text>
          <Text style={[styles.titulo, { color: colors.text, fontFamily: serif }]}>
            {lista.length === 1 ? `Un sermón sobre ${donde}` : `${lista.length} sermones sobre ${donde}`}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 13 }}>{autores.join(', ')}</Text>
        </View>
        {onCerrar && (
          <Pressable onPress={onCerrar} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Cerrar la sugerencia')} style={{ alignSelf: 'flex-start' }}>
            <CloseIcon color={colors.muted} size={16} />
          </Pressable>
        )}
      </View>
      {visibles.map((s) => (
        <SermonFila
          key={s.id}
          s={s}
          primero={false}
          nombre={book.name}
          colors={colors}
          marca={marcas[s.id]}
          onPress={() => ir(`/sermones/${s.id}`)}
        />
      ))}
      {lista.length > mostrar && (
        <Pressable
          onPress={() => ir(`/sermones?libro=${book.id}&cap=${chapter}`)}
          accessibilityRole="link"
          style={({ pressed }) => [styles.todos, { borderColor: colors.border }, pressed && { opacity: 0.75 }]}
        >
          <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 15 }}>Ver los {lista.length} sermones ›</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, paddingBottom: 6 },
  icono: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  over: { fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.8 },
  titulo: { fontSize: 18, lineHeight: 24, marginTop: 1 },
  todos: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 14, alignItems: 'center' },
});
