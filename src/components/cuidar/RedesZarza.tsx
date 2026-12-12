import { memo, useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { confirm } from '@/components/comunidad/confirm';
import { AvatarZarza, Button, Chips, ErrorText, Field, useAction } from '@/components/comunidad/ui';
import { PlayIcon, TrashIcon } from '@/components/icons';
import { imagenLigera } from '@/lib/imagenLigera';
import type { FormaMedio } from '@/lib/social';
import { type MedioZarza, type TipoMedio, listarMedios, quitarMedio, subirMedio } from '@/lib/zarzaMedios';
import { CADA_MEDIO } from '@/lib/zarzaOficial';
import { Colors, isDark, serif } from '@/lib/theme';

/** Fichas que se ven al abrir; «Ver más» enseña otras tantas (antes salían las 60 de golpe y Android se trababa). */
const POR_TANDA = 12;
const ANCHO_FICHA = 158;

const TIPOS: { value: TipoMedio; label: string }[] = [
  { value: 'video', label: 'Video' },
  { value: 'historia', label: 'Historia' },
  { value: 'carrusel', label: 'Carrusel' },
];

/**
 * «Redes» en /cuidar: los videos, historias y carruseles que Zarza publica en Instagram, Facebook y TikTok también
 * salen en la Comunidad. Se pega el enlace de Rvela (vence en horas) y el servidor guarda una copia propia.
 */
export default function RedesZarza({ colors }: { colors: Colors }) {
  const [medios, setMedios] = useState<MedioZarza[] | null>(null);
  const [tipo, setTipo] = useState<TipoMedio>('video');
  const [forma, setForma] = useState<FormaMedio>('historia');
  const [enlaces, setEnlaces] = useState('');
  const [texto, setTexto] = useState('');
  const [cuantos, setCuantos] = useState(POR_TANDA);
  const carga = useAction();
  const sube = useAction();

  const refrescar = () => carga.run(async () => setMedios(await listarMedios()));
  useEffect(() => {
    refrescar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const elegirTipo = (t: TipoMedio) => {
    setTipo(t);
    setForma(t === 'carrusel' ? 'vertical' : 'historia');
  };

  const subir = () =>
    sube.run(async () => {
      await subirMedio(tipo, enlaces, texto, forma);
      setEnlaces('');
      setTexto('');
      await refrescar();
    });

  return (
    <>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 12 }, sombra(colors)]}>
        <View style={styles.head}>
          <AvatarZarza size={36} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.titulo, { color: colors.text }]}>Lo de las redes, en la Comunidad</Text>
            <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>
              Cada {CADA_MEDIO} días Zarza publica uno, el que menos ha salido. Solo se ve mientras la comunidad tiene poca gente.
            </Text>
          </View>
        </View>
        <Chips options={TIPOS} value={tipo} onChange={elegirTipo} />
        {tipo === 'carrusel' && (
          <Chips
            options={[
              { value: 'vertical', label: 'Vertical 4:5' },
              { value: 'cuadrado', label: 'Cuadrado' },
              { value: 'historia', label: '9:16' },
            ]}
            value={forma}
            onChange={setForma}
          />
        )}
        <Field
          label={tipo === 'video' ? 'Enlace del video (mp4 de Rvela)' : 'Enlaces de las imágenes, en orden (uno por línea)'}
          value={enlaces}
          onChangeText={setEnlaces}
          multiline
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="https://storage.googleapis.com/rvela-prod-media/…"
        />
        <Field label="Texto que lo acompaña (opcional)" value={texto} onChangeText={setTexto} multiline maxLength={600} />
        <Text style={{ color: colors.muted, fontSize: 12 }}>Los enlaces de Rvela vencen en unas horas: súbelo apenas lo copies.</Text>
        <Button label="Guardar para la Comunidad" onPress={subir} busy={sube.busy} disabled={!enlaces.trim()} />
        <ErrorText>{sube.error}</ErrorText>
      </View>

      <ErrorText>{carga.error}</ErrorText>
      {medios?.length === 0 && <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 8 }}>Todavía no hay videos ni imágenes guardados.</Text>}
      <View style={styles.rejilla}>
        {medios?.slice(0, cuantos).map((m) => <Ficha key={m.id} medio={m} colors={colors} onQuitado={refrescar} />)}
      </View>
      {medios && medios.length > cuantos && (
        <Button label={`Ver más (${medios.length - cuantos})`} kind="outline" onPress={() => setCuantos((n) => n + POR_TANDA)} />
      )}
    </>
  );
}

const Ficha = memo(function Ficha({ medio: m, colors, onQuitado }: { medio: MedioZarza; colors: Colors; onQuitado: () => void }) {
  const act = useAction();
  const quitar = async () => {
    if (!(await confirm('¿Quitar de la Comunidad?', 'Si ya salió en el muro, también se quita de ahí.', 'Quitar'))) return;
    act.run(async () => {
      await quitarMedio(m.id);
      onQuitado();
    });
  };
  return (
    <View style={[styles.ficha, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={[styles.miniatura, { backgroundColor: colors.accentSoft }]}>
        {m.tipo === 'video' ? <PlayIcon color={colors.warm} size={26} /> : <Miniatura url={m.urls[0]} />}
        {m.urls.length > 1 && (
          <View style={styles.cuantas}>
            <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>{m.urls.length}</Text>
          </View>
        )}
      </View>
      <View style={{ padding: 10, gap: 4 }}>
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{TIPOS.find((t) => t.value === m.tipo)?.label}</Text>
        <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>
          {m.veces ? `Salió ${m.veces === 1 ? 'una vez' : `${m.veces} veces`}` : 'Aún no sale'}
        </Text>
        {m.texto ? (
          <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={2}>
            {m.texto}
          </Text>
        ) : null}
        <Pressable onPress={quitar} hitSlop={8} style={styles.quitar} accessibilityRole="button" accessibilityLabel="Quitar">
          <TrashIcon color={colors.muted} size={15} />
          <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700' }}>Quitar</Text>
        </Pressable>
      </View>
    </View>
  );
});

/**
 * Las imágenes de Rvela son PNG de 1080×1350 (2–3 MB): aquí se piden achicadas al ancho de la ficha y en WebP, como en
 * el muro (src/lib/imagenLigera.ts), y Android las decodifica a ese tamaño. Si la versión liviana falla, la original.
 */
const Miniatura = memo(function Miniatura({ url }: { url: string }) {
  const ligera = imagenLigera(url, ANCHO_FICHA);
  const [fallo, setFallo] = useState(false);
  return (
    <Image
      source={{ uri: fallo ? url : ligera }}
      style={StyleSheet.absoluteFill}
      resizeMode="cover"
      resizeMethod="resize"
      onError={() => ligera !== url && setFallo(true)}
      testID="redes-miniatura"
    />
  );
});

const sombra = (colors: Colors) => (isDark(colors) ? null : { boxShadow: '0 1px 2px rgba(60, 40, 20, 0.05), 0 6px 20px rgba(60, 40, 20, 0.05)' });

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 18 },
  head: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  titulo: { fontFamily: serif, fontSize: 20, fontWeight: '700' },
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  ficha: { width: ANCHO_FICHA, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  miniatura: { height: 200, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  cuantas: { position: 'absolute', top: 8, right: 8, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 },
  quitar: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
});
