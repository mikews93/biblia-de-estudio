// Una acuarela citada en un estudio (⦅imagen:<id>⦆ en su propia línea, src/lib/patrones.ts): como el versículo citado,
// una tarjeta dentro del texto, con la imagen, su nombre, lo que muestra y de dónde sale. Al tocarla abre su página
// (/objeto/<id>) o la ficha del personaje. Mientras carga se ve un esqueleto; si no existe, no se enseña nada.
import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { Esqueleto, Tarjeta } from '@/components/ds';
import { ChevronRightIcon } from '@/components/icons';
import { type Acuarela, creditoAcuarela, getAcuarela } from '@/lib/acuarelas';
import { espacio, radio, tipo } from '@/lib/diseno';
import { type Colors, isDark } from '@/lib/theme';
import { t } from '@/lib/i18n';

export default function ImagenCita({
  id,
  colors,
  onOpen,
  soloCredito,
}: {
  id: string;
  colors: Colors;
  onOpen?: (href: string) => void;
  /** En su propia página (/objeto/<id>) el nombre ya está arriba: solo la imagen y su crédito. */
  soloCredito?: boolean;
}) {
  const [a, setA] = useState<Acuarela | null | 'no'>(null);
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    let vivo = true;
    getAcuarela(id)
      .then((x) => vivo && setA(x ?? 'no'))
      .catch(() => vivo && setA('no'));
    return () => {
      vivo = false;
    };
  }, [id]);
  if (a === 'no' || fallo) return null;
  if (!a) return <Esqueleto alto={180} style={styles.marco} />;
  const href = a.href;
  return (
    <Tarjeta
      onPress={href && onOpen ? () => onOpen(href) : undefined}
      accessibilityLabel={href ? t('{nombre}: ver más', { nombre: a.nombre }) : undefined}
      style={[styles.marco, { padding: 0, overflow: 'hidden' }]}
      testID={`imagen-cita-${id}`}
    >
      <View style={{ aspectRatio: a.proporcion, maxHeight: a.retrato ? 260 : undefined, backgroundColor: colors.accentSoft }}>
        <Image
          source={{ uri: a.url }}
          style={StyleSheet.absoluteFill}
          resizeMode={a.retrato ? 'contain' : 'cover'}
          resizeMethod="resize"
          onError={() => setFallo(true)}
          accessibilityRole="image"
          accessibilityLabel={t('Acuarela: {nombre}', { nombre: a.nombre })}
          accessibilityIgnoresInvertColors
        />
        {/* En el tema oscuro, un velo suave para que el papel claro no encandile (como los retratos). */}
        {isDark(colors) && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#0b0d14', opacity: 0.14 }]} />}
      </View>
      <View style={styles.pie}>
        {!soloCredito && (
          <View style={styles.fila}>
            <Text style={[tipo.sobretitulo, { color: colors.accent, flex: 1 }]} numberOfLines={1}>
              {a.nombre}
            </Text>
            {href && onOpen && <ChevronRightIcon color={colors.muted} size={15} />}
          </View>
        )}
        {!!a.descripcion && <Text style={[tipo.nota, { color: colors.text, marginTop: soloCredito ? 0 : espacio.xxs }]}>{a.descripcion}</Text>}
        {!!a.nota && (
          <Text style={[styles.nota, { color: colors.muted, borderLeftColor: colors.border }]} testID={`imagen-cita-nota-${id}`}>
            {t('Nota: {nota}', { nota: a.nota })}
          </Text>
        )}
        <Text style={[styles.credito, { color: colors.muted }]}>{creditoAcuarela(a)}</Text>
      </View>
    </Tarjeta>
  );
}

const styles = StyleSheet.create({
  marco: { marginTop: espacio.xxs, marginBottom: espacio.s, borderRadius: radio.campo, maxWidth: 560, width: '100%', alignSelf: 'center' },
  pie: { paddingHorizontal: espacio.m, paddingTop: espacio.s, paddingBottom: espacio.s },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espacio.xs },
  nota: { fontSize: 12, lineHeight: 17, fontStyle: 'italic', marginTop: espacio.xs, paddingLeft: espacio.xs, borderLeftWidth: 2 },
  credito: { fontSize: 11, lineHeight: 15, marginTop: espacio.xs },
});
