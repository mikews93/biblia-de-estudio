// /apologetica/morison/3: un capítulo de un clásico de apologética en español. Cada capítulo viene en partes de hasta
// unas 900 palabras: las ya traducidas se ven enseguida y la siguiente se traduce al pedirla («Seguir leyendo»), una
// vez para todos (src/lib/apologeticaLeer.ts).
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import Appear from '@/components/Appear';
import { ChevronLeftIcon, ChevronRightIcon } from '@/components/icons';
import { CLASICOS } from '@/lib/apologetica';
import { type ObraLeer, capituloHref, getCatalogo, getParte, minutos, obraHref, traducirParte } from '@/lib/apologeticaLeer';
import { Colors, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t as tr } from '@/lib/i18n';
export default function CapituloScreen() {
  const { obra, capitulo } = useLocalSearchParams<{ obra: string; capitulo: string }>();
  const id = String(obra ?? '');
  const n = Math.max(0, Number(capitulo) - 1 || 0);
  return <Capitulo key={`${id}:${n}`} id={id} n={n} />;
}

type Estado = { textos: string[]; cargando: boolean; error: string };

function Capitulo({ id, n }: { id: string; n: number }) {
  const colors = useColors();
  const c = CLASICOS.find((x) => x.id === id);
  const [datos, setDatos] = useState<ObraLeer | null | undefined>(undefined);
  const [st, setSt] = useState<Estado>({ textos: [], cargando: true, error: '' });
  const [vivo, setVivo] = useState('');
  const ctrl = useRef<AbortController | null>(null);
  const cap = datos?.capitulos[n];

  useEffect(() => {
    getCatalogo().then((cat) => setDatos(cat[id] ?? null), () => setDatos(null));
    return () => ctrl.current?.abort();
  }, [id]);

  /** Trae la parte «i» (guardada o traduciéndola ahora). */
  const traer = useCallback(
    async (secciones: number[], i: number) => {
      setSt((s) => ({ ...s, cargando: true, error: '' }));
      const abort = new AbortController();
      ctrl.current = abort;
      try {
        const guardada = await getParte(id, secciones[i]);
        const texto = guardada.texto ?? (await traducirParte(id, secciones[i], setVivo, abort.signal)).texto;
        setVivo('');
        setSt((s) => ({ textos: [...s.textos, texto], cargando: false, error: '' }));
        return true;
      } catch (e) {
        if (!abort.signal.aborted) setSt((s) => ({ ...s, cargando: false, error: (e as Error).message }));
        setVivo('');
        return false;
      }
    },
    [id],
  );

  // Al abrir: las partes ya traducidas seguidas y, si ninguna lo está, la primera.
  useEffect(() => {
    if (!cap) return;
    let vivoAun = true;
    (async () => {
      const textos: string[] = [];
      for (const s of cap.s) {
        const g = await getParte(id, s).catch(() => ({ texto: null }));
        if (!vivoAun) return;
        if (!g.texto) break;
        textos.push(g.texto);
      }
      setSt({ textos, cargando: false, error: '' });
      if (!textos.length) traer(cap.s, 0);
    })();
    return () => {
      vivoAun = false;
    };
  }, [cap, id, traer]);

  if (!c || datos === null || (datos && !cap)) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <Stack.Screen options={{ title: tr('Clásicos') }} />
        <Text style={[styles.vacio, { color: colors.muted }]}>{tr('No encontramos este capítulo.')}</Text>
      </View>
    );
  }

  const total = datos?.capitulos.length ?? 0;
  const faltan = cap ? cap.s.length - st.textos.length : 0;
  const ir = (href: string, dir: 'forward' | 'back') => navigate(() => router.replace(href as never), dir);

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: c.titulo }} />
      <Appear>
        <Pressable onPress={() => ir(obraHref(id), 'back')} accessibilityRole="link" hitSlop={6}>
          <Text style={[styles.overline, { color: colors.warm }]}>
            {c.titulo} · {c.autor}
          </Text>
        </Pressable>
        <Text style={[styles.capNum, { color: colors.muted }]}>
          Capítulo {n + 1}
          {total ? ` de ${total}` : ''}
          {cap ? ` · ${minutos(cap.w)} min` : ''}
        </Text>
        {cap ? (
          <Text style={[styles.title, { color: colors.text, fontFamily: serif }]}>{cap.t}</Text>
        ) : (
          <View style={[styles.hueco, { backgroundColor: colors.border, width: '70%', height: 30, marginTop: 8 }]} />
        )}
        <View style={[styles.regla, { backgroundColor: colors.warm }]} />
      </Appear>

      {st.textos.map((t, i) => (
        <Texto key={i} texto={t} colors={colors} />
      ))}
      {!!vivo && <Texto texto={vivo} colors={colors} />}

      {st.cargando && !vivo && (
        <View style={{ gap: 12, marginTop: 6 }} accessibilityLabel={tr('Preparando la traducción')}>
          {(['96%', '90%', '93%', '84%', '58%'] as const).map((w) => (
            <View key={w} style={[styles.hueco, { backgroundColor: colors.border, width: w }]} />
          ))}
          <Text style={{ color: colors.muted, fontSize: 13 }}>{tr('Se traduce al español la primera vez que alguien la abre.')}</Text>
        </View>
      )}
      {st.cargando && !!vivo && <ActivityIndicator color={colors.accent} style={{ alignSelf: 'flex-start', marginTop: 4 }} />}
      {!!st.error && <Text style={[styles.error, { color: colors.muted }]}>{st.error}</Text>}

      {cap && !st.cargando && faltan > 0 && (
        <Pressable
          onPress={() => traer(cap.s, st.textos.length)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.seguir, { backgroundColor: colors.accent }, pressed && { opacity: 0.85 }]}
        >
          <Text style={[styles.seguirText, { color: colors.background }]}>
            {st.error ? tr('Intentar de nuevo') : tr('Seguir leyendo')}
          </Text>
          <Text style={[styles.seguirMeta, { color: colors.background }]}>
            parte {st.textos.length + 1} de {cap.s.length}
          </Text>
        </Pressable>
      )}

      {cap && !st.cargando && faltan === 0 && (
        <View style={[styles.nav, { borderColor: colors.border }]}>
          {n > 0 ? (
            <Pressable onPress={() => ir(capituloHref(id, n - 1), 'back')} accessibilityRole="link" style={styles.navBtn} hitSlop={6}>
              <ChevronLeftIcon color={colors.accent} size={16} />
              <Text style={[styles.navText, { color: colors.accent }]}>{tr('Anterior')}</Text>
            </Pressable>
          ) : (
            <View />
          )}
          {n + 1 < total ? (
            <Pressable onPress={() => ir(capituloHref(id, n + 1), 'forward')} accessibilityRole="link" style={styles.navBtn} hitSlop={6}>
              <Text style={[styles.navText, { color: colors.accent }]}>Capítulo {n + 2}</Text>
              <ChevronRightIcon color={colors.accent} size={16} />
            </Pressable>
          ) : (
            <Pressable onPress={() => ir('/apologetica', 'back')} accessibilityRole="link" style={styles.navBtn} hitSlop={6}>
              <Text style={[styles.navText, { color: colors.accent }]}>{tr('Volver a Defender la fe')}</Text>
              <ChevronRightIcon color={colors.accent} size={16} />
            </Pressable>
          )}
        </View>
      )}

      <Text style={[styles.pie, { color: colors.muted }]}>
        {c.autor}, {c.original} ({c.año}). Obra de dominio público traducida al español con IA; puede tener errores.
      </Text>
    </ScrollView>
  );
}

/** Párrafos separados por una línea en blanco; «## » es un título dentro del capítulo. */
function Texto({ texto, colors }: { texto: string; colors: Colors }) {
  return (
    <View>
      {texto
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p, i) =>
          p.startsWith('#') ? (
            <Text key={i} style={[styles.sub, { color: colors.text, fontFamily: serif }]}>
              {p.replace(/^#+\s*/, '')}
            </Text>
          ) : (
            <Text key={i} style={[styles.p, { color: colors.text, fontFamily: serif }]}>
              {conCursivas(p, colors)}
            </Text>
          ),
        )}
    </View>
  );
}

/** *cursiva* y **negrita** dentro de un párrafo. */
function conCursivas(p: string, colors: Colors) {
  return p.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).map((t, i) =>
    t.startsWith('**') ? (
      <Text key={i} style={{ fontWeight: '700', color: colors.text }}>
        {t.slice(2, -2)}
      </Text>
    ) : t.startsWith('*') && t.length > 2 ? (
      <Text key={i} style={{ fontStyle: 'italic' }}>
        {t.slice(1, -1)}
      </Text>
    ) : (
      t
    ),
  );
}

const styles = StyleSheet.create({
  content: { padding: 22, paddingBottom: 72, maxWidth: 660, width: '100%', alignSelf: 'center' },
  overline: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 8 },
  capNum: { fontSize: 13, fontWeight: '600', marginTop: 18 },
  title: { fontSize: 30, lineHeight: 37, marginTop: 4 },
  regla: { width: 44, height: 3, borderRadius: 2, marginTop: 18, marginBottom: 22 },
  p: { fontSize: 18, lineHeight: 30, marginBottom: 18 },
  sub: { fontSize: 21, lineHeight: 28, marginTop: 8, marginBottom: 12 },
  hueco: { height: 15, borderRadius: 8, opacity: 0.6 },
  error: { fontSize: 15, marginTop: 8 },
  seguir: { borderRadius: 999, paddingVertical: 14, paddingHorizontal: 22, alignItems: 'center', marginTop: 10, alignSelf: 'center', minWidth: 230 },
  seguirText: { fontSize: 16, fontWeight: '700' },
  seguirMeta: { fontSize: 12, marginTop: 2, opacity: 0.8 },
  nav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 18, marginTop: 14 },
  navBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  navText: { fontSize: 15, fontWeight: '700' },
  pie: { fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 30 },
  vacio: { fontSize: 15, textAlign: 'center', marginTop: 30, padding: 20 },
});
