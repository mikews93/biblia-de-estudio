import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Boton } from '@/components/ds/Boton';

import { CheckIcon, PrayIcon } from '@/components/icons';
import { useColors } from '@/lib/theme';

import { Button, Field } from './ui';

import { t } from '@/lib/i18n';
/**
 * El ciclo de vida de una petición (doc «Comunidad sana en Zarza», idea 3): a la semana se le pregunta a quien pidió si
 * sigue vigente, y se cierra con «Dios respondió», que avisa a quienes oraron. El silencio duele; un final, no.
 */
export function SigueVigente({ orando, onSigue, onRespondio }: { orando: number; onSigue: () => void; onRespondio: () => void }) {
  const colors = useColors();
  return (
    <View style={[styles.caja, { backgroundColor: colors.accentSoft }]} testID="sigue-vigente">
      <Text style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>{t('Pasó una semana. ¿Sigue vigente?')}</Text>
      <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 18 }}>
        {orando > 0 ? `${orando} ${orando === 1 ? 'persona está orando' : 'personas están orando'} por esto. ` : ''}
        Si Dios ya respondió, cuéntalo: quienes oraron recibirán la noticia.
      </Text>
      <View style={styles.fila}>
        <Boton label={t('Dios respondió')} icono={CheckIcon} tamano="chico" onPress={onRespondio} />
        <Boton label={t('Sigan orando')} icono={PrayIcon} variante="contorno" tamano="chico" onPress={onSigue} />
      </View>
    </View>
  );
}

/** Cerrar con «Dios respondió», con unas líneas de testimonio si quiere. */
export function Respondio({ onListo, onCancelar }: { onListo: (testimonio: string) => void; onCancelar: () => void }) {
  const colors = useColors();
  const [texto, setTexto] = useState('');
  return (
    <View style={[styles.caja, { backgroundColor: colors.warmSoft }]} testID="dios-respondio">
      <Text style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>{t('¡Gloria a Dios! ¿Quieres contar cómo?')}</Text>
      <Field
        value={texto}
        onChangeText={setTexto}
        multiline
        maxLength={500}
        placeholder={t('Unas líneas para quienes oraron (opcional)')}
        accessibilityLabel={t('Tu testimonio')}
      />
      <Text style={{ color: colors.muted, fontSize: 12 }}>{t('Lo verá tu grupo, y les llegará a quienes oraron.')}</Text>
      <View style={styles.fila}>
        <Button label={t('Ahora no')} kind="quiet" onPress={onCancelar} />
        <Button label={t('Contar que Dios respondió')} onPress={() => onListo(texto.trim())} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  caja: { borderRadius: 14, padding: 12, gap: 8, marginTop: 10 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  boton: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
});
