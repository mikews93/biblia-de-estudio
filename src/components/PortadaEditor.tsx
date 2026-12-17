// La portada de un plan que escribe alguien (Mike, 2026-12-17: «que pueda agregarle una imagen o crear una»): elegir
// una acuarela de Zarza, subir una foto (recortada a 3:2) o crear una con IA en la misma acuarela. Una foto subida la
// revisan la IA y quien cuida Zarza antes de salir en Descubrir; las de Zarza y las de IA no lo necesitan.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import PortadaPlan, { CON_PORTADA } from '@/components/PortadaPlan';
import { Button, ErrorText, Field } from '@/components/comunidad/ui';
import { CheckIcon, CloseIcon, GridIcon, ImageIcon, SparkIcon } from '@/components/icons';
import { portadaDeZarza } from '@/lib/planUsuario';
import { crearPortadaIA, opcionesPortada, subirPortada } from '@/lib/planesComunidad';
import { type Colors, serif } from '@/lib/theme';

import { t } from '@/lib/i18n';
/** Primero las de la galería (escenas generales), luego las de los planes de Zarza. */
const GALERIA = [...CON_PORTADA].sort((a, b) => Number(!a.startsWith('galeria-')) - Number(!b.startsWith('galeria-')));

type Panel = null | 'zarza' | 'ia';

export default function PortadaEditor({
  portada,
  titulo,
  descripcion,
  onChange,
  colors,
}: {
  portada: string | null | undefined;
  titulo: string;
  descripcion: string;
  onChange: (portada: string | null) => void;
  colors: Colors;
}) {
  const [panel, setPanel] = useState<Panel>(null);
  const [ia, setIa] = useState(false);
  const [idea, setIdea] = useState('');
  const [ocupado, setOcupado] = useState<null | 'foto' | 'ia'>(null);
  const [error, setError] = useState<string | null>(null);
  const [quedan, setQuedan] = useState<number | null>(null);

  useEffect(() => {
    let vivo = true;
    opcionesPortada().then((o) => vivo && setIa(o.ia));
    return () => {
      vivo = false;
    };
  }, []);

  const foto = async () => {
    setError(null);
    setOcupado('foto');
    try {
      const url = await subirPortada();
      if (url) {
        onChange(url);
        setPanel(null);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(null);
    }
  };

  const crear = async () => {
    if (titulo.trim().length < 3 && idea.trim().length < 3) {
      setError('Ponle primero un título al plan, o cuéntanos qué te imaginas.');
      return;
    }
    setError(null);
    setOcupado('ia');
    try {
      const r = await crearPortadaIA(titulo, descripcion, idea);
      onChange(r.url);
      setQuedan(r.quedan);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(null);
    }
  };

  const zarza = portadaDeZarza(portada);
  const esFoto = !!portada && !zarza;
  const opcion = (id: Panel, label: string, Icon: typeof GridIcon, onPress: () => void, busy = false) => {
    const on = panel === id && id !== null;
    return (
      <Pressable
        onPress={onPress}
        disabled={!!ocupado}
        accessibilityRole="button"
        accessibilityState={{ expanded: id ? on : undefined, busy }}
        style={({ pressed }) => [
          styles.opcion,
          { borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accentSoft : colors.surface },
          pressed && { opacity: 0.7 },
        ]}
      >
        {busy ? <ActivityIndicator color={colors.accent} size="small" /> : <Icon color={colors.accent} size={20} />}
        <Text style={{ color: on ? colors.accent : colors.text, fontSize: 13, fontWeight: '700' }} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]} testID="portada-editor">
      <View>
        <PortadaPlan id="" portada={portada} colors={colors} style={[styles.preview, { backgroundColor: colors.accentSoft }]} testID="portada-preview">
          <View style={styles.vacia}>
            {ocupado === 'ia' ? (
              <>
                <ActivityIndicator color={colors.accent} />
                <Text style={[styles.vaciaTexto, { color: colors.accent }]}>{t('Pintando tu portada…')}</Text>
              </>
            ) : (
              <>
                <ImageIcon color={colors.accent} size={34} strokeWidth={1.4} />
                <Text style={[styles.vaciaTexto, { color: colors.accent }]}>{t('Ponle una portada')}</Text>
                <Text style={{ color: colors.muted, fontSize: 12.5, textAlign: 'center' }}>{t('Así se ve en Descubrir y cuando lo compartes.')}</Text>
              </>
            )}
          </View>
        </PortadaPlan>
        {portada && !ocupado && (
          <Pressable
            onPress={() => onChange(null)}
            accessibilityRole="button"
            accessibilityLabel={t('Quitar la portada')}
            hitSlop={8}
            style={({ pressed }) => [styles.quitar, pressed && { opacity: 0.7 }]}
          >
            <CloseIcon color="#fff" size={16} strokeWidth={2.4} />
          </Pressable>
        )}
      </View>

      <View style={styles.opciones}>
        {GALERIA.length > 0 && opcion('zarza', 'De Zarza', GridIcon, () => setPanel(panel === 'zarza' ? null : 'zarza'))}
        {opcion(null, 'Subir foto', ImageIcon, foto, ocupado === 'foto')}
        {ia && opcion('ia', 'Crear con IA', SparkIcon, () => setPanel(panel === 'ia' ? null : 'ia'))}
      </View>

      {panel === 'zarza' && (
        <View style={styles.galeria} testID="portada-galeria">
          {GALERIA.map((id) => {
            const on = zarza === id;
            return (
              <Pressable
                key={id}
                onPress={() => onChange(`zarza:${id}`)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`Portada ${id.replace('galeria-', '')}`}
                style={({ pressed }) => [styles.miniCaja, pressed && { opacity: 0.75 }]}
              >
                <PortadaPlan
                  id={id}
                  mini
                  colors={colors}
                  style={[styles.mini, { backgroundColor: colors.accentSoft, borderColor: on ? colors.accent : 'transparent' }]}
                />
                {on && (
                  <View style={[styles.marca, { backgroundColor: colors.accent }]}>
                    <CheckIcon color={colors.background} size={12} strokeWidth={3} />
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      )}

      {panel === 'ia' && (
        <View style={{ marginTop: 14, gap: 10 }}>
          <Text style={{ color: colors.muted, fontSize: 13.5, lineHeight: 19 }}>
            {t('La pintamos en la misma acuarela de los planes de Zarza, a partir del título. Si quieres, dinos qué te imaginas.')}
          </Text>
          <Field value={idea} onChangeText={setIdea} placeholder={t('Ej.: un camino entre olivos al amanecer')} maxLength={200} />
          <Button label={portada && !esFoto ? 'Pintar otra' : 'Pintar la portada'} icon={SparkIcon} onPress={crear} busy={ocupado === 'ia'} />
          <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center' }}>
            {quedan === null ? 'Tarda unos segundos · hasta 3 al día' : quedan > 0 ? `Puedes pintar ${quedan} más hoy` : 'Ya no quedan más por hoy'}
          </Text>
        </View>
      )}

      {error && <ErrorText>{error}</ErrorText>}
      {esFoto && (
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: 10, lineHeight: 17 }}>
          {t('Si pides que salga en Descubrir, revisamos también la portada. Evita fotos de personas que no quieran salir.')}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 12, marginTop: 18 },
  preview: { width: '100%', aspectRatio: 3 / 2, maxHeight: 300, borderRadius: 14 },
  vacia: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 20 },
  vaciaTexto: { fontFamily: serif, fontSize: 19 },
  quitar: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  opciones: { flexDirection: 'row', gap: 8, marginTop: 12 },
  opcion: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 6,
    minHeight: 64,
  },
  galeria: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  miniCaja: { width: '31.6%' },
  mini: { width: '100%', aspectRatio: 3 / 2, borderRadius: 10, borderWidth: 2.5 },
  marca: { position: 'absolute', top: 6, right: 6, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
