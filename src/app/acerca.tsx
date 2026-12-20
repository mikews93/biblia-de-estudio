import * as Clipboard from 'expo-clipboard';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import Appear from '@/components/Appear';
import { Button, ErrorText, Field, text, useAction } from '@/components/comunidad/ui';
import { ArrowUpIcon, CheckIcon, CloudCheckIcon, CommentIcon, CopyIcon, DevicesIcon, FlagIcon, type IconProps, PhoneDownloadIcon, RefreshIcon, TiendaIcon } from '@/components/icons';
import { dispositivo, OFRECER_APK } from '@/lib/apk';
import { reportarProblema } from '@/lib/errores';
import { abrirFichaPlay } from '@/lib/resena';
import { Colors, isDark, serif, useColors } from '@/lib/theme';
import {
  commitCorto,
  compilacion,
  estado as estadoDe,
  type Estado,
  etiqueta,
  fechaLegible,
  nombrePlataforma,
  numeroVersion,
  type Publicada,
  textoParaReportar,
  ultimaPublicada,
} from '@/lib/version';

import { t } from '@/lib/i18n';
const CORREO = 'soporte@zarzabiblia.com';
const mono = Platform.select({ web: 'ui-monospace, SFMono-Regular, Menlo, monospace', ios: 'Menlo', default: 'monospace' });

/**
 * Acerca de Zarza: qué versión corre en este teléfono, si hay una más nueva, y los datos para copiar al reportar un fallo.
 * Se llega desde el pie de Hoy y desde Tu perfil (src/lib/version.ts).
 */
export default function AcercaScreen() {
  const colors = useColors();
  const c = useMemo(() => compilacion(), []);
  const [publicada, setPublicada] = useState<Publicada | null | undefined>(undefined);
  const [copiado, setCopiado] = useState(false);
  const { desde } = useLocalSearchParams<{ desde?: string }>();
  const [problema, setProblema] = useState('');
  const [contacto, setContacto] = useState('');
  const envio = useAction();
  const [enviado, setEnviado] = useState(false);
  const enviar = () =>
    envio.run(() => reportarProblema(problema.trim(), contacto.trim(), desde)).then((ok) => {
      if (!ok) return;
      setEnviado(true);
      setProblema('');
    });

  useEffect(() => {
    ultimaPublicada().then(setPublicada);
  }, []);
  const comprobar = () => {
    setPublicada(undefined);
    ultimaPublicada().then(setPublicada);
  };

  const copiar = async () => {
    await Clipboard.setStringAsync(textoParaReportar(c));
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2200);
  };

  const reportar = () => {
    const cuerpo = `Cuéntanos qué pasó y dónde:\n\n\n—\n${textoParaReportar(c)}`;
    Linking.openURL(`mailto:${CORREO}?subject=${encodeURIComponent(`Fallo en Zarza ${etiqueta(c)}`)}&body=${encodeURIComponent(cuerpo)}`);
  };

  const filas: [string, string, boolean?][] = [
    [t('Versión'), numeroVersion(c)],
    ...(c.build ? [[t('Compilación'), c.build] as [string, string]] : []),
    [t('Commit'), c.commit ? commitCorto(c.commit) : 'sin dato', true],
    [t('Compilada'), fechaLegible(c.fecha) || 'sin dato'],
    [t('Dónde corre'), nombrePlataforma(c)],
    ...(c.rama && c.rama !== 'main' ? [['Rama', c.rama, true] as [string, string, boolean]] : []),
  ];

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: t('Acerca de Zarza') }} />

      <Appear>
        <View style={[styles.hero, { backgroundColor: colors.surface, borderColor: colors.border }, shadow(colors)]}>
          <Image source={require('../../assets/icon.png')} style={styles.logo} accessibilityIgnoresInvertColors />
          <Text style={[styles.nombre, { color: colors.text }]}>{t('Zarza')}</Text>
          <Text style={[text.body, { color: colors.muted, textAlign: 'center' }]}>{t('Biblia de estudio')}</Text>
          <View style={[styles.chip, { backgroundColor: colors.accentSoft }]}>
            <Text style={[styles.chipText, { color: colors.accent }]} selectable>
              Versión {etiqueta(c)}
            </Text>
          </View>
        </View>
      </Appear>

      <Appear delay={40}>
        <EstadoCard colors={colors} estado={publicada === undefined ? undefined : estadoDe(c, publicada)} publicada={publicada} nativa={c.plataforma !== 'web'} onComprobar={comprobar} />
      </Appear>

      {(c.plataforma === 'android' || (OFRECER_APK && dispositivo() !== 'iphone')) && (
        <Appear delay={50}>
          <TarjetaPlay colors={colors} nativa={c.plataforma === 'android'} />
        </Appear>
      )}

      {OFRECER_APK && dispositivo() !== 'iphone' && (
        <Appear delay={55}>
          <Pressable
            onPress={() => router.push('/instalar' as never)}
            accessibilityRole="link"
            testID="acerca-instalar"
            style={({ pressed }) => [styles.card, styles.android, { backgroundColor: colors.surface, borderColor: colors.border }, shadow(colors), pressed && { opacity: 0.8 }]}
          >
            <View style={[styles.estadoIcon, { backgroundColor: colors.accentSoft }]}>
              <PhoneDownloadIcon color={colors.accent} size={22} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={[styles.estadoTitulo, { color: colors.text }]}>{t('Zarza en tu Android')}</Text>
              <Text style={[text.small, { color: colors.muted, lineHeight: 19 }]}>{t('El APK directo, para quien prefiere instalarla sin la tienda.')}</Text>
            </View>
            <Text style={{ color: colors.accent, fontSize: 22 }}>›</Text>
          </Pressable>
        </Appear>
      )}

      <Appear delay={70}>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, shadow(colors)]}>
          <CardHead colors={colors} Icon={DevicesIcon} titulo={t('Esta copia de la app')} />
          <View style={{ marginTop: 6 }}>
            {filas.map(([k, v, code], i) => (
              <View key={k} style={[styles.fila, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
                <Text style={[styles.clave, { color: colors.muted }]}>{k}</Text>
                <Text style={[styles.valor, { color: colors.text }, code && { fontFamily: mono, fontSize: 14 }]} selectable numberOfLines={2}>
                  {v}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </Appear>

      <Appear delay={100}>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, shadow(colors)]}>
          <CardHead colors={colors} Icon={FlagIcon} titulo={t('Reportar un problema')} />
          {enviado ? (
            <View style={styles.gracias} role="status">
              <View style={[styles.graciasIcon, { backgroundColor: colors.accentSoft }]}>
                <CheckIcon color={colors.accent} size={18} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.graciasTitulo, { color: colors.text }]}>{t('Gracias, ya nos llegó')}</Text>
                <Text style={[text.small, { color: colors.muted, lineHeight: 18 }]}>
                  {contacto.trim() ? t('Si hace falta, te escribimos a {contacto}.', { contacto: contacto.trim() }) : t('Lo revisamos con la versión y la pantalla donde estabas.')}
                </Text>
              </View>
              <Button label={t('Contar otro')} kind="quiet" onPress={() => setEnviado(false)} />
            </View>
          ) : (
            <View style={{ gap: 12, marginTop: 10 }}>
              <Text style={[text.body, { color: colors.muted }]}>
                {t('¿Algo no funciona, se ve raro o te gustaría que fuera distinto? Cuéntanos con tus palabras. Mandamos también la versión y la pantalla, nada más.')}
              </Text>
              <Field
                value={problema}
                onChangeText={setProblema}
                multiline
                placeholder={t('Qué pasó, dónde estabas y qué esperabas que pasara')}
                accessibilityLabel={t('Qué pasó')}
                maxLength={2000}
                style={{ minHeight: 110, textAlignVertical: 'top' }}
              />
              <Field
                value={contacto}
                onChangeText={setContacto}
                placeholder={t('Tu correo (opcional)')}
                accessibilityLabel={t('Tu correo, si quieres respuesta')}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
              />
              <ErrorText>{envio.error}</ErrorText>
              <View style={styles.botones}>
                <Button label={t('Enviar')} icon={ArrowUpIcon} onPress={enviar} busy={envio.busy} disabled={problema.trim().length < 10} />
                <Button label={copiado ? t('Copiado') : t('Copiar datos')} icon={copiado ? CheckIcon : CopyIcon} kind="quiet" onPress={copiar} />
                <Button label={t('Por correo')} icon={CommentIcon} kind="quiet" onPress={reportar} />
              </View>
            </View>
          )}
        </View>
      </Appear>

      <Pressable onPress={() => router.push('/fuentes' as never)} accessibilityRole="link" testID="acerca-fuentes" hitSlop={6}>
        <Text style={[text.small, { color: colors.accent, textAlign: 'center', marginTop: 4, fontWeight: '700' }]}>
          {t('Fuentes y créditos ›')}
        </Text>
      </Pressable>
      <Pressable onPress={() => router.push('/diseno' as never)} accessibilityRole="link" testID="acerca-diseno" hitSlop={6}>
        <Text style={[text.small, { color: colors.accent, textAlign: 'center', marginTop: 4, fontWeight: '700' }]}>
          {t('Cómo se ve Zarza (design system) ›')}
        </Text>
      </Pressable>
      <Text style={[text.small, { color: colors.muted, textAlign: 'center', marginTop: 4 }]}>
        Zarza · {CORREO}
      </Text>
    </ScrollView>
  );
}

function EstadoCard({
  colors,
  estado,
  publicada,
  nativa,
  onComprobar,
}: {
  colors: Colors;
  estado: Estado | undefined;
  publicada: Publicada | null | undefined;
  nativa: boolean;
  onComprobar: () => void;
}) {
  const nueva = estado === 'nueva';
  const titulo =
    estado === undefined
      ? t('Buscando versiones nuevas…')
      : estado === 'al-dia'
        ? t('Tienes la versión más reciente')
        : nueva
          ? nativa
            ? t('Hay cambios más nuevos en la web')
            : t('Hay una versión más nueva')
          : t('No pudimos comprobar si hay una nueva');
  const detalle =
    estado === undefined
      ? t('Un momento.')
      : estado === 'al-dia'
        ? t('Todo lo que ya corregimos está en tu teléfono.')
        : nueva
          ? nativa
            ? t('Publicados el {fechaLegible}. Llegarán a esta app con su próxima versión; mientras, la web ya los tiene.', { fechaLegible: fechaLegible(publicada!.fecha) })
            : t('Publicada el {fechaLegible}. Actualiza para tener lo último que corregimos.', { fechaLegible: fechaLegible(publicada!.fecha) })
          : t('Revisa tu conexión e inténtalo de nuevo.');

  return (
    <View
      style={[
        styles.card,
        styles.estado,
        nueva ? { backgroundColor: colors.accent, borderColor: colors.accent } : { backgroundColor: colors.surface, borderColor: colors.border },
        shadow(colors),
      ]}
      accessibilityLiveRegion="polite"
    >
      <View style={[styles.estadoIcon, { backgroundColor: nueva ? 'rgba(255,255,255,0.18)' : colors.accentSoft }]}>
        {estado === undefined ? (
          <ActivityIndicator color={colors.accent} />
        ) : nueva ? (
          <RefreshIcon color={colors.background} size={22} />
        ) : estado === 'al-dia' ? (
          <CloudCheckIcon color={colors.accent} size={22} />
        ) : (
          <RefreshIcon color={colors.accent} size={22} />
        )}
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={[styles.estadoTitulo, { color: nueva ? colors.background : colors.text }]}>{titulo}</Text>
        <Text style={[text.small, { color: nueva ? colors.background : colors.muted, lineHeight: 19, opacity: nueva ? 0.9 : 1 }]}>{detalle}</Text>
        {nueva && !nativa && (
          <Pressable
            onPress={() => window.location.reload()}
            accessibilityRole="button"
            style={({ pressed }) => [styles.actualizar, { backgroundColor: colors.background }, pressed && { opacity: 0.85 }]}
          >
            <Text style={{ color: colors.accent, fontWeight: '700' }}>{t('Actualizar ahora')}</Text>
          </Pressable>
        )}
        {estado === 'desconocido' && (
          <Pressable onPress={onComprobar} accessibilityRole="button" hitSlop={8} style={{ marginTop: 6 }}>
            <Text style={{ color: colors.accent, fontWeight: '700' }}>{t('Volver a comprobar')}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/**
 * Zarza en Google Play. Dentro de la app de Android invita a dejar una reseña (sin la ventana de Google, que no se
 * puede abrir con un botón: src/lib/resenaTexto.ts); en la web lleva a la ficha para instalarla desde la tienda.
 */
function TarjetaPlay({ colors, nativa }: { colors: Colors; nativa: boolean }) {
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, shadow(colors)]} testID="acerca-play">
      <View style={styles.playHead}>
        <View style={[styles.estadoIcon, { backgroundColor: colors.accentSoft }]}>
          <TiendaIcon color={colors.accent} size={22} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={[styles.estadoTitulo, { color: colors.text }]}>{nativa ? '¿Te está sirviendo Zarza?' : 'Zarza ya está en Google Play'}</Text>
          <Text style={[text.small, { color: colors.muted, lineHeight: 19 }]}>
            {nativa
              ? t('Unas palabras tuyas en Google Play ayudan a que otros la encuentren. Lo que sientas de verdad, bueno o por mejorar.')
              : t('Instálala desde la tienda y se actualiza sola. Si ya la usas, una reseña ayuda a que otros la encuentren.')}
          </Text>
        </View>
      </View>
      <Pressable
        onPress={abrirFichaPlay}
        accessibilityRole="link"
        testID="acerca-play-abrir"
        style={({ pressed }) => [styles.playBoton, { backgroundColor: colors.accentSoft }, pressed && { opacity: 0.8 }]}
      >
        <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 15 }}>{nativa ? 'Escribir una reseña' : 'Abrir en Google Play'}</Text>
      </Pressable>
    </View>
  );
}

function CardHead({ colors, Icon, titulo }: { colors: Colors; Icon: (p: IconProps) => React.ReactNode; titulo: string }) {
  return (
    <View style={styles.cardHead}>
      <View style={[styles.icon, { backgroundColor: colors.accentSoft }]}>
        <Icon color={colors.accent} size={18} />
      </View>
      <Text style={[styles.cardTitle, { color: colors.text }]}>{titulo}</Text>
    </View>
  );
}

const shadow = (colors: Colors) =>
  isDark(colors) ? null : { boxShadow: '0 1px 2px rgba(60, 40, 20, 0.05), 0 6px 20px rgba(60, 40, 20, 0.05)' };

const styles = StyleSheet.create({
  gracias: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  graciasIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  graciasTitulo: { fontSize: 15.5, fontWeight: '700' },
  content: { padding: 20, paddingBottom: 64, gap: 12, maxWidth: 600, width: '100%', alignSelf: 'center' },
  hero: { alignItems: 'center', gap: 4, borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, padding: 24 },
  logo: { width: 76, height: 76, borderRadius: 20, marginBottom: 8 },
  nombre: { fontFamily: serif, fontSize: 30, fontWeight: '700' },
  chip: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7, marginTop: 10 },
  chipText: { fontWeight: '700', fontSize: 14, letterSpacing: 0.2 },
  card: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 18 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontFamily: serif, fontSize: 20, flex: 1 },
  estado: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  playHead: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  playBoton: { borderRadius: 18, paddingVertical: 11, alignItems: 'center', marginTop: 14 },
  android: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  estadoIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  estadoTitulo: { fontSize: 16, fontWeight: '700' },
  actualizar: { alignSelf: 'flex-start', borderRadius: 18, paddingHorizontal: 16, paddingVertical: 9, marginTop: 10 },
  fila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, paddingVertical: 11 },
  clave: { fontSize: 14 },
  valor: { fontSize: 15, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  botones: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
});
