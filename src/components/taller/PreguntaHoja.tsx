// «Pregunta», la IA de la hoja libre del Taller: preguntas sueltas mientras se escribe, con las fuentes de Zarza, y cada
// respuesta con «Insertar en la hoja» y «Copiar» (Mike, 2026-12-28: «dar la opción para preguntar y copiar, introducir
// dentro de esa hoja»). En el teléfono sube como hoja sobre lo escrito; en el computador es la columna de la derecha.
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import AskBar from '@/components/AskBar';
import Welcome from '@/components/comunidad/Welcome';
import { Boton, BotonIcono, Chip, FilaBotones, espacio } from '@/components/ds';
import { CloseIcon, CopyIcon, PlusIcon, SparkIcon } from '@/components/icons';
import { NeedsConnection } from '@/components/SinConexion';
import { Markdown, SourcePeek, Sources } from '@/components/StudyText';
import { NEEDS_ACCOUNT } from '@/lib/comunidad';
import { NEEDS_CONNECTION } from '@/lib/conexion';
import { hrefDeCita } from '@/lib/destinoFuente';
import { type Source, type Turn, askStudy } from '@/lib/estudio';
import { type Bloque, bloquesDeRespuesta, textoDeRespuesta } from '@/lib/hoja';
import { t as tr } from '@/lib/i18n';
import { type Mensaje, borradorParaIA, plantilla } from '@/lib/taller';
import { guardarTallerIa, leerTallerIa } from '@/lib/tallerIa';
import { serif, useColors, useSettings } from '@/lib/theme';
import { tocar } from '@/lib/toques';
import { navigate } from '@/lib/transition';

type Props = {
  mensaje: Mensaje;
  /** El título del punto donde está el cursor, para «¿Qué le falta a este punto?». */
  punto?: string;
  /** Una pregunta para hacer apenas se abre (lo que se pidió desde «Traer»). */
  pregunta?: string | null;
  onInsertar: (bloques: Bloque[]) => void;
  onElegirPasaje: () => void;
  onClose: () => void;
  /** El pasaje dicho para leer («Lucas 15:20»), bajo el título. */
  sobre?: string;
};

export default function PreguntaHoja({ mensaje, punto, pregunta, onInsertar, onElegirPasaje, onClose, sobre }: Props) {
  const colors = useColors();
  const { settings } = useSettings();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [peek, setPeek] = useState<Source | null>(null);
  const [aviso, setAviso] = useState<{ i: number; texto: string } | null>(null);
  const [leidas, setLeidas] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const control = useRef<AbortController | null>(null);
  const p = mensaje.pasaje;

  useEffect(() => {
    leerTallerIa(mensaje.id).then((e) => {
      const antes = e?.convs?.hoja ?? [];
      setTurns(antes.filter((t) => t.role === 'user' || t.text));
      setLeidas(true);
    });
    return () => control.current?.abort();
  }, [mensaje.id]);

  useEffect(() => {
    if (leidas && !busy) guardarTallerIa(mensaje.id, { convs: { hoja: turns } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turns, busy, leidas]);

  const preguntar = (texto: string) => {
    const pedido = texto.trim().slice(0, 1000);
    if (!pedido || busy || !p) return;
    tocar('taller', 'hoja-pregunta');
    setQ('');
    setError(null);
    setPeek(null);
    const previas = [...turns, { role: 'user' as const, text: pedido }];
    setTurns([...previas, { role: 'assistant', text: '', sources: [] }]);
    setBusy(true);
    const c = new AbortController();
    control.current = c;
    const single = p.from && !p.to ? p.from : undefined;
    askStudy(
      {
        book: p.book,
        chapter: p.chapter,
        verse: single,
        messages: [],
        version: settings.version,
        taller: {
          modo: 'hoja',
          paso: 'bosquejo',
          tipo: mensaje.tipo,
          plantilla: plantilla(mensaje.plantilla)?.nombre,
          desde: single ? undefined : p.from,
          hasta: single ? undefined : p.to,
          borrador: borradorParaIA(mensaje),
          situacion: mensaje.situacion || undefined,
          pedido,
        },
      },
      (text, sources, pasos) => !c.signal.aborted && setTurns([...previas, { role: 'assistant', text, sources, ...(pasos.length && { pasos }) }]),
      c.signal,
    )
      .then((r) => !c.signal.aborted && setTurns([...previas, { role: 'assistant', text: r.text, sources: r.sources }]))
      .catch((e) => {
        if (c.signal.aborted) return;
        setTurns(previas.slice(0, -1));
        setQ(pedido);
        setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => !c.signal.aborted && setBusy(false));
  };

  // Lo que se pidió desde «Traer» (la palabra original, un comentario, un sermón clásico) se pregunta al abrir.
  const pedida = useRef<string | null>(null);
  useEffect(() => {
    if (leidas && pregunta && pedida.current !== pregunta) {
      pedida.current = pregunta;
      preguntar(pregunta);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leidas, pregunta]);

  const flash = (i: number, texto: string) => {
    setAviso({ i, texto });
    setTimeout(() => setAviso((a) => (a?.i === i ? null : a)), 2200);
  };

  const abrir = (ref: string) => navigate(() => router.push(hrefDeCita(ref) as never), 'forward');
  const ideas = [
    tr('Una ilustración'),
    mensaje.tipo === 'encuentro' ? tr('3 preguntas para el grupo') : tr('Una aplicación concreta'),
    punto ? tr('¿Qué le falta al punto «{punto}»?', { punto }) : tr('¿Qué le falta a lo que llevo?'),
  ];

  return (
    <View style={[styles.panel, { backgroundColor: colors.background }]}>
      <View style={[styles.cabeza, { borderColor: colors.border }]}>
        <SparkIcon color={colors.warm} size={18} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.titulo, { color: colors.text }]}>{tr('Pregunta')}</Text>
          <Text style={{ color: colors.muted, fontSize: 12.5 }} numberOfLines={1}>
            {sobre ? tr('Sobre {pasaje}', { pasaje: sobre }) : tr('con las fuentes de Zarza')}
          </Text>
        </View>
        <BotonIcono icono={CloseIcon} variante="nada" tamano={36} onPress={onClose} accessibilityLabel={tr('Cerrar')} />
      </View>

      <ScrollView
        ref={scroll}
        style={{ flex: 1, minHeight: 0 }}
        contentContainerStyle={styles.cuerpo}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => busy && scroll.current?.scrollToEnd({ animated: true })}
      >
        {!p ? (
          <View style={{ gap: espacio.s, paddingTop: espacio.m }}>
            <Text style={{ color: colors.text, fontSize: 15.5, lineHeight: 23 }}>
              {tr('Elige el pasaje de tu mensaje para que la IA lo lea contigo y te responda con sus fuentes.')}
            </Text>
            <Boton label={tr('Elegir el pasaje')} variante="secundario" onPress={onElegirPasaje} style={{ alignSelf: 'flex-start' }} />
          </View>
        ) : !turns.length && !busy ? (
          <Text style={{ color: colors.muted, fontSize: 14.5, lineHeight: 21, paddingTop: espacio.m }}>
            {tr('Pregunta lo que necesites mientras escribes: el contexto, una palabra del original, una ilustración, preguntas para el grupo. Lo que te sirva lo llevas a la hoja con un toque.')}
          </Text>
        ) : null}

        {turns.map((t, i) =>
          t.role === 'user' ? (
            <View key={i} style={[styles.yo, { backgroundColor: colors.accentSoft }]}>
              <Text style={{ color: colors.text, fontSize: 15 }}>{t.text}</Text>
            </View>
          ) : (
            <View key={i} style={{ marginTop: espacio.s }}>
              {!t.text && busy && i === turns.length - 1 ? (
                <View style={styles.esperando}>
                  <ActivityIndicator color={colors.warm} />
                  <Text style={{ color: colors.muted, fontSize: 14 }}>{tr('Buscando en el pasaje y las fuentes…')}</Text>
                </View>
              ) : (
                <View style={styles.respuesta}>
                  <Markdown text={t.text} colors={colors} escribiendo={busy && i === turns.length - 1} sources={t.sources} onCite={setPeek} />
                  {!!t.text && (!busy || i < turns.length - 1) && (
                    <>
                      <Sources sources={t.sources} text={t.text} colors={colors} onOpen={abrir} />
                      <FilaBotones style={{ marginTop: espacio.s }}>
                        <Boton
                          label={tr('Insertar en la hoja')}
                          icono={PlusIcon}
                          tamano="chico"
                          variante="primario"
                          testID="hoja-insertar"
                          onPress={() => {
                            tocar('taller', 'hoja-insertar');
                            onInsertar(bloquesDeRespuesta(t.text, t.sources ?? []));
                            flash(i, tr('Está en tu hoja.'));
                          }}
                        />
                        <Boton
                          label={tr('Copiar')}
                          icono={CopyIcon}
                          tamano="chico"
                          variante="quieto"
                          onPress={async () => {
                            tocar('taller', 'hoja-copiar');
                            await Clipboard.setStringAsync(textoDeRespuesta(t.text, t.sources ?? []));
                            flash(i, tr('Copiado.'));
                          }}
                        />
                      </FilaBotones>
                      {aviso?.i === i && <Text style={{ color: colors.warm, fontWeight: '600', marginTop: 6 }}>{aviso.texto}</Text>}
                    </>
                  )}
                </View>
              )}
            </View>
          ),
        )}

        {error === NEEDS_CONNECTION ? (
          <NeedsConnection title={tr('La IA necesita internet')} intro={tr('Tu hoja queda guardada en este dispositivo. Cuando vuelvas a tener conexión, pregunta de nuevo.')} />
        ) : error === NEEDS_ACCOUNT ? (
          <Welcome kind="ia" title={tr('Pregunta con IA')} intro={tr('Te responde con las fuentes de Zarza mientras escribes. Solo necesitas una cuenta gratuita.')} onReady={() => setError(null)} />
        ) : error ? (
          <Text style={{ color: colors.danger, marginTop: espacio.s }}>{error}</Text>
        ) : null}
      </ScrollView>

      {peek && <SourcePeek source={peek} colors={colors} onOpen={abrir} onClose={() => setPeek(null)} />}

      {!!p && (
        <View style={{ paddingHorizontal: espacio.m, paddingTop: espacio.xs }}>
          <View style={styles.ideas}>
            {ideas.map((idea) => (
              <Chip key={idea} label={idea} onPress={() => preguntar(idea)} />
            ))}
          </View>
        </View>
      )}
      <AskBar
        value={q}
        onChange={setQ}
        onSend={() => preguntar(q)}
        placeholder={tr('Pregunta lo que quieras')}
        busy={busy}
        onStop={() => {
          control.current?.abort();
          setBusy(false);
        }}
        disabled={!p}
        sendLabel={tr('Preguntar')}
        colors={colors}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1, minHeight: 0 },
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs, paddingHorizontal: espacio.m, paddingTop: espacio.s, paddingBottom: espacio.xs, borderBottomWidth: StyleSheet.hairlineWidth },
  titulo: { fontFamily: serif, fontSize: 21, fontWeight: '400' },
  cuerpo: { paddingHorizontal: espacio.m, paddingBottom: espacio.l },
  yo: { alignSelf: 'flex-end', borderRadius: 18, borderBottomRightRadius: 6, paddingHorizontal: 14, paddingVertical: 10, marginTop: espacio.m, maxWidth: '88%' },
  esperando: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs, paddingVertical: espacio.m },
  // La respuesta va como texto sobre el fondo, sin caja, igual que en el boceto; sus fuentes quedan como notas al pie.
  respuesta: { paddingVertical: 6 },
  ideas: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.xs },
});
