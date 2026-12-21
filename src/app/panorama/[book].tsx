// /panorama/genesis: el libro «de un vistazo», la misma introducción que Zarza publica en redes.
// Ficha (autor, época, extensión, palabra clave), el versículo que lo resume en la versión que lees,
// cómo está armado (cada parte abre su capítulo), una tabla para guardar y «casi nadie lo nota».
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { TreeIcon } from '@/components/Avatar';
import { FilaEnlace } from '@/components/ds';
import { BarraPartes, tonoDe } from '@/components/Panorama';
import { Button } from '@/components/comunidad/ui';
import { ChevronRightIcon, ClockIcon, CompassIcon, PencilIcon, PlansIcon, BooksIcon } from '@/components/icons';
import { Book, Version, getBooks, getChapter, getVersions } from '@/lib/data';
import { panoramaDe } from '@/lib/panoramas';
import { PLANS } from '@/lib/planesCatalogo';
import { bookIdFromParam, chapterHref, verseHref } from '@/lib/routes';
import { Colors, serif, useColors, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';

import { t as tr } from '@/lib/i18n';
export default function PanoramaScreen() {
  const params = useLocalSearchParams<{ book: string }>();
  const bookId = bookIdFromParam(params.book);
  const panorama = panoramaDe(bookId);
  const colors = useColors();
  const { settings } = useSettings();
  const { width } = useWindowDimensions();
  const ancho = width >= 760;
  const [books, setBooks] = useState<Book[]>([]);
  const [versiones, setVersiones] = useState<Version[]>([]);
  const [clave, setClave] = useState<{ texto: string; version: string } | null>(null);

  useEffect(() => {
    getBooks().then(setBooks).catch(() => {});
    getVersions().then(setVersiones).catch(() => {});
  }, []);

  // El versículo clave en la versión que la persona lee; si no se puede (sin conexión, sin licencia), en RV1909.
  useEffect(() => {
    if (!panorama) return;
    const { capitulo, versiculo, hasta } = panorama.clave;
    const tomar = (vs: [number, string, string?][]) =>
      vs.filter(([n]) => n >= versiculo && n <= (hasta ?? versiculo)).map(([, t]) => t).join(' ');
    getChapter(bookId, capitulo, settings.version)
      .then((vs) => setClave({ texto: tomar(vs), version: settings.version }))
      .catch(() =>
        getChapter(bookId, capitulo)
          .then((vs) => setClave({ texto: tomar(vs), version: 'rv1909' }))
          .catch(() => setClave(null)),
      );
  }, [bookId, panorama, settings.version]);

  const book = books.find((b) => b.id === bookId);
  const nombre = book?.name ?? '';
  const ir = (href: string) => navigate(() => router.push(href as never), 'forward');

  if (!panorama) {
    return (
      <View style={[styles.vacio, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ title: tr('De un vistazo') }} />
        <Text style={{ color: colors.muted, fontSize: 15 }}>{tr('Todavía no tenemos la introducción de este libro.')}</Text>
      </View>
    );
  }

  const posicion = books.findIndex((b) => b.id === bookId) + 1;
  const plan = PLANS.find((p) => p.spec.length === 1 && p.spec[0][0] === bookId && p.spec[0][1] === undefined);
  const planHref = `/planes/${plan?.id ?? `libro-${bookId}`}`;
  const sigla = versiones.find((v) => v.id === clave?.version)?.abbr ?? (clave?.version === 'rv1909' ? 'RV1909' : '');
  const p = panorama;
  const cita = `${nombre} ${p.clave.capitulo}:${p.clave.versiculo}${p.clave.hasta ? `–${p.clave.hasta}` : ''}`;

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={[styles.pagina, ancho && styles.paginaAncha]}>
      <Stack.Screen options={{ title: nombre ? `${nombre}, de un vistazo` : tr('De un vistazo') }} />

      {/* Portada */}
      <View style={styles.portada}>
        <Text
          style={[styles.fantasma, { color: colors.text, fontFamily: serif }]}
          accessibilityElementsHidden
          importantForAccessibility="no"
        >
          {p.palabra.original}
        </Text>
        <View style={styles.kickerFila}>
          <CompassIcon color={colors.warm} size={14} strokeWidth={2} />
          <Text style={[styles.kicker, { color: colors.warm }]}>
            PANORAMA{posicion > 0 ? tr(' · LIBRO {posicion} DE 66', { posicion }) : ''}
          </Text>
        </View>
        <Text style={[styles.titulo, { color: colors.text, fontFamily: serif }]} accessibilityRole="header">
          {nombre},{'\n'}
          <Text style={{ fontStyle: 'italic', color: colors.warm }}>{tr('de un vistazo')}</Text>
        </Text>
        <Text style={[styles.lema, { color: colors.muted }]}>{p.lema}</Text>
      </View>

      {/* Ficha */}
      <View style={[styles.ficha, ancho && styles.fichaAncha]}>
        <Dato colors={colors} icono={PencilIcon} etiqueta="Autor" valor={p.autor.valor} detalle={p.autor.detalle} ancho={ancho} />
        <Dato colors={colors} icono={ClockIcon} etiqueta={p.fecha.etiqueta} valor={p.fecha.valor} detalle={p.fecha.detalle} ancho={ancho} />
        <Dato colors={colors} icono={BooksIcon} etiqueta="Extensión" valor={p.extension.valor} detalle={p.extension.detalle} ancho={ancho} />
        <View style={[styles.dato, ancho && styles.datoAncho, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.datoEtiqueta, { color: colors.muted }]}>{p.palabra.etiqueta.toUpperCase()}</Text>
          <Text style={[styles.original, { color: colors.warm, fontFamily: serif }]}>{p.palabra.original}</Text>
          <Text style={[styles.datoValor, { color: colors.text }]}>
            {p.palabra.translit} · «{p.palabra.significado}»
          </Text>
          <Text style={[styles.datoDetalle, { color: colors.muted }]}>{p.palabra.detalle}</Text>
        </View>
      </View>

      {/* Versículo clave */}
      <Pressable
        onPress={() => ir(verseHref(bookId, p.clave.capitulo, p.clave.versiculo))}
        style={({ pressed }) => [styles.clave, { backgroundColor: colors.warmSoft }, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
        accessibilityLabel={tr('{etiqueta}: {cita}. Abrir en el lector', { etiqueta: p.clave.etiqueta, cita })}
      >
        <Text style={[styles.claveEtiqueta, { color: colors.warm }]}>{p.clave.etiqueta.toUpperCase()}</Text>
        <Text style={[styles.claveTexto, { color: colors.text, fontFamily: serif }]}>{clave?.texto ? `«${clave.texto}»` : ' '}</Text>
        <View style={styles.claveCita}>
          <Text style={[styles.claveRef, { color: colors.muted }]}>
            {cita}
            {sigla ? ` · ${sigla}` : ''}
          </Text>
          <ChevronRightIcon color={colors.muted} size={15} strokeWidth={2.2} />
        </View>
      </Pressable>

      {/* Cómo está armado */}
      <Titulo colors={colors} titulo={tr('Cómo está armado')} sub={`${p.extension.valor}, ${p.partes.length} partes`} />
      <BarraPartes partes={p.partes} colors={colors} alto={12} />
      <View style={{ marginTop: 6 }}>
        {p.partes.map((parte, i) => (
          <Pressable
            key={i}
            onPress={() => ir(chapterHref(bookId, parte.desde))}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
              styles.parte,
              i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
              (pressed || hovered) && { backgroundColor: colors.accentSoft },
            ]}
            accessibilityRole="button"
            accessibilityLabel={tr('{titulo}, capítulos {rango}. {texto} Leer desde el capítulo {desde}', { titulo: parte.titulo, rango: parte.rango, texto: parte.texto, desde: parte.desde })}
          >
            <View style={[styles.muestra, { backgroundColor: colors.warm, opacity: tonoDe(i) }]} />
            <View style={{ flex: 1 }}>
              <View style={styles.parteCabeza}>
                <Text style={[styles.parteTitulo, { color: colors.text, fontFamily: serif }]}>{parte.titulo}</Text>
                <Text style={[styles.parteRango, { color: colors.muted }]}>{parte.rango}</Text>
              </View>
              <Text style={[styles.parteTexto, { color: colors.muted }]}>{parte.texto}</Text>
            </View>
            <ChevronRightIcon color={colors.muted} size={15} strokeWidth={2} />
          </Pressable>
        ))}
      </View>

      {/* Tabla para guardar */}
      <Titulo colors={colors} titulo={p.tabla.titulo} sub={p.tabla.subtitulo} />
      <View style={[styles.tabla, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {p.tabla.filas.map((f, i) => (
          <Pressable
            key={i}
            onPress={() => ir(verseHref(bookId, f.cita[0], f.cita[1]))}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
              styles.fila,
              i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
              (pressed || hovered) && { backgroundColor: colors.accentSoft },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`${f.titulo}. ${f.detalle}. ${nombre} ${f.etiqueta}`}
          >
            <Text style={[styles.filaN, { color: colors.warm, fontFamily: serif }]}>{i + 1}</Text>
            <View style={{ flex: 1 }}>
              <Text style={[styles.filaTitulo, { color: colors.text }]}>{f.titulo}</Text>
              <Text style={[styles.filaDetalle, { color: colors.muted }]}>{f.detalle}</Text>
            </View>
            <Text style={[styles.filaRef, { color: colors.muted }]}>{f.etiqueta}</Text>
          </Pressable>
        ))}
      </View>

      {/* Casi nadie lo nota */}
      <View style={[styles.nota, { borderColor: colors.warm }]}>
        <Text style={[styles.claveEtiqueta, { color: colors.warm }]}>{tr('CASI NADIE LO NOTA')}</Text>
        <Text style={[styles.notaTitulo, { color: colors.text, fontFamily: serif }]}>{p.nota.titulo}</Text>
        <Text style={[styles.notaTexto, { color: colors.text }]}>{p.nota.texto}</Text>
      </View>

      {/* Para seguir explorando: árboles familiares y otras pantallas de la app */}
      {p.enlaces && (
        <>
          <Titulo colors={colors} titulo={p.enlaces.titulo} sub={p.enlaces.subtitulo} />
          <View style={[styles.tabla, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {p.enlaces.filas.map((f, i) => (
              <FilaEnlace key={f.ruta} titulo={f.titulo} detalle={f.detalle} icono={TreeIcon} separada={i > 0} onPress={() => ir(f.ruta)} />
            ))}
          </View>
        </>
      )}

      {/* Empezar */}
      <View style={[styles.acciones, ancho && styles.accionesAnchas]}>
        <Button label={`Empezar a leer ${nombre}`} onPress={() => ir(chapterHref(bookId, 1))} style={ancho ? { flex: 1 } : undefined} />
        <Button label={tr('Leerlo con un plan')} icon={PlansIcon} kind="outline" onPress={() => ir(planHref)} style={ancho ? { flex: 1 } : undefined} />
      </View>
      <Text style={[styles.credito, { color: colors.muted }]}>
        {tr('Introducción preparada por Zarza con fuentes evangélicas. Las fechas antiguas son aproximadas.')}
      </Text>
    </ScrollView>
  );
}

function Titulo({ colors, titulo, sub }: { colors: Colors; titulo: string; sub?: string }) {
  return (
    <View style={styles.seccion}>
      <Text style={[styles.seccionTitulo, { color: colors.text, fontFamily: serif }]} accessibilityRole="header">
        {titulo}
      </Text>
      {sub ? <Text style={[styles.seccionSub, { color: colors.muted }]}>{sub}</Text> : null}
    </View>
  );
}

function Dato({
  colors,
  icono: Icono,
  etiqueta,
  valor,
  detalle,
  ancho,
}: {
  colors: Colors;
  icono: typeof PencilIcon;
  etiqueta: string;
  valor: string;
  detalle: string;
  ancho: boolean;
}) {
  return (
    <View style={[styles.dato, ancho && styles.datoAncho, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.kickerFila}>
        <Icono color={colors.muted} size={13} strokeWidth={2} />
        <Text style={[styles.datoEtiqueta, { color: colors.muted, marginBottom: 0 }]}>{etiqueta.toUpperCase()}</Text>
      </View>
      <Text style={[styles.datoValor, { color: colors.text, marginTop: 8 }]}>{valor}</Text>
      <Text style={[styles.datoDetalle, { color: colors.muted }]}>{detalle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  vacio: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  pagina: { padding: 20, paddingBottom: 56 },
  paginaAncha: { maxWidth: 760, width: '100%', alignSelf: 'center', paddingHorizontal: 32, paddingTop: 36 },
  portada: { paddingTop: 12, paddingBottom: 22, overflow: 'hidden' },
  fantasma: { position: 'absolute', right: -6, top: -14, fontSize: 120, opacity: 0.06, fontWeight: '700' },
  kickerFila: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kicker: { fontSize: 11.5, fontWeight: '800', letterSpacing: 1.4 },
  titulo: { fontSize: 38, lineHeight: 44, fontWeight: '600', marginTop: 10 },
  lema: { fontSize: 16, lineHeight: 24, marginTop: 12, maxWidth: 560 },
  ficha: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  fichaAncha: { gap: 12 },
  dato: { flexBasis: '47%', flexGrow: 1, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 14 },
  datoAncho: { flexBasis: '23%' },
  datoEtiqueta: { fontSize: 10.5, fontWeight: '800', letterSpacing: 1, marginBottom: 4 },
  datoValor: { fontSize: 15, fontWeight: '700', lineHeight: 20 },
  datoDetalle: { fontSize: 12.5, lineHeight: 17, marginTop: 4 },
  original: { fontSize: 26, lineHeight: 34, marginTop: 2, textAlign: 'left', writingDirection: 'ltr' },
  clave: { borderRadius: 18, padding: 20, marginTop: 14 },
  claveEtiqueta: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  claveTexto: { fontSize: 20, lineHeight: 30, marginTop: 10, fontStyle: 'italic' },
  claveCita: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 10 },
  claveRef: { fontSize: 13, fontWeight: '600' },
  seccion: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginTop: 34, marginBottom: 12 },
  seccionTitulo: { fontSize: 22, fontWeight: '600', flexShrink: 1 },
  seccionSub: { fontSize: 13 },
  parte: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 10 },
  muestra: { width: 6, alignSelf: 'stretch', borderRadius: 3 },
  parteCabeza: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  parteTitulo: { fontSize: 17, fontWeight: '600', flexShrink: 1 },
  parteRango: { fontSize: 12.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  parteTexto: { fontSize: 14, lineHeight: 20, marginTop: 2 },
  tabla: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, overflow: 'hidden' },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 14 },
  filaN: { width: 20, fontSize: 16, textAlign: 'center' },
  filaTitulo: { fontSize: 15, fontWeight: '600' },
  filaDetalle: { fontSize: 13, marginTop: 1 },
  filaRef: { fontSize: 12.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  nota: { borderLeftWidth: 3, paddingLeft: 16, paddingVertical: 4, marginTop: 34 },
  notaTitulo: { fontSize: 21, lineHeight: 27, fontWeight: '600', marginTop: 8 },
  notaTexto: { fontSize: 15.5, lineHeight: 24, marginTop: 8 },
  acciones: { gap: 10, marginTop: 34 },
  accionesAnchas: { flexDirection: 'row' },
  credito: { fontSize: 12, textAlign: 'center', marginTop: 18 },
});
