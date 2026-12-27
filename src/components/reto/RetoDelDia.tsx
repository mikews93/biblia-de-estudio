// Las preguntas del día de «La Biblia en un año, juntos» (src/lib/retoDelDia.ts): al terminar la lectura del día (al
// final del último capítulo) y en la tarjeta de cada día del plan. Abre el reto de siempre (/reto/CODIGO), con el mismo
// formato que el de la semana: opción múltiple, lo que eligieron los demás, completar un versículo y el muro.

import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Boton } from '@/components/ds';
import { CheckIcon, ScrollIcon } from '@/components/icons';
import { useAccount } from '@/lib/comunidad';
import { t } from '@/lib/i18n';
import { DIAS_RETO_DIA, NOMBRE_JUEGO, juegoDelDia } from '@/lib/retoDelDia';
import { asegurarRetoDelDia, verReto } from '@/lib/retoPreguntas';
import { lineaPresencia, type RetoVista } from '@/lib/retoTexto';
import { type Colors } from '@/lib/theme';
import { tocar } from '@/lib/toques';
import { navigate } from '@/lib/transition';

type Estado = ({ paso: 'buscando' } | { paso: 'preparando' } | { paso: 'listo'; reto: RetoVista } | { paso: 'nada' }) & { clave: string };

/**
 * El reto de un día (`dia` desde 0) de la edición `anio`. Con cuenta, si el día aún no tiene preguntas, se las pide a
 * la IA (una vez para todos) y, ya listo, prepara también las del día siguiente para quien lea después.
 * `compacta`: la versión de la tarjeta del día en el plan (sin título grande).
 */
export default function RetoDelDia({ anio, dia, colors, acento, compacta }: { anio: number; dia: number; colors: Colors; acento?: string; compacta?: boolean }) {
  const { usuario } = useAccount();
  const conCuenta = !!usuario;
  const clave = `${anio}-${dia}-${conCuenta}`;
  const [guardado, setEstado] = useState<Estado>({ paso: 'buscando', clave });
  // Al cambiar de día, lo de antes no vale: se vuelve a buscar.
  const estado: Estado = guardado.clave === clave ? guardado : { paso: 'buscando', clave };
  const color = acento ?? colors.warm;

  useEffect(() => {
    let vivo = true;
    // Si en un momento no aparece, es que la IA lo está preparando.
    const lento = setTimeout(() => vivo && setEstado((e) => (e.clave !== clave || e.paso === 'buscando' ? { paso: 'preparando', clave } : e)), 900);
    asegurarRetoDelDia(anio, dia, conCuenta)
      .then(async (codigo) => {
        if (!codigo) return vivo && setEstado({ paso: 'nada', clave });
        const reto = await verReto(codigo);
        if (vivo) setEstado({ paso: 'listo', reto, clave });
        // Las del día siguiente, para que quien lea mañana no espere.
        if (conCuenta && dia + 1 < DIAS_RETO_DIA) asegurarRetoDelDia(anio, dia + 1, true).catch(() => {});
      })
      .catch(() => vivo && setEstado({ paso: 'nada', clave }))
      .finally(() => clearTimeout(lento));
    return () => {
      vivo = false;
      clearTimeout(lento);
    };
  }, [anio, dia, conCuenta, clave]);

  if (estado.paso === 'nada') return null;
  const reto = estado.paso === 'listo' ? estado.reto : null;
  const hecho = !!reto?.yo.terminado;
  const empezado = !!reto && !hecho && reto.yo.resultados.some(Boolean);
  const presencia = reto ? lineaPresencia(reto.presencia) : null;
  const juego = NOMBRE_JUEGO[juegoDelDia(dia)];
  const abrir = () => {
    if (!reto) return;
    tocar('plan', hecho ? 'reto-dia-ver' : 'reto-dia');
    navigate(() => router.push(`/reto/${reto.codigo}` as never), 'forward');
  };
  const total = reto ? reto.preguntas.length + 1 : 0;

  return (
    <View
      style={[compacta ? styles.compacta : styles.caja, { backgroundColor: compacta ? 'transparent' : colors.warmSoft, borderColor: colors.border }]}
      testID="reto-dia"
    >
      <View style={styles.cabeza}>
        {hecho ? <CheckIcon color={color} size={16} /> : <ScrollIcon color={color} size={16} />}
        <Text style={[styles.kicker, { color }]}>{hecho ? t('Preguntas del día · hechas') : t('Preguntas del día {n}', { n: dia + 1 })}</Text>
      </View>
      {!compacta && (
        <Text style={[styles.titulo, { color: colors.text }]}>
          {hecho ? t('Mira lo que respondió la comunidad') : t('¿Qué te quedó de la lectura de hoy?')}
        </Text>
      )}
      {estado.paso !== 'listo' ? (
        <View style={styles.preparando} testID="reto-dia-preparando">
          <ActivityIndicator color={color} size="small" />
          <Text style={{ color: colors.muted, fontSize: 14, flex: 1 }}>
            {estado.paso === 'preparando' ? t('Zarza está preparando las preguntas de este día…') : t('Buscando las preguntas…')}
          </Text>
        </View>
      ) : (
        <>
          <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>
            {hecho
              ? reto!.yo.abierta
                ? t('Ya respondiste. Vuelve a ver las respuestas y el muro de los demás.')
                : t('Ya respondiste.')
              : t('{n} preguntas sobre {pasaje}, una de «{juego}» y una para ti. Al responder ves qué eligieron los demás.', {
                  n: total,
                  pasaje: reto!.pasaje ?? '',
                  juego: juego.kicker,
                })}
          </Text>
          {presencia && <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>{presencia}.</Text>}
          <Boton
            colors={colors}
            label={hecho ? t('Ver las respuestas') : empezado ? t('Seguir con las preguntas') : t('Responder las preguntas')}
            variante={hecho ? 'contorno' : 'primario'}
            tamano={compacta ? 'chico' : 'normal'}
            rol="link"
            onPress={abrir}
            style={{ alignSelf: compacta ? 'flex-start' : 'stretch', marginTop: 2 }}
            testID="reto-dia-abrir"
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  caja: { borderRadius: 18, padding: 16, gap: 8 },
  compacta: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14, marginTop: 14, gap: 8 },
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kicker: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  titulo: { fontSize: 18, fontWeight: '700', lineHeight: 24 },
  preparando: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
});
