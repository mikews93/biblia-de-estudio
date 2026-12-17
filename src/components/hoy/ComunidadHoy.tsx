import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import Reacciones from '@/components/comunidad/Reacciones';
import { AvatarZarza } from '@/components/comunidad/ui';
import { ChevronRightIcon, CloseIcon } from '@/components/icons';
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
  const vida = z ? lineaVida(z.amigosReaccion, z.presencia) : null;

  const responder = async () => {
    if (!z || !texto.trim() || enviando) return;
    setEnviando(true);
    tocar('hoy', 'responder-zarza');
    try {
      await comment(z.id, texto.trim());
      setEnviada(true);
      setTexto('');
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
          {conCuenta ? (
            enviada ? (
              <Pressable onPress={abrir} style={styles.gracias} accessibilityRole="button">
                <Text style={{ color: colors.text, fontSize: 14, flex: 1 }}>{t('Gracias por responder. Mira qué dijeron los demás')}</Text>
                <ChevronRightIcon color={colors.muted} size={18} />
              </Pressable>
            ) : (
              <View style={[styles.caja, { borderColor: colors.border, backgroundColor: colors.background }]}>
                <TextInput
                  value={texto}
                  onChangeText={setTexto}
                  placeholder={t('Tu respuesta, en una línea')}
                  placeholderTextColor={colors.muted}
                  style={[styles.input, { color: colors.text }]}
                  maxLength={280}
                  onSubmitEditing={responder}
                  returnKeyType="send"
                  testID="comunidad-hoy-input"
                />
                <Pressable
                  onPress={responder}
                  disabled={!texto.trim() || enviando}
                  style={[styles.enviar, { backgroundColor: texto.trim() ? colors.text : colors.accentSoft }]}
                  accessibilityRole="button"
                  accessibilityLabel={t('Responder')}
                  testID="comunidad-hoy-enviar"
                >
                  <Text style={{ color: texto.trim() ? colors.background : colors.muted, fontWeight: '600', fontSize: 14 }}>{t('Responder')}</Text>
                </Pressable>
              </View>
            )
          ) : null}
          {conCuenta && <View style={{ marginTop: 10 }}><Reacciones post={z} /></View>}
        </View>
      )}

      {cifras.length > 0 && (
        <View style={[styles.cifras, z && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingTop: 14 }]} testID="comunidad-hoy-numeros">
          {cifras.map((c) => (
            <View key={c.texto} style={styles.cifra}>
              <Text style={[styles.valor, { color: colors.text }]}>{c.valor}</Text>
              <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 15 }}>{c.texto}</Text>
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
  caja: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 6, paddingLeft: 12, marginTop: 12 },
  input: { flex: 1, minWidth: 0, width: 0, fontSize: 15, paddingVertical: 8, minHeight: 36 },
  enviar: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9 },
  gracias: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  cifras: { flexDirection: 'row', gap: 12, marginTop: 4 },
  cifra: { flex: 1 },
  valor: { fontFamily: serif, fontSize: 26, lineHeight: 30 },
  ayudaste: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  ver: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
});
