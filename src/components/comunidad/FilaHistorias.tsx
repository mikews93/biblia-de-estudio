// La fila de historias arriba de Comunidad (Mike, 2026-12-18): «Tu historia» con un + para compartir una foto o un
// video de 24 horas, y la cara de cada amigo que tiene una historia viva, con un aro de color si aún no la viste.
// Tocar a un amigo abre Deslizar, donde sus historias van primero.

import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PlusIcon } from '@/components/icons';
import { claveVista } from '@/lib/deslizar';
import type { Publicacion } from '@/lib/social';
import { useColors } from '@/lib/theme';

import { Avatar } from './ui';

import { t } from '@/lib/i18n';

type Props = {
  historias: Publicacion[];
  vistas: ReadonlySet<string> | null;
  miNombre: string;
  miFoto: string | null;
  onNueva: () => void;
  onVer: () => void;
};

export default function FilaHistorias({ historias, vistas, miNombre, miFoto, onNueva, onVer }: Props) {
  const colors = useColors();
  const mias = historias.filter((h) => h.mia);
  // Una cara por amigo, primero quien tiene algo sin ver.
  const porAmigo = new Map<string, { autor: string; foto: string | null; nueva: boolean }>();
  for (const h of historias) {
    if (h.mia) continue;
    const nueva = !vistas?.has(claveVista(h));
    const ya = porAmigo.get(h.autorId);
    porAmigo.set(h.autorId, { autor: h.autor, foto: h.autorFoto, nueva: nueva || Boolean(ya?.nueva) });
  }
  const amigos = [...porAmigo.entries()].sort((a, b) => Number(b[1].nueva) - Number(a[1].nueva));

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fila} testID="fila-historias">
      <Pressable
        onPress={mias.length ? onVer : onNueva}
        onLongPress={onNueva}
        accessibilityRole="button"
        accessibilityLabel={mias.length ? t('Ver tu historia') : t('Compartir una historia')}
        testID="historia-nueva"
        style={({ pressed }) => [styles.item, pressed && { opacity: 0.75 }]}
      >
        <View style={[styles.aro, { borderColor: mias.length ? colors.warm : 'transparent' }]}>
          <Avatar name={miNombre} foto={miFoto} size={56} />
          <Pressable
            onPress={onNueva}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('Compartir una historia')}
            style={[styles.mas, { backgroundColor: colors.warm, borderColor: colors.background }]}
          >
            <PlusIcon color="#FFFFFF" size={14} />
          </Pressable>
        </View>
        <Text style={[styles.nombre, { color: colors.text }]} numberOfLines={1}>
          {t('Tu historia')}
        </Text>
      </Pressable>
      {amigos.map(([id, a]) => (
        <Pressable
          key={id}
          onPress={onVer}
          accessibilityRole="button"
          accessibilityLabel={t('Historia de {autor}', { autor: a.autor })}
          style={({ pressed }) => [styles.item, pressed && { opacity: 0.75 }]}
        >
          <View style={[styles.aro, { borderColor: a.nueva ? colors.warm : colors.border }]}>
            <Avatar name={a.autor} foto={a.foto} size={56} />
          </View>
          <Text style={[styles.nombre, { color: a.nueva ? colors.text : colors.muted }]} numberOfLines={1}>
            {a.autor.split(' ')[0]}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fila: { gap: 14, paddingVertical: 4, paddingRight: 8 },
  item: { width: 70, alignItems: 'center', gap: 6 },
  aro: { width: 66, height: 66, borderRadius: 33, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  mas: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nombre: { fontSize: 12.5, fontWeight: '600', maxWidth: 70 },
});
