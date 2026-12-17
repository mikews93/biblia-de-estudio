// Debajo de los controles del reproductor, mientras suena un pódcast, en la misma fila que «Preguntar»: la música de
// fondo, las voces del teléfono (solo si suena con ellas) y cómo va la grabación con voces naturales (que se pide sola
// al preparar o escuchar el pódcast). Botones pequeños con ícono y nombre; cada uno abre su hoja, para que el
// reproductor no crezca.
import { ReactNode, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AmbienteHoja, Barras } from '@/components/Ambiente';
import { useSegundos } from '@/components/PreparandoPodcast';
import { CloseIcon, TalkIcon } from '@/components/audioIcons';
import { MusicIcon, SparkIcon } from '@/components/icons';
import { VocesPanel } from '@/components/VocesPodcast';
import { PISTAS, useAmbiente } from '@/lib/ambiente';
import { useMusicaPodcast } from '@/lib/musicaPodcast';
import { ExtrasPodcast } from '@/lib/podcastExtras';
import { Colors } from '@/lib/theme';

import { t } from '@/lib/i18n';
type Props = {
  colors: Colors;
  /** Suena con la voz del dispositivo: se pueden cambiar las voces y grabarlo con voces naturales. */
  dispositivo: boolean;
  /** Lo que publicó la pantalla de este pódcast (estado de la grabación); sin ella no se ofrece grabar. */
  extras: ExtrasPodcast | null;
};

export default function PodcastAjustes({ colors, dispositivo, extras }: Props) {
  const musica = useMusicaPodcast();
  const { sonando } = useAmbiente();
  const [hoja, setHoja] = useState<'musica' | 'voces' | 'grabar' | null>(null);
  const pista = PISTAS.find((p) => p.id === musica.pista);
  const suena = musica.encendida && sonando === musica.pista;
  const grabado = dispositivo ? extras?.grabado : undefined;
  const grabando = grabado?.estado === 'grabando';
  // Hoy no toca (límite, sin cuenta): no se ofrece; la pantalla del pódcast ya dijo por qué.
  const puedeGrabar = grabado?.estado === 'ninguno' || (grabado?.estado === 'error' && !grabado.motivo) || grabando;
  // Cuánto lleva grabándose: sin esto, «Grabando…» un minuto entero parecía colgado.
  // Con los cuatro botones a la vez (voces del teléfono y grabación en curso), Música y Voces quedan solo con su ícono
  // para que «Preguntar» se lea entero en un teléfono angosto.
  const compacto = dispositivo && puedeGrabar;
  const lleva = useSegundos(grabado?.estado === 'grabando' ? grabado.desde : 0, grabando);
  const reloj = `${Math.floor(lleva / 60)}:${String(lleva % 60).padStart(2, '0')}`;

  return (
    <>
      <Boton
        colors={colors}
        on={musica.encendida}
        icon={
          suena ? <Barras color={colors.warm} size={16} /> : <MusicIcon color={musica.encendida ? colors.warm : colors.muted} size={16} />
        }
        label={t('Música')}
        soloIcono={compacto}
        a11y={`Música de fondo: ${musica.encendida ? pista?.nombre : 'apagada'}. Cambiar`}
        onPress={() => setHoja('musica')}
      />
      {dispositivo && (
        <Boton
          colors={colors}
          icon={<TalkIcon color={colors.text} size={16} />}
          label={t('Voces')}
          soloIcono={compacto}
          a11y="Cambiar las voces de Ana y Tomás"
          onPress={() => setHoja('voces')}
        />
      )}
      {puedeGrabar && (
        <Boton
          colors={colors}
          on={grabando}
          icon={grabando ? <ActivityIndicator color={colors.warm} size="small" /> : <SparkIcon color={colors.text} size={16} />}
          label={grabando ? reloj : grabado?.estado === 'error' ? 'Reintentar' : 'Voz natural'}
          a11y={grabando ? t('Grabando con voces naturales, lleva {reloj}', { reloj }) : t('Grabar este pódcast con voces naturales')}
          onPress={() => setHoja('grabar')}
        />
      )}

      {hoja === 'musica' && (
        <AmbienteHoja
          colors={colors}
          onClose={() => setHoja(null)}
          onElegir={musica.cambiar}
          onApagar={() => musica.encendida && musica.alternar()}
          titulo={t('Debajo de Ana y Tomás')}
          marcada={musica.encendida ? musica.pista : undefined}
          nota="Suena bajita mientras escuchas el pódcast y se va cuando lo pausas. Toca la que suena para apagarla. La pista que elijas queda para los próximos."
        />
      )}
      {hoja === 'voces' && (
        <Hoja colors={colors} kicker={t('Voces del teléfono')} title={t('Ana y Tomás')} onClose={() => setHoja(null)}>
          <Text style={[styles.nota, { color: colors.muted }]}>
            {t('Escucha cada voz y elige la que te guste. No gastan nada y quedan para todos los pódcast.')}
          </Text>
          <VocesPanel />
        </Hoja>
      )}
      {hoja === 'grabar' && extras && grabado && (
        <Hoja colors={colors} kicker={t('Voces naturales')} title={t('Escuchar con voces naturales')} onClose={() => setHoja(null)}>
          <Text style={[styles.nota, { color: colors.muted }]}>
            {grabando
              ? t('Se está grabando (lleva {reloj}). Suele tardar un minuto y medio; puedes seguir escuchando, leyendo o incluso salir de la app: al volver la encuentras lista.', { reloj })
              : grabado.estado === 'error'
                ? grabado.error
                : t('Nadie lo ha grabado aún. Se graba una vez, en uno o dos minutos, y queda lista para todos. Mientras tanto sigue sonando con la voz del teléfono.')}
          </Text>
          {!grabando && (
            <Pressable
              onPress={() => {
                extras.record();
                setHoja(null);
              }}
              accessibilityRole="button"
              accessibilityLabel={t('Grabar con voces naturales')}
              style={({ pressed }) => [styles.grabar, { backgroundColor: colors.accent }, pressed && styles.pressed]}
            >
              <SparkIcon color={colors.surface} size={18} />
              <Text
                style={{
                  color: colors.surface,
                  fontWeight: '700',
                  fontSize: 15,
                }}
              >
                {grabado.estado === 'error' ? 'Intentar otra vez' : 'Grabar con voces naturales'}
              </Text>
            </Pressable>
          )}
        </Hoja>
      )}
    </>
  );
}

function Boton(props: { colors: Colors; on?: boolean; icon: ReactNode; label: string; soloIcono?: boolean; a11y: string; onPress: () => void }) {
  const { colors } = props;
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={props.a11y}
      style={({ pressed }) => [
        styles.boton,
        props.soloIcono && styles.soloIcono,
        { borderColor: props.on ? 'transparent' : colors.border },
        props.on && { backgroundColor: colors.warmSoft },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.icono}>{props.icon}</View>
      {!props.soloIcono && (
        <Text style={[styles.label, { color: props.on ? colors.warm : colors.text }]} numberOfLines={1}>
          {props.label}
        </Text>
      )}
    </Pressable>
  );
}

function Hoja(props: { colors: Colors; kicker: string; title: string; onClose: () => void; children: ReactNode }) {
  const { colors } = props;
  return (
    <Modal transparent animationType="fade" visible onRequestClose={props.onClose}>
      <Pressable style={styles.backdrop} onPress={props.onClose} accessibilityLabel={t('Cerrar')} />
      <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.head}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.kicker, { color: colors.muted }]}>{props.kicker}</Text>
            <Text style={[styles.title, { color: colors.text }]}>{props.title}</Text>
          </View>
          <Pressable onPress={props.onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Cerrar')}>
            <CloseIcon color={colors.muted} size={20} />
          </Pressable>
        </View>
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 12 }}>
          {props.children}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  boton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 11,
    height: 36,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  soloIcono: { width: 40, paddingHorizontal: 0 },
  icono: { width: 18, alignItems: 'center' },
  label: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.7 },
  nota: { fontSize: 13.5, lineHeight: 19 },
  grabar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 14,
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' },
  sheet: {
    position: 'absolute',
    bottom: 24,
    alignSelf: 'center',
    width: 440,
    maxWidth: '94%',
    maxHeight: '80%',
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 14,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 22,
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  kicker: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  title: { fontSize: 18, fontWeight: '700', marginTop: 2 },
});
