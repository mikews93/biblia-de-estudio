import { tocar } from '@/lib/toques';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import Appear from '@/components/Appear';
import { Button } from '@/components/comunidad/ui';
import ElegirTipo, { ICONO_TIPO } from '@/components/ElegirTipo';
import { Aparecer, Eleccion, espacio, radio, tipo as tipo_ } from '@/components/ds';
import { BooksIcon, ContrastIcon, FlameIcon, type IconProps, MoonIcon, SunIcon } from '@/components/icons';
import { SOBRE_VERSION, bienvenidaVista, guiaPersonaVista, ordenBienvenida } from '@/lib/bienvenida';
import { infoTipo, type TipoPersona } from '@/lib/tipoPersona';
import { type Version, getVersions } from '@/lib/data';
import { type ThemeName, isDark, serif, useColors, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t as tr } from '@/lib/i18n';
const TEMAS: { value: ThemeName; label: string; icon: (p: IconProps) => React.ReactNode }[] = [
  { value: 'auto', label: 'Como el teléfono', icon: ContrastIcon },
  { value: 'claro', label: 'Claro', icon: SunIcon },
  { value: 'sepia', label: 'Sepia', icon: BooksIcon },
  { value: 'oscuro', label: 'Oscuro', icon: MoonIcon },
];

const PASOS = 3;

/**
 * La bienvenida de la primera vez (src/lib/bienvenida.ts): 1) la versión, 2) cómo vas a usar Zarza (acomoda la app,
 * src/lib/tipoPersona.ts), 3) la letra y el tema,
 * con una vista previa. Todo se puede cambiar después y cada paso se puede saltar.
 */
export default function Bienvenida({ onDone }: { onDone: () => void }) {
  const colors = useColors();
  const { settings, update } = useSettings();
  const [paso, setPaso] = useState(0);
  const [versiones, setVersiones] = useState<Version[]>([]);
  const [tipo, setTipo] = useState<TipoPersona | null>(null);
  const elegirTipo = (p: TipoPersona) => {
    setTipo(p);
    update({ persona: p });
    tocar('persona', p);
  };

  useEffect(() => {
    getVersions()
      .then((v) => setVersiones(v))
      .catch(() => {});
  }, []);

  // Hasta qué paso llega la gente (src/lib/toques.ts): ver = la abrió (paso de la versión); meta y letra = llegó ahí.
  useEffect(() => {
    tocar('bienvenida', paso === 0 ? 'ver' : paso === 1 ? 'meta' : 'letra');
  }, [paso]);

  const terminar = (ir: boolean) => {
    tocar('bienvenida', ir ? 'terminar' : 'saltar');
    bienvenidaVista();
    guiaPersonaVista();
    onDone();
    const destino = ir && tipo && tipo !== 'todo' ? infoTipo(tipo).href : null;
    if (destino) navigate(() => router.push(destino as never), 'forward');
  };
  const siguiente = () => (paso < PASOS - 1 ? setPaso(paso + 1) : terminar(true));

  const lista = ordenBienvenida(versiones);

  return (
    <Modal visible animationType="fade" onRequestClose={() => terminar(false)}>
      <View style={[styles.fondo, { backgroundColor: colors.background }]}>
        <View style={styles.barra}>
          <View style={styles.puntos} accessibilityLabel={tr('Paso {paso} de {PASOS}', { paso: paso + 1, PASOS })}>
            {Array.from({ length: PASOS }, (_, i) => (
              <View key={i} style={[styles.punto, { backgroundColor: i <= paso ? colors.accent : colors.border }, i === paso && styles.puntoActivo]} />
            ))}
          </View>
          <Pressable onPress={() => terminar(false)} hitSlop={12} accessibilityRole="button" accessibilityLabel={tr('Saltar la bienvenida')}>
            <Text style={[styles.saltar, { color: colors.muted }]}>{tr('Saltar')}</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.page} key={paso}>
          {paso === 0 && (
            <>
              <Appear style={{ alignItems: 'center', gap: 10 }}>
                <View style={[styles.halo, { backgroundColor: colors.warmSoft }]}>
                  <FlameIcon color={colors.warm} size={38} />
                </View>
                <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
                  {tr('Te damos la bienvenida a Zarza')}
                </Text>
                <Text style={[styles.tagline, { color: colors.warm }]}>{tr('Arde y no se consume')}</Text>
                <Text style={[styles.lead, { color: colors.muted }]}>{tr('Una Biblia para leer cada día y estudiar a fondo, gratis. Primero, ¿en qué versión quieres leer?')}</Text>
              </Appear>
              <Appear delay={60} style={styles.opciones}>
                {lista.map((v) => (
                  <Eleccion
                    key={v.id}
                    elegido={settings.version === v.id}
                    onPress={() => update({ version: v.id })}
                    titulo={v.name}
                    sigla={v.abbr}
                    detalle={SOBRE_VERSION[v.id] ?? v.credit}
                  />
                ))}
              </Appear>
            </>
          )}

          {paso === 1 && (
            <>
              <Appear style={{ gap: 8, alignItems: 'center' }}>
                <Text style={[tipo_.sobretitulo, { color: colors.warm }]}>{tr('Zarza para ti')}</Text>
                <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
                  {tr('¿Cómo vas a usar Zarza?')}
                </Text>
                <Text style={[styles.lead, { color: colors.muted }]}>
                  {tr('Elige una y acomodamos Hoy, la barra de abajo y los avisos para ti. Nada se pierde: lo cambias cuando quieras tocando tu foto.')}
                </Text>
              </Appear>
              <ElegirTipo valor={tipo} onChange={elegirTipo} forma="portadas" />
              {tipo && (
                <Aparecer key={tipo} style={[styles.asi, { backgroundColor: colors.warmSoft }]} >
                  <View style={[styles.asiIcono, { backgroundColor: colors.surface }]}>
                    {(() => {
                      const Icono = ICONO_TIPO[tipo];
                      return <Icono color={colors.warm} size={20} />;
                    })()}
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[tipo_.sobretitulo, { color: colors.text }]}>{tr('Así será tu Zarza')}</Text>
                    <Text style={[tipo_.nota, { color: colors.text, fontSize: 14, lineHeight: 20 }]} testID="bienvenida-cambia">
                      {tr(infoTipo(tipo).cambia)}
                    </Text>
                  </View>
                </Aparecer>
              )}
            </>
          )}

          {paso === 2 && (
            <>
              <Appear style={{ gap: 8 }}>
                <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
                  {tr('Que se lea bien')}
                </Text>
                <Text style={[styles.lead, { color: colors.muted }]}>{tr('Elige el tamaño de la letra y los colores. Lo cambias cuando quieras con «Aa» en el lector.')}</Text>
              </Appear>
              <Appear delay={40} style={[styles.preview, { backgroundColor: colors.surface, borderColor: colors.border }, !isDark(colors) && styles.sombra]}>
                <Text style={[styles.previewRef, { color: colors.accent }]}>{tr('SALMO 119:105')}</Text>
                <Text style={{ fontFamily: settings.font === 'serif' ? serif : undefined, fontSize: settings.fontSize, lineHeight: settings.fontSize * 1.6, color: colors.text }}>
                  {tr('Lámpara es a mis pies tu palabra, y lumbrera a mi camino.')}
                </Text>
              </Appear>
              <Appear delay={80} style={[styles.tamano, { borderColor: colors.border }]}>
                <Pressable
                  onPress={() => update({ fontSize: Math.max(14, settings.fontSize - 1) })}
                  style={({ pressed }) => [styles.aa, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && { opacity: 0.6 }]}
                  accessibilityRole="button"
                  accessibilityLabel={tr('Letra más pequeña')}
                >
                  <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>A</Text>
                </Pressable>
                <View style={styles.regla} accessibilityLabel={tr('Tamaño de letra {fontSize}', { fontSize: settings.fontSize })}>
                  {Array.from({ length: 9 }, (_, i) => 14 + i * 2).map((n) => (
                    <View key={n} style={[styles.marca, { backgroundColor: settings.fontSize >= n ? colors.accent : colors.border, height: 6 + (n - 14) * 0.8 }]} />
                  ))}
                </View>
                <Pressable
                  onPress={() => update({ fontSize: Math.min(30, settings.fontSize + 1) })}
                  style={({ pressed }) => [styles.aa, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && { opacity: 0.6 }]}
                  accessibilityRole="button"
                  accessibilityLabel={tr('Letra más grande')}
                >
                  <Text style={{ color: colors.text, fontSize: 24, fontWeight: '700' }}>A</Text>
                </Pressable>
              </Appear>
              <Appear delay={110} style={styles.temas}>
                {TEMAS.map((t) => {
                  const on = settings.theme === t.value;
                  return (
                    <Pressable
                      key={t.value}
                      onPress={() => update({ theme: t.value })}
                      accessibilityRole="radio"
                      aria-selected={on}
                      style={({ pressed }) => [
                        styles.tema,
                        { backgroundColor: on ? colors.accent : colors.surface, borderColor: on ? colors.accent : colors.border },
                        pressed && { opacity: 0.7 },
                      ]}
                    >
                      <t.icon color={on ? colors.background : colors.text} size={18} />
                      <Text style={{ color: on ? colors.background : colors.text, fontSize: 13.5, fontWeight: '700' }}>{t.label}</Text>
                    </Pressable>
                  );
                })}
              </Appear>
            </>
          )}
        </ScrollView>

        <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>
          <View style={styles.pie}>
            {paso > 0 ? <Button label={tr('Atrás')} kind="quiet" onPress={() => setPaso(paso - 1)} /> : <View />}
            <Button label={paso < PASOS - 1 ? tr('Seguir') : tipo && tipo !== 'todo' ? tr('Empezar') : tr('Ir a Hoy')} onPress={siguiente} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fondo: { flex: 1 },
  barra: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 6, maxWidth: 560, width: '100%', alignSelf: 'center' },
  puntos: { flexDirection: 'row', gap: 6 },
  punto: { width: 8, height: 8, borderRadius: 4 },
  puntoActivo: { width: 24 },
  saltar: { fontSize: 15, fontWeight: '600' },
  page: { padding: 20, paddingTop: 16, gap: 18, maxWidth: 640, width: '100%', alignSelf: 'center' },
  asi: { flexDirection: 'row', gap: espacio.s, alignItems: 'center', borderRadius: radio.campo, padding: espacio.m },
  asiIcono: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  halo: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  title: { fontFamily: serif, fontSize: 30, lineHeight: 38, fontWeight: '700', textAlign: 'center' },
  tagline: { fontFamily: serif, fontStyle: 'italic', fontSize: 17 },
  lead: { fontSize: 16, lineHeight: 23, textAlign: 'center' },
  opciones: { gap: 10 },
  nota: { fontSize: 13.5, lineHeight: 19, textAlign: 'center' },
  preview: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 20, gap: 8 },
  sombra: { boxShadow: '0 1px 2px rgba(60, 40, 20, 0.05), 0 6px 20px rgba(60, 40, 20, 0.05)' } as never,
  previewRef: { fontSize: 11.5, fontWeight: '800', letterSpacing: 1.2 },
  tamano: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  aa: { width: 52, height: 52, borderRadius: 26, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  regla: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 24 },
  marca: { width: 4, borderRadius: 2 },
  temas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tema: { flexGrow: 1, flexBasis: '45%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderRadius: 16, paddingVertical: 13 },
  pie: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, maxWidth: 560, width: '100%', alignSelf: 'center' },
});
