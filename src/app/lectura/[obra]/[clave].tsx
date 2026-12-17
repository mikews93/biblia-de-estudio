// /lectura/hodge/120 o /lectura/dic-isbe/ATONEMENT: la sección exacta de una obra que la IA citó como fuente en un
// estudio, un pódcast o Preparar un mensaje (src/lib/destinoFuente.ts). Se lee en español: cada parte se traduce la
// primera vez que alguien la abre y queda para todos. ?t= trae el nombre con que la fuente aparecía en la respuesta.
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import Appear from '@/components/Appear';
import { BooksIcon, ChevronLeftIcon, ChevronRightIcon } from '@/components/icons';
import NoEncontrada from '@/components/NoEncontrada';
import { type Book, getBooks } from '@/lib/data';
import { lecturaHref, limpiarTitulo } from '@/lib/destinoFuente';
import { type LecturaInfo, getLectura, traducirLectura } from '@/lib/lectura';
import { verseHref } from '@/lib/routes';
import { bloques, enlazar } from '@/lib/sermonesTexto';
import { Colors, sans, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t as tr } from '@/lib/i18n';
export default function LecturaScreen() {
  const { obra, clave, t } = useLocalSearchParams<{ obra: string; clave: string; t?: string }>();
  const id = String(obra ?? '');
  const k = String(clave ?? '');
  return <Lectura key={`${id}/${k}`} obra={id} clave={k} titulo={t ? String(t) : ''} />;
}

type Estado = { textos: string[]; cargando: boolean; error: string };

function Lectura({ obra, clave, titulo }: { obra: string; clave: string; titulo: string }) {
  const colors = useColors();
  const [info, setInfo] = useState<LecturaInfo | null | undefined>(undefined);
  const [books, setBooks] = useState<Book[]>([]);
  const [st, setSt] = useState<Estado>({ textos: [], cargando: true, error: '' });
  const [vivo, setVivo] = useState('');
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => {
    getBooks().then(setBooks, () => {});
    getLectura(obra, clave).then(setInfo, (e: Error) => {
      setInfo(undefined);
      setSt({ textos: [], cargando: false, error: e.message });
    });
    return () => ctrl.current?.abort();
  }, [obra, clave]);

  /** Trae la parte «i»: guardada, o traduciéndola ahora. */
  const traer = useCallback(
    async (i: number) => {
      setSt((s) => ({ ...s, cargando: true, error: '' }));
      const abort = new AbortController();
      ctrl.current = abort;
      try {
        const { texto } = await traducirLectura(obra, clave, i, setVivo, abort.signal);
        setVivo('');
        setSt((s) => ({ textos: [...s.textos, texto], cargando: false, error: '' }));
      } catch (e) {
        setVivo('');
        if (!abort.signal.aborted) setSt((s) => ({ ...s, cargando: false, error: (e as Error).message }));
      }
    },
    [obra, clave],
  );

  // Al abrir: las partes ya traducidas, seguidas, y si la primera no lo está, se traduce.
  useEffect(() => {
    if (!info) return;
    const hechas: string[] = [];
    for (const x of info.traducidas) {
      if (!x) break;
      hechas.push(x);
    }
    setSt({ textos: hechas, cargando: false, error: '' });
    if (!hechas.length && info.partes) traer(0);
  }, [info, traer]);

  if (info === null) return <NoEncontrada />;

  // El título en español: el de la traducción si empieza con uno; si no, el tema de un diccionario o «Sección N».
  const primero = st.textos[0] ?? vivo;
  const cabecera = /^##?\s+(.+)\n/.exec(primero)?.[1]?.trim();
  const esDiccionario = obra.startsWith('dic-');
  const nombre = cabecera ?? (esDiccionario ? limpiarTitulo(titulo, info?.corto) || clave : info ? `Sección ${Number(clave) + 1}` : '');
  const sinCabecera = (t: string, i: number) => (i === 0 && cabecera ? t.replace(/^##?\s+.+\n+/, '') : t);
  const faltan = info ? info.partes - st.textos.length : 0;
  const ir = (href: string, dir: 'forward' | 'back') => navigate(() => router.replace(href as never), dir);
  const abrirRef = (b: string, c: number, v: number) => navigate(() => router.push(verseHref(b, c, v)), 'forward');

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: info?.corto ?? tr('Fuente') }} />
      <Appear>
        <Text style={[styles.overline, { color: colors.warm }]}>{info ? `${info.corto} · ${info.autor}` : ' '}</Text>
        {nombre ? (
          <Text style={[styles.title, { color: colors.text }]}>{nombre}</Text>
        ) : (
          !info && <View style={[styles.hueco, { backgroundColor: colors.border, width: '70%', height: 30, marginTop: 8 }]} />
        )}
        {!!info && (
          <View style={[styles.nota, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <BooksIcon color={colors.accent} size={16} strokeWidth={2} />
            <Text style={[styles.notaText, { color: colors.muted }]}>
              <Text style={{ color: colors.text, fontWeight: '600' }}>
                {info.año}
                {info.tradicion ? ` · tradición ${info.tradicion}` : ''}.
              </Text>{' '}
              La fuente que citó la respuesta, en su lugar exacto: una obra humana, no la Escritura.
            </Text>
          </View>
        )}
        <View style={[styles.regla, { backgroundColor: colors.warm }]} />
      </Appear>

      {st.textos.map((x, i) => (
        <Cuerpo key={i} texto={sinCabecera(x, i)} books={books} colors={colors} onRef={abrirRef} />
      ))}
      {!!vivo && <Cuerpo texto={sinCabecera(vivo, st.textos.length)} books={books} colors={colors} onRef={abrirRef} />}

      {(st.cargando || info === undefined) && !vivo && !st.error && (
        <View style={{ gap: 12, marginTop: 6 }} accessibilityLabel={tr('Preparando la traducción')}>
          {(['96%', '90%', '93%', '84%', '58%'] as const).map((w) => (
            <View key={w} style={[styles.hueco, { backgroundColor: colors.border, width: w }]} />
          ))}
          {!!info && <Text style={{ color: colors.muted, fontSize: 13 }}>{tr('Se traduce al español la primera vez que alguien la abre.')}</Text>}
        </View>
      )}
      {st.cargando && !!vivo && <ActivityIndicator color={colors.accent} style={{ alignSelf: 'flex-start', marginTop: 4 }} />}
      {!!st.error && <Text style={[styles.error, { color: colors.muted }]}>{st.error}</Text>}

      {!!info && !st.cargando && faltan > 0 && (
        <Pressable
          onPress={() => traer(st.textos.length)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.seguir, { backgroundColor: colors.accent }, pressed && { opacity: 0.85 }]}
        >
          <Text style={[styles.seguirText, { color: colors.background }]}>{st.error ? 'Intentar de nuevo' : 'Seguir leyendo'}</Text>
          {info.partes > 1 && (
            <Text style={[styles.seguirMeta, { color: colors.background }]}>
              parte {st.textos.length + 1} de {info.partes}
            </Text>
          )}
        </Pressable>
      )}

      {!!info && !st.cargando && faltan === 0 && (info.anterior || info.siguiente) && (
        <View style={[styles.nav, { borderColor: colors.border }]}>
          {info.anterior ? (
            <Pressable onPress={() => ir(lecturaHref(obra, info.anterior!), 'back')} accessibilityRole="link" style={styles.navBtn} hitSlop={6}>
              <ChevronLeftIcon color={colors.accent} size={16} />
              <Text style={[styles.navText, { color: colors.accent }]}>{tr('Sección anterior')}</Text>
            </Pressable>
          ) : (
            <View />
          )}
          {info.siguiente && (
            <Pressable onPress={() => ir(lecturaHref(obra, info.siguiente!), 'forward')} accessibilityRole="link" style={styles.navBtn} hitSlop={6}>
              <Text style={[styles.navText, { color: colors.accent }]}>{tr('Sección siguiente')}</Text>
              <ChevronRightIcon color={colors.accent} size={16} />
            </Pressable>
          )}
        </View>
      )}

      {!!info && (
        <Text style={[styles.pie, { color: colors.muted }]}>
          {info.corto.includes(info.autor.split(' ').pop() ?? '') ? '' : `${info.autor}, `}
          {info.corto} ({info.año}). Obra de dominio público traducida al español con IA; puede tener errores.{' '}
          <Text onPress={() => navigate(() => router.push('/fuentes' as never), 'forward')} accessibilityRole="link" style={{ color: colors.accent }}>
            {tr('Todas las fuentes de Zarza')}
          </Text>
        </Text>
      )}
    </ScrollView>
  );
}

function Cuerpo({
  texto,
  books,
  colors,
  onRef,
}: {
  texto: string;
  books: Book[];
  colors: Colors;
  onRef: (book: string, chapter: number, verse: number) => void;
}) {
  const conRefs = (t: string) =>
    enlazar(t, books).map((x, i) =>
      x.ref ? (
        <Text
          key={i}
          onPress={() => onRef(x.ref!.book, x.ref!.chapter, x.ref!.verse)}
          accessibilityRole="link"
          style={{ color: colors.warm, textDecorationLine: 'underline', textDecorationColor: colors.warmSoft }}
        >
          {x.texto}
        </Text>
      ) : (
        x.texto
      ),
    );
  return (
    <View>
      {bloques(texto).map((b, i) =>
        b.tipo === 'h' ? (
          <Text key={i} style={[styles.sub, { color: colors.text }]}>
            {b.texto}
          </Text>
        ) : b.tipo === 'c' ? (
          <View key={i} style={[styles.cita, { borderColor: colors.warm }]}>
            <Text style={[styles.p, { color: colors.text, fontStyle: 'italic', marginBottom: 0 }]}>{conRefs(b.texto)}</Text>
          </View>
        ) : (
          <Text key={i} style={[styles.p, { color: colors.text }]}>
            {conRefs(b.texto)}
          </Text>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 22, paddingBottom: 72, maxWidth: 660, width: '100%', alignSelf: 'center' },
  overline: { fontFamily: sans, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 8 },
  title: { fontFamily: serif, fontSize: 30, lineHeight: 37, marginTop: 10 },
  nota: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 12, marginTop: 18 },
  notaText: { flex: 1, fontFamily: sans, fontSize: 13, lineHeight: 19 },
  regla: { width: 44, height: 3, borderRadius: 2, marginTop: 20, marginBottom: 22 },
  p: { fontFamily: serif, fontSize: 18, lineHeight: 30, marginBottom: 18 },
  sub: { fontFamily: serif, fontSize: 21, lineHeight: 28, marginTop: 8, marginBottom: 12 },
  cita: { borderLeftWidth: 3, paddingLeft: 14, marginBottom: 18 },
  hueco: { height: 15, borderRadius: 8, opacity: 0.6 },
  error: { fontSize: 15, marginTop: 8 },
  seguir: { borderRadius: 999, paddingVertical: 14, paddingHorizontal: 22, alignItems: 'center', marginTop: 10, alignSelf: 'center', minWidth: 230 },
  seguirText: { fontSize: 16, fontWeight: '700' },
  seguirMeta: { fontSize: 12, marginTop: 2, opacity: 0.8 },
  nav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 18, marginTop: 14 },
  navBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  navText: { fontSize: 15, fontWeight: '700' },
  pie: { fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 30 },
});
