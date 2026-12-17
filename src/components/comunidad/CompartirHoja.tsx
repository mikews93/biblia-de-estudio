import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { CheckIcon, FacebookLogo, LinkIcon, ShareIcon } from '@/components/icons';
import { enviarVideo, prepararVideo } from '@/lib/compartirVideo';
import { useColors } from '@/lib/theme';

import HojaAbajo from './HojaAbajo';

import { t as tr } from '@/lib/i18n';
type Props = {
  visible: boolean;
  onClose: () => void;
  /** El archivo del video (Vercel Blob). */
  video: string;
  /** La página pública del video: zarzabiblia.com/video/<id>. */
  enlace: string;
  /** Una frase para acompañar el enlace. */
  texto: string;
  /** Nombre del archivo al enviarlo o descargarlo. */
  nombre: string;
  /** Se eligió una forma de compartir (para medir sin saber quién). */
  onCompartir?: () => void;
};

/**
 * Compartir un video de Zarza: el archivo mismo (para Instagram, TikTok o un estado, que no aceptan enlaces) o su
 * enlace en WhatsApp, Facebook, X, Telegram, correo o cualquier otra app.
 */
export default function CompartirHoja({ visible, onClose, video, enlace, texto, nombre, onCompartir }: Props) {
  const colors = useColors();
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  // En la web el video se baja al abrir la hoja: el navegador solo abre su menú de compartir justo después del toque.
  const archivo = useRef<Promise<File | null> | null>(null);
  useEffect(() => {
    if (visible) archivo.current ??= prepararVideo(video, nombre);
  }, [visible, video, nombre]);

  const mensaje = `${texto} ${enlace}`.trim();
  const abrir = (url: string) => {
    if (Platform.OS === 'web') window.open(url, '_blank', 'noopener');
    else Linking.openURL(url).catch(() => setAviso(tr('No se pudo abrir esa app.')));
  };
  const e = encodeURIComponent;
  const redes: { nombre: string; logo: React.ReactNode; ir: () => void }[] = [
    { nombre: 'WhatsApp', logo: <WhatsAppLogo />, ir: () => abrir(`https://wa.me/?text=${e(mensaje)}`) },
    { nombre: tr('Facebook'), logo: <FacebookLogo size={46} />, ir: () => abrir(tr('https://www.facebook.com/sharer/sharer.php?u={e}', { e: e(enlace) })) },
    { nombre: 'X', logo: <XLogo />, ir: () => abrir(`https://twitter.com/intent/tweet?text=${e(texto)}&url=${e(enlace)}`) },
    { nombre: tr('Telegram'), logo: <TelegramLogo />, ir: () => abrir(`https://t.me/share/url?url=${e(enlace)}&text=${e(texto)}`) },
    {
      nombre: tr('Correo'),
      logo: <Redondo color={colors.accentSoft}><CorreoIcono color={colors.text} /></Redondo>,
      ir: () => abrir(`mailto:?subject=${e('Un video de Zarza')}&body=${e(mensaje)}`),
    },
    {
      nombre: tr('Copiar enlace'),
      logo: <Redondo color={colors.accentSoft}><LinkIcon color={colors.text} size={22} /></Redondo>,
      ir: async () => {
        await Clipboard.setStringAsync(enlace);
        setAviso(tr('Enlace copiado'));
      },
    },
    {
      nombre: tr('Más'),
      logo: <Redondo color={colors.accentSoft}><ShareIcon color={colors.text} size={22} /></Redondo>,
      ir: async () => {
        try {
          if (Platform.OS === 'web' && !navigator.share) throw new Error('web');
          await Share.share({ message: mensaje, url: enlace, title: tr('Un video de Zarza') });
        } catch {
          await Clipboard.setStringAsync(enlace);
          setAviso(tr('Enlace copiado'));
        }
      },
    },
  ];

  const enviar = async () => {
    onCompartir?.();
    setEnviando(true);
    setAviso(null);
    try {
      const r = await enviarVideo(video, nombre, mensaje, Platform.OS === 'web' ? await archivo.current : null);
      if (r === 'descargado') setAviso(tr('Video descargado: súbelo desde tu galería o tus archivos.'));
    } catch {
      setAviso(tr('No se pudo preparar el video. Prueba con el enlace.'));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <HojaAbajo visible={visible} onClose={() => (setAviso(null), onClose())} titulo={tr('Compartir')} testID="compartir-video">
      <View style={{ paddingHorizontal: 18, gap: 16, paddingTop: 4 }}>
        <Pressable
          onPress={enviar}
          disabled={enviando}
          accessibilityRole="button"
          testID="compartir-archivo"
          style={({ pressed }) => [styles.principal, { backgroundColor: colors.warm }, pressed && { opacity: 0.85 }]}
        >
          {enviando ? <ActivityIndicator color={colors.background} /> : <ShareIcon color={colors.background} size={20} />}
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.background, fontWeight: '800', fontSize: 15 }}>{tr('Enviar el video')}</Text>
            <Text style={{ color: colors.background, opacity: 0.85, fontSize: 12.5, marginTop: 1 }}>
              {tr('Para Instagram, TikTok, tu estado o guardarlo')}
            </Text>
          </View>
        </Pressable>

        <Text style={{ color: colors.muted, fontWeight: '700', fontSize: 12, letterSpacing: 0.6 }}>{tr('O MANDA EL ENLACE')}</Text>
        <View style={styles.rejilla}>
          {redes.map((r) => (
            <Pressable
              key={r.nombre}
              onPress={() => (onCompartir?.(), r.ir())}
              accessibilityRole="button"
              accessibilityLabel={r.nombre === 'Más' ? 'Más opciones' : `Compartir en ${r.nombre}`}
              style={({ pressed }) => [styles.red, pressed && { transform: [{ scale: 0.94 }] }]}
            >
              {r.logo}
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }} numberOfLines={1}>
                {r.nombre}
              </Text>
            </Pressable>
          ))}
        </View>
        {aviso ? (
          <View style={[styles.aviso, { backgroundColor: colors.warmSoft }]} testID="compartir-aviso">
            <CheckIcon color={colors.warm} size={16} />
            <Text style={{ color: colors.text, fontWeight: '600', fontSize: 13, flex: 1 }}>{aviso}</Text>
          </View>
        ) : null}
      </View>
    </HojaAbajo>
  );
}

const TAM = 46;

export function Redondo({ color, children }: { color: string; children: React.ReactNode }) {
  return <View style={{ width: TAM, height: TAM, borderRadius: TAM / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>{children}</View>;
}

export const WhatsAppLogo = () => (
  <Svg width={TAM} height={TAM} viewBox="0 0 24 24">
    <Circle cx={12} cy={12} r={12} fill="#25D366" />
    <Path
      fill="none"
      stroke="#FFFFFF"
      strokeWidth={1.5}
      strokeLinejoin="round"
      d="M6.2 17.8 7 15a6.3 6.3 0 1 1 2.3 2.2z"
    />
    <Path
      fill="#FFFFFF"
      d="M10 8.9c.2-.1.4-.1.5.2l.5 1.1c.1.2 0 .3-.1.5l-.3.4c.4.8 1 1.4 1.9 1.9l.4-.4c.1-.1.3-.2.5-.1l1.1.5c.2.1.3.3.2.5-.2.7-.8 1.1-1.5 1-2-.3-3.9-2.2-4.2-4.2-.1-.6.3-1.2 1-1.4z"
    />
  </Svg>
);

export const TelegramLogo = () => (
  <Svg width={TAM} height={TAM} viewBox="0 0 24 24">
    <Circle cx={12} cy={12} r={12} fill="#2AABEE" />
    <Path fill="#FFFFFF" d="m5.4 11.7 11.4-4.4c.5-.2 1 .1.8 1l-1.9 9c-.1.6-.5.8-1 .5l-2.9-2.1-1.4 1.3c-.2.2-.3.3-.6.3l.2-3 5.5-5c.2-.2 0-.3-.3-.1l-6.8 4.3-2.9-.9c-.6-.2-.6-.6.1-.9z" />
  </Svg>
);

export const XLogo = () => (
  <Svg width={TAM} height={TAM} viewBox="0 0 24 24">
    <Circle cx={12} cy={12} r={12} fill="#000000" />
    <Path fill="#FFFFFF" d="M13 11.2 17 6.6h-1l-3.4 4L9.9 6.6H6.7l4.2 6.1-4.2 4.8h1l3.6-4.2 2.9 4.2h3.2zm-1.3 1.5-.4-.6-3.4-4.8h1.4l2.8 3.9.4.6 3.6 5h-1.4z" />
  </Svg>
);

export const CorreoIcono = ({ color }: { color: string }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M4.5 6.5h15v11h-15z" />
    <Path d="m4.5 7 7.5 6 7.5-6" />
  </Svg>
);

const styles = StyleSheet.create({
  principal: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, paddingVertical: 13, paddingHorizontal: 16 },
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 16 },
  red: { width: '25%', alignItems: 'center', gap: 6 },
  aviso: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
});
