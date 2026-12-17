import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import Reacciones from '@/components/comunidad/Reacciones';
import { AvatarZarza } from '@/components/comunidad/ui';
import { ArrowUpIcon, ChevronRightIcon, CloseIcon } from '@/components/icons';
import { type ComunidadHoy, comunidadHoy, cifrasComunidad, fraseAyudaste } from '@/lib/comunidadHoy';
import { comment } from '@/lib/social';
import type { Colors } from '@/lib/theme';
import { serif } from '@/lib/theme';
import { tocar } from '@/lib/toques';
import { navigate } from '@/lib/transition';
import { lineaVida } from '@/lib/vidaComunidad';

import { t } from '@/lib/i18n';
/**
 * «Hoy en la comunidad» (Mike, 2026-12-15: que se sienta que hay gente, sin volverlo una competencia). La pregunta de
 * Zarza para responder sin salir de Hoy, frases de toda la comunidad que no son de nadie y, solo para quien compartió,
 * a cuántas personas les habló. Si hoy no hay nada que decir, no ocupa lugar.
 *
 * No se queda para siempre (Mike, 2026-12-16: «¿nunca se va?»): sale mientras haya una pregunta de Zarza sin
 * responder; al responderla da las gracias y desde la próxima vez ya no está, hasta que Zarza pregunte otra cosa. La ✕
 * la quita hasta mañana.
 */
const OCULTA = 'comunidad-hoy-oculta';
/** Alto de la caja de respuesta: dos líneas vacía, hasta unas cinco con texto (luego se desplaza). */
const ALTO_MIN = 52;
const ALTO_MAX = 128;
const hoyLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function ComunidadHoyCard({ colors, conCuenta, estilo }: { colors: Colors; conCuenta: boolean; estilo?: object }) {
  const [d, setD] = useState<ComunidadHoy | null>(null);
  const [texto, setTexto] = useState('');
  const [enviada, setEnviada] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [oculta, setOculta] = useState(false);
  const [alto, setAlto] = useState(ALTO_MIN);

  useEffect(() => {
    AsyncStorage.getItem(OCULTA)
      .then((v) => setOculta(v === hoyLocal()))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let vivo = true;
    comunidadHoy()
      .then((r) => vivo && setD(r))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [conCuenta]);

  if (!d || oculta) return null;
  const cifras = cifrasComunidad(d.numeros);
  const ayudaste = fraseAyudaste(d.ayudaste);
  // La pregunta ya respondida no se vuelve a pedir (la de esta visita sí queda, para dar las gracias).
  const z = d.zarza && (!d.respondi || enviada) ? d.zarza : null;
  // Con cuenta, la tarjeta vive de la pregunta: sin pregunta por responder, se va. Sin cuenta quedan las cifras.
  if (conCuenta ? !z : cifras.length === 0) return null;
  const ocultar = () => {
    tocar('hoy', 'ocultar-comunidad');
    setOculta(true);
    AsyncStorage.setItem(OCULTA, hoyLocal()).catch(() => {});
  };
  const listo = texto.trim().length > 0;
  const vida = z ? lineaVida(z.amigosReaccion, z.presencia) : null;

  const responder = async () => {
    if (!z || !texto.trim() || enviando) return;
    setEnviando(true);
    tocar('hoy', 'responder-zarza');
    try {
      await comment(z.id, texto.trim());
      setEnviada(true);
      setTexto('');
      setAlto(ALTO_MIN);
    } catch {
      /* sin red: se queda el texto para intentar otra vez */
    } finally {
      setEnviando(false);
    }
  };
  const abrir = () => {
    tocar('hoy', 'comunidad');
    navigate(() => router.push(z ? (`/comunidades/publicacion/${z.id}` as never) : '/comunidades'), 'forward');
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, estilo]} testID="comunidad-hoy">
      <View style={styles.cabeza}>
        <Text style={[styles.kicker, { color: colors.warm, flex: 1 }]}>{t('Hoy en la comunidad')}</Text>
        <Pressable
          onPress={ocultar}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={t('Ocultar hasta mañana')}
          testID="comunidad-hoy-ocultar"
          style={({ pressed }) => [styles.cerrar, pressed && { opacity: 0.6 }]}
        >
          <CloseIcon color={colors.muted} size={16} />
        </Pressable>
      </View>

      {z && (
        <View>
          <View style={styles.zarza}>
            <AvatarZarza size={28} />
            <Text style={{ color: colors.muted, fontSize: 13 }}>{t('Zarza pregunta')}</Text>
          </View>
          <Text style={[styles.pregunta, { color: colors.text }]}>{z.texto}</Text>
          {z.cita && <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>{z.cita}</Text>}
          {vida && (
            <View style={styles.vida}>
              <View style={[styles.punto, { backgroundColor: colors.warm }]} />
              <Text style={{ color: colors.muted, fontSize: 13, flex: 1 }}>{vida}</Text>
            </View>
          )}
          {conCuenta && (
            // Un solo bloque (Mike, 2026-12-17: «más integrado, no como botones separados»): la caja de respuesta
            // arriba y Amén / Oré / Me habló como su barra de abajo, divididos por una línea fina.
            <View style={[styles.panel, { borderColor: colors.border, backgroundColor: colors.background }]} testID="comunidad-hoy-panel">
              {enviada ? (
                <Pressable onPress={abrir} style={styles.gracias} accessibilityRole="button">
                  <Text style={{ color: colors.text, fontSize: 14, flex: 1 }}>{t('Gracias por responder. Mira qué dijeron los demás')}</Text>
                  <ChevronRightIcon color={colors.muted} size={18} />
                </Pressable>
              ) : (
                <View style={styles.caja}>
                  <TextInput
                    value={texto}
                    onChangeText={setTexto}
                    placeholder={t('Escribe tu respuesta…')}
                    placeholderTextColor={colors.muted}
                    // Crece con lo que se escribe (Mike, 2026-12-17): en la web con field-sizing, en el teléfono con la
                    // altura del contenido. Vacía tiene el alto fijo, para que el placeholder no la estire.
                    multiline
                    onContentSizeChange={
                      Platform.OS === 'web' ? undefined : (e) => setAlto(Math.min(ALTO_MAX, Math.max(ALTO_MIN, Math.ceil(e.nativeEvent.contentSize.height))))
                    }
                    onKeyPress={(e) => {
                      if (Platform.OS !== 'web') return;
                      const ev = e.nativeEvent as { key: string; shiftKey?: boolean; isComposing?: boolean };
                      if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
                        e.preventDefault();
                        responder();
                      }
                    }}
                    style={[
                      styles.input,
                      { color: colors.text },
                      Platform.OS === 'web'
                        ? ({
                            outlineStyle: 'none',
                            resize: 'none',
                            ...(texto ? { fieldSizing: 'content', minHeight: ALTO_MIN, maxHeight: ALTO_MAX } : { fieldSizing: 'fixed', height: ALTO_MIN }),
                          } as object)
                        : { height: alto },
                    ]}
                    maxLength={280}
                    testID="comunidad-hoy-input"
                  />
                  <Pressable
                    onPress={responder}
                    disabled={!listo || enviando}
                    hitSlop={6}
                    style={({ pressed }) => [
                      styles.enviar,
                      { backgroundColor: listo ? colors.warm : 'transparent', borderColor: listo ? colors.warm : colors.border },
                      pressed && { transform: [{ scale: 0.94 }] },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={t('Responder')}
                    testID="comunidad-hoy-enviar"
                  >
                    <ArrowUpIcon color={listo ? '#FFFFFF' : colors.muted} size={17} />
                  </Pressable>
                </View>
              )}
              <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }}>
                <Reacciones post={z} barra />
              </View>
            </View>
          )}
        </View>
      )}

      {cifras.length > 0 && (
        <View style={[styles.cifras, z && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingTop: 14 }]} testID="comunidad-hoy-numeros">
          {cifras.map((c) => (
            // Número y texto en la misma línea de base: se leen como una frase y quedan alineados entre sí.
            <View key={c.texto} style={styles.cifra}>
              <Text style={[styles.valor, { color: colors.text }]}>{c.valor}</Text>
              <Text style={{ color: colors.muted, fontSize: 13 }}>{c.texto}</Text>
            </View>
          ))}
        </View>
      )}

      {ayudaste && (
        <Text style={[styles.ayudaste, { color: colors.warm }]} testID="comunidad-hoy-ayudaste">
          {ayudaste}
        </Text>
      )}

      <Pressable onPress={abrir} style={styles.ver} accessibilityRole="button" testID="comunidad-hoy-ver">
        <Text style={{ color: colors.muted, fontSize: 14 }}>{z ? 'Ver las respuestas' : 'Ir a la comunidad'}</Text>
        <ChevronRightIcon color={colors.muted} size={16} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, padding: 18, gap: 10 },
  cabeza: { flexDirection: 'row', alignItems: 'center', marginTop: -4, marginRight: -6 },
  cerrar: { padding: 6 },
  kicker: { fontSize: 12, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  zarza: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  pregunta: { fontFamily: serif, fontSize: 20, lineHeight: 27 },
  vida: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  punto: { width: 6, height: 6, borderRadius: 3 },
  panel: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, overflow: 'hidden', marginTop: 14 },
  caja: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingLeft: 14, paddingRight: 8, paddingVertical: 8 },
  input: { flex: 1, minWidth: 0, width: 0, fontSize: 15, lineHeight: 21, paddingTop: 7, paddingBottom: 7, textAlignVertical: 'top' },
  enviar: { marginBottom: 4, width: 34, height: 34, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  gracias: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 14 },
  cifras: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 6, marginTop: 4 },
  cifra: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  valor: { fontFamily: serif, fontSize: 24, lineHeight: 28 },
  ayudaste: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  ver: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
});
