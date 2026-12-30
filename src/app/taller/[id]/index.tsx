// La hoja libre del Taller (Mike, 2026-12-28: «una hoja en blanco y empezar bocetos, y dar la opción para preguntar y
// copiar, introducir dentro de esa hoja»). Se escribe de corrido sobre una página de papel; la barra flotante pone un
// punto, un versículo, una nota o lo que se trae de Zarza, y «Pregunta» abre la IA con las fuentes. El bosquejo, el
// documento, Presentar y lo demás salen de lo escrito (/taller/<id>/bosquejo).
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';

import { BarraFlotante, Boton, BotonIcono, Campo, FilaEnlace, Ventana, espacio, papel, tipo } from '@/components/ds';
import {
  BooksIcon,
  InterlinearIcon,
  CloseIcon,
  CommentaryIcon,
  LecternIcon,
  MegaphoneIcon,
  NotaIcon,
  PeopleIcon,
  PlusIcon,
  PuntoIcon,
  SparkIcon,
  VersoIcon,
  type IconProps,
} from '@/components/icons';
import BuscarPasaje from '@/components/taller/BuscarPasaje';
import { DinamicaPicker } from '@/components/taller/Dinamicas';
import PreguntaHoja from '@/components/taller/PreguntaHoja';
import { Book, getBooks } from '@/lib/data';
import { dinamica } from '@/lib/dinamicas';
import { type Bloque, type TipoBloque, bloque, insertar, puntosDe, romano } from '@/lib/hoja';
import { versiculoParaHoja } from '@/lib/hojaVersiculo';
import { t as tr } from '@/lib/i18n';
import { type Pasaje, actualizarHoja, actualizarMensaje, hojaDe, pasajeLabel, tipoInfo, useTaller } from '@/lib/taller';
import { useTecladoPanel, useTecladoPantalla } from '@/lib/teclado';
import { serif, useColors, useSettings } from '@/lib/theme';
import { tocar } from '@/lib/toques';
import { navigate } from '@/lib/transition';

type Traer = { despuesDe: string | null };

/** En el navegador un campo de varias líneas empieza con dos filas de alto: aquí empieza con una. */
const UNA_LINEA = Platform.OS === 'web' ? { numberOfLines: 1 } : {};

/**
 * En el navegador el campo no crece solo con lo escrito: se mide su contenido y se le da ese alto, para que la hoja
 * se lea entera, como una página. En el teléfono el campo ya crece por sí mismo.
 */
function useAltoWeb() {
  const [alto, setAlto] = useState<number>();
  if (Platform.OS !== 'web') return { medir: {}, alto: undefined };
  return {
    medir: { onContentSizeChange: (e: { nativeEvent: { contentSize: { height: number } } }) => setAlto(e.nativeEvent.contentSize.height) },
    alto: alto ? { height: alto } : undefined,
  };
}

export default function HojaScreen() {
  const { id, paso } = useLocalSearchParams<{ id: string; paso?: string }>();
  const colors = useColors();
  const altoTitulo = useAltoWeb();
  const { settings } = useSettings();
  const p = papel(colors);
  const { mensajes, ready } = useTaller();
  const m = mensajes.find((x) => x.id === id);
  const [books, setBooks] = useState<Book[]>([]);
  // La hoja se lee una vez al abrir; los mensajes de antes llegan convertidos desde sus secciones (con ids nuevos, por
  // eso no se vuelve a armar en cada render).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const inicial = useMemo(() => (m ? hojaDe(m) : null), [m?.id, ready]);
  const [editada, setHoja] = useState<Bloque[] | null>(null);
  const hoja = editada ?? inicial;
  const [foco, setFoco] = useState<string | null>(null);
  const [traer, setTraer] = useState<Traer | null>(null);
  const [verso, setVerso] = useState<Traer | null>(null);
  const [dinamicaPara, setDinamicaPara] = useState<Traer | null>(null);
  const [elegirPasaje, setElegirPasaje] = useState(false);
  const [pregunta, setPregunta] = useState<{ abierta: boolean; pedida: string | null }>({ abierta: false, pedida: null });
  const refs = useRef(new Map<string, ComponentRef<typeof TextInput>>());
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const { width } = useWindowDimensions();
  const ancho = width >= 1024;
  const teclado = useTecladoPantalla();

  useEffect(() => {
    getBooks().then(setBooks).catch(() => {});
  }, []);

  // «Presentar» desde Mis sermones o un evento: lo que sale de la hoja está en el bosquejo.
  useEffect(() => {
    if (m && (paso === 'compartir' || paso === 'documento')) router.replace(`/taller/${m.id}/bosquejo`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m?.id, paso]);

  useEffect(() => {
    if (m) tocar('taller', 'abrir');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m?.id]);

  const enfocar = (bid: string) => setTimeout(() => refs.current.get(bid)?.focus(), 60);

  const guardar = (next: Bloque[]) => {
    setHoja(next);
    if (m) actualizarHoja(m.id, next);
  };
  const cambiar = (bid: string, patch: Partial<Bloque>) => hoja && guardar(hoja.map((b) => (b.id === bid ? { ...b, ...patch } : b)));
  const poner = (despuesDe: string | null, nuevos: Bloque[], enfocarEn?: Bloque) => {
    if (!hoja) return;
    guardar(insertar(hoja, despuesDe, nuevos));
    const destino = enfocarEn ?? nuevos.find((b) => b.tipo !== 'dinamica');
    if (destino) {
      setFoco(destino.id);
      enfocar(destino.id);
    }
  };
  // Después de un punto o un versículo sigue una línea para escribir.
  const conLinea = (b: Bloque) => (b.tipo === 'punto' || b.tipo === 'versiculo' || b.tipo === 'dinamica' ? [b, bloque('texto')] : [b]);
  const nuevo = (t: TipoBloque, texto = '') => {
    tocar('taller', `hoja-${t === 'punto' ? 'punto' : t === 'nota' ? 'nota' : 'traer'}`);
    const b = bloque(t, texto);
    poner(foco, conLinea(b), b);
  };
  const borrar = (bid: string) => {
    if (!hoja || hoja.length <= 1) return;
    const i = hoja.findIndex((b) => b.id === bid);
    const next = hoja.filter((b) => b.id !== bid);
    guardar(next);
    const antes = next[Math.max(0, i - 1)];
    if (antes) {
      setFoco(antes.id);
      enfocar(antes.id);
    }
  };

  const traerVersiculo = async (pas: Pasaje, despuesDe: string | null) => {
    tocar('taller', 'hoja-versiculo');
    const b = await versiculoParaHoja(pas, books, settings.version);
    poner(despuesDe, conLinea(b));
    if (m && !m.pasaje) actualizarMensaje(m.id, { pasaje: pas });
  };

  const abrirPregunta = (pedida: string | null = null) => {
    tocar('taller', 'ia');
    setPregunta({ abierta: true, pedida });
  };

  // El número del punto donde está el cursor (o el último), para decir dónde cae lo que se trae.
  const puntoNumero = useMemo(() => {
    if (!hoja) return 0;
    const i = foco ? hoja.findIndex((b) => b.id === foco) : hoja.length - 1;
    return hoja.slice(0, i + 1).filter((b) => b.tipo === 'punto').length;
  }, [hoja, foco]);

  const puntoActual = useMemo(() => {
    if (!hoja) return undefined;
    const i = foco ? hoja.findIndex((b) => b.id === foco) : hoja.length - 1;
    for (let k = i; k >= 0; k--) if (hoja[k]?.tipo === 'punto') return hoja[k].texto.trim() || undefined;
    return undefined;
  }, [hoja, foco]);

  if (!ready || (m && !hoja)) return <ActivityIndicator color={colors.accent} style={{ marginTop: 60 }} />;
  if (!m || !hoja) {
    return (
      <View style={{ padding: 20 }}>
        <Stack.Screen options={{ title: tr('Taller') }} />
        <Text style={{ color: colors.text, fontSize: 16 }}>{tr('Este mensaje ya no existe en este dispositivo.')}</Text>
        <Boton label={tr('Volver al Taller')} variante="contorno" onPress={() => router.replace('/taller')} style={{ marginTop: 16, alignSelf: 'flex-start' }} />
      </View>
    );
  }

  // Como en un procesador de texto: cuántas palabras lleva la hoja.
  const palabras = hoja.reduce((n, b) => n + (b.texto.match(/\S+/g)?.length ?? 0), 0);
  const kicker = [tr(tipoInfo(m.tipo).nombre), m.pasaje ? pasajeLabel(m.pasaje, books) : ''].filter(Boolean).join(' · ').toUpperCase();
  const abrirBosquejo = () => {
    tocar('taller', 'hoja-bosquejo');
    navigate(() => router.push(`/taller/${m.id}/bosquejo`), 'forward');
  };
  let puntoN = 0;

  const pagina = (
    <ScrollView
      ref={scroll}
      style={{ flex: 1 }}
      contentContainerStyle={[styles.lienzo, { paddingBottom: 140 + teclado }]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.pagina, { backgroundColor: p.pagina, borderColor: colors.border }, p.sombra]}>
        <Pressable onPress={() => setElegirPasaje(true)} accessibilityRole="button" accessibilityHint={tr('Elegir o cambiar el pasaje')} hitSlop={6}>
          <Text style={[styles.kicker, { color: m.pasaje ? colors.warm : colors.muted }]}>{m.pasaje ? kicker : `${kicker} · ${tr('ELEGIR PASAJE')}`}</Text>
        </Pressable>
        <TextInput
          value={m.titulo}
          onChangeText={(titulo) => actualizarMensaje(m.id, { titulo })}
          placeholder={tr('Título')}
          placeholderTextColor={colors.muted}
          style={[styles.titulo, { color: colors.text }, altoTitulo.alto]}
          multiline
          {...UNA_LINEA}
          {...altoTitulo.medir}
          accessibilityLabel={tr('Título del mensaje')}
        />
        {!!m.situacion?.trim() && (
          <View style={[styles.situacion, { borderColor: colors.border }]}>
            <Text style={[styles.etiquetaBloque, { color: colors.muted }]}>{tr('LO QUE QUERÍAS TRATAR')}</Text>
            <Text style={{ color: colors.muted, fontFamily: serif, fontSize: 15, lineHeight: 22, fontStyle: 'italic' }}>{m.situacion.trim()}</Text>
          </View>
        )}
        {hoja.map((b, i) => {
          if (b.tipo === 'punto') puntoN++;
          return (
            <BloqueVista
              key={b.id}
              b={b}
              n={puntoN}
              solo={hoja.length === 1}
              primero={i === 0}
              refs={refs}
              onChange={(texto) => {
                if (b.tipo === 'texto' && texto === '/') {
                  setTraer({ despuesDe: b.id });
                  return;
                }
                cambiar(b.id, { texto });
              }}
              onFocus={() => setFoco(b.id)}
              onBorrar={() => borrar(b.id)}
              onCita={(cita) => cambiar(b.id, { cita })}
            />
          );
        })}
      </View>
      <Text style={[styles.pie, { color: colors.muted }]}>{tr('Escribe «/» al empezar una línea para traer algo de Zarza.')}</Text>
    </ScrollView>
  );

  const barra = (
    <BarraFlotante
      style={[styles.barra, { bottom: 22 + teclado }]}
      herramientas={[
        { icono: PuntoIcon, label: tr('Punto'), onPress: () => nuevo('punto'), testID: 'hoja-punto' },
        { icono: VersoIcon, label: tr('Versículo'), onPress: () => setVerso({ despuesDe: foco }), testID: 'hoja-versiculo' },
        { icono: NotaIcon, label: tr('Nota'), onPress: () => nuevo('nota'), testID: 'hoja-nota' },
        { icono: PlusIcon, label: tr('Traer'), onPress: () => setTraer({ despuesDe: foco }), testID: 'hoja-traer' },
      ]}
      principal={ancho ? undefined : { icono: SparkIcon, label: tr('Pregunta'), onPress: () => abrirPregunta(), testID: 'hoja-pregunta' }}
    />
  );

  const panelPregunta = (
    <PreguntaHoja
      mensaje={m}
      punto={puntoActual}
      pregunta={pregunta.pedida}
      onInsertar={(bloques) => {
        poner(foco, bloques);
        if (!ancho) setPregunta({ abierta: false, pedida: null });
      }}
      onElegirPasaje={() => setElegirPasaje(true)}
      onClose={() => setPregunta({ abierta: false, pedida: null })}
      sobre={m.pasaje ? pasajeLabel(m.pasaje, books) : undefined}
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: p.fondo }}>
      <Stack.Screen
        options={{
          title: '',
          headerStyle: { backgroundColor: p.fondo },
          headerShadowVisible: false,
          headerTitleAlign: 'center',
          headerTitle: () => (
            <Text style={{ color: colors.muted, fontSize: 12 }}>
              {tr('Guardado')}
              {palabras ? ` · ${palabras === 1 ? tr('1 palabra') : tr('{n} palabras', { n: palabras.toLocaleString('es') })}` : ''}
            </Text>
          ),
          headerRight: () => <Boton label={tr('Bosquejo')} variante="quieto" tamano="chico" onPress={abrirBosquejo} style={{ marginRight: 4 }} testID="abrir-bosquejo" />,
        }}
      />
      {ancho ? (
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <Esquema hoja={hoja} onIr={(bid) => enfocar(bid)} onBosquejo={abrirBosquejo} />
          <View style={{ flex: 1 }}>
            {pagina}
            {barra}
          </View>
          <View style={[styles.lateral, { borderColor: colors.border }]}>{panelPregunta}</View>
        </View>
      ) : (
        <>
          {pagina}
          {barra}
        </>
      )}

      {!ancho && pregunta.abierta && (
        <HojaQueSube onClose={() => setPregunta({ abierta: false, pedida: null })}>{panelPregunta}</HojaQueSube>
      )}

      {traer && (
        <TraerVentana
          tipo={m.tipo}
          enPunto={puntoNumero}
          onClose={() => setTraer(null)}
          onBuscar={(texto) => {
            setTraer(null);
            abrirPregunta(texto);
          }}
          onElegir={(que) => {
            const donde = traer.despuesDe;
            setTraer(null);
            if (que === 'versiculo') setVerso({ despuesDe: donde });
            else if (que === 'dinamica') setDinamicaPara({ despuesDe: donde });
            else if (que === 'pregunta' || que === 'anuncio' || que === 'nota') {
              tocar('taller', 'hoja-traer');
              const b = bloque(que);
              poner(donde, [b], b);
            } else abrirPregunta(PEDIDOS[que]);
          }}
        />
      )}

      {(verso || elegirPasaje) && (
        <Ventana
          onClose={() => {
            setVerso(null);
            setElegirPasaje(false);
          }}
        >
          <Text style={[tipo.titulo, { color: colors.text, marginBottom: espacio.s }]}>{verso ? tr('Traer un versículo') : tr('El pasaje del mensaje')}</Text>
          <BuscarPasaje
            books={books}
            pasaje={m.pasaje}
            onElegir={(pas) => {
              if (verso) {
                const donde = verso.despuesDe;
                setVerso(null);
                traerVersiculo(pas, donde);
              } else {
                setElegirPasaje(false);
                actualizarMensaje(m.id, { pasaje: pas });
              }
            }}
          />
        </Ventana>
      )}

      {dinamicaPara && (
        <DinamicaPicker
          onClose={() => setDinamicaPara(null)}
          onPick={(d) => {
            const donde = dinamicaPara.despuesDe;
            setDinamicaPara(null);
            tocar('taller', 'hoja-traer');
            poner(donde, conLinea(bloque('dinamica', '', { dinamica: d.id })));
          }}
        />
      )}
    </View>
  );
}

/** Lo que «Traer» y «/» le piden a la IA: la palabra del original, un comentario, un sermón clásico. */
const PEDIDOS = {
  original: '¿Qué palabra del hebreo o del griego de este pasaje vale la pena explicar en mi mensaje, y qué aporta?',
  comentario: '¿Qué dicen los comentarios de este pasaje que me sirva para lo que estoy escribiendo?',
  clasico: '¿Cómo predicaron este pasaje los predicadores clásicos? Dame una idea o una imagen que pueda usar.',
  diario: '¿Qué de lo que escribí en mi devocional sobre este pasaje me puede servir aquí?',
} as const;
type Pedido = keyof typeof PEDIDOS;
type QueTraer = 'versiculo' | 'pregunta' | 'dinamica' | 'anuncio' | 'nota' | Pedido;

function TraerVentana({
  tipo: t,
  enPunto,
  onElegir,
  onBuscar,
  onClose,
}: {
  tipo: string;
  enPunto: number;
  onElegir: (q: QueTraer) => void;
  onBuscar: (texto: string) => void;
  onClose: () => void;
}) {
  const colors = useColors();
  const [busca, setBusca] = useState('');
  const filas: { q: QueTraer; icono: (p: IconProps) => React.ReactNode; titulo: string; detalle: string }[] = [
    { q: 'versiculo', icono: BooksIcon, titulo: tr('Versículo'), detalle: tr('De cualquier versión, con su cita') },
    { q: 'original', icono: InterlinearIcon, titulo: tr('Palabra original'), detalle: tr('Del hebreo o del griego, explicada') },
    { q: 'comentario', icono: CommentaryIcon, titulo: tr('Comentario'), detalle: tr('Lo que dicen los comentarios del pasaje') },
    { q: 'clasico', icono: LecternIcon, titulo: tr('Sermón clásico'), detalle: tr('Cómo lo predicaron antes') },
    { q: 'pregunta', icono: PeopleIcon, titulo: tr('Pregunta para el grupo'), detalle: tr('La ven todos al presentar') },
    ...(t === 'sermon' ? [] : [{ q: 'dinamica' as const, icono: PeopleIcon, titulo: tr('Dinámica'), detalle: tr('Del catálogo, sin materiales') }]),
    { q: 'diario', icono: NotaIcon, titulo: tr('De mi diario'), detalle: tr('Lo que escribiste en Medita y Vive') },
    { q: 'anuncio', icono: MegaphoneIcon, titulo: tr('Anuncio'), detalle: tr('Va al final, al presentar') },
  ];
  const buscar = () => {
    const q = busca.trim();
    if (q) onBuscar(q);
  };
  return (
    <Ventana onClose={onClose} abajo cerrar={false}>
      <Text style={[styles.kicker, { color: colors.warm }]}>{enPunto ? tr('EN EL PUNTO {n}', { n: romano(enPunto) }) : tr('EN LA HOJA')}</Text>
      <Text style={[styles.traerTitulo, { color: colors.text }]}>{tr('Traer a la hoja')}</Text>
      <Campo
        value={busca}
        onChangeText={setBusca}
        placeholder={tr('Una cita, una palabra o un tema')}
        onSubmitEditing={buscar}
        returnKeyType="search"
        accessibilityLabel={tr('Buscar qué traer')}
        style={{ marginTop: espacio.s, marginBottom: espacio.xs }}
      />
      <View>
        {filas.map((f, i) => (
          <FilaEnlace key={f.q} titulo={f.titulo} detalle={f.detalle} icono={f.icono} circulo flecha={false} separada={i > 0} onPress={() => onElegir(f.q)} />
        ))}
      </View>
      <Text style={{ color: colors.muted, fontSize: 12.5, textAlign: 'center', marginTop: espacio.s }}>{tr('En el computador, escribe «/» en la hoja.')}</Text>
    </Ventana>
  );
}

/** El panel «Pregunta» en el teléfono: sube desde abajo sobre la hoja. */
function HojaQueSube({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  const colors = useColors();
  const teclado = useTecladoPanel();
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <View style={styles.fondo}>
        <Pressable style={{ height: '12%', minHeight: 40 }} onPress={onClose} accessibilityLabel={tr('Cerrar')} />
        <View style={[styles.sube, { backgroundColor: colors.background, borderColor: colors.border, paddingBottom: teclado }]}>{children}</View>
      </View>
    </Modal>
  );
}

/** En el computador, a la izquierda: los puntos de la hoja para ir a cada uno, y el bosquejo. */
function Esquema({ hoja, onIr, onBosquejo }: { hoja: Bloque[]; onIr: (id: string) => void; onBosquejo: () => void }) {
  const colors = useColors();
  const puntos = puntosDe(hoja);
  return (
    <View style={[styles.esquema, { borderColor: colors.border }]}>
      <Text style={[styles.kicker, { color: colors.muted }]}>{tr('BOSQUEJO')}</Text>
      {puntos.length ? (
        puntos.map((b, i) => (
          <Pressable key={b.id} onPress={() => onIr(b.id)} accessibilityRole="button" style={styles.esquemaFila}>
            <Text style={{ fontFamily: serif, fontWeight: '700', color: colors.muted, width: 26 }}>{romano(i + 1)}.</Text>
            <Text style={{ color: colors.text, fontSize: 14.5, flex: 1 }} numberOfLines={2}>
              {b.texto.trim() || tr('Punto sin título')}
            </Text>
          </Pressable>
        ))
      ) : (
        <Text style={{ color: colors.muted, fontSize: 13.5, lineHeight: 19, marginTop: espacio.xs }}>{tr('Los puntos que escribas salen aquí.')}</Text>
      )}
      <Boton label={tr('Abrir el bosquejo')} variante="contorno" tamano="chico" onPress={onBosquejo} style={{ marginTop: espacio.m, alignSelf: 'flex-start' }} />
    </View>
  );
}

type VistaProps = {
  b: Bloque;
  n: number;
  solo: boolean;
  primero: boolean;
  refs: { current: Map<string, ComponentRef<typeof TextInput>> };
  onChange: (t: string) => void;
  onFocus: () => void;
  onBorrar: () => void;
  onCita: (c: string) => void;
};

/** Un bloque de la hoja: un párrafo, un punto, un versículo, una nota, una pregunta, una dinámica o un anuncio. */
function BloqueVista({ b, n, solo, primero, refs, onChange, onFocus, onBorrar }: VistaProps) {
  const colors = useColors();
  const p = papel(colors);
  const { medir, alto } = useAltoWeb();
  const comun = {
    ...medir,
    ref: (r: ComponentRef<typeof TextInput> | null) => {
      if (r) refs.current.set(b.id, r);
      else refs.current.delete(b.id);
    },
    value: b.texto,
    onChangeText: onChange,
    onFocus,
    multiline: true,
    ...UNA_LINEA,
    placeholderTextColor: colors.muted,
    onKeyPress: (e: { nativeEvent: { key: string } }) => {
      if (e.nativeEvent.key === 'Backspace' && !b.texto) onBorrar();
    },
    testID: `bloque-${b.tipo}`,
  };
  const quitar = <BotonIcono icono={CloseIcon} variante="nada" tamano={30} onPress={onBorrar} accessibilityLabel={tr('Quitar')} />;

  if (b.tipo === 'punto')
    return (
      <View style={styles.punto}>
        <Text style={[styles.numero, { color: colors.warm }]}>{romano(n)}.</Text>
        <TextInput {...comun} placeholder={tr('Título del punto')} style={[styles.puntoTexto, { color: colors.text }, alto]} accessibilityLabel={tr('Punto {n}', { n: String(n) })} />
      </View>
    );
  if (b.tipo === 'versiculo')
    return (
      <View style={[styles.verso, { borderLeftColor: p.linea }]}>
        <TextInput {...comun} placeholder={tr('El versículo')} style={[styles.versoTexto, { color: colors.text }, alto]} accessibilityLabel={tr('Versículo')} />
        <Text style={[styles.cita, { color: colors.muted }]}>{(b.cita ?? '').toUpperCase()}</Text>
      </View>
    );
  if (b.tipo === 'nota')
    return (
      <View style={[styles.nota, { backgroundColor: p.suave }]}>
        <View style={styles.notaCabeza}>
          <Text style={[styles.notaEtiqueta, { color: colors.muted, flex: 1 }]}>{tr('Solo para ti: no sale en el documento')}</Text>
          {!b.texto && quitar}
        </View>
        <TextInput {...comun} placeholder={tr('Una nota para ti')} style={[styles.notaTexto, { color: colors.muted }, alto]} accessibilityLabel={tr('Nota para ti')} />
      </View>
    );
  if (b.tipo === 'pregunta' || b.tipo === 'anuncio')
    return (
      <View style={styles.marcado}>
        <View style={styles.notaCabeza}>
          <Text style={[styles.etiqueta, { color: colors.muted, flex: 1 }]}>{b.tipo === 'pregunta' ? tr('PARA EL GRUPO') : tr('ANUNCIO')}</Text>
          {!b.texto && quitar}
        </View>
        <TextInput
          {...comun}
          placeholder={b.tipo === 'pregunta' ? tr('¿Qué le preguntas al grupo?') : tr('Célula el jueves a las 7 p. m.')}
          style={[b.tipo === 'pregunta' ? styles.preguntaTexto : styles.parrafo, { color: colors.text }, alto]}
          accessibilityLabel={b.tipo === 'pregunta' ? tr('Pregunta para el grupo') : tr('Anuncio')}
        />
      </View>
    );
  if (b.tipo === 'dinamica')
    return (
      <View style={[styles.dinamica, { borderColor: colors.border }]}>
        <PeopleIcon color={colors.muted} size={17} />
        <Text style={{ color: colors.text, fontSize: 14.5, flex: 1 }}>
          {tr('Dinámica')}: <Text style={{ fontWeight: '700' }}>{dinamica(b.dinamica)?.nombre ?? b.dinamica}</Text>
        </Text>
        {quitar}
      </View>
    );
  return (
    <TextInput
      {...comun}
      placeholder={solo ? tr('Escribe lo que Dios te muestra en el pasaje…') : primero ? tr('Cómo empiezas…') : ''}
      style={[styles.parrafo, { color: colors.text }, alto]}
      accessibilityLabel={tr('Texto')}
    />
  );
}

const styles = StyleSheet.create({
  lienzo: { paddingHorizontal: 12, paddingTop: 4, alignItems: 'center' },
  pagina: { width: '100%', maxWidth: 720, borderTopLeftRadius: 6, borderTopRightRadius: 6, borderRadius: 6, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 26, paddingTop: 30, paddingBottom: 44, minHeight: 560 },
  kicker: { fontSize: 11, fontWeight: '600', letterSpacing: 1.5 },
  titulo: { fontFamily: serif, fontSize: 32, lineHeight: 38, fontWeight: '400', letterSpacing: -0.3, marginTop: 10, marginBottom: 14, padding: 0, borderWidth: 0 },
  parrafo: { fontFamily: serif, fontSize: 18, lineHeight: 30, paddingVertical: 4, paddingHorizontal: 0, borderWidth: 0, minHeight: 34 },
  punto: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 24, marginBottom: 4 },
  numero: { fontFamily: serif, fontSize: 15, fontStyle: 'italic', minWidth: 22 },
  puntoTexto: { flex: 1, fontFamily: serif, fontSize: 23, lineHeight: 30, fontWeight: '400', padding: 0, borderWidth: 0 },
  verso: { borderLeftWidth: 2, paddingLeft: 16, marginVertical: 12 },
  versoTexto: { fontFamily: serif, fontSize: 18, lineHeight: 29, fontStyle: 'italic', padding: 0, borderWidth: 0 },
  cita: { fontSize: 11, fontWeight: '600', letterSpacing: 1.2, marginTop: 6 },
  nota: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 11, marginVertical: 10 },
  notaCabeza: { flexDirection: 'row', alignItems: 'center', minHeight: 20 },
  notaEtiqueta: { fontSize: 12, fontStyle: 'italic' },
  etiqueta: { fontSize: 10, fontWeight: '700', letterSpacing: 1.2 },
  notaTexto: { fontSize: 13.5, lineHeight: 20, padding: 0, marginTop: 2, borderWidth: 0 },
  marcado: { marginVertical: 8 },
  preguntaTexto: { fontFamily: serif, fontSize: 17.5, lineHeight: 27, fontStyle: 'italic', padding: 0, borderWidth: 0 },
  dinamica: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, paddingLeft: 12, marginVertical: 8 },
  traerTitulo: { fontFamily: serif, fontSize: 24, fontWeight: '400', marginTop: 4 },
  pie: { fontSize: 12.5, marginTop: espacio.s, textAlign: 'center' },
  situacion: { borderLeftWidth: 2, paddingLeft: espacio.s, marginBottom: espacio.s, gap: 2 },
  etiquetaBloque: { fontSize: 10.5, fontWeight: '700', letterSpacing: 1 },
  barra: { position: 'absolute', left: 16, right: 16 },
  lateral: { width: 400, borderLeftWidth: StyleSheet.hairlineWidth },
  esquema: { width: 250, borderRightWidth: StyleSheet.hairlineWidth, padding: espacio.l },
  esquemaFila: { flexDirection: 'row', paddingVertical: 8 },
  fondo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sube: { flex: 1, minHeight: 0, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', maxWidth: 760, width: '100%', alignSelf: 'center' },
});
