// El bosquejo de una hoja del Taller: los puntos que escribió, con sus minutos y en el orden que quiera, y todo lo que
// sale de lo escrito sin llenar campos (Presentar, guiar en vivo, el documento, escucharlo, el evento de iglesia, el reto
// y la hoja para el grupo). Aquí también se da por terminado.
import * as Clipboard from 'expo-clipboard';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { confirm } from '@/components/comunidad/confirm';
import { Boton, BotonIcono, Campo, Chips, FilaBotones, FilaEnlace, Segmentos, Tarjeta, TextoError, TituloSeccion, espacio, papel } from '@/components/ds';
import { ArrowDownIcon, ArrowUpIcon, CheckIcon, MinusIcon, PlusIcon, ScreenIcon } from '@/components/icons';
import PublicarEvento from '@/components/evento/Publicar';
import RetoDelMensaje from '@/components/reto/RetoDelMensaje';
import { useAction } from '@/components/comunidad/ui';
import { api, useAccount } from '@/lib/comunidad';
import { Book, getBooks } from '@/lib/data';
import { dinamica } from '@/lib/dinamicas';
import { fechaLarga } from '@/lib/documento';
import { moverPunto, romano } from '@/lib/hoja';
import { t as tr } from '@/lib/i18n';
import {
  type Mensaje,
  type Tipo,
  actualizarHoja,
  actualizarMensaje,
  ajustarSeccion,
  borrarMensaje,
  comoTexto,
  duplicarMensaje,
  hojaDe,
  hojaDelGrupo,
  pasajeLabel,
  terminarMensaje,
  tipoInfo,
  tituloDe,
  useTaller,
} from '@/lib/taller';
import { serif, useColors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

const TIPOS_HOJA: { value: Tipo; label: string }[] = [
  { value: 'reflexion', label: 'Reflexión' },
  { value: 'encuentro', label: 'Encuentro' },
  { value: 'sermon', label: 'Sermón' },
];

export default function BosquejoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const p = papel(colors);
  const { mensajes, ready } = useTaller();
  const m = mensajes.find((x) => x.id === id);
  const [books, setBooks] = useState<Book[]>([]);

  useEffect(() => {
    getBooks().then(setBooks).catch(() => {});
  }, []);

  if (!ready) return <ActivityIndicator color={colors.accent} style={{ marginTop: 60 }} />;
  if (!m) {
    return (
      <View style={{ padding: 20 }}>
        <Text style={{ color: colors.text }}>{tr('Este mensaje ya no existe en este dispositivo.')}</Text>
        <Boton label={tr('Volver al Taller')} variante="contorno" onPress={() => router.replace('/taller')} style={{ marginTop: 16, alignSelf: 'flex-start' }} />
      </View>
    );
  }

  const hoja = hojaDe(m);
  const ir = (ruta: string) => navigate(() => router.push(ruta as never), 'forward');
  const porId = new Map(m.secciones.map((s) => [s.id, s]));
  const intro = m.secciones.find((s) => !hoja.some((b) => b.id === s.id));
  const puntos = hoja.filter((b) => b.tipo === 'punto');
  // Lo que planea para cada punto, que es lo que se ajusta aquí con − y +.
  const minutos = m.secciones.reduce((n, s) => n + (s.minutos || 0), 0);
  const mover = (bid: string, dir: -1 | 1) => actualizarHoja(m.id, moverPunto(hojaDe(m), bid, dir));

  return (
    <ScrollView style={{ backgroundColor: p.fondo }} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Stack.Screen
        options={{
          title: tr('Bosquejo'),
          headerStyle: { backgroundColor: p.fondo },
          headerShadowVisible: false,
          headerTitleAlign: 'left',
          headerTitle: () => <Text style={[styles.kicker, { color: colors.muted }]}>{tr('BOSQUEJO')}</Text>,
        }}
      />
      <Text style={[styles.titulo, { color: colors.text }]}>{tituloDe(m, books)}</Text>
      <Text style={{ color: colors.muted, fontSize: 13.5, marginTop: 6 }}>
        {[
          m.pasaje ? pasajeLabel(m.pasaje, books) : tr(tipoInfo(m.tipo).nombre),
          minutos ? tr('unos {n} minutos', { n: String(minutos) }) : tr('todavía sin escribir'),
          m.terminado ? tr('terminado el {fecha}', { fecha: fechaLarga(m.terminado) }) : '',
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>

      <View style={styles.hoja}>
        {intro && (intro.texto.trim() || intro.paraGrupo) ? (
          <Fila titulo={intro.titulo} minutos={intro.minutos} onMinutos={(n) => ajustarSeccion(m.id, intro.id, { minutos: n })} />
        ) : null}
        {puntos.map((b, i) => {
          const s = porId.get(b.id);
          return (
            <Fila
              key={b.id}
              numero={romano(i + 1)}
              titulo={b.texto.trim() || tr('Punto {n}', { n: String(i + 1) })}
              minutos={s?.minutos ?? 0}
              onMinutos={s ? (n) => ajustarSeccion(m.id, s.id, { minutos: n }) : undefined}
              onSubir={i > 0 ? () => mover(b.id, -1) : undefined}
              onBajar={i < puntos.length - 1 ? () => mover(b.id, 1) : undefined}
            />
          );
        })}
        {!puntos.length && (
          <Text style={{ color: colors.muted, fontFamily: serif, fontSize: 16, lineHeight: 24 }}>
            {tr('Todavía no hay puntos. En la hoja, toca «Punto» para partir el mensaje en partes.')}
          </Text>
        )}
      </View>
      <Boton label={tr('Volver a la hoja')} variante="quieto" tamano="chico" onPress={() => router.back()} style={{ alignSelf: 'flex-start', marginTop: espacio.xs }} />

      <TituloSeccion>{tr('Con lo que escribiste')}</TituloSeccion>
      {/* Como en el boceto: una rejilla de dos columnas, solo texto, separada por rayas finas. */}
      <View style={styles.rejilla}>
        {[
          { t: tr('Presentar'), d: tr('Una parte a la vez, con reloj'), r: `/taller/${m.id}/presentar` },
          { t: tr('Guiar en vivo'), d: tr('Lo siguen en su teléfono'), r: `/vivo?taller=${m.id}` },
          { t: tr('Documento'), d: tr('PDF o Word'), r: `/taller/${m.id}/documento?desde=editor` },
          { t: tr('Escuchar'), d: tr('Para practicar'), r: `/taller/${m.id}/borrador` },
        ].map((c) => (
          <View key={c.r} style={styles.celda}>
            <FilaEnlace titulo={c.t} detalle={c.d} separada plana flecha={false} onPress={() => ir(c.r)} />
          </View>
        ))}
      </View>

      <PublicarEvento m={m} books={books} />
      <RetoDelMensaje m={m} />
      {m.tipo === 'encuentro' && <HojaParaElGrupo m={m} books={books} />}
      <Compartir m={m} books={books} />
      <TituloSeccion>{tr('Qué es')}</TituloSeccion>
      <Segmentos options={TIPOS_HOJA.map((o) => ({ ...o, label: tr(o.label) }))} value={m.tipo} onChange={(t) => actualizarMensaje(m.id, { tipo: t })} />
      <Campo
        label={tr('La idea central, en una frase (opcional)')}
        value={m.tema}
        onChangeText={(tema) => actualizarMensaje(m.id, { tema })}
        placeholder={tr('Dios corre hacia el que vuelve')}
        style={{ marginTop: espacio.m }}
      />


      <View style={{ marginTop: espacio.xl, gap: espacio.s }}>
        {m.terminado ? (
          <Boton label={tr('Ver en Mis sermones')} icono={ScreenIcon} variante="secundario" onPress={() => ir(`/taller/${m.id}/documento`)} ancho />
        ) : (
          <Boton
            label={tr('Darlo por terminado')}
            icono={CheckIcon}
            onPress={() => {
              terminarMensaje(m.id);
              ir(`/taller/${m.id}/documento`);
            }}
            ancho
            testID="terminar"
          />
        )}
        <FilaBotones style={{ justifyContent: 'space-between' }}>
          <Boton
            label={tr('Duplicar')}
            variante="quieto"
            onPress={async () => {
              const copia = await duplicarMensaje(m.id);
              if (copia) navigate(() => router.replace(`/taller/${copia}`), 'forward');
            }}
          />
          <Boton
            label={tr('Borrar')}
            variante="peligro"
            tamano="chico"
            onPress={async () => {
              if (await confirm(tr('¿Borrar este mensaje?'), tr('No se puede deshacer.'), tr('Borrar'))) {
                borrarMensaje(m.id);
                navigate(() => router.replace('/taller'), 'back');
              }
            }}
          />
        </FilaBotones>
      </View>
    </ScrollView>
  );
}

function Fila({
  numero,
  titulo,
  minutos,
  onMinutos,
  onSubir,
  onBajar,
}: {
  numero?: string;
  titulo: string;
  minutos: number;
  onMinutos?: (n: number) => void;
  onSubir?: () => void;
  onBajar?: () => void;
}) {
  const colors = useColors();
  return (
    <View style={[styles.fila, { borderColor: colors.border }]}>
      <Text style={[styles.numero, { color: colors.warm }]}>{numero ? `${numero}.` : ''}</Text>
      <Text style={[styles.filaTitulo, { color: colors.text }]} numberOfLines={2}>
        {titulo}
      </Text>
      {onMinutos && (
        <View style={styles.minutos}>
          <BotonIcono icono={MinusIcon} variante="nada" tamano={30} onPress={() => onMinutos(Math.max(1, minutos - 1))} accessibilityLabel={tr('Un minuto menos')} />
          <Text style={{ color: colors.muted, fontSize: 13, fontVariant: ['tabular-nums'], minWidth: 40, textAlign: 'center' }}>{tr('{n} min', { n: String(minutos) })}</Text>
          <BotonIcono icono={PlusIcon} variante="nada" tamano={30} onPress={() => onMinutos(minutos + 1)} accessibilityLabel={tr('Un minuto más')} />
        </View>
      )}
      {(onSubir || onBajar) && (
        <View style={styles.orden}>
          <BotonIcono icono={ArrowUpIcon} variante="nada" tamano={28} onPress={() => onSubir?.()} accessibilityLabel={tr('Subir el punto')} style={!onSubir && { opacity: 0.3 }} />
          <BotonIcono icono={ArrowDownIcon} variante="nada" tamano={28} onPress={() => onBajar?.()} accessibilityLabel={tr('Bajar el punto')} style={!onBajar && { opacity: 0.3 }} />
        </View>
      )}
    </View>
  );
}

async function compartirTexto(message: string) {
  try {
    await Share.share({ message });
    return false;
  } catch {
    await Clipboard.setStringAsync(message);
    return true;
  }
}

/** Un encuentro: la hoja que ve el grupo, sin las notas del líder, para mandarla a un grupo de Comunidad o por WhatsApp. */
function HojaParaElGrupo({ m, books }: { m: Mensaje; books: Book[] }) {
  const colors = useColors();
  const { usuario, grupos } = useAccount();
  const [elegido, setGrupo] = useState('');
  const [nota, setNota] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  const hoja = hojaDelGrupo(m, books, (d) => dinamica(d)?.nombre);
  const flash = (t: string) => {
    setNota(t);
    setTimeout(() => setNota(null), 2200);
  };
  const grupo = elegido || grupos?.[0]?.id || '';
  return (
    <>
      <TituloSeccion>{tr('Hoja para el grupo')}</TituloSeccion>
      <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20, marginBottom: espacio.xs }}>
        {tr('Lleva las partes, las dinámicas y las preguntas para el grupo. Tus notas no se incluyen.')}
      </Text>
      <Tarjeta>
        {hoja.split('\n').map((line, i) =>
          line.startsWith('## ') ? (
            <Text key={i} style={[styles.hojaTitulo, { color: colors.muted }]}>
              {line.slice(3)}
            </Text>
          ) : line.trim() ? (
            <Text key={i} style={{ color: colors.text, fontSize: 15, lineHeight: 22, fontFamily: i === 0 ? serif : undefined, fontWeight: i === 0 ? '700' : '400' }}>
              {line}
            </Text>
          ) : null,
        )}
      </Tarjeta>
      {usuario && grupos?.length ? (
        <View style={{ gap: espacio.s, marginTop: espacio.s }}>
          <Chips options={grupos.map((g) => ({ value: g.id, label: g.nombre }))} value={grupo} onChange={setGrupo} />
          <Boton
            label={tr('Enviar a mi grupo')}
            onPress={() =>
              run(async () => {
                await api('compartirGuia', { grupo, titulo: tituloDe(m, books), pasaje: pasajeLabel(m.pasaje, books), texto: hoja });
                flash(tr('Enviado. El grupo lo verá en la pestaña «Reunión».'));
              })
            }
            ocupado={busy}
            disabled={!grupo}
          />
          {error ? <TextoError>{error}</TextoError> : null}
        </View>
      ) : (
        <Text style={{ color: colors.muted, fontSize: 14, marginTop: espacio.s }}>{tr('Crea o únete a un grupo en Comunidad para enviarle la hoja.')}</Text>
      )}
      <Boton
        label={tr('Compartir la hoja como texto')}
        variante="contorno"
        onPress={async () => (await compartirTexto(hoja.replace(/^## /gm, ''))) && flash(tr('Copiado. Pégalo en WhatsApp o donde quieras.'))}
        style={{ marginTop: espacio.s }}
      />
      {nota && <Text style={{ color: colors.warm, fontWeight: '600', marginTop: espacio.xs }}>{nota}</Text>}
    </>
  );
}

function Compartir({ m, books }: { m: Mensaje; books: Book[] }) {
  const colors = useColors();
  const [nota, setNota] = useState<string | null>(null);
  const flash = (t: string) => {
    setNota(t);
    setTimeout(() => setNota(null), 2200);
  };
  return (
    <>
      <TituloSeccion>{tr('Compartir')}</TituloSeccion>
      <FilaBotones>
        <Boton label={tr('Compartir texto')} variante="contorno" onPress={async () => (await compartirTexto(comoTexto(m, books))) && flash(tr('Copiado. Pégalo en WhatsApp o donde quieras.'))} />
        <Boton
          label={tr('Copiar')}
          variante="contorno"
          onPress={async () => {
            await Clipboard.setStringAsync(comoTexto(m, books));
            flash(tr('Copiado.'));
          }}
        />
      </FilaBotones>
      {nota && <Text style={{ color: colors.warm, fontWeight: '600', marginTop: espacio.xs }}>{nota}</Text>}
    </>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 80, maxWidth: 720, width: '100%', alignSelf: 'center' },
  kicker: { fontSize: 11, fontWeight: '600', letterSpacing: 1.5 },
  titulo: { fontFamily: serif, fontSize: 30, lineHeight: 36, fontWeight: '400', letterSpacing: -0.3 },
  hoja: { marginTop: espacio.l },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  numero: { fontFamily: serif, fontStyle: 'italic', fontSize: 15, width: 30 },
  filaTitulo: { flex: 1, fontFamily: serif, fontSize: 18, lineHeight: 24, fontWeight: '400' },
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 },
  celda: { width: '47%', flexGrow: 1 },
  minutos: { flexDirection: 'row', alignItems: 'center' },
  orden: { flexDirection: 'row', gap: 4 },
  hojaTitulo: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', marginTop: 12, marginBottom: 4 },
});
