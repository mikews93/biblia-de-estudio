// /certificado: el certificado de quien terminó «La Biblia en un año», para guardarlo o compartirlo. Se dibuja en SVG
// (src/lib/certificado.ts): la app lo enseña tal cual y la web lo pasa a PNG; en el teléfono se captura la vista.
import { Stack, router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';

import { Aparecer, Boton, Campo, Vacio, espacio, radio, tipo } from '@/components/ds';
import { ShareIcon } from '@/components/icons';
import { CERTIFICADO, certificadoSvg } from '@/lib/certificado';
import { useAccount } from '@/lib/comunidad';
import { lanzarConfeti } from '@/lib/confeti';
import { loadSvg } from '@/lib/compartir';
import { useSellos } from '@/lib/sellos';
import { HITOS_HISTORIA, PLAN_BIBLIA_ANIO } from '@/lib/sellosBibliaAnio';
import { useColors } from '@/lib/theme';

const ID_FINAL = 'anio-completa';

export default function Certificado() {
  const colors = useColors();
  const { width } = useWindowDimensions();
  const sellos = useSellos();
  const { usuario } = useAccount();
  const ganado = sellos.ganados[ID_FINAL];
  const [nombre, setNombre] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [nota, setNota] = useState<string | null>(null);
  const vista = useRef<ComponentRef<typeof View>>(null);

  // Abrirlo es la fiesta del final: fuegos una vez al llegar
  const conFiesta = !!ganado;
  useEffect(() => {
    if (conFiesta) lanzarConfeti('fuegos');
  }, [conFiesta]);

  const quien = nombre ?? usuario?.nombre ?? '';
  const svg = certificadoSvg({ nombre: quien, fecha: ganado?.fecha ?? '', dias: HITOS_HISTORIA[HITOS_HISTORIA.length - 1].dia });
  const ancho = Math.min(460, width - espacio.m * 2);
  const alto = (ancho * CERTIFICADO.height) / CERTIFICADO.width;

  const compartir = async (descargar = false) => {
    setBusy(true);
    setNota(null);
    try {
      const archivo = 'certificado-la-biblia-en-un-ano.png';
      if (Platform.OS === 'web') {
        const canvas = document.createElement('canvas');
        canvas.width = CERTIFICADO.width;
        canvas.height = CERTIFICADO.height;
        canvas.getContext('2d')!.drawImage(await loadSvg(svg), 0, 0);
        const blob = await new Promise<Blob>((ok, mal) => canvas.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo dibujar'))), 'image/png'));
        const file = new File([blob], archivo, { type: 'image/png' });
        if (!descargar && navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file] }).catch((e) => {
            if ((e as Error).name !== 'AbortError') throw e;
          });
        } else {
          const url = URL.createObjectURL(file);
          const a = document.createElement('a');
          a.href = url;
          a.download = archivo;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          setNota(descargar ? 'Certificado descargado' : 'Este navegador no comparte imágenes: lo descargamos para que lo subas.');
        }
      } else {
        const uri = await captureRef(vista, { format: 'png', quality: 1, width: CERTIFICADO.width, height: CERTIFICADO.height });
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Mi certificado' });
      }
    } catch (e) {
      setNota(e instanceof Error ? e.message : 'No se pudo compartir');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: 'Certificado' }} />
      {!ganado ? (
        <Vacio
          icono={ShareIcon}
          titulo="Tu certificado te espera al final"
          texto="Cuando termines La Biblia en un año, de Génesis a Apocalipsis, aquí estará tu certificado para guardarlo y compartirlo."
          accion={<Boton label="Ir a La Biblia en un año" rol="link" onPress={() => router.push(`/planes/${PLAN_BIBLIA_ANIO}` as never)} />}
        />
      ) : (
        <>
          <Text style={[tipo.sobretitulo, { color: colors.warm }]}>Del principio al fin</Text>
          <Text style={[tipo.titulo, { color: colors.text, marginBottom: espacio.m }]}>Tu certificado</Text>
          <Aparecer style={{ alignItems: 'center' }}>
            <View
              ref={vista}
              collapsable={false}
              style={[styles.marco, { width: ancho, height: alto, borderColor: colors.border }]}
              accessible
              accessibilityLabel={`Certificado de La Biblia en un año para ${quien || 'ti'}`}
              testID="certificado"
            >
              <SvgXml xml={svg} width={ancho} height={alto} />
            </View>
          </Aparecer>
          <View style={styles.lado}>
            <Campo
              label="Nombre en el certificado"
              value={quien}
              onChangeText={setNombre}
              maxLength={48}
              autoCapitalize="words"
              ayuda="Como quieras que se lea: tu nombre, el de tu familia o el de tu grupo."
            />
            <Boton label={busy ? 'Preparando…' : 'Compartir mi certificado'} icono={ShareIcon} onPress={() => compartir()} ocupado={busy} ancho />
            {Platform.OS === 'web' && <Boton label="Descargar" variante="quieto" onPress={() => compartir(true)} disabled={busy} style={{ alignSelf: 'center' }} />}
            {nota && <Text style={[tipo.nota, { color: colors.muted, textAlign: 'center' }]}>{nota}</Text>}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: espacio.l, paddingBottom: 60, maxWidth: 560, width: '100%', alignSelf: 'center' },
  marco: { borderRadius: radio.chico, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  lado: { gap: espacio.s, marginTop: espacio.l },
});
