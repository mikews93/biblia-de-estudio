import { router } from 'expo-router';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ChevronRightIcon, ContrastIcon, DevicesIcon, DownloadIcon } from '@/components/icons';
import { IDIOMAS_APP, idiomaDelDispositivo, resolverIdioma, t, type AjusteIdioma } from '@/lib/i18n';
import { BIBLIA_POR_IDIOMA } from '@/lib/idiomaDispositivo';
import { reiniciarApp } from '@/lib/reiniciar';
import { navigate } from '@/lib/transition';

import { Settings, guardarAjustesYa, sans, serif, themeSwatches, useColors, useSettings } from '@/lib/theme';

/** Título de un ajuste que se guarda solo en este dispositivo (SOLO_DISPOSITIVO en src/lib/theme.ts). */
function SoloAqui({ label }: { label: string }) {
  const colors = useColors();
  return (
    <View style={styles.labelRow}>
      <Text style={[styles.label, { color: colors.muted }]}>{label}</Text>
      <View
        style={[styles.chip, { backgroundColor: colors.accentSoft }]}
        accessibilityLabel={t('Se guarda solo en este dispositivo')}
      >
        <DevicesIcon color={colors.muted} size={13} />
        <Text style={[styles.chipText, { color: colors.muted }]}>{t('Solo este dispositivo')}</Text>
      </View>
    </View>
  );
}

export default function ReaderSettings({ onClose }: { onClose: () => void }) {
  const colors = useColors();
  const { settings, update } = useSettings();

  const segment = <K extends keyof Settings>(key: K, options: [Settings[K], string][]) => (
    <View style={[styles.segment, { backgroundColor: colors.accentSoft }]}>
      {options.map(([value, label]) => {
        const on = settings[key] === value;
        return (
          <Pressable
            key={String(value)}
            onPress={() => update({ [key]: value } as Partial<Settings>)}
            style={[styles.segmentItem, on && { backgroundColor: colors.surface }]}
            accessibilityRole="button"
            aria-selected={on}
          >
            <Text style={{ color: on ? colors.text : colors.muted, fontWeight: '600' }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('Cerrar ajustes')} />
      <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ padding: 16 }} showsVerticalScrollIndicator={false}>
        <Text style={[styles.label, { color: colors.muted }]}>{t('Tema')}</Text>
        <View style={styles.swatches}>
          {themeSwatches.map((sw) => {
            const on = settings.theme === sw.name;
            const c = sw.colors;
            return (
              <Pressable key={sw.name} onPress={() => update({ theme: sw.name })} style={styles.swatchWrap}>
                <View
                  style={[
                    styles.swatch,
                    { borderColor: on ? colors.accent : colors.border, borderWidth: on ? 2 : 1 },
                    c ? { backgroundColor: c.background } : { backgroundColor: colors.background },
                  ]}
                >
                  {c ? (
                    <Text style={{ fontFamily: serif, fontSize: 18, color: c.text }}>Aa</Text>
                  ) : (
                    <ContrastIcon color={colors.text} size={20} />
                  )}
                </View>
                <Text style={{ color: on ? colors.text : colors.muted, fontSize: 12, marginTop: 4 }}>{t(sw.label)}</Text>
              </Pressable>
            );
          })}
        </View>

        <SoloAqui label={t('Tamaño')} />
        <View style={styles.sizeRow}>
          <Pressable
            onPress={() => update({ fontSize: Math.max(14, settings.fontSize - 1) })}
            style={[styles.sizeButton, { borderColor: colors.border }]}
            accessibilityLabel={t('Letra más pequeña')}
          >
            <Text style={{ color: colors.text, fontSize: 14 }}>A</Text>
          </Pressable>
          <Text
            style={{
              flex: 1,
              textAlign: 'center',
              color: colors.text,
              fontFamily: settings.font === 'serif' ? serif : sans,
              fontSize: settings.fontSize,
            }}
          >
            {t('En el principio era el Verbo')}
          </Text>
          <Pressable
            onPress={() => update({ fontSize: Math.min(30, settings.fontSize + 1) })}
            style={[styles.sizeButton, { borderColor: colors.border }]}
            accessibilityLabel={t('Letra más grande')}
          >
            <Text style={{ color: colors.text, fontSize: 22 }}>A</Text>
          </Pressable>
        </View>
        <Text style={[styles.nota, { color: colors.muted }]}>
          {t('Cada pantalla guarda su tamaño: el de la tablet no cambia el del teléfono.')}
        </Text>

        <Text style={[styles.label, { color: colors.muted }]}>{t('Letra')}</Text>
        {segment('font', [
          ['serif', t('Clásica')],
          ['sans', t('Moderna')],
        ])}

        <Text style={[styles.label, { color: colors.muted }]}>{t('Texto')}</Text>
        {segment('layout', [
          ['parrafo', t('Párrafo')],
          ['versiculo', t('Un versículo por línea')],
        ])}

        <SoloAqui label={t('Idioma')} />
        <View style={styles.idiomas}>
          {([['auto', t('Automático')], ...IDIOMAS_APP] as [AjusteIdioma, string][]).map(([valor, nombre]) => {
            const on = (settings.idioma ?? 'auto') === valor;
            return (
              <Pressable
                key={valor}
                onPress={async () => {
                  if (on) return;
                  // Quien leía la Biblia de su idioma pasa a la del idioma nuevo; una elegida a mano se queda.
                  const antes = BIBLIA_POR_IDIOMA[resolverIdioma(settings.idioma)];
                  const version = settings.version === antes ? BIBLIA_POR_IDIOMA[resolverIdioma(valor)] : settings.version;
                  await guardarAjustesYa({ idioma: valor, version });
                  await reiniciarApp();
                }}
                style={[styles.idioma, { borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accentSoft : 'transparent' }]}
                accessibilityRole="button"
                aria-selected={on}
                testID={`idioma-${valor}`}
              >
                <Text style={{ color: on ? colors.text : colors.muted, fontWeight: '600', fontSize: 13 }}>{nombre}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={[styles.nota, { color: colors.muted }]}>
          {settings.idioma === 'auto' || !settings.idioma
            ? t('Ahora en {idioma}, el idioma de tu teléfono. La IA responde en este idioma.', { idioma: IDIOMAS_APP.find(([c]) => c === idiomaDelDispositivo())![1] })
            : t('La app y la IA usan este idioma. Al cambiarlo, la app se vuelve a abrir.')}
        </Text>

        <SoloAqui label={t('Pantalla al leer')} />
        {segment('pantallaEncendida', [
          [true, t('Siempre encendida')],
          [false, t('Se apaga sola')],
        ])}

        {Platform.OS !== 'web' && (
          <>
            <Text style={[styles.label, { color: colors.muted }]}>{t('Sonido al abrir')}</Text>
            {segment('sonidoAlAbrir', [
              [true, t('Espada')],
              [false, t('Silencio')],
            ])}
            <Text style={[styles.nota, { color: colors.muted }]}>
              {t('Al abrir la app, una espada sale de la vaina (Hebreos 4:12). No suena con el teléfono en silencio.')}
            </Text>
          </>
        )}

        <Pressable
          onPress={() => {
            onClose();
            navigate(() => router.push('/descargas' as never), 'forward');
          }}
          style={({ pressed }) => [styles.link, { borderColor: colors.border }, pressed && { opacity: 0.7 }]}
          accessibilityRole="link"
        >
          <DownloadIcon color={colors.accent} size={20} />
          <Text style={{ color: colors.text, fontWeight: '600', flex: 1 }}>{t('Leer sin conexión')}</Text>
          <ChevronRightIcon color={colors.accent} size={18} />
        </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.25)' },
  sheet: {
    position: 'absolute',
    top: 64,
    right: 12,
    width: 340,
    maxWidth: '94%',
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    maxHeight: '86%',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  label: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 14, marginBottom: 8 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, marginTop: 6 },
  chipText: { fontSize: 11, fontWeight: '600' },
  nota: { fontSize: 12, lineHeight: 17, marginTop: 8 },
  swatches: { flexDirection: 'row', justifyContent: 'space-between' },
  swatchWrap: { alignItems: 'center' },
  swatch: { width: 64, height: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  sizeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sizeButton: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  segment: { flexDirection: 'row', borderRadius: 10, padding: 3 },
  idiomas: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  idioma: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 8 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, marginTop: 16, paddingTop: 14 },
});
