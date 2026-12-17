// La hoja «Compartir este estudio»: la persona elige qué va (en corto o completo, cuáles de sus preguntas, si se ve su
// nombre), crea el enlace zarzabiblia.com/e/<id> y lo manda por WhatsApp, Telegram, Facebook o cualquier app. También
// lo guarda en «Mis estudios guardados». Sus preguntas son privadas: solo salen las que marca.
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Switch, Text, View } from 'react-native';

import HojaAbajo from '@/components/comunidad/HojaAbajo';
import { CorreoIcono, Redondo, TelegramLogo, WhatsAppLogo } from '@/components/comunidad/CompartirHoja';
import { BookmarkIcon, CheckIcon, FacebookLogo, LinkIcon, ShareIcon } from '@/components/icons';
import { useAccount } from '@/lib/comunidad';
import { type Forma, type ParaCompartir, compartible, compartirEstudio, comoGuardado, elegir, guardarEstudio } from '@/lib/compartirEstudio';
import { ETIQUETA } from '@/lib/estudioCompartidoTexto';
import { serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t as tr } from '@/lib/i18n';
type Props = { visible: boolean; onClose: () => void; datos: ParaCompartir | null };

/** Cada vez que se abre, la hoja empieza de cero (con todas las preguntas que se pueden compartir marcadas). */
export default function CompartirEstudio(props: Props) {
  return props.datos ? <Contenido key={props.visible ? 'abierta' : 'cerrada'} {...props} datos={props.datos} /> : null;
}

function Contenido({ visible, onClose, datos }: Props & { datos: ParaCompartir }) {
  const colors = useColors();
  const { usuario } = useAccount();
  const [forma, ponerForma] = useState<Forma>('corto');
  const [conNombre, ponerConNombre] = useState(true);
  const [enlace, setEnlace] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);

  const turnos = datos.turnos;
  // Las preguntas de la persona, con si su respuesta se puede compartir. En «Pregúntale a la Biblia» la primera
  // pregunta es el tema mismo: va siempre.
  const preguntas = useMemo(
    () =>
      turnos
        .map((t, i) => ({ t, i, r: turnos[i + 1] }))
        .filter(({ t, r }) => t.role === 'user' && r?.role === 'assistant' && !!r.text.trim())
        .map(({ t, i, r }) => ({ i, texto: t.text, puede: compartible(r!), fija: datos.tipo === 'pregunta' && i === 0 })),
    [turnos, datos.tipo],
  );
  const [elegidas, ponerElegidas] = useState<Set<number>>(() => new Set(preguntas.filter((p) => p.puede).map((p) => p.i)));
  // Cambiar lo que va hace otro enlace.
  const setForma = (f: Forma) => (ponerForma(f), setEnlace(null));
  const setConNombre = (v: boolean) => (ponerConNombre(v), setEnlace(null));
  const setElegidas = (f: (s: Set<number>) => Set<number>) => (ponerElegidas(f), setEnlace(null));

  const vanTurnos = elegir(turnos, elegidas);
  const sinNada = !vanTurnos.some((t) => t.role === 'assistant');
  const primeraVieja = turnos[0]?.role === 'assistant' && !!turnos[0].text.trim() && !compartible(turnos[0]);
  const viejas = preguntas.filter((p) => !p.puede).length;

  const crear = async () => {
    setCreando(true);
    setError(null);
    try {
      const r = await compartirEstudio(datos, vanTurnos, forma, conNombre && !!usuario);
      setEnlace(r.enlace);
    } catch (e) {
      setError(e instanceof Error ? e.message : tr('No se pudo crear el enlace.'));
    } finally {
      setCreando(false);
    }
  };

  const guardar = async () => {
    // Se guarda lo elegido. Las preguntas que no se pueden marcar (de antes de las firmas) también van: es solo para
    // la persona.
    const lo = turnos.filter((t, i) => {
      const pregunta = t.role === 'user' ? i : turnos[i - 1]?.role === 'user' ? i - 1 : -1;
      if (pregunta < 0) return true;
      const r = turnos[pregunta + 1];
      return elegidas.has(pregunta) || !r || !compartible(r) || preguntas.some((p) => p.fija && p.i === pregunta);
    });
    await guardarEstudio({ ...comoGuardado(datos, lo, forma), ...(enlace && { enlace }) });
    setGuardado(true);
  };

  const mensaje = enlace ? `${datos.tipo === 'pregunta' ? datos.titulo : `${ETIQUETA[datos.tipo]} de ${datos.titulo}`} · en Zarza\n${enlace}` : '';
  const e = encodeURIComponent;
  const abrir = (url: string) => {
    if (Platform.OS === 'web') window.open(url, '_blank', 'noopener');
    else Linking.openURL(url).catch(() => setAviso(tr('No se pudo abrir esa app.')));
  };
  const copiar = async () => {
    if (!enlace) return;
    await Clipboard.setStringAsync(enlace);
    setAviso(tr('Enlace copiado'));
  };
  const redes = enlace
    ? [
        { nombre: 'WhatsApp', logo: <WhatsAppLogo />, ir: () => abrir(`https://wa.me/?text=${e(mensaje)}`) },
        { nombre: tr('Telegram'), logo: <TelegramLogo />, ir: () => abrir(`https://t.me/share/url?url=${e(enlace)}&text=${e(datos.titulo)}`) },
        { nombre: tr('Facebook'), logo: <FacebookLogo size={46} />, ir: () => abrir(tr('https://www.facebook.com/sharer/sharer.php?u={e}', { e: e(enlace) })) },
        {
          nombre: tr('Correo'),
          logo: <Redondo color={colors.accentSoft}><CorreoIcono color={colors.text} /></Redondo>,
          ir: () => abrir(`mailto:?subject=${e(`${datos.titulo} · Zarza`)}&body=${e(mensaje)}`),
        },
        { nombre: tr('Copiar'), logo: <Redondo color={colors.accentSoft}><LinkIcon color={colors.text} size={22} /></Redondo>, ir: copiar },
        {
          nombre: tr('Más'),
          logo: <Redondo color={colors.accentSoft}><ShareIcon color={colors.text} size={22} /></Redondo>,
          ir: async () => {
            try {
              if (Platform.OS === 'web' && !navigator.share) throw new Error('web');
              await Share.share({ message: mensaje, url: enlace, title: datos.titulo });
            } catch {
              await copiar();
            }
          },
        },
      ]
    : [];

  return (
    <HojaAbajo visible={visible} onClose={onClose} titulo={tr('Compartir')} testID="compartir-estudio">
      <ScrollView style={{ maxHeight: 560 }} contentContainerStyle={styles.cuerpo} keyboardShouldPersistTaps="handled">
        {/* Lo que se comparte, como se verá en la tarjeta del chat. */}
        <View style={[styles.tarjeta, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.kicker, { color: colors.warm }]}>{ETIQUETA[datos.tipo].toUpperCase()}</Text>
          <Text style={[styles.titulo, { color: colors.text, fontFamily: serif }]} numberOfLines={3}>
            {datos.titulo}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 12.5 }}>zarzabiblia.com</Text>
        </View>

        <View>
          <Text style={[styles.seccion, { color: colors.muted }]}>{tr('CÓMO SE VE')}</Text>
          <View style={[styles.segmento, { backgroundColor: colors.accentSoft }]}>
            {(
              [
                ['corto', tr('En corto'), tr('Lo esencial de cada parte')],
                ['completo', tr('Completo'), tr('Todo, tal como lo lees')],
              ] as const
            ).map(([valor, nombre, detalle]) => {
              const activo = forma === valor;
              return (
                <Pressable
                  key={valor}
                  onPress={() => setForma(valor)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: activo }}
                  testID={`forma-${valor}`}
                  style={[styles.opcion, activo && { backgroundColor: colors.background, borderColor: colors.border }]}
                >
                  <Text style={{ color: activo ? colors.text : colors.muted, fontWeight: '800', fontSize: 14 }}>{nombre}</Text>
                  <Text style={{ color: colors.muted, fontSize: 11.5, marginTop: 1 }} numberOfLines={1}>
                    {detalle}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {preguntas.some((p) => !p.fija) && (
          <View>
            <Text style={[styles.seccion, { color: colors.muted }]}>{tr('TUS PREGUNTAS')}</Text>
            <Text style={{ color: colors.muted, fontSize: 12.5, marginBottom: 8 }}>{tr('Son privadas: solo van las que marques.')}</Text>
            <View style={[styles.lista, { borderColor: colors.border }]}>
              {preguntas
                .filter((p) => !p.fija)
                .map((p, k) => {
                  const marcada = elegidas.has(p.i);
                  return (
                    <Pressable
                      key={p.i}
                      disabled={!p.puede}
                      onPress={() => setElegidas((s) => {
                        const n = new Set(s);
                        if (n.has(p.i)) n.delete(p.i);
                        else n.add(p.i);
                        return n;
                      })}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: marcada, disabled: !p.puede }}
                      style={[styles.fila, k > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}
                    >
                      <View style={[styles.casilla, { borderColor: marcada ? colors.warm : colors.border, backgroundColor: marcada ? colors.warm : 'transparent' }]}>
                        {marcada && <CheckIcon color={colors.background} size={14} />}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: p.puede ? colors.text : colors.muted, fontSize: 14.5, lineHeight: 20 }} numberOfLines={2}>
                          {p.texto}
                        </Text>
                        {!p.puede && <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{tr('Es de antes: pregúntala otra vez para compartirla.')}</Text>}
                      </View>
                    </Pressable>
                  );
                })}
            </View>
          </View>
        )}

        {!!usuario && (
          <View style={[styles.nombre, { borderColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14.5 }}>{tr('Mostrar mi nombre')}</Text>
              <Text style={{ color: colors.muted, fontSize: 12.5 }}>«Compartido por {usuario.nombre.split(/\s+/)[0]}»</Text>
            </View>
            <Switch value={conNombre} onValueChange={setConNombre} trackColor={{ true: colors.warm, false: colors.border }} thumbColor="#FFFFFF" {...({ activeThumbColor: '#FFFFFF' } as object)} />
          </View>
        )}

        {(primeraVieja || (viejas > 0 && sinNada)) && (
          <Text style={[styles.nota, { color: colors.muted, backgroundColor: colors.accentSoft }]}>
            Esta respuesta es de antes de poder compartir con enlace. Puedes guardarla; para compartirla, vuelve a pedirla.
          </Text>
        )}

        {enlace ? (
          <View style={{ gap: 14 }}>
            <Pressable onPress={copiar} accessibilityRole="button" accessibilityLabel={tr('Copiar el enlace')} style={[styles.enlace, { backgroundColor: colors.warmSoft }]} testID="enlace-estudio">
              <LinkIcon color={colors.warm} size={18} />
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14, flex: 1 }} numberOfLines={1}>
                {enlace.replace(/^https:\/\//, '')}
              </Text>
              <Text style={{ color: colors.warm, fontWeight: '800', fontSize: 13 }}>{tr('Copiar')}</Text>
            </Pressable>
            <View style={styles.rejilla}>
              {redes.map((r) => (
                <Pressable
                  key={r.nombre}
                  onPress={r.ir}
                  accessibilityRole="button"
                  accessibilityLabel={r.nombre === 'Más' ? 'Más opciones' : r.nombre === 'Copiar' ? 'Copiar el enlace' : `Compartir en ${r.nombre}`}
                  style={({ pressed }) => [styles.red, pressed && { transform: [{ scale: 0.94 }] }]}
                >
                  {r.logo}
                  <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }} numberOfLines={1}>
                    {r.nombre}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          <Pressable
            onPress={crear}
            disabled={creando || sinNada}
            accessibilityRole="button"
            testID="crear-enlace"
            style={({ pressed }) => [styles.principal, { backgroundColor: sinNada ? colors.border : colors.warm }, pressed && { opacity: 0.85 }]}
          >
            {creando ? <ActivityIndicator color={colors.background} /> : <LinkIcon color={colors.background} size={20} />}
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.background, fontWeight: '800', fontSize: 15 }}>{tr('Crear enlace para compartir')}</Text>
              <Text style={{ color: colors.background, opacity: 0.85, fontSize: 12.5, marginTop: 1 }}>{tr('Se abre en Zarza, con o sin la app')}</Text>
            </View>
          </Pressable>
        )}

        <Pressable
          onPress={guardado ? () => (onClose(), navigate(() => router.push('/guardados'), 'forward')) : guardar}
          accessibilityRole="button"
          testID="guardar-estudio"
          style={({ pressed }) => [styles.secundario, { borderColor: colors.border }, pressed && { opacity: 0.7 }]}
        >
          <BookmarkIcon color={guardado ? colors.warm : colors.text} lleno={guardado} size={19} />
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14.5, flex: 1 }}>{guardado ? 'Guardado en Mis estudios' : 'Guardar en Mis estudios'}</Text>
          {guardado && <Text style={{ color: colors.warm, fontWeight: '800', fontSize: 13 }}>{tr('Ver')}</Text>}
        </Pressable>

        {error && <Text style={{ color: colors.text, fontSize: 13.5, textAlign: 'center' }}>{error}</Text>}
        {aviso && (
          <View style={[styles.aviso, { backgroundColor: colors.warmSoft }]}>
            <CheckIcon color={colors.warm} size={16} />
            <Text style={{ color: colors.text, fontWeight: '600', fontSize: 13, flex: 1 }}>{aviso}</Text>
          </View>
        )}
        <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 17, textAlign: 'center' }}>
          {tr('Quien abra el enlace verá solo lo que elegiste. Puedes quitarlo cuando quieras desde Mis estudios guardados.')}
        </Text>
      </ScrollView>
    </HojaAbajo>
  );
}

const styles = StyleSheet.create({
  cuerpo: { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 8, gap: 18 },
  tarjeta: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 14, gap: 4 },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  titulo: { fontSize: 20, lineHeight: 26 },
  seccion: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginBottom: 8 },
  segmento: { flexDirection: 'row', borderRadius: 14, padding: 4, gap: 4 },
  opcion: { flex: 1, borderRadius: 11, paddingVertical: 9, paddingHorizontal: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: 'transparent' },
  lista: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 11, minHeight: 48 },
  casilla: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  nombre: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 },
  nota: { fontSize: 13, lineHeight: 18, borderRadius: 12, padding: 12 },
  principal: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, paddingVertical: 13, paddingHorizontal: 16 },
  secundario: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 12, paddingHorizontal: 16 },
  enlace: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14 },
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 16 },
  red: { width: '33.33%', alignItems: 'center', gap: 6 },
  aviso: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
});
