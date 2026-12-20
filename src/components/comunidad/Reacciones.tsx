import { router } from 'expo-router';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { CheckIcon, FlameIcon, HeartIcon, PrayIcon } from '@/components/icons';
import { MAX_LINEA } from '@/lib/cercaTexto';
import { useAccount } from '@/lib/comunidad';
import { pasoEmbudo } from '@/lib/medirComunidad';
import { Publicacion, REACCIONES, Reaccion, like, resumenReacciones } from '@/lib/social';
import { useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t } from '@/lib/i18n';
const ICONO: Record<Reaccion, typeof HeartIcon> = { amen: FlameIcon, ore: PrayIcon, mehablo: HeartIcon };

/** Lo que se ofrece escribir según la reacción: «Oré por ti» lleva una línea, como un regalo. */
const INVITA: Record<Reaccion, string> = {
  ore: 'Dile por qué oraste',
  amen: 'Añade unas palabras',
  mehablo: 'Cuéntale qué te habló',
};

type Props = {
  post: Publicacion;
  /** «grande» en el deslizar (pantalla completa); normal en las tarjetas del muro. */
  grande?: boolean;
  /** El botón de comentar, al final de la fila. */
  extra?: ReactNode;
  /**
   * Barra pegada a una caja de respuesta (Hoy en la comunidad): tres partes iguales sin borde propio, separadas por
   * una línea fina, que forman un solo bloque con la caja. Sin la línea de «unas palabras», porque la caja ya la da.
   */
  barra?: boolean;
  /** Cambia con cada doble toque en Deslizar: pone «Amén» si aún no hay reacción (nunca la quita ni la cambia). */
  amen?: number;
};

/**
 * Amén / Oré / Me habló en vez de un «me gusta» con número. Nadie más que quien publicó ve cuántos hubo, y después de
 * reaccionar se puede dejar una línea que le llega como un regalo (doc «Comunidad sana en Zarza», ideas 4 y 6).
 */
export default function Reacciones({ post, grande, extra, barra, amen }: Props) {
  const colors = useColors();
  const { usuario } = useAccount();
  const [mia, setMia] = useState<Reaccion | null>(post.miReaccion && post.miReaccion !== 'megusta' ? post.miReaccion : null);
  const [abierta, setAbierta] = useState(false);
  const [linea, setLinea] = useState('');
  const [enviada, setEnviada] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const nombre = post.autor.split(' ')[0];
  // El doble toque de Deslizar: cada señal nueva pone «Amén» si todavía no hay reacción.
  const senalVista = useRef(amen ?? 0);
  useEffect(() => {
    if (!amen || amen === senalVista.current) return;
    senalVista.current = amen;
    if (!usuario || post.mia || mia) return;
    queueMicrotask(() => setMia('amen'));
    like(post.id, true, 'amen').catch(() => setMia(null));
  }, [amen, usuario, post.id, post.mia, mia]);

  if (post.mia) {
    // Lo mío: un resumen discreto que lleva a ver quién reaccionó y sus líneas.
    const resumen = resumenReacciones(post.reacciones);
    return (
      <View style={[styles.fila, { gap: 12 }]}>
        <Pressable
          onPress={() => navigate(() => router.push(`/comunidades/publicacion/${post.id}` as never), 'forward')}
          disabled={!resumen}
          style={{ flex: 1 }}
          accessibilityRole="link"
          testID="mis-reacciones"
        >
          <Text style={{ color: resumen ? colors.warm : colors.muted, fontWeight: '700', fontSize: 13 }} numberOfLines={1}>
            {resumen ? `${resumen} ›` : t('Solo tú ves las reacciones')}
          </Text>
        </Pressable>
        {extra}
      </View>
    );
  }

  const reaccionar = (r: Reaccion) => {
    // Sin cuenta se puede mirar (Deslizar sin cuenta, Mike 2026-12-19); reaccionar pide crearla.
    if (!usuario) {
      pasoEmbudo('pedir-cuenta');
      navigate(() => router.push('/registro' as never), 'forward');
      return;
    }
    const antes = mia;
    const nueva = mia === r ? null : r;
    setMia(nueva);
    setEnviada(false);
    setAbierta(false);
    like(post.id, nueva !== null, nueva ?? undefined).catch(() => setMia(antes));
  };

  const enviar = async () => {
    if (!mia || !linea.trim()) return;
    setEnviando(true);
    try {
      await like(post.id, true, mia, linea.trim());
      setEnviada(true);
      setAbierta(false);
      setLinea('');
    } catch {
      // Se queda abierta para reintentar.
    } finally {
      setEnviando(false);
    }
  };

  if (barra) {
    return (
      <View style={styles.barra} testID="reacciones-barra">
        {REACCIONES.map((r, i) => {
          const Icono = ICONO[r.valor];
          const on = mia === r.valor;
          return (
            <Pressable
              key={r.valor}
              onPress={() => reaccionar(r.valor)}
              accessibilityRole="button"
              aria-selected={on}
              accessibilityLabel={on ? t('{hecho}. Tocar para quitar', { hecho: r.hecho }) : r.nombre}
              testID={`reaccion-${r.valor}`}
              style={({ pressed }) => [
                styles.parte,
                i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
                on && { backgroundColor: colors.warmSoft },
                pressed && { opacity: 0.6 },
              ]}
            >
              <Icono color={on ? colors.warm : colors.muted} size={16} {...(r.valor !== 'ore' ? { filled: on } : {})} />
              <Text style={{ color: on ? colors.warm : colors.text, fontWeight: '600', fontSize: 13 }} numberOfLines={1}>
                {r.corto}
              </Text>
            </Pressable>
          );
        })}
      </View>
    );
  }

  return (
    <View style={{ gap: 10 }}>
      <View style={styles.fila}>
        {REACCIONES.map((r) => {
          const Icono = ICONO[r.valor];
          const on = mia === r.valor;
          return (
            <Pressable
              key={r.valor}
              onPress={() => reaccionar(r.valor)}
              accessibilityRole="button"
              aria-selected={on}
              accessibilityLabel={on ? t('{hecho}. Tocar para quitar', { hecho: r.hecho }) : r.nombre}
              testID={`reaccion-${r.valor}`}
              style={({ pressed }) => [
                grande ? styles.pildoraGrande : styles.pildora,
                { borderColor: on ? colors.warm : colors.border, backgroundColor: on ? colors.warmSoft : colors.surface },
                pressed && { transform: [{ scale: 0.96 }] },
              ]}
            >
              <Icono color={on ? colors.warm : colors.muted} size={grande ? 18 : 16} {...(r.valor !== 'ore' ? { filled: on } : {})} />
              <Text style={{ color: on ? colors.warm : colors.text, fontWeight: '700', fontSize: 13 }} numberOfLines={1}>
                {r.corto}
              </Text>
            </Pressable>
          );
        })}
        {extra}
      </View>

      {mia && !abierta && (
        <Pressable onPress={() => setAbierta(true)} hitSlop={6} accessibilityRole="button" testID="reaccion-linea-abrir">
          {enviada ? (
            <View style={styles.hecho}>
              <CheckIcon color={colors.warm} size={14} />
              <Text style={{ color: colors.warm, fontWeight: '700', fontSize: 13 }}>{nombre} recibió tus palabras</Text>
            </View>
          ) : (
            <Text style={{ color: colors.warm, fontWeight: '700', fontSize: 13, textAlign: grande ? 'center' : 'left' }}>
              {INVITA[mia]} a {nombre} ›
            </Text>
          )}
        </Pressable>
      )}

      {mia && abierta && (
        <View style={[styles.caja, { backgroundColor: colors.surface, borderColor: colors.warm }]} testID="reaccion-linea">
          <TextInput
            value={linea}
            onChangeText={setLinea}
            placeholder={mia === 'ore' ? `Oré para que…` : `Unas palabras para ${nombre}…`}
            placeholderTextColor={colors.muted}
            maxLength={MAX_LINEA}
            autoFocus
            onSubmitEditing={enviar}
            returnKeyType="send"
            accessibilityLabel={t('Unas palabras para {nombre}', { nombre })}
            style={[styles.input, { color: colors.text }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
          />
          <Pressable
            onPress={enviar}
            disabled={!linea.trim() || enviando}
            accessibilityRole="button"
            accessibilityLabel={t('Enviar')}
            style={[styles.enviar, { backgroundColor: linea.trim() ? colors.warm : colors.border }]}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>{enviando ? '…' : 'Enviar'}</Text>
          </Pressable>
        </View>
      )}
      {mia && abierta && (
        <Text style={{ color: colors.muted, fontSize: 12, textAlign: grande ? 'center' : 'left' }}>Solo {nombre} lo lee.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fila: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  pildora: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 7,
    paddingHorizontal: 11,
  },
  pildoraGrande: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  hecho: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  barra: { flexDirection: 'row', alignItems: 'stretch' },
  parte: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, paddingHorizontal: 4 },
  caja: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 999, borderWidth: 1, paddingLeft: 14, paddingRight: 5, paddingVertical: 5 },
  input: { flex: 1, fontSize: 15, paddingVertical: 6 },
  enviar: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
});
