// /cuidar → Uso, arriba: «Correo de regreso» (api/_correoVuelta.ts). Sale solo cada día desde las 10 a. m.; aquí se ve
// a cuántas cuentas les toca, la vista previa tal cual, «Enviarme una prueba» y, al confirmarlo, adelantar el envío.
import { createElement, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { api } from '@/lib/comunidad';
import { Colors, isDark, serif } from '@/lib/theme';

type Vista = {
  personas: number;
  enviados30: number;
  ultimoAutomatico: { dia: string; personas: number; enviados: number; error: boolean; hora?: string } | null;
  bajas: number;
  diasSinVolver: number;
  diasEntre: number;
  horaAutomatico: number;
  maxSinRespuesta: number;
  vista: { asunto: string; texto: string; html: string };
};

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export default function CorreoVueltaCuidar({ colors }: { colors: Colors }) {
  const [data, setData] = useState<Vista | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<'probar' | 'enviar' | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [abierto, setAbierto] = useState(false);

  const cargar = () =>
    api<Vista>('cuidarCorreoVuelta', { modo: 'ver' })
      .then((d) => (setData(d), setConfirmar(false)))
      .catch((e: Error) => setMsg(e.message || 'No se pudo cargar'));
  useEffect(() => {
    void cargar();
  }, []);

  const probar = async () => {
    setOcupado('probar');
    setMsg(null);
    try {
      const r = await api<{ probado: string }>('cuidarCorreoVuelta', { modo: 'probar' });
      setMsg(`Te llegó una prueba a ${r.probado}.`);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setOcupado(null);
    }
  };
  const enviar = async () => {
    if (!data) return;
    setOcupado('enviar');
    setMsg(null);
    try {
      const r = await api<{ enviados: number }>('cuidarCorreoVuelta', { modo: 'enviar', confirmar: data.personas });
      setMsg(`Listo: ${plural(r.enviados, 'correo enviado', 'correos enviados')}.`);
      await cargar();
    } catch (e) {
      setMsg((e as Error).message);
      await cargar();
    } finally {
      setOcupado(null);
    }
  };

  const card = [styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, !isDark(colors) && styles.sombra];
  if (!data) {
    return (
      <View style={card}>
        {msg ? <Text style={{ color: colors.muted }}>{msg}</Text> : <ActivityIndicator color={colors.accent} style={{ alignSelf: 'flex-start' }} />}
      </View>
    );
  }

  return (
    <View style={card} testID="cuidar-correo-vuelta">
      <Text style={[styles.over, { color: colors.warm }]}>CORREO DE REGRESO</Text>
      <View style={styles.cifra}>
        <Text style={[styles.numero, { color: colors.text }]}>{data.personas}</Text>
        <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20, flex: 1 }}>
          {data.personas === 1 ? 'cuenta lleva' : 'cuentas llevan'} {data.diasSinVolver} días o más sin volver y no han recibido este correo
          en {data.diasEntre} días.
        </Text>
      </View>
      <Text style={{ color: colors.text, fontSize: 13, lineHeight: 19, marginTop: 8 }} testID="correo-automatico">
        Sale solo cada día desde las {data.horaAutomatico}:00 a. m. A quien no vuelve le escribimos como mucho {data.maxSinRespuesta} veces, una
        al mes.
      </Text>
      <Text style={{ color: colors.muted, fontSize: 13, marginTop: 6 }} testID="correo-ultimo-automatico">
        {data.ultimoAutomatico
          ? `Último envío automático: ${data.ultimoAutomatico.dia}, ${data.ultimoAutomatico.enviados} de ${data.ultimoAutomatico.personas}${data.ultimoAutomatico.error ? ' (falló, se reintenta)' : ''}.`
          : 'El envío automático aún no ha corrido.'}
      </Text>
      <Text style={{ color: colors.muted, fontSize: 13, marginTop: 6 }}>
        {plural(data.enviados30, 'enviado', 'enviados')} en 30 días · {plural(data.bajas, 'persona pidió', 'personas pidieron')} no recibir más
      </Text>

      <View style={[styles.asunto, { backgroundColor: colors.background, borderColor: colors.border }]}>
        <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 }}>ASUNTO</Text>
        <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700', marginTop: 2 }}>{data.vista.asunto}</Text>
        <Pressable onPress={() => setAbierto((a) => !a)} accessibilityRole="button" style={{ marginTop: 8 }}>
          <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 14 }}>{abierto ? 'Esconder el correo' : 'Ver el correo completo ›'}</Text>
        </Pressable>
      </View>
      {abierto &&
        (Platform.OS === 'web' ? (
          createElement('iframe', {
            srcDoc: data.vista.html,
            title: 'Vista previa del correo',
            sandbox: '',
            style: { width: '100%', height: 980, border: 0, borderRadius: 14, marginTop: 12, background: '#F9F8F6' },
          })
        ) : (
          <Text style={{ color: colors.text, fontSize: 14, lineHeight: 21, marginTop: 12 }}>{data.vista.texto}</Text>
        ))}

      {msg && <Text style={{ color: colors.text, fontSize: 14, marginTop: 12 }}>{msg}</Text>}

      <View style={styles.botones}>
        <Pressable onPress={probar} disabled={!!ocupado} accessibilityRole="button" style={[styles.boton, { borderColor: colors.border, borderWidth: 1 }]}>
          {ocupado === 'probar' ? <ActivityIndicator color={colors.accent} /> : <Text style={{ color: colors.text, fontWeight: '700' }}>Enviarme una prueba</Text>}
        </Pressable>
        {data.personas > 0 &&
          (confirmar ? (
            <Pressable onPress={enviar} disabled={!!ocupado} accessibilityRole="button" testID="correo-enviar-si" style={[styles.boton, { backgroundColor: colors.warm }]}>
              {ocupado === 'enviar' ? (
                <ActivityIndicator color={colors.surface} />
              ) : (
                <Text style={{ color: colors.surface, fontWeight: '700' }}>Sí, enviar a {plural(data.personas, 'persona', 'personas')}</Text>
              )}
            </Pressable>
          ) : (
            <Pressable onPress={() => setConfirmar(true)} disabled={!!ocupado} accessibilityRole="button" style={[styles.boton, { backgroundColor: colors.accent }]}>
              <Text style={{ color: colors.surface, fontWeight: '700' }}>Enviar ya a {plural(data.personas, 'persona', 'personas')}…</Text>
            </Pressable>
          ))}
      </View>
      {confirmar && (
        <Text style={{ color: colors.muted, fontSize: 13, marginTop: 8 }}>
          Sale desde soporte@zarzabiblia.com, uno por persona, con su nombre y su último capítulo, sin esperar al envío de las 10. No se puede deshacer.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 18 },
  sombra: { shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  over: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  cifra: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  numero: { fontFamily: serif, fontSize: 40, fontWeight: '700' },
  asunto: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 12, marginTop: 14 },
  botones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  boton: { minHeight: 44, borderRadius: 22, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
});
