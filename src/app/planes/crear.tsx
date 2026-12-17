import AsyncStorage from '@react-native-async-storage/async-storage';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import Appear from '@/components/Appear';
import PortadaEditor from '@/components/PortadaEditor';
import Welcome from '@/components/comunidad/Welcome';
import { confirm } from '@/components/comunidad/confirm';
import { Button, ErrorText, Field, text } from '@/components/comunidad/ui';
import { ArrowDownIcon, ArrowUpIcon, CheckIcon, CloseIcon, PlusIcon, SparkIcon, TrashIcon } from '@/components/icons';
import { useAccount } from '@/lib/comunidad';
import { type Book, getBooks } from '@/lib/data';
import {
  type Borrador,
  type DiaPlan,
  CATEGORIAS,
  MAX_CATEGORIAS_PLAN,
  MAX_DESCRIPCION_PLAN,
  MAX_DIAS_PLAN,
  MAX_LECTURAS_DIA,
  MAX_NOTA_DIA,
  MAX_PREGUNTA_DIA,
  MAX_TITULO_DIA,
  MAX_TITULO_PLAN,
  borradorVacio,
  limpiarBorrador,
  parseLecturas,
  planUsuarioId,
} from '@/lib/planUsuario';
import { guardarPlan, sugerirPlan, verPlan } from '@/lib/planesComunidad';
import { type Colors, serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t as tr } from '@/lib/i18n';
const BORRADOR = 'plan-borrador';
const DIAS_IA = [
  { value: 5, label: '5 días' },
  { value: 7, label: 'Una semana' },
  { value: 14, label: 'Dos semanas' },
  { value: 21, label: 'Tres semanas' },
];

/**
 * Crear un plan de lectura propio o, con ?editar=CODIGO, cambiar uno mío. Cada día lleva sus capítulos, un título, la
 * reflexión de quien lo escribe y una pregunta. La IA puede proponer los días de un tema; la reflexión la escribe la
 * persona. Lo nuevo se va guardando en el teléfono para no perderlo si se cierra la app.
 */
export default function CrearPlan() {
  const colors = useColors();
  const { editar } = useLocalSearchParams<{ editar?: string }>();
  const { ready, usuario } = useAccount();
  const [books, setBooks] = useState<Book[]>([]);
  const [plan, setPlan] = useState<Borrador | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const cargado = useRef(false);

  useEffect(() => {
    getBooks().then(setBooks).catch(() => {});
  }, []);

  useEffect(() => {
    if (editar) {
      verPlan(editar)
        .then((p) => setPlan({ titulo: p.titulo, descripcion: p.descripcion, categorias: p.categorias, dias: p.dias, portada: p.portada ?? null }))
        .catch((e: Error) => setError(e.message));
      return;
    }
    AsyncStorage.getItem(BORRADOR)
      .then((raw) => setPlan(raw ? (JSON.parse(raw) as Borrador) : borradorVacio()))
      .catch(() => setPlan(borradorVacio()));
  }, [editar]);

  // Lo nuevo se guarda en el teléfono mientras se escribe
  useEffect(() => {
    if (!plan || editar) return;
    if (!cargado.current) {
      cargado.current = true;
      return;
    }
    const t = setTimeout(() => AsyncStorage.setItem(BORRADOR, JSON.stringify(plan)).catch(() => {}), 600);
    return () => clearTimeout(t);
  }, [plan, editar]);

  if (!ready) return <ActivityIndicator color={colors.accent} style={{ marginTop: 48 }} />;
  if (!usuario) {
    return (
      <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page}>
        <Stack.Screen options={{ title: tr('Crear un plan') }} />
        <Welcome intro={tr('Escribe tu propio plan de lectura: los capítulos de cada día, lo que Dios te mostró en ellos y una pregunta. Compártelo con tu grupo o con quien quieras.')} />
      </ScrollView>
    );
  }
  if (!plan) {
    return error ? <ErrorText>{error}</ErrorText> : <ActivityIndicator color={colors.accent} style={{ marginTop: 48 }} />;
  }

  // Con la función: una portada que llega tras subirla o pintarla no borra lo que se escribió mientras
  const cambiar = (patch: Partial<Borrador>) => setPlan((p) => (p ? { ...p, ...patch } : p));
  const cambiarDia = (i: number, patch: Partial<DiaPlan>) => cambiar({ dias: plan.dias.map((d, j) => (j === i ? { ...d, ...patch } : d)) });
  const mover = (i: number, a: number) => {
    const dias = [...plan.dias];
    [dias[i], dias[a]] = [dias[a], dias[i]];
    cambiar({ dias });
  };
  const quitarDia = async (i: number) => {
    const d = plan.dias[i];
    const lleno = d.nota || d.pregunta || d.titulo || d.lecturas.length;
    if (lleno && !(await confirm(tr('¿Quitar el día {i}?', { i: i + 1 }), tr('Se borra lo que escribiste en ese día.'), tr('Quitar')))) return;
    cambiar({ dias: plan.dias.filter((_, j) => j !== i) });
  };

  const guardar = async () => {
    const { faltas } = limpiarBorrador(plan, Object.fromEntries(books.map((b) => [b.id, b.chapters])));
    if (faltas.length) {
      setError(faltas[0]);
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      const r = await guardarPlan(plan, editar);
      if (!editar) AsyncStorage.removeItem(BORRADOR).catch(() => {});
      navigate(() => router.replace(`/planes/${planUsuarioId(r.plan.codigo)}${r.revision ? '?revision=1' : ''}` as never), 'forward');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: editar ? tr('Cambiar el plan') : tr('Crear un plan') }} />
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        {!editar && (
          <Text style={[text.body, { color: colors.muted, marginBottom: 18 }]}>
            {tr('Escribe el camino que te gustaría recorrer con otros: qué leer cada día, lo que Dios te mostró ahí y una pregunta para orar. Primero es solo tuyo; luego decides con quién compartirlo.')}
          </Text>
        )}

        {!editar && <ConLaIA colors={colors} onPlan={async (p) => {
          const vacio = plan.dias.every((d) => !d.lecturas.length && !d.nota) && !plan.titulo;
          if (!vacio && !(await confirm(tr('¿Usar la propuesta?'), tr('Reemplaza los días que ya tienes.'), tr('Usar')))) return;
          setPlan({ ...p, categorias: plan.categorias.length ? plan.categorias : p.categorias, portada: plan.portada ?? null });
        }} />}

        <View style={{ gap: 14, marginTop: 8 }}>
          <Field label={tr('Título')} value={plan.titulo} onChangeText={(titulo) => cambiar({ titulo })} placeholder={tr('Ej.: Paz en medio de la tormenta')} maxLength={MAX_TITULO_PLAN} />
          <Field
            label={tr('De qué trata')}
            value={plan.descripcion}
            onChangeText={(descripcion) => cambiar({ descripcion })}
            placeholder={tr('Para quién es y qué encontrará en estos días.')}
            multiline
            maxLength={MAX_DESCRIPCION_PLAN}
          />
        </View>

        <PortadaEditor
          portada={plan.portada}
          titulo={plan.titulo}
          descripcion={plan.descripcion}
          onChange={(portada) => cambiar({ portada })}
          colors={colors}
        />

        <Text style={[styles.label, { color: colors.muted }]}>TEMAS · HASTA {MAX_CATEGORIAS_PLAN}</Text>
        <View style={styles.chips}>
          {CATEGORIAS.map((c) => {
            const on = plan.categorias.includes(c.id);
            const lleno = !on && plan.categorias.length >= MAX_CATEGORIAS_PLAN;
            return (
              <Pressable
                key={c.id}
                disabled={lleno}
                onPress={() => cambiar({ categorias: on ? plan.categorias.filter((x) => x !== c.id) : [...plan.categorias, c.id] })}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on, disabled: lleno }}
                style={({ pressed }) => [
                  styles.chip,
                  { borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accentSoft : colors.surface },
                  lleno && { opacity: 0.4 },
                  pressed && { opacity: 0.7 },
                ]}
              >
                {on && <CheckIcon color={colors.accent} size={13} strokeWidth={2.6} />}
                <Text style={{ color: on ? colors.accent : colors.text, fontSize: 13, fontWeight: on ? '700' : '500' }}>{c.nombre}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.diasHead}>
          <Text style={[styles.diasTitle, { color: colors.text }]}>{tr('Los días')}</Text>
          <Text style={{ color: colors.muted, fontSize: 13 }}>{plan.dias.length} {plan.dias.length === 1 ? 'día' : 'días'}</Text>
        </View>
        <View style={{ gap: 14 }}>
          {plan.dias.map((d, i) => (
            <Dia
              key={i}
              n={i}
              dia={d}
              total={plan.dias.length}
              books={books}
              colors={colors}
              onChange={(patch) => cambiarDia(i, patch)}
              onUp={() => mover(i, i - 1)}
              onDown={() => mover(i, i + 1)}
              onRemove={() => quitarDia(i)}
            />
          ))}
        </View>
        {plan.dias.length < MAX_DIAS_PLAN && (
          <Pressable
            onPress={() => cambiar({ dias: [...plan.dias, { titulo: '', lecturas: [], nota: '', pregunta: '' }] })}
            accessibilityRole="button"
            style={({ pressed }) => [styles.addDia, { borderColor: colors.border }, pressed && { opacity: 0.7 }]}
          >
            <PlusIcon color={colors.accent} size={18} />
            <Text style={{ color: colors.accent, fontWeight: '700' }}>{tr('Añadir el día {n}', { n: plan.dias.length + 1 })}</Text>
          </Pressable>
        )}
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: colors.background, borderColor: colors.border }]}>
        {error && <ErrorText>{error}</ErrorText>}
        <Button label={editar ? tr('Guardar cambios') : tr('Guardar el plan')} onPress={guardar} busy={guardando} disabled={!books.length} />
      </View>
    </View>
  );
}

/** «Ayúdame con la IA»: un tema y cuántos días; la IA propone capítulos, títulos y preguntas. */
function ConLaIA({ colors, onPlan }: { colors: Colors; onPlan: (p: Borrador) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [tema, setTema] = useState('');
  const [dias, setDias] = useState(7);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!abierto) {
    return (
      <Pressable
        onPress={() => setAbierto(true)}
        accessibilityRole="button"
        style={({ pressed }) => [styles.ia, { backgroundColor: colors.accentSoft }, pressed && { opacity: 0.8 }]}
        testID="plan-ia"
      >
        <View style={[styles.iaIcon, { backgroundColor: colors.surface }]}>
          <SparkIcon color={colors.accent} size={20} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{tr('Empieza con la IA')}</Text>
          <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>{tr('Cuéntale el tema y te propone los capítulos y preguntas de cada día.')}</Text>
        </View>
      </Pressable>
    );
  }
  const pedir = async () => {
    setBusy(true);
    setError(null);
    try {
      onPlan(await sugerirPlan(tema, dias));
      setAbierto(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Appear>
      <View style={[styles.iaOpen, { backgroundColor: colors.accentSoft }]}>
        <Field
          label={tr('¿De qué quieres que trate?')}
          value={tema}
          onChangeText={setTema}
          placeholder={tr('Ej.: cómo perdonar a alguien que me hirió')}
          multiline
          maxLength={400}
        />
        <View style={[styles.chips, { marginTop: 12 }]}>
          {DIAS_IA.map((o) => (
            <Pressable
              key={o.value}
              onPress={() => setDias(o.value)}
              style={[styles.chip, { borderColor: dias === o.value ? colors.accent : colors.border, backgroundColor: dias === o.value ? colors.surface : 'transparent' }]}
            >
              <Text style={{ color: dias === o.value ? colors.accent : colors.text, fontSize: 13, fontWeight: dias === o.value ? '700' : '500' }}>{o.label}</Text>
            </Pressable>
          ))}
        </View>
        {error && <ErrorText>{error}</ErrorText>}
        <Text style={[text.small, { color: colors.muted, marginTop: 10 }]}>
          {tr('Es solo un punto de partida: cambia lo que quieras. La reflexión de cada día la escribes tú.')}
        </Text>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <Button label={busy ? tr('Armando los días…') : tr('Proponer los días')} icon={SparkIcon} onPress={pedir} busy={busy} disabled={tema.trim().length < 4} style={{ flex: 1 }} />
          <Button label={tr('Cerrar')} kind="quiet" onPress={() => setAbierto(false)} />
        </View>
      </View>
    </Appear>
  );
}

function Dia({
  n,
  dia,
  total,
  books,
  colors,
  onChange,
  onUp,
  onDown,
  onRemove,
}: {
  n: number;
  dia: DiaPlan;
  total: number;
  books: Book[];
  colors: Colors;
  onChange: (patch: Partial<DiaPlan>) => void;
  onUp: () => void;
  onDown: () => void;
  onRemove: () => void;
}) {
  const [lectura, setLectura] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const nombre = (id: string) => books.find((b) => b.id === id)?.name ?? id;
  const anadir = () => {
    const nuevas = parseLecturas(lectura, books);
    if (!nuevas) {
      setAviso(tr('No reconocimos esa cita. Prueba «Juan 3» o «Salmo 23».'));
      return;
    }
    const juntas = [...dia.lecturas, ...nuevas.filter(([b, c]) => !dia.lecturas.some(([x, y]) => x === b && y === c))];
    if (juntas.length > MAX_LECTURAS_DIA) {
      setAviso(tr('Un día lleva hasta {MAX_LECTURAS_DIA} capítulos.', { MAX_LECTURAS_DIA }));
      return;
    }
    onChange({ lecturas: juntas });
    setLectura('');
    setAviso(null);
  };

  return (
    <View style={[styles.dia, { backgroundColor: colors.surface, borderColor: colors.border }]} testID={`plan-dia-${n + 1}`}>
      <View style={styles.diaHead}>
        <View style={[styles.diaN, { backgroundColor: colors.accentSoft }]}>
          <Text style={{ color: colors.accent, fontFamily: serif, fontSize: 17 }}>{n + 1}</Text>
        </View>
        <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, flex: 1 }}>DÍA {n + 1}</Text>
        <IconBtn label={tr('Subir')} disabled={n === 0} onPress={onUp} colors={colors}>
          <ArrowUpIcon color={colors.muted} size={16} />
        </IconBtn>
        <IconBtn label={tr('Bajar')} disabled={n === total - 1} onPress={onDown} colors={colors}>
          <ArrowDownIcon color={colors.muted} size={16} />
        </IconBtn>
        {total > 1 && (
          <IconBtn label={tr('Quitar el día')} onPress={onRemove} colors={colors}>
            <TrashIcon color={colors.muted} size={16} />
          </IconBtn>
        )}
      </View>

      <Field value={dia.titulo} onChangeText={(titulo) => onChange({ titulo })} placeholder={tr('Título del día (opcional)')} maxLength={MAX_TITULO_DIA} />

      <View style={[styles.chips, { marginTop: 12 }]}>
        {dia.lecturas.map(([b, c], i) => (
          <View key={`${b}${c}`} style={[styles.lectura, { backgroundColor: colors.accentSoft }]}>
            <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>
              {nombre(b)} {c}
            </Text>
            <Pressable
              onPress={() => onChange({ lecturas: dia.lecturas.filter((_, j) => j !== i) })}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Quitar ${nombre(b)} ${c}`}
            >
              <CloseIcon color={colors.accent} size={13} />
            </Pressable>
          </View>
        ))}
      </View>
      {dia.lecturas.length < MAX_LECTURAS_DIA && (
        <View style={styles.addRow}>
          <View style={{ flex: 1 }}>
            <Field
              value={lectura}
              onChangeText={(t) => (setLectura(t), setAviso(null))}
              placeholder={dia.lecturas.length ? tr('Otro capítulo') : tr('Lectura: Juan 14 o Salmo 23')}
              onSubmitEditing={anadir}
              returnKeyType="done"
              autoCapitalize="words"
            />
          </View>
          <Pressable
            onPress={anadir}
            disabled={!lectura.trim()}
            accessibilityRole="button"
            accessibilityLabel={tr('Añadir lectura')}
            style={({ pressed }) => [styles.addBtn, { backgroundColor: colors.accent }, !lectura.trim() && { opacity: 0.4 }, pressed && { opacity: 0.7 }]}
          >
            <PlusIcon color={colors.surface} size={18} />
          </Pressable>
        </View>
      )}
      {aviso && <Text style={{ color: colors.muted, fontSize: 13, marginTop: 6 }}>{aviso}</Text>}

      <View style={{ marginTop: 12, gap: 12 }}>
        <Field
          label={tr('Tu reflexión')}
          value={dia.nota}
          onChangeText={(nota) => onChange({ nota })}
          placeholder={tr('Lo que Dios te mostró en este pasaje, como si se lo contaras a un amigo.')}
          multiline
          maxLength={MAX_NOTA_DIA}
        />
        <Field
          label={tr('Una pregunta para pensar')}
          value={dia.pregunta}
          onChangeText={(pregunta) => onChange({ pregunta })}
          placeholder={tr('¿Qué te está pidiendo Dios hoy?')}
          maxLength={MAX_PREGUNTA_DIA}
        />
      </View>
    </View>
  );
}

function IconBtn({ label, disabled, onPress, colors, children }: { label: string; disabled?: boolean; onPress: () => void; colors: Colors; children: React.ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.iconBtn, { borderColor: colors.border }, disabled && { opacity: 0.3 }, pressed && { opacity: 0.6 }]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 140, maxWidth: 680, width: '100%', alignSelf: 'center' },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginTop: 22, marginBottom: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7 },
  diasHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 30, marginBottom: 12 },
  diasTitle: { fontFamily: serif, fontSize: 22 },
  dia: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 16 },
  diaHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  diaN: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  iconBtn: { width: 32, height: 32, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  lectura: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16, paddingLeft: 12, paddingRight: 10, paddingVertical: 7 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  addBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  addDia: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 14,
    paddingVertical: 16,
    borderRadius: 18,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  ia: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 18, padding: 16, marginBottom: 18 },
  iaIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  iaOpen: { borderRadius: 18, padding: 16, marginBottom: 18 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: 20, borderTopWidth: StyleSheet.hairlineWidth, gap: 8, alignItems: 'stretch' },
});
