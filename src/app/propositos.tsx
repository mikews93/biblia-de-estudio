// /propositos: «Encomienda tu 2027» (Mike, 2026-12-18). Mirar atrás con gratitud, encomendar el año por áreas con un
// versículo cada una y entregarlo en oración. Durante el año, Hoy recuerda revisarlo cada mes (src/lib/propositosDatos.ts).
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';

import Appear from '@/components/Appear';
import {
  CheckIcon,
  CloseIcon,
  CrossIcon,
  HammerIcon,
  HeartIcon,
  HomeIcon,
  MicIcon,
  PlantIcon,
  PlusIcon,
  PrayIcon,
} from '@/components/icons';
import type { IconProps } from '@/components/iconLine';
import { getChapter } from '@/lib/data';
import { useDiario } from '@/lib/diario';
import { t as tr } from '@/lib/i18n';
import { useOraciones } from '@/lib/oraciones';
import {
  AREAS,
  type Area,
  type AreaInfo,
  ESTADOS,
  MAX_TEXTO,
  type Proposito,
  agregar,
  anoParaEncomendar,
  entregar,
  guardarGracias,
  marcar,
  oracionDeEntrega,
  quitar,
  reabrir,
  ultimoEstado,
  usePropositos,
} from '@/lib/propositos';
import { verseHref } from '@/lib/routes';
import { type Colors, isDark, serif, useColors, useSettings } from '@/lib/theme';
import { tocar } from '@/lib/toques';
import { navigate } from '@/lib/transition';
import { listen, voiceSupported } from '@/lib/voz';

const ICONOS: Record<Area, (p: IconProps) => ReactNode> = {
  dios: PrayIcon,
  familia: HomeIcon,
  iglesia: CrossIcon,
  trabajo: HammerIcon,
  caracter: PlantIcon,
  otros: HeartIcon,
};

const GRACIAS = ['Por mi familia', 'Por mi salud', 'Porque me sostuvo en…', 'Por mi iglesia', 'Por una oración respondida'];

/** Ya pasó al menos un mes desde que lo entregó: entonces se pregunta cómo va. */
const otroMes = (t: number) => {
  const a = new Date(t);
  const b = new Date();
  return a.getFullYear() * 12 + a.getMonth() !== b.getFullYear() * 12 + b.getMonth();
};

const larga = (t: number) => new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'long' });

export default function Propositos() {
  const colors = useColors();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ ano?: string }>();
  const ano = Number(params.ano) || anoParaEncomendar();
  const { propositos, encomiendas } = usePropositos();
  const oraciones = useOraciones();
  const diario = useDiario();
  const encomienda = encomiendas.find((e) => e.ano === ano);
  const entregado = !!encomienda?.entregado;
  const delAno = propositos.filter((p) => p.ano === ano);
  const anterior = propositos.filter((p) => p.ano === ano - 1);
  const [abierta, setAbierta] = useState<Area | null>(delAno.length ? null : 'dios');
  const ancho = width >= 900;

  // Mirar atrás: el año que se va.
  const enAno = (t: number) => new Date(t).getFullYear() === ano - 1;
  const respondidas = oraciones.filter((o) => o.respondida && enAno(o.respondida.fecha));
  const devocionales = new Set(diario.filter((e) => enAno(e.created)).map((e) => new Date(e.created).toDateString())).size;

  const areasLlenas = AREAS.map((a) => a.id).filter((a) => delAno.some((p) => p.area === a));

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={[s.page, ancho && s.pageAncha]} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: `Tu ${ano} con Dios` }} />

      <Appear>
        <View style={[s.hero, { backgroundColor: colors.warmSoft }]}>
          <Text style={[s.kicker, { color: colors.warm }]}>{tr('TU {ano} CON DIOS', { ano })}</Text>
          <Text style={[s.titulo, { color: colors.text }]}>{tr('Encomienda tu {ano}', { ano })}</Text>
          <Text style={[s.versoHero, { color: colors.text }]}>{tr('«Encomienda á Jehová tus obras, y tus pensamientos serán afirmados.»')}</Text>
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>{tr('Proverbios 16:3')}</Text>
          <Text style={[s.lead, { color: colors.text, marginTop: 14 }]}>
            {tr('No es un mapa de sueños ni algo que se decreta: es ponerle a Dios por delante lo que anhelas, orar por ello todo el año y decir «si el Señor quiere».')}
          </Text>
        </View>
      </Appear>

      {anterior.length > 0 && !params.ano && (
        <Pressable
          onPress={() => navigate(() => router.push(`/propositos?ano=${ano - 1}` as never), 'forward')}
          style={({ pressed }) => [s.anterior, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          testID="propositos-anterior"
        >
          <Text style={{ color: colors.warm, fontSize: 12, fontWeight: '700' }}>{tr('HACE UN AÑO')}</Text>
          <Text style={[s.serif18, { color: colors.text }]}>
            {tr('Encomendaste {n} cosas para {ano}. Mira cómo te fue.', { n: anterior.length, ano: ano - 1 })}
          </Text>
        </Pressable>
      )}

      {entregado && delAno.length > 0 && otroMes(encomienda!.entregado!) && (
        <Appear>
          <View style={[s.revisar, sombra(colors), { backgroundColor: colors.surface, borderColor: colors.border }]} testID="propositos-como-vas">
            <Text style={[s.kicker, { color: colors.warm }]}>{tr('CÓMO VAS EN {mes}', { mes: new Date().toLocaleDateString('es', { month: 'long' }).toUpperCase() })}</Text>
            <Text style={[s.serif20, { color: colors.text }]}>{tr('Sigue orando por lo que encomendaste')}</Text>
            <Text style={[s.lead, { color: colors.muted }]}>{tr('Toca cómo va cada uno. Lo que sueltas también es entregárselo a Dios.')}</Text>
            {AREAS.filter((a) => delAno.some((p) => p.area === a.id)).map((a) => {
              const Icono = ICONOS[a.id];
              return (
                <View key={a.id} style={{ marginTop: 6 }}>
                  <View style={s.revisarArea}>
                    <Icono color={colors.muted} size={15} />
                    <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700' }}>{tr(a.nombre)}</Text>
                  </View>
                  {delAno
                    .filter((p) => p.area === a.id)
                    .map((p) => (
                      <Fila key={p.id} p={p} entregado conEstado colors={colors} />
                    ))}
                </View>
              );
            })}
          </View>
        </Appear>
      )}

      <Paso n={1} titulo={tr('Mirar atrás')} colors={colors}>
        <Text style={[s.verso, { color: colors.text }]}>{tr('«Hasta aquí nos ayudó Jehová.»')}</Text>
        <Text style={{ color: colors.muted, fontSize: 12, marginBottom: 12 }}>{tr('1 Samuel 7:12 · Samuel puso una piedra para no olvidarlo')}</Text>
        {(respondidas.length > 0 || devocionales > 0) && (
          <View style={[s.piedras, { borderColor: colors.border }]}>
            {devocionales > 0 && (
              <Text style={{ color: colors.text, fontSize: 14 }}>
                <Text style={[s.cifra, { color: colors.warm }]}>{devocionales} </Text>
                {devocionales === 1 ? tr('día de devocional en {ano}', { ano: ano - 1 }) : tr('días de devocional en {ano}', { ano: ano - 1 })}
              </Text>
            )}
            {respondidas.length > 0 && (
              <Text style={{ color: colors.text, fontSize: 14 }}>
                <Text style={[s.cifra, { color: colors.warm }]}>{respondidas.length} </Text>
                {respondidas.length === 1 ? tr('oración que Dios respondió') : tr('oraciones que Dios respondió')}
              </Text>
            )}
            {respondidas.slice(0, 3).map((o) => (
              <View key={o.id} style={s.respondida}>
                <CheckIcon color={colors.warm} size={16} />
                <Text style={{ color: colors.text, fontFamily: serif, fontSize: 16, flex: 1 }} numberOfLines={1}>
                  {o.titulo}
                </Text>
              </View>
            ))}
          </View>
        )}
        <Gracias ano={ano} inicial={encomienda?.gracias ?? ''} colors={colors} />
      </Paso>

      <Paso n={2} titulo={tr('Encomendar {ano}', { ano })} colors={colors}>
        <Text style={[s.lead, { color: colors.muted, marginBottom: 12 }]}>
          {tr('Toca un área. Escribe con tus palabras o toca un comienzo. Lo que escribas por otros queda también en tu diario de oración.')}
        </Text>
        <View style={{ gap: 10 }}>
          {AREAS.map((a) => (
            <AreaCard
              key={a.id}
              area={a}
              ano={ano}
              lista={delAno.filter((p) => p.area === a.id)}
              abierta={abierta === a.id}
              onAbrir={() => setAbierta(abierta === a.id ? null : a.id)}
              entregado={entregado}
              colors={colors}
            />
          ))}
        </View>
      </Paso>

      <Paso n={3} titulo={tr('Entregarlo en oración')} colors={colors} ultimo>
        {entregado ? (
          <View style={[s.entregado, { backgroundColor: colors.surface, borderColor: colors.border }]} testID="propositos-entregado">
            <View style={[s.sello, { backgroundColor: colors.warm }]}>
              <CheckIcon color={colors.background} size={22} strokeWidth={2.4} />
            </View>
            <Text style={[s.serif20, { color: colors.text, textAlign: 'center' }]}>{tr('Encomendado el {fecha}', { fecha: larga(encomienda!.entregado!) })}</Text>
            <Text style={[s.lead, { color: colors.muted, textAlign: 'center' }]}>
              {tr('El primer día de cada mes te lo recordamos en Hoy para que sigas orando y veas cómo va.')}
            </Text>
            <Text style={[s.verso, { color: colors.text, textAlign: 'center', marginTop: 6 }]}>{tr('«El corazón del hombre piensa su camino: mas Jehová endereza sus pasos.»')}</Text>
            <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center' }}>{tr('Proverbios 16:9')}</Text>
            <Pressable onPress={() => reabrir(ano)} hitSlop={8} style={{ alignSelf: 'center', marginTop: 8 }} accessibilityRole="button">
              <Text style={{ color: colors.accent, fontWeight: '600' }}>{tr('Cambiar algo')}</Text>
            </Pressable>
          </View>
        ) : (
          <View style={[s.oracion, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {oracionDeEntrega(ano, areasLlenas, encomienda?.gracias).map((linea) => (
              <Text key={linea} style={[s.lineaOracion, { color: colors.text }]}>
                {linea}
              </Text>
            ))}
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>{tr('Basada en Santiago 4:15 y Proverbios 16:9')}</Text>
            <Pressable
              onPress={() => {
                tocar('propositos', 'entregar');
                entregar(ano);
              }}
              disabled={!delAno.length}
              style={({ pressed }) => [s.amen, { backgroundColor: colors.warm }, !delAno.length && { opacity: 0.45 }, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              testID="propositos-amen"
            >
              <PrayIcon color={colors.background} size={18} />
              <Text style={{ color: colors.background, fontWeight: '800', fontSize: 16 }}>{tr('Amén, lo encomiendo a Dios')}</Text>
            </Pressable>
            {!delAno.length && <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center' }}>{tr('Escribe al menos una cosa en el paso 2.')}</Text>}
          </View>
        )}
      </Paso>
    </ScrollView>
  );
}

/** Un paso con su número en un círculo y una línea que lo une al siguiente. */
function Paso({ n, titulo, colors, ultimo, children }: { n: number; titulo: string; colors: Colors; ultimo?: boolean; children: ReactNode }) {
  return (
    <View style={s.paso}>
      <View style={s.riel}>
        <View style={[s.numero, { backgroundColor: colors.text }]}>
          <Text style={{ color: colors.background, fontWeight: '800', fontSize: 14 }}>{n}</Text>
        </View>
        {!ultimo && <View style={[s.linea, { backgroundColor: colors.border }]} />}
      </View>
      <View style={{ flex: 1, minWidth: 0, paddingBottom: ultimo ? 0 : 28 }}>
        <Text style={[s.pasoTitulo, { color: colors.text }]}>{titulo}</Text>
        {children}
      </View>
    </View>
  );
}

function Gracias({ ano, inicial, colors }: { ano: number; inicial: string; colors: Colors }) {
  const [texto, setTexto] = useState(inicial);
  const guardado = useRef(inicial);
  useEffect(() => {
    if (inicial !== guardado.current) {
      guardado.current = inicial;
      setTexto(inicial);
    }
  }, [inicial]);
  useEffect(() => {
    if (texto === guardado.current) return;
    const id = setTimeout(() => {
      guardado.current = texto;
      guardarGracias(ano, texto);
    }, 600);
    return () => clearTimeout(id);
  }, [texto, ano]);
  const sumar = (c: string) => {
    tocar('propositos', 'gracias');
    setTexto((t) => `${t}${t && !/\s$/.test(t) ? ' ' : ''}${c.replace(/…$/, ' ')}`);
  };
  return (
    <View style={[s.hoja, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[s.serif18, { color: colors.text }]}>{tr('¿Por qué le das gracias a Dios este año?')}</Text>
      <TextInput
        value={texto}
        onChangeText={setTexto}
        placeholder={tr('Escribe lo que no quieres olvidar…')}
        placeholderTextColor={colors.muted}
        multiline
        maxLength={600}
        style={[s.gracias, { color: colors.text, borderColor: colors.border }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
        accessibilityLabel={tr('Por qué le das gracias a Dios')}
        testID="propositos-gracias"
      />
      <View style={s.chips}>
        {GRACIAS.map((c) => (
          <Chip key={c} label={c} onPress={() => sumar(c)} colors={colors} />
        ))}
      </View>
    </View>
  );
}

function AreaCard({
  area,
  ano,
  lista,
  abierta,
  onAbrir,
  entregado,
  colors,
}: {
  area: AreaInfo;
  ano: number;
  lista: Proposito[];
  abierta: boolean;
  onAbrir: () => void;
  entregado: boolean;
  colors: Colors;
}) {
  const Icono = ICONOS[area.id];
  const verso = useVerso(area.versiculo);
  const [texto, setTexto] = useState('');
  const [dictando, setDictando] = useState(false);
  const [problema, setProblema] = useState<string | null>(null);
  const [seleccion, setSeleccion] = useState<{ start: number; end: number } | undefined>();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const stop = useRef<(() => void) | null>(null);

  const anadir = (t = texto) => {
    const limpio = t.replace(/\s+/g, ' ').trim();
    if (!limpio) return;
    tocar('propositos', 'agregar');
    agregar(ano, area.id, limpio);
    setTexto('');
  };
  const comienzo = (c: string) => {
    const i = c.indexOf('…');
    if (i >= 0) {
      // «Que … conozca a Cristo»: se completa a mano, con el cursor donde iban los puntos.
      const sinPuntos = `${c.slice(0, i)}${i === c.length - 1 ? ' ' : ''}${c.slice(i + 1)}`;
      const cursor = i + (c[i - 1] === ' ' ? 0 : 1);
      setTexto(sinPuntos);
      setSeleccion({ start: cursor, end: cursor });
      input.current?.focus();
      setTimeout(() => {
        input.current?.focus();
        const el = input.current as unknown as { setSelectionRange?: (a: number, b: number) => void };
        el?.setSelectionRange?.(cursor, cursor);
      }, 60);
      return;
    }
    anadir(c);
  };
  const dictar = () => {
    if (dictando) {
      stop.current?.();
      setDictando(false);
      return;
    }
    setProblema(null);
    setDictando(true);
    stop.current = listen({
      onPartial: () => {},
      onFinal: ([t]) => t && setTexto((n) => `${n}${n && !/\s$/.test(n) ? ' ' : ''}${t.charAt(0).toUpperCase()}${t.slice(1)}`),
      onError: setProblema,
      onEnd: () => setDictando(false),
    });
  };

  return (
    <View style={[s.area, sombra(colors), { backgroundColor: colors.surface, borderColor: abierta ? colors.text : colors.border }]} testID={`area-${area.id}`}>
      <Pressable onPress={onAbrir} style={s.areaHead} accessibilityRole="button" accessibilityState={{ expanded: abierta }}>
        <View style={[s.areaIcono, { backgroundColor: lista.length ? colors.warmSoft : colors.accentSoft }]}>
          <Icono color={lista.length ? colors.warm : colors.text} size={22} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700' }}>{tr(area.nombre)}</Text>
          <Text style={[s.serif18, { color: colors.text }]} numberOfLines={abierta ? undefined : 1}>
            {lista.length && !abierta ? lista.map((p) => p.texto).join(' · ') : tr(area.pregunta)}
          </Text>
        </View>
        {lista.length > 0 ? (
          <View style={[s.cuenta, { backgroundColor: colors.warm }]}>
            <Text style={{ color: colors.background, fontWeight: '800', fontSize: 12 }}>{lista.length}</Text>
          </View>
        ) : (
          <PlusIcon color={colors.muted} size={18} />
        )}
      </Pressable>

      {abierta && (
        <View style={{ gap: 12, marginTop: 4 }}>
          {verso && (
            <Pressable
              onPress={() => navigate(() => router.push(verseHref(area.versiculo[0], area.versiculo[1], area.versiculo[2])), 'forward')}
              style={[s.versoArea, { borderColor: colors.warm }]}
              accessibilityRole="link"
            >
              <Text style={[s.verso, { color: colors.text, fontSize: 16 }]}>«{verso}»</Text>
              <Text style={{ color: colors.muted, fontSize: 12 }}>{area.versiculo[3]}</Text>
            </Pressable>
          )}

          {lista.map((p) => (
            <Fila key={p.id} p={p} entregado={entregado} colors={colors} />
          ))}

          <View style={[s.escribir, { borderColor: colors.border, backgroundColor: colors.background }]}>
            <TextInput
              ref={input}
              value={texto}
              onChangeText={setTexto}
              selection={seleccion}
              onSelectionChange={() => seleccion && setTimeout(() => setSeleccion(undefined), 0)}
              onSubmitEditing={() => anadir()}
              placeholder={area.id === 'otros' ? tr('Nombre y lo que pides por esa persona') : tr('Escribe con tus palabras')}
              placeholderTextColor={colors.muted}
              maxLength={MAX_TEXTO}
              returnKeyType="done"
              style={[s.input, { color: colors.text }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
              accessibilityLabel={tr(area.pregunta)}
              testID={`escribir-${area.id}`}
            />
            {voiceSupported() && (
              <Pressable
                onPress={dictar}
                style={[s.redondo, { backgroundColor: dictando ? colors.text : colors.accentSoft }]}
                accessibilityRole="button"
                accessibilityLabel={dictando ? tr('Dejar de dictar') : tr('Dictar')}
              >
                <MicIcon color={dictando ? colors.background : colors.text} size={18} />
              </Pressable>
            )}
            <Pressable
              onPress={() => anadir()}
              disabled={!texto.trim()}
              style={[s.redondo, { backgroundColor: texto.trim() ? colors.text : colors.accentSoft }]}
              accessibilityRole="button"
              accessibilityLabel={tr('Añadir')}
              testID={`anadir-${area.id}`}
            >
              <PlusIcon color={texto.trim() ? colors.background : colors.muted} size={18} />
            </Pressable>
          </View>
          {problema && <Text style={{ color: colors.warm, fontSize: 12 }}>{problema}</Text>}

          <View>
            <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700', marginBottom: 8 }}>{tr('Empieza con…')}</Text>
            <View style={s.chips}>
              {area.comienzos
                .filter((c) => !lista.some((p) => p.texto === c))
                .map((c) => (
                  <Chip key={c} label={tr(c)} onPress={() => comienzo(tr(c))} colors={colors} mas={!c.includes('…')} />
                ))}
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

/** Un propósito: su texto y, ya entregado el año, cómo va (una marca por mes). */
function Fila({ p, entregado, conEstado, colors }: { p: Proposito; entregado: boolean; conEstado?: boolean; colors: Colors }) {
  const estado = ultimoEstado(p);
  const tachado = estado === 'suelto';
  return (
    <View style={[s.fila, { borderColor: colors.border }]} testID={`proposito-${p.id}`}>
      <View style={s.filaArriba}>
        <View style={[s.punto, { backgroundColor: estado === 'respondio' ? colors.warm : colors.text }]} />
        <Text style={[s.filaTexto, { color: tachado ? colors.muted : colors.text }, tachado && { textDecorationLine: 'line-through' }]}>{p.texto}</Text>
        {!entregado && (
          <Pressable onPress={() => quitar(p.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr('Quitar {texto}', { texto: p.texto })}>
            <CloseIcon color={colors.muted} size={16} />
          </Pressable>
        )}
      </View>
      {conEstado && (
        <View style={[s.estados, { marginTop: 8 }]}>
          {ESTADOS.map((e) => {
            const activo = estado === e.id;
            return (
              <Pressable
                key={e.id}
                onPress={() => {
                  tocar('propositos', 'estado');
                  marcar(p.id, e.id);
                }}
                style={[s.estado, { borderColor: activo ? colors.warm : colors.border, backgroundColor: activo ? colors.warmSoft : 'transparent' }]}
                accessibilityRole="button"
                accessibilityState={{ selected: activo }}
              >
                <Text style={{ color: activo ? colors.warm : colors.muted, fontSize: 12, fontWeight: '700' }} numberOfLines={1}>{tr(e.label)}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

function Chip({ label, onPress, colors, mas }: { label: string; onPress: () => void; colors: Colors; mas?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [s.chip, { backgroundColor: colors.accentSoft }, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
    >
      {mas && <PlusIcon color={colors.muted} size={13} />}
      <Text style={{ color: colors.text, fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

/** El texto del versículo del área en la versión que lee la persona (o la RV1909 si esa no se puede). */
function useVerso([book, chapter, verse]: [string, number, number, string]) {
  const { settings } = useSettings();
  const [texto, setTexto] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    getChapter(book, chapter, settings.version)
      .catch(() => getChapter(book, chapter))
      .then((vs) => vivo && setTexto(vs.find((v) => v[0] === verse)?.[1] ?? null))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [book, chapter, verse, settings.version]);
  return texto;
}

const sombra = (colors: Colors) => (isDark(colors) ? null : { boxShadow: '0 1px 2px rgba(60, 40, 20, 0.05), 0 8px 24px rgba(60, 40, 20, 0.05)' });

const s = StyleSheet.create({
  page: { padding: 20, paddingBottom: 80, gap: 22, maxWidth: 680, width: '100%', alignSelf: 'center' },
  pageAncha: { paddingTop: 36 },
  hero: { borderRadius: 24, padding: 22 },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.4 },
  titulo: { fontFamily: serif, fontSize: 32, lineHeight: 38, fontWeight: '700', marginTop: 6, marginBottom: 12 },
  versoHero: { fontFamily: serif, fontSize: 19, lineHeight: 27, fontStyle: 'italic' },
  lead: { fontSize: 15, lineHeight: 22 },
  anterior: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 16, gap: 4 },
  paso: { flexDirection: 'row', gap: 14 },
  revisar: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 22, padding: 18, gap: 6 },
  revisarArea: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, marginBottom: 2 },
  riel: { alignItems: 'center', width: 30 },
  numero: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  linea: { width: 2, flex: 1, marginTop: 6, borderRadius: 1 },
  pasoTitulo: { fontFamily: serif, fontSize: 24, lineHeight: 30, fontWeight: '700', marginBottom: 10, marginTop: 1 },
  verso: { fontFamily: serif, fontSize: 18, lineHeight: 26, fontStyle: 'italic' },
  serif18: { fontFamily: serif, fontSize: 18, lineHeight: 24 },
  serif20: { fontFamily: serif, fontSize: 21, lineHeight: 28, fontWeight: '700' },
  piedras: { borderLeftWidth: 3, paddingLeft: 14, gap: 6, marginBottom: 14 },
  cifra: { fontFamily: serif, fontSize: 20, fontWeight: '700' },
  respondida: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hoja: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, padding: 16, gap: 12 },
  gracias: { fontFamily: serif, fontSize: 17, lineHeight: 26, minHeight: 84, borderBottomWidth: StyleSheet.hairlineWidth, textAlignVertical: 'top', paddingVertical: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 18, paddingHorizontal: 13, minHeight: 36 },
  area: { borderWidth: 1, borderRadius: 20, padding: 14 },
  areaHead: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  areaIcono: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cuenta: { minWidth: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 },
  versoArea: { borderLeftWidth: 3, paddingLeft: 12, gap: 4, marginTop: 6 },
  fila: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
  filaArriba: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  punto: { width: 8, height: 8, borderRadius: 4 },
  filaTexto: { flex: 1, fontFamily: serif, fontSize: 17, lineHeight: 23 },
  estados: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, maxWidth: 420 },
  estado: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 8, minHeight: 34, justifyContent: 'center', alignItems: 'center', flexBasis: '47%', flexGrow: 1 },
  escribir: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 26, paddingLeft: 16, paddingRight: 6, minHeight: 52 },
  input: { flex: 1, minWidth: 0, width: '100%', fontSize: 16, paddingVertical: 10 },
  redondo: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  oracion: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 22, padding: 20, gap: 10 },
  lineaOracion: { fontFamily: serif, fontSize: 18, lineHeight: 28 },
  amen: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderRadius: 28, minHeight: 54, marginTop: 10 },
  entregado: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 22, padding: 22, gap: 8, alignItems: 'stretch' },
  sello: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 4 },
});
