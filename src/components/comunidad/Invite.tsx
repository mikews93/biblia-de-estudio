import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, Platform, StyleSheet, Text } from 'react-native';

import { Boton, FilaBotones, Tarjeta } from '@/components/ds';
import { shareMessage } from '@/lib/compartir';
import { type Lectura, inviteUrl, today } from '@/lib/comunidad';
import { mensajeInvitacion } from '@/lib/invitacionTexto';
import { whatsappUrl } from '@/lib/invitar';
import { useColors } from '@/lib/theme';
import { contarInvitacion } from '@/lib/unirsePendiente';

import { text } from './ui';

import { t } from '@/lib/i18n';
/**
 * El código y el enlace para invitar al grupo. El mensaje dice qué leen hoy y desde cuándo (src/lib/invitacionTexto.ts),
 * y WhatsApp va primero: una invitación personal a alguien cercano es la que más funciona.
 */
export default function Invite({
  name,
  code,
  highlight,
  lectura = null,
  inicio,
}: {
  name: string;
  code: string;
  highlight?: boolean;
  lectura?: Lectura | null;
  inicio?: string | null;
}) {
  const colors = useColors();
  const [copied, setCopied] = useState(false);
  const url = inviteUrl(code);
  const message = mensajeInvitacion({ nombre: name, lectura, inicio, url, hoy: today() });
  const canShare = Platform.OS !== 'web' || (typeof navigator !== 'undefined' && 'share' in navigator);
  const compartio = () => contarInvitacion('paso:grupo:2-compartio');

  const whatsapp = () => {
    compartio();
    const ir = whatsappUrl(message);
    if (Platform.OS === 'web') window.open(ir, '_blank', 'noopener');
    else Linking.openURL(ir).catch(() => shareMessage(message));
  };
  const copy = async () => {
    compartio();
    await Clipboard.setStringAsync(message);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <Tarjeta style={highlight ? { borderColor: colors.accent, borderWidth: 1.5 } : undefined}>
      <Text style={[text.body, { color: colors.text, fontWeight: '700' }]}>
        {highlight ? t('Tu grupo está listo. ¿A quién le escribes primero?') : t('Invitar al grupo')}
      </Text>
      <Text style={[text.small, { color: colors.muted, marginTop: 4 }]}>
        {highlight
          ? t('Un mensaje tuyo a una persona cercana vale más que cualquier anuncio. Solo entra quien tenga el enlace.')
          : t('Solo entra quien tenga el enlace o el código. Nadie puede encontrar el grupo buscándolo.')}
      </Text>
      <Text style={[styles.code, { color: colors.accent }]} selectable>
        {code}
      </Text>
      <Boton label={t('Invitar por WhatsApp')} onPress={whatsapp} ancho />
      <FilaBotones style={{ marginTop: 10 }}>
        <Boton label={copied ? t('Mensaje copiado') : t('Copiar mensaje')} variante="contorno" hecho={copied} onPress={copy} style={{ flex: 1 }} />
        {canShare && (
          <Boton
            label={t('Otra app')}
            variante="contorno"
            onPress={() => {
              compartio();
              shareMessage(message);
            }}
            style={{ flex: 1 }}
          />
        )}
      </FilaBotones>
    </Tarjeta>
  );
}

const styles = StyleSheet.create({
  code: { fontSize: 28, fontWeight: '700', letterSpacing: 6, textAlign: 'center', marginVertical: 16, fontVariant: ['tabular-nums'] },
});
