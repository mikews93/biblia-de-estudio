// Un muro con candado (src/lib/muroTexto.ts): lo que funcionó en los retos, para el devocional, el final del capítulo,
// «Dios respondió» y las publicaciones de Zarza. Primero un toque que devuelve algo al instante (cómo respondió la
// comunidad, solo desde 3), después una línea propia, y al enviarla se abre lo que escribieron los demás.
// Siempre se puede seguir sin escribir: el muro nunca tapa lo que viene después.

import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import Appear from '@/components/Appear';
import { CheckIcon, ChevronRightIcon, LockIcon } from '@/components/icons';
import { useAccount } from '@/lib/comunidad';
import { NoEstasSolo } from '@/components/ParaTi';
import { usePausa } from '@/components/comunidad/Pausa';
import { contarMuro, escribirMuro, ocultarDelMuro, quitarDelMuro, reportarDelMuro, tocarMuro, useMuro } from '@/lib/muro';
import { moderar } from '@/lib/moderar';
import { MAX_MURO_TEXTO, type MuroVista, porcentajes, primeros, textoCandado, tipoDe, tituloMuro } from '@/lib/muroTexto';
import { type Colors, serif } from '@/lib/theme';

import { t } from '@/lib/i18n';

type Props = {
  muro: string;
  colors: Colors;
  /** La encuesta de un toque (opcional): la pregunta y sus opciones. */
  pregunta?: string;
  opciones?: readonly string[];
  /** La pregunta para escribir, que puede depender de lo que tocó. */
  abierta: string | ((eleccion: string | null) => string);
  /** Algo ya elegido fuera del muro (el versículo marcado en el devocional): va con lo que escriba. */
  eleccion?: string | null;
  /** Lo que ya escribió en otra parte (la frase de Medita), para no pedírselo dos veces. */
  textoInicial?: string;
  /** Para los títulos («Quienes leyeron Juan 3»). */
  pasaje?: string;
  /** Escribir solo después del toque (la encuesta primero). Por defecto, sí cuando hay encuesta. */
  tocarPrimero?: boolean;
  /** Etiqueta del versículo elegido en la línea de otro («v. 3»). */
  etiquetaEleccion?: (e: string) => string;
  testID?: string;
  onEscrito?: (v: MuroVista) => void;
  /** Solo la encuesta, sin escribir (en Zarza del día la conversación sigue en los comentarios). */
  soloEncuesta?: boolean;
  /** Si es la encuesta compacta (sin título grande), como en el muro de Comunidad o sobre un video. */
  compacta?: boolean;
};

export default function MuroCandado({
  muro,
  colors,
  pregunta,
  opciones,
  abierta,
  eleccion: eleccionFuera,
  textoInicial = '',
  pasaje,
  tocarPrimero,
  etiquetaEleccion,
  testID = 'muro',
  onEscrito,
  soloEncuesta,
  compacta,
}: Props) {
  const { usuario } = useAccount();
  const { vista, cargando, error, hacer } = useMuro(muro);
  const tipo = tipoDe(muro);
  const [texto, setTexto] = useState(textoInicial);
  const [anonima, setAnonima] = useState(true);
  const [todas, setTodas] = useState(false);
  const [editando, setEditando] = useState(false);
  // Lo que no puede ir se avisa antes de enviarlo (el servidor lo revisa igual: src/lib/moderar.ts).
  const [aviso, setAviso] = useState<string | null>(null);
  const { intentar, pausa } = usePausa();

  useEffect(() => contarMuro(muro, 'ver'), [muro]);

  const miEleccion = vista?.yo?.eleccion ?? null;
  const yaEscribi = !!vista?.yo?.texto && !editando;
  const hayEncuesta = !!opciones?.length;
  const esperaToque = (tocarPrimero ?? hayEncuesta) && hayEncuesta && !miEleccion;
  const laAbierta = typeof abierta === 'function' ? abierta(miEleccion ?? eleccionFuera ?? null) : abierta;

  const tocar = async (o: string) => {
    contarMuro(muro, 'tocar');
    await hacer(() => tocarMuro(muro, o === miEleccion ? null : o));
  };
  const enviar = () => {
    if (!texto.trim() || cargando) return;
    const revision = moderar(texto);
    if (revision.tipo === 'no') {
      setAviso(revision.mensaje);
      return;
    }
    setAviso(null);
    intentar(texto, () => void mandar());
  };
  const mandar = async () => {
    contarMuro(muro, 'escribir');
    const e = eleccionFuera !== undefined ? eleccionFuera : undefined;
    const v = await hacer(() => escribirMuro(muro, texto.trim(), anonima, e));
    if (v) {
      setEditando(false);
      contarMuro(muro, 'leer');
      onEscrito?.(v);
    }
  };

  if (!vista) {
    return (
      <View style={[styles.caja, { backgroundColor: colors.surface, borderColor: colors.border, alignItems: 'center' }]} testID={`${testID}-cargando`}>
        {error ? (
          <Text style={{ color: colors.muted, fontSize: 14 }}>{t('Sin conexión: lo de los demás se abre cuando vuelva internet.')}</Text>
        ) : (
          <ActivityIndicator color={colors.warm} />
        )}
      </View>
    );
  }

  return (
    <View style={{ gap: 14 }} testID={testID}>
      {hayEncuesta && (
        <Encuesta
          colors={colors}
          pregunta={pregunta}
          opciones={opciones!}
          vista={vista}
          eleccion={miEleccion}
          onTocar={tocar}
          ocupado={cargando}
          compacta={compacta}
          testID={`${testID}-encuesta`}
        />
      )}

      {!soloEncuesta && !esperaToque && !yaEscribi && (
        <Appear style={{ gap: 12 }}>
          <Text style={[styles.abierta, { color: colors.text }]} accessibilityRole="header">
            {laAbierta}
          </Text>
          <TextInput
            value={texto}
            onChangeText={(v) => {
              setTexto(v);
              setAviso(null);
            }}
            multiline
            maxLength={MAX_MURO_TEXTO}
            placeholder={t('Una línea basta')}
            placeholderTextColor={colors.muted}
            accessibilityLabel={laAbierta}
            testID={`${testID}-texto`}
            style={[styles.entrada, { color: colors.text, backgroundColor: colors.surface, borderColor: texto ? colors.warm : colors.border }]}
          />
          {usuario ? (
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }} accessibilityRole="radiogroup">
              {[
                { v: true, l: t('Sin mi nombre') },
                { v: false, l: t('Con mi nombre') },
              ].map((o) => (
                <Pressable
                  key={o.l}
                  onPress={() => setAnonima(o.v)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: anonima === o.v }}
                  style={[styles.chip, { backgroundColor: anonima === o.v ? colors.accent : colors.accentSoft }]}
                >
                  <Text style={{ color: anonima === o.v ? colors.background : colors.text, fontWeight: '600', fontSize: 14 }}>{o.l}</Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <Text style={{ color: colors.muted, fontSize: 13 }}>{t('Sin cuenta, sale como «Alguien».')}</Text>
          )}
          <View style={[styles.candado, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <LockIcon color={colors.warm} size={18} />
            <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20, flex: 1 }}>
              {textoCandado(tipo)}
              {vista.escribieron ? ` ${vista.escribieron} ${t('ya escribieron.')}` : ''}
            </Text>
          </View>
          {(aviso ?? error) && (
            <Text style={{ color: colors.warm, fontSize: 14, lineHeight: 20 }} testID={`${testID}-aviso`}>
              {aviso ? t(aviso) : error}
            </Text>
          )}
          {pausa}
          <Pressable
            onPress={enviar}
            disabled={!texto.trim() || cargando}
            accessibilityRole="button"
            accessibilityState={{ disabled: !texto.trim() || cargando, busy: cargando }}
            testID={`${testID}-enviar`}
            style={({ pressed }) => [
              styles.boton,
              { backgroundColor: colors.accent, opacity: !texto.trim() ? 0.45 : pressed ? 0.85 : 1 },
            ]}
          >
            {cargando ? (
              <ActivityIndicator color={colors.background} />
            ) : (
              <Text style={{ color: colors.background, fontWeight: '700', fontSize: 16 }}>{t('Enviar y ver lo de los demás')}</Text>
            )}
          </Pressable>
        </Appear>
      )}

      {yaEscribi && (
        <Lineas
          vista={vista}
          colors={colors}
          titulo={tituloMuro(tipo, pasaje)}
          todas={todas}
          onTodas={() => setTodas(true)}
          etiqueta={etiquetaEleccion}
          onEditar={() => {
            setTexto(vista.yo?.texto ?? '');
            setAnonima(vista.yo?.anonima ?? true);
            setEditando(true);
          }}
          onQuitar={() => hacer(() => quitarDelMuro(muro)).then(() => setTexto(''))}
          onOcultar={(id, oculta) => hacer(() => ocultarDelMuro(muro, id, oculta))}
          onReportar={(id) => hacer(() => reportarDelMuro(muro, id))}
          testID={`${testID}-lineas`}
        />
      )}
    </View>
  );
}

/** La encuesta de un toque: antes, filas para tocar; después, barras con cómo respondió la comunidad (desde 3). */
function Encuesta({
  colors,
  pregunta,
  opciones,
  vista,
  eleccion,
  onTocar,
  ocupado,
  compacta,
  testID,
}: {
  colors: Colors;
  compacta?: boolean;
  pregunta?: string;
  opciones: readonly string[];
  vista: MuroVista;
  eleccion: string | null;
  onTocar: (o: string) => void;
  ocupado: boolean;
  testID: string;
}) {
  const pct = useMemo(() => (vista.votos ? porcentajes(vista.votos, opciones) : null), [vista.votos, opciones]);
  const mostrar = !!eleccion && !!pct;
  return (
    <View style={{ gap: 10 }} testID={testID}>
      {pregunta ? (
        <Text style={compacta ? [styles.preguntaCompacta, { color: colors.text }] : [styles.abierta, { color: colors.text }]} accessibilityRole="header">
          {pregunta}
        </Text>
      ) : null}
      <View style={{ gap: compacta ? 6 : 8 }} accessibilityRole="radiogroup">
        {opciones.map((o) => {
          const sel = eleccion === o;
          const p = pct?.[o] ?? 0;
          return (
            <Pressable
              key={o}
              onPress={() => onTocar(o)}
              disabled={ocupado}
              accessibilityRole="radio"
              accessibilityState={{ selected: sel }}
              accessibilityLabel={mostrar ? `${o}, ${p} %` : o}
              testID={`${testID}-${o}`}
              style={({ pressed }) => [
                styles.opcion,
                compacta && { minHeight: 42, borderWidth: 1 },
                { borderColor: sel ? colors.warm : colors.border, backgroundColor: colors.surface },
                pressed && { opacity: 0.85 },
              ]}
            >
              {mostrar && (
                <View
                  pointerEvents="none"
                  style={[StyleSheet.absoluteFill, { width: `${p}%`, backgroundColor: sel ? colors.warmSoft : colors.accentSoft }]}
                />
              )}
              <View style={[styles.marca, { borderColor: sel ? colors.warm : colors.border, backgroundColor: sel ? colors.warm : 'transparent' }]}>
                {sel && <CheckIcon color={colors.background} size={13} strokeWidth={3} />}
              </View>
              <Text style={{ color: colors.text, fontSize: 16, fontWeight: sel ? '700' : '500', flex: 1 }}>{o}</Text>
              {mostrar && <Text style={{ color: sel ? colors.warm : colors.muted, fontSize: 14, fontWeight: '700' }}>{p} %</Text>}
            </Pressable>
          );
        })}
      </View>
      {eleccion && (
        <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 18 }} testID={`${testID}-nota`}>
          {vista.total ? `${vista.total} ${t('personas respondieron. Nadie ve lo que elegiste.')}` : t('Eres de los primeros en responder. Nadie ve lo que elegiste.')}
        </Text>
      )}
    </View>
  );
}

function Lineas({
  vista,
  colors,
  titulo,
  todas,
  onTodas,
  etiqueta,
  onEditar,
  onQuitar,
  onOcultar,
  onReportar,
  testID,
}: {
  vista: MuroVista;
  colors: Colors;
  titulo: string;
  todas: boolean;
  onTodas: () => void;
  etiqueta?: (e: string) => string;
  onEditar: () => void;
  onQuitar: () => void;
  onOcultar: (id: number, oculta: boolean) => void;
  onReportar: (id: number) => void;
  testID: string;
}) {
  const lineas = vista.lineas ?? [];
  const mia = lineas.find((l) => l.mia);
  const otras = lineas.filter((l) => !l.mia);
  const visibles = todas ? otras : otras.slice(0, 3);
  return (
    <Appear style={[styles.caja, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }} testID={testID}>
        {titulo}
      </Text>
      {mia && (
        <View style={[styles.linea, { borderColor: colors.border }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ color: colors.warm, fontSize: 13, fontWeight: '700' }}>{mia.nombre ? `${t('Tú')} · ${t('con tu nombre')}` : `${t('Tú')} · ${t('sin tu nombre')}`}</Text>
            <View style={{ flex: 1 }} />
            <Pressable onPress={onEditar} accessibilityRole="button" hitSlop={8}>
              <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '600' }}>{t('Cambiar')}</Text>
            </Pressable>
            <Pressable onPress={onQuitar} accessibilityRole="button" hitSlop={8} testID={`${testID}-quitar`}>
              <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '600' }}>{t('Quitar')}</Text>
            </Pressable>
          </View>
          <Text style={{ color: colors.text, fontFamily: serif, fontSize: 17, lineHeight: 24 }}>{mia.texto}</Text>
          {mia.oculta && (
            <View style={{ gap: 10, marginTop: 4 }} testID={`${testID}-solo-tu`}>
              <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>
                {moderar(mia.texto).tipo === 'riesgo'
                  ? t('Lo que escribiste pesa mucho: por ahora solo tú lo ves. Habla hoy con alguien que pueda estar contigo.')
                  : t('Por ahora solo tú lo ves.')}
              </Text>
              {moderar(mia.texto).tipo === 'riesgo' && <NoEstasSolo colors={colors} />}
            </View>
          )}
        </View>
      )}
      {visibles.length === 0 ? (
        <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }} testID={`${testID}-primeros`}>
          {primeros(tipoDe(vista.muro))}
        </Text>
      ) : (
        visibles.map((l) => (
          <View key={l.id} style={[styles.linea, { borderColor: colors.border, opacity: l.oculta ? 0.5 : 1 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{l.nombre ?? t('Alguien')}</Text>
              {l.amigo && <Text style={{ color: colors.warm, fontSize: 12, fontWeight: '600' }}>{t('tu amigo')}</Text>}
              {l.eleccion && <Text style={{ color: colors.muted, fontSize: 12 }}>· {etiqueta ? etiqueta(l.eleccion) : l.eleccion}</Text>}
              <View style={{ flex: 1 }} />
              {vista.cuidador ? (
                <Pressable onPress={() => onOcultar(l.id, !l.oculta)} accessibilityRole="button" hitSlop={8}>
                  <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '600' }}>{l.oculta ? t('Mostrar') : t('Ocultar')}</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => onReportar(l.id)}
                  accessibilityRole="button"
                  accessibilityLabel={t('Reportar esta línea')}
                  hitSlop={8}
                  testID={`${testID}-reportar`}
                >
                  <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '600' }}>{t('Reportar')}</Text>
                </Pressable>
              )}
            </View>
            <Text style={{ color: colors.text, fontFamily: serif, fontSize: 17, lineHeight: 24 }}>{l.texto}</Text>
          </View>
        ))
      )}
      {otras.length > 3 && !todas && (
        <Pressable onPress={onTodas} accessibilityRole="button" hitSlop={8} style={styles.ver} testID={`${testID}-todas`}>
          <Text style={{ color: colors.warm, fontWeight: '700', fontSize: 14 }}>
            {t('Ver las')} {otras.length}
          </Text>
          <ChevronRightIcon color={colors.warm} size={16} />
        </Pressable>
      )}
    </Appear>
  );
}

const styles = StyleSheet.create({
  preguntaCompacta: { fontSize: 15, fontWeight: '700' },
  abierta: { fontFamily: serif, fontSize: 21, lineHeight: 27, fontWeight: '700' },
  entrada: { borderWidth: 1.5, borderRadius: 16, padding: 14, fontSize: 16, lineHeight: 23, minHeight: 96, textAlignVertical: 'top' },
  chip: { borderRadius: 22, paddingHorizontal: 16, minHeight: 40, justifyContent: 'center' },
  candado: { flexDirection: 'row', gap: 10, alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 14 },
  boton: { alignItems: 'center', justifyContent: 'center', borderRadius: 28, minHeight: 52, paddingHorizontal: 18 },
  caja: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 10 },
  linea: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 4 },
  ver: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  opcion: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 14, minHeight: 52, overflow: 'hidden' },
  marca: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
