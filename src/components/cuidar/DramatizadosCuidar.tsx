// «Audio» en /cuidar: añadir a los capítulos ya dramatizados los sonidos que les faltan (un llanto, un clamor, una
// trompeta) sin volver a grabar ninguna voz. La IA mira el capítulo como quedó y propone dónde va cada sonido; las voces
// no cambian, así que solo se pagan los sonidos nuevos (y los de la biblioteca de Freesound son gratis). Todo se
// puede deshacer. Ver api/dramatizado.ts (remezcla).
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { DramaIcon } from '@/components/audioIcons';
import { Button, Chips, ErrorText, Field, useAction } from '@/components/comunidad/ui';
import { ChevronDownIcon, ChevronUpIcon, PlayIcon, RefreshIcon, WavesIcon } from '@/components/icons';
import { playDramatizedRemote } from '@/lib/audio';
import { Book, getBooks } from '@/lib/data';
import { type CapituloDramatizado, type EstadoDrama, type ListaDramatizados, consultarDrama, listarDramatizados, remezclar, remezclarEnBloque } from '@/lib/dramaGrabado';
import { Colors, isDark, serif } from '@/lib/theme';

type Filtro = 'faltan' | 'con' | 'todos';
const ESPERA_MS = 5000;

const clave = (c: CapituloDramatizado) => `${c.libro}-${c.capitulo}-${c.version}`;
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Remezcla un capítulo y espera a que quede listo (o a que vuelva como estaba). */
async function remezclarYEsperar(c: CapituloDramatizado, pista: string, parar: () => boolean): Promise<EstadoDrama> {
  let a: EstadoDrama = await remezclar(c.libro, c.capitulo, c.version, { pista });
  for (let i = 0; i < 120 && a.estado === 'grabando' && !parar(); i++) {
    await pausa(ESPERA_MS);
    a = await consultarDrama(c.libro, c.capitulo, c.version);
  }
  return a;
}

export default function DramatizadosCuidar({ colors }: { colors: Colors }) {
  const [datos, setDatos] = useState<ListaDramatizados | null>(null);
  const lista = datos?.capitulos ?? null;
  const [books, setBooks] = useState<Map<string, Book>>(new Map());
  const [filtro, setFiltro] = useState<Filtro>('faltan');
  const [abierto, setAbierto] = useState<string | null>(null);
  // Cuántos había al empezar la remezcla en bloque, para la barra (el servidor solo sabe cuántos quedan).
  const [inicio, setInicio] = useState(0);
  const carga = useAction();
  const bloque = useAction();

  const refrescar = () => carga.run(async () => setDatos(await listarDramatizados()));
  useEffect(() => {
    refrescar();
    getBooks().then((b) => setBooks(new Map(b.map((x) => [x.id, x]))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Mientras el servidor remezcla en bloque, la lista se mira cada pocos segundos.
  const enMarcha = !!datos && (datos.cola > 0 || !!datos.ahora);
  useEffect(() => {
    if (!enMarcha) return;
    const t = setInterval(() => listarDramatizados().then(setDatos).catch(() => {}), ESPERA_MS * 2);
    return () => clearInterval(t);
  }, [enMarcha]);

  const nombre = (c: { libro: string; capitulo: number }) => `${books.get(c.libro)?.name ?? c.libro} ${c.capitulo}`;
  // Faltan: sin sonidos añadidos y sin revisar (a los revisados la IA no les encontró nada, o se deshicieron a mano).
  const sinRevisar = (c: CapituloDramatizado) => !c.remezcla && !c.revisado;
  const faltan = (lista ?? []).filter((c) => c.nueva && sinRevisar(c));
  const visibles = (lista ?? []).filter((c) => (filtro === 'todos' ? true : filtro === 'con' ? c.remezcla : sinRevisar(c)));
  const quedan = (datos?.cola ?? 0) + (datos?.ahora ? 1 : 0);
  const total = Math.max(inicio, quedan);

  const todos = () =>
    bloque.run(async () => {
      setInicio(await remezclarEnBloque('empezar'));
      await refrescar();
    });
  const parar = () =>
    bloque.run(async () => {
      await remezclarEnBloque('parar');
      await refrescar();
    });

  return (
    <>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, sombra(colors)]}>
        <View style={styles.head}>
          <View style={[styles.badge, { backgroundColor: colors.warmSoft }]}>
            <DramaIcon color={colors.warm} size={22} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.titulo, { color: colors.text }]}>Sonidos que faltan</Text>
            <Text style={[styles.sub, { color: colors.muted }]}>
              Añade a los capítulos ya dramatizados lo que el texto nombra y no se oye (un parto, el llanto de un niño, el clamor de la gente)
              sin volver a grabar las voces. Solo cuestan los sonidos nuevos, y se puede deshacer.
            </Text>
          </View>
        </View>
        {lista === null ? (
          <ActivityIndicator color={colors.accent} style={{ marginVertical: 8 }} />
        ) : enMarcha ? (
          <View style={{ gap: 8 }}>
            <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>
              {datos?.ahora ? `${nombre(datos.ahora)} · ` : ''}
              {quedan === 1 ? 'queda 1' : `quedan ${quedan}`}
            </Text>
            <View style={[styles.barra, { backgroundColor: colors.accentSoft }]}>
              <View style={[styles.relleno, { backgroundColor: colors.warm, width: `${Math.max(4, Math.round(((total - quedan + 0.5) / Math.max(1, total)) * 100))}%` }]} />
            </View>
            <Text style={{ color: colors.muted, fontSize: 12.5 }}>
              Lo hace el servidor, uno a la vez; cada capítulo tarda uno o dos minutos. Puedes cerrar la app: sigue solo.
            </Text>
            <Button label="Parar después de este" kind="outline" onPress={parar} busy={bloque.busy} />
          </View>
        ) : (
          <Button
            label={faltan.length ? `Añadir a los ${faltan.length} que faltan` : 'Todos tienen sus sonidos'}
            icon={WavesIcon}
            onPress={todos}
            busy={bloque.busy}
            disabled={!faltan.length}
          />
        )}
        <ErrorText>{bloque.error ?? carga.error}</ErrorText>
      </View>

      {lista && lista.length > 0 && (
        <Chips
          options={[
            { value: 'faltan', label: `Sin añadidos · ${lista.filter(sinRevisar).length}` },
            { value: 'con', label: `Con añadidos · ${lista.filter((c) => c.remezcla).length}` },
            { value: 'todos', label: 'Todos' },
          ]}
          value={filtro}
          onChange={setFiltro}
        />
      )}
      {lista?.length === 0 && <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 8 }}>Todavía no hay capítulos dramatizados.</Text>}

      <View style={{ gap: 8 }}>
        {visibles.map((c) => (
          <Fila
            key={clave(c)}
            cap={c}
            nombre={nombre(c)}
            colors={colors}
            abierto={abierto === clave(c)}
            onToggle={() => setAbierto(abierto === clave(c) ? null : clave(c))}
            ocupado={enMarcha}
            onCambio={refrescar}
          />
        ))}
      </View>
    </>
  );
}

function Fila({
  cap,
  nombre,
  colors,
  abierto,
  onToggle,
  ocupado,
  onCambio,
}: {
  cap: CapituloDramatizado;
  nombre: string;
  colors: Colors;
  abierto: boolean;
  onToggle: () => void;
  ocupado: boolean;
  onCambio: () => void;
}) {
  const [estado, setEstado] = useState<EstadoDrama | null>(null);
  const [pista, setPista] = useState('');
  const act = useAction();
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    if (abierto && !estado) consultarDrama(cap.libro, cap.capitulo, cap.version).then((a) => vivo.current && setEstado(a)).catch(() => {});
    return () => {
      vivo.current = false;
    };
  }, [abierto, estado, cap]);

  const anadir = () =>
    act.run(async () => {
      setEstado({ estado: 'grabando', fase: 'guion', hechas: 0, total: 0, remezcla: true });
      const a = await remezclarYEsperar(cap, pista.trim(), () => !vivo.current);
      if (!vivo.current) return;
      setEstado(a);
      if (a.estado === 'listo' && !a.remezcla) throw new Error('La IA no encontró sonidos que añadir (o habría que regrabar voces). Quedó como estaba.');
      onCambio();
    });
  const deshacer = () =>
    act.run(async () => {
      setEstado(await remezclar(cap.libro, cap.capitulo, cap.version, 'deshacer'));
      onCambio();
    });
  const escuchar = () => {
    if (estado?.estado === 'listo') playDramatizedRemote(cap.libro, cap.capitulo, nombre, estado);
  };

  const anadidos = estado?.estado === 'listo' ? (estado.remezcla?.anadidos ?? []) : [];
  const grabando = estado?.estado === 'grabando';
  return (
    <View style={[styles.fila, { backgroundColor: colors.surface, borderColor: abierto ? colors.accent : colors.border }]}>
      <Pressable onPress={onToggle} accessibilityRole="button" style={styles.filaHead} aria-expanded={abierto}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>{nombre}</Text>
          <Text style={{ color: colors.muted, fontSize: 12.5, marginTop: 1 }}>
            {cap.version.toUpperCase()}
            {!cap.nueva ? ' · grabado antes de la dirección nueva' : ''}
          </Text>
        </View>
        {cap.remezcla && (
          <View style={[styles.pill, { backgroundColor: colors.warmSoft }]}>
            <Text style={{ color: colors.warm, fontSize: 11.5, fontWeight: '800' }}>Con añadidos</Text>
          </View>
        )}
        {abierto ? <ChevronUpIcon color={colors.muted} size={18} /> : <ChevronDownIcon color={colors.muted} size={18} />}
      </Pressable>

      {abierto && (
        <View style={styles.cuerpo}>
          {!estado ? (
            <ActivityIndicator color={colors.accent} />
          ) : grabando ? (
            <View style={styles.trabajando}>
              <ActivityIndicator color={colors.warm} />
              <Text style={{ color: colors.text, fontSize: 14, flex: 1 }}>
                {estado.fase === 'guion' ? 'Buscando lo que falta…' : estado.fase === 'voces' ? 'Preparando los sonidos…' : 'Mezclando con las mismas voces…'}
              </Text>
            </View>
          ) : (
            <>
              {anadidos.length > 0 && (
                <View style={{ gap: 6 }}>
                  {anadidos.map((a, i) => (
                    <View key={i} style={styles.anadido}>
                      <Text style={[styles.verso, { color: colors.warm, borderColor: colors.warmSoft }]}>v. {a.despues}</Text>
                      <Text style={{ color: colors.text, fontSize: 13.5, flex: 1 }}>
                        {a.sonido.startsWith('lib:') ? `${a.sonido.slice(4)} (sonido real)` : a.sonido}
                        <Text style={{ color: colors.muted }}>{a.espera ? ' · la narración espera' : ' · bajo la voz'}</Text>
                      </Text>
                    </View>
                  ))}
                </View>
              )}
              {cap.nueva ? (
                <>
                  <Field
                    label={anadidos.length ? 'Volver a buscar, con otra indicación (opcional)' : '¿Qué falta? (opcional)'}
                    value={pista}
                    onChangeText={setPista}
                    multiline
                    maxLength={400}
                    placeholder="Un bebé que llora cuando nace (v. 5)…"
                  />
                  <View style={styles.botones}>
                    {estado.estado === 'listo' && <Button label="Escuchar" kind="outline" icon={PlayIcon} onPress={escuchar} />}
                    <Button label={anadidos.length ? 'Volver a buscar' : 'Añadir sonidos'} icon={WavesIcon} onPress={anadir} busy={act.busy} disabled={ocupado} />
                    {anadidos.length > 0 && <Button label="Deshacer" kind="outline" icon={RefreshIcon} onPress={deshacer} disabled={act.busy || ocupado} />}
                  </View>
                </>
              ) : (
                <Text style={{ color: colors.muted, fontSize: 13 }}>Este se grabó antes de la dirección nueva: hay que rehacerlo entero desde el lector.</Text>
              )}
            </>
          )}
          <ErrorText>{act.error}</ErrorText>
        </View>
      )}
    </View>
  );
}

const sombra = (colors: Colors) => (isDark(colors) ? null : { boxShadow: '0 1px 2px rgba(60, 40, 20, 0.05), 0 6px 20px rgba(60, 40, 20, 0.05)' });

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 18, gap: 14 },
  head: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  badge: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontFamily: serif, fontSize: 20, fontWeight: '700' },
  sub: { fontSize: 13, lineHeight: 18.5, marginTop: 3 },
  barra: { height: 6, borderRadius: 3, overflow: 'hidden' },
  relleno: { height: 6, borderRadius: 3 },
  fila: { borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  filaHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  pill: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  cuerpo: { paddingHorizontal: 14, paddingBottom: 14, gap: 12 },
  trabajando: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  anadido: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  verso: { fontSize: 11.5, fontWeight: '800', borderWidth: 1, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 1, overflow: 'hidden' },
  botones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
