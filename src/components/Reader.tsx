import { tocar } from '@/lib/toques';
import type { Boton } from '@/lib/toquesClaves';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, GestureResponderEvent, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import Appear from '@/components/Appear';
import AvisoDerechos, { CreditoCapitulo } from '@/components/AvisoDerechos';
import ChapterEnd from '@/components/ChapterEnd';
import LeyendoContigo from '@/components/LeyendoContigo';
import { ParteActual, TarjetaPanorama } from '@/components/Panorama';
import { compareHref } from '@/components/Comparar';
import NoteEditor from '@/components/NoteEditor';
import { OrarConVersiculo } from '@/components/Oraciones';
import ReaderSettings from '@/components/ReaderSettings';
import { NeedsConnection } from '@/components/SinConexion';
import StudyPanel from '@/components/StudyPanel';
import StudyVerse from '@/components/StudyVerse';
import VersionPicker from '@/components/VersionPicker';
import VerseImage from '@/components/VerseImage';
import VersePanel, { Tab } from '@/components/VersePanel';
import WordCard from '@/components/WordCard';
import {
  Book,
  CrossRef,
  NOT_DOWNLOADED,
  Verse,
  Version,
  Word,
  getBooks,
  getChapter,
  getChapterExtras,
  getCrossRefs,
  getInterlinear,
  getParagraphEnds,
  getPlaces,
  getVersions,
  original,
} from '@/lib/data';
import { journeysFor, recorridoHref } from '@/lib/recorridos';
import { getPlayer, playChapter, playDramatized, playOriginal, recordingId, seekWord, useAudioSelect, useCatalog, useSpoken } from '@/lib/audio';
import { CompletaIcon, OriginalIcon } from '@/components/audioIcons';
import { isDark, sans, saveLastRead, serif, useColors, useSettings } from '@/lib/theme';
import { HIGHLIGHT_COLORS, HighlightColor, PALETA_PROPIA, colorDe, esPropio, setColorPropio, setHighlight, useChapterHighlights, useColorPropio } from '@/lib/highlights';
import { useChapterNotes } from '@/lib/notas';
import { panoramaDe } from '@/lib/panoramas';
import { BOOK_SLUGS, bookIdFromParam, chapterHref, devocionalHref } from '@/lib/routes';
import { alternar, citaDe, ordenar, sumarTramo, textoDe, textoParaCopiar } from '@/lib/seleccion';
import { verseUrl } from '@/lib/compartir';
import { addCards, useCards, verseCardId } from '@/lib/tarjetas';
import { CapituloRow, fichaHref, fichasDelVersiculo, getFichasCapitulo, marcarNombres } from '@/lib/fichas';
import FichaChips from '@/components/FichaChips';
import NoEncontrada from '@/components/NoEncontrada';
import { pausarPaseDeHoja, usePageSwipe, type Swap } from '@/lib/pageSwipe';
import { useHojaNativa } from '@/components/HojaNativa';
import { fixedInTransition, navigate } from '@/lib/transition';
import ReaderHeader, { HEADER_HEIGHT, TOOLBAR_HEIGHT } from '@/components/ReaderHeader';
import ToolButton from '@/components/ToolButton';
import ChapterTools, { type ChapterTool, type ToolGroup } from '@/components/ChapterTools';
import {
  ArcsIcon,
  CardsIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  CommentaryIcon,
  CompareIcon,
  CopyIcon,
  DramaIcon,
  InterlinearIcon,
  LecternIcon,
  LinkIcon,
  ListenIcon,
  MindMapIcon,
  PencilIcon,
  MicIcon,
  PrayIcon,
  PromiseIcon,
  RouteIcon,
  ShareIcon,
  SparkIcon,
  HeartIcon,
  TalkIcon,
} from '@/components/icons';
import { abrirHilo } from '@/components/Promesas';
import { FinReto, FranjaReto, PildoraReto } from '@/components/reto/RetoEnLector';
import { hilosEn } from '@/lib/promesas';
import { chrome, setChromeHidden, useAutoHide } from '@/lib/chrome';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { voiceSupported } from '@/lib/voz';
import { usePantallaEncendida } from '@/lib/pantalla';
import DramatizarHoja from '@/components/DramatizarHoja';
import { empezarEscucha } from '@/lib/escuchaCompleta';
import { useVersionPodcast } from '@/lib/herramientas';

import { t as tr } from '@/lib/i18n';
export default function Reader() {
  const params = useLocalSearchParams<{ book: string; chapter: string; verse?: string; v?: string; estudiar?: string; comentario?: string; llegada?: string; abrir?: string; reto?: string; interlineal?: string }>();
  // Desde un reto (?reto=CODIGO): la franja para volver a las preguntas; ?interlineal=1 si la pregunta es del original.
  const retoCodigo = typeof params.reto === 'string' && params.reto ? params.reto : undefined;
  const [interlinealPedido, setInterlinealPedido] = useState(params.interlineal === '1');
  const [retoLejos, setRetoLejos] = useState(false);
  // Alto de lo que va desde «Ya lo leí» hasta el final del capítulo.
  const colaReto = useRef(0);
  const bookId = bookIdFromParam(params.book);
  const chapter = Number(params.chapter);
  const verseParam = params.verse ?? params.v; // ?v= es el formato antiguo
  const target = verseParam ? Number(verseParam) : null;

  const colors = useColors();
  const { settings, update } = useSettings();
  usePantallaEncendida(settings.pantallaEncendida);
  const catalog = useCatalog();
  const insets = useSafeAreaInsets();
  const autoHide = useAutoHide();
  const fontFamily = settings.font === 'serif' ? serif : sans;
  const size = settings.fontSize;

  const [books, setBooks] = useState<Book[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [showVersions, setShowVersions] = useState(false);
  const [dramatizar, setDramatizar] = useState(false);
  const versionPodcast = useVersionPodcast();
  const [verses, setVerses] = useState<Verse[] | null>(null);
  // Versiones con derechos: aviso del editor y notas al pie que hay que mostrar con el texto
  const [extras, setExtras] = useState<{ copyright: string | null; notes: Record<number, string[]> } | null>(null);
  const [xrefs, setXrefs] = useState<Record<string, CrossRef[]>>({});
  const [paragraphEnds, setParagraphEnds] = useState<number[]>([]);
  const [interlinear, setInterlinear] = useState<Record<string, Word[]>>({});
  const [error, setError] = useState<string | null>(null);
  // Los versículos elegidos. Con uno, como siempre; al mantener presionado uno se entra en «varios» y cada toque
  // suma o quita (en el computador, también Mayús o Ctrl/⌘ al hacer clic).
  // Al llegar a un pasaje (desde Hoy, el buscador, una fuente, un enlace compartido…) el versículo solo se marca y
  // se lleva a la vista, sin elegirlo, para que la hoja de opciones no se abra encima y lo tape (Mike, 2026-12-20).
  // Tocarlo lo elige como siempre. ?abrir=1 abre la hoja al llegar (lo usan las pruebas que revisan la hoja);
  // ?llegada=1 queda de los enlaces viejos y hace lo mismo que sin nada.
  const soloMarcar = params.abrir !== '1';
  const [sel, setSelSolo] = useState<number[]>(target && !soloMarcar ? [target] : []);
  const [varios, setVarios] = useState(false);
  const [llegada, setLlegada] = useState<number | null>(soloMarcar ? target : null);
  const setSel = (next: number[]) => {
    setSelSolo(next);
    if (next.length) setLlegada(null);
  };
  const marcado = (n: number) => sel.includes(n) || n === llegada;
  const selected = sel.length ? sel[0] : null;
  const multi = sel.length > 1;
  const setSelected = (n: number | null) => {
    setSel(n === null ? [] : [n]);
    setVarios(false);
  };
  const ultimoToque = useRef<number | null>(target);
  const [copiado, setCopiado] = useState(false);
  // El consejo «mantén presionado» se deja de mostrar cuando la persona ya eligió varios alguna vez.
  const [sabeVarios, setSabeVarios] = useState(true);
  useEffect(() => {
    AsyncStorage.getItem(SABE_VARIOS)
      .then((v) => setSabeVarios(v === '1'))
      .catch(() => {});
  }, []);
  const [panelTab, setPanelTab] = useState<Tab | null>(null);
  const [word, setWord] = useState<{ verse: number; index: number } | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [progress, setProgress] = useState(0);
  const [sharing, setSharing] = useState(false);
  const [praying, setPraying] = useState(false);
  // ?estudiar=1: se llega desde la escucha completa y se abre el estudio de todo el capítulo.
  const [study, setStudy] = useState<{ verse?: number; hasta?: number } | null>(params.estudiar === '1' ? {} : null);
  const [writing, setWriting] = useState(false);
  const [dictarNota, setDictarNota] = useState(false);
  const [fichas, setFichas] = useState<CapituloRow[]>([]);
  const [placeCount, setPlaceCount] = useState(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const paragraphHeight = useRef(0);
  const paragraphY = useRef(0);
  const parrafoObjetivo = useRef<{ y: number; height: number; grupo: [number, number][] } | null>(null);
  // Adónde llevar el versículo pedido (scrollToY) y si la persona ya movió el texto con el dedo.
  const destino = useRef<number | null>(null);
  const movioConDedo = useRef(false);
  const scrollY = useRef(0);
  /** Al soltar la hoja sin pasarla: donde estaba el lector en el capítulo al que se vuelve. */
  const restoreY = useRef<number | null>(null);
  const shown = useRef(`${bookId}/${chapter}`);
  // El capítulo se marca leído solo al llegar leyendo al final del texto (Mike, 2026-12-13): cuando el último
  // versículo queda a la vista y el capítulo lleva abierto al menos LEER_MIN_MS, para no contar el que se pasa de largo.
  const finTexto = useRef(Infinity);
  const altoVista = useRef(0);
  const abiertoEn = useRef(0);
  const relojFin = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [alFinal, setAlFinal] = useState('');

  useEffect(() => {
    abiertoEn.current = Date.now();
    finTexto.current = Infinity;
    return () => {
      if (relojFin.current) clearTimeout(relojFin.current);
      relojFin.current = null;
    };
  }, [bookId, chapter]);
  const revisarFin = (y: number) => {
    const clave = `${bookId}/${chapter}`;
    if (alFinal === clave) return;
    if (y + altoVista.current < finTexto.current) {
      if (relojFin.current) clearTimeout(relojFin.current);
      relojFin.current = null;
      return;
    }
    if (relojFin.current) return;
    const falta = Math.max(0, LEER_MIN_MS - (Date.now() - abiertoEn.current));
    relojFin.current = setTimeout(() => {
      relojFin.current = null;
      setAlFinal(clave);
    }, falta);
  };

  useEffect(() => {
    getBooks().then(setBooks).catch((e) => setError(String(e.message)));
    getVersions().then(setVersions).catch(() => {});
  }, []);

  useEffect(() => {
    setVerses(null);
    setError(null);
    setXrefs({});
    setParagraphEnds([]);
    setInterlinear({});
    setSelSolo(target && !soloMarcar ? [target] : []);
    setVarios(false);
    setLlegada(soloMarcar ? target : null);
    setPanelTab(null);
    destino.current = null;
    movioConDedo.current = false;
    parrafoObjetivo.current = null;
    posVerso.current = {};
    parrafos.current = {};
    setProgress(0);
    setChromeHidden(false);
    setExtras(null);
    // Pasar la hoja con el dedo cambia de capítulo en el mismo lector (ver swap abajo): el nuevo empieza arriba.
    if (shown.current !== `${bookId}/${chapter}` && restoreY.current === null) scroll.current?.scrollTo({ y: 0, animated: false });
    shown.current = `${bookId}/${chapter}`;
    // Los versículos se ponen junto con la lista de libros: todo lo que se pinta con ellos usa el libro (su idioma
    // original, su nombre). Antes, con la lista aún en camino, el interlineal rompía el capítulo («testament of undefined»).
    Promise.all([getChapter(bookId, chapter, settings.version), getBooks()])
      .then(([v, bs]) => {
        setBooks(bs);
        setVerses(v);
        getChapterExtras(bookId, chapter, settings.version).then(setExtras, () => {});
      })
      .catch((e) => setError(String(e.message)));
    getCrossRefs(bookId, chapter).then(setXrefs).catch(() => {});
    getParagraphEnds(bookId, chapter).then(setParagraphEnds).catch(() => {});
    setFichas([]);
    getFichasCapitulo(bookId, chapter).then(setFichas).catch(() => {});
    setPlaceCount(0);
    getPlaces(bookId, chapter).then((p) => setPlaceCount(p.length), () => {});
    saveLastRead(bookId, chapter);
  }, [bookId, chapter, target, soloMarcar, settings.version]);

  const index = books.findIndex((b) => b.id === bookId);
  const book = books[index];

  // ?comentario=mhc: se llega desde una fuente de la IA y se abre el comentario de esa obra en el versículo.
  const comentarioPedido = typeof params.comentario === 'string' ? params.comentario : undefined;
  const comentarioAbierto = useRef('');
  useEffect(() => {
    const clave = `${bookId}/${chapter}/${target}/${comentarioPedido}`;
    if (!comentarioPedido || !verses || target === null || comentarioAbierto.current === clave) return;
    comentarioAbierto.current = clave;
    setSelSolo([target]);
    setLlegada(null);
    setPanelTab('comentario');
  }, [comentarioPedido, verses, bookId, chapter, target]);

  // Mientras suena el capítulo en hebreo o en griego, el lector muestra el interlineal aunque el modo estudio esté
  // apagado, ilumina la palabra que suena y acompaña la lectura bajando hasta el versículo.
  const listening = useAudioSelect((a) => a.open && a.kind === 'original' && a.book === bookId && a.chapter === chapter);
  const spokenVerse = useSpoken((w) => w?.verse ?? 0);
  const verseY = useRef<Record<number, number>>({});
  const interlinearOn = settings.study || interlinealPedido || listening;

  useEffect(() => {
    if (interlinearOn && book?.interlinear) getInterlinear(bookId, chapter).then(setInterlinear).catch(() => {});
  }, [interlinearOn, book, bookId, chapter]);

  useEffect(() => {
    const y = verseY.current[spokenVerse];
    if (!listening || !spokenVerse || y === undefined || !getPlayer().playing) return;
    scroll.current?.scrollTo({ y: Math.max(0, y - insets.top - HEADER_HEIGHT - TOOLBAR_HEIGHT - 24), animated: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambiar de versículo
  }, [listening, spokenVerse]);

  /** Capítulo siguiente (1) o anterior (-1), saltando de libro; null en el principio o el final de la Biblia. */
  const neighbor = (delta: 1 | -1) => {
    if (!book) return null;
    let i = index;
    let ch = chapter + delta;
    if (ch < 1) {
      if (i === 0) return null;
      i -= 1;
      ch = books[i].chapters;
    } else if (ch > book.chapters) {
      if (i === books.length - 1) return null;
      i += 1;
      ch = 1;
    }
    return chapterHref(books[i].id, ch);
  };

  /** Cambiar de capítulo en el mismo lector, para pasar la hoja sin volver a montarlo (web y teléfono). */
  const swap: Swap = (delta) => {
    const href = neighbor(delta);
    // En /juan/3/16 el versículo es parte de la ruta y setParams no lo puede quitar: ahí se navega como siempre.
    if (!href || params.verse || params.v) return null;
    const [, nextBook, nextChapter] = href.split('/');
    const from = { book: params.book, chapter: params.chapter };
    const y = scrollY.current;
    return {
      go: () => {
        restoreY.current = null;
        router.setParams({ book: nextBook, chapter: nextChapter });
      },
      back: () => {
        restoreY.current = y;
        router.setParams(from);
      },
    };
  };
  usePageSwipe(neighbor, swap);

  // En el teléfono no hay View Transitions: la hoja es una foto del lector que gira sobre el lomo (HojaNativa).
  const actionBarTop = useRef(Infinity);
  const hoja = useHojaNativa({
    pagina: scroll,
    swap,
    pintado: verses ? `${bookId}/${chapter}` : '',
    papel: colors.background,
    // Ni en la cabecera (su barra de herramientas se desliza de lado) ni en la barra del versículo elegido.
    puedeEmpezar: (_x, y) => !arrastre.current && y > insets.top + HEADER_HEIGHT + TOOLBAR_HEIGHT && (selected === null || y < actionBarTop.current),
  });

  const go = (delta: 1 | -1) => {
    const href = neighbor(delta);
    if (!href || hoja.pasar(delta)) return;
    navigate(() => router.replace(href), delta > 0 ? 'turn-forward' : 'turn-back');
  };

  const select = (n: number, e?: GestureResponderEvent) => {
    // El toque que termina un arrastre no cuenta.
    if (Date.now() - finArrastre.current < 400) return;
    const tecla = Platform.OS === 'web' ? (e?.nativeEvent as unknown as { shiftKey?: boolean; metaKey?: boolean; ctrlKey?: boolean } | undefined) : undefined;
    const antes = ultimoToque.current;
    ultimoToque.current = n;
    if (tecla?.shiftKey && sel.length && antes !== null) return elegirVarios(sumarTramo(sel, antes, n));
    if ((tecla?.metaKey || tecla?.ctrlKey) && sel.length) return elegirVarios(alternar(sel, n));
    if (varios) {
      const next = alternar(sel, n);
      setSel(next);
      if (!next.length) setVarios(false);
      return;
    }
    // Como en YouVersion: con un versículo elegido, tocar otro lo suma (y tocar el elegido lo quita).
    if (sel.length && selected !== n) return elegirVarios(alternar(sel, n));
    setSelected(selected === n ? null : n);
  };
  const elegirVarios = (next: number[]) => {
    setSel(next);
    setVarios(next.length > 0);
    if (next.length > 1) tocar('versiculo', 'varios');
    if (next.length > 1 && !sabeVarios) {
      setSabeVarios(true);
      AsyncStorage.setItem(SABE_VARIOS, '1').catch(() => {});
    }
  };
  // En la web, un <Text> anidado (el modo párrafo) no tiene onLongPress: se mide con el puntero. Si se cumplió,
  // el clic que sigue no cuenta como toque, y el menú y la selección de texto de Android no aparecen.
  const largoWeb = useRef<{ n: number; x: number; y: number; t: ReturnType<typeof setTimeout> | null; hecho: boolean } | null>(null);
  const presionarWeb = (n: number) =>
    Platform.OS !== 'web'
      ? {}
      : ({
          onPointerDown: (e: { nativeEvent: PointerEvent }) => {
            if (e.nativeEvent.button > 0) return;
            const t = setTimeout(() => {
              if (!largoWeb.current) return;
              largoWeb.current.hecho = true;
              (globalThis as { getSelection?: () => Selection | null }).getSelection?.()?.removeAllRanges();
              mantener(n);
            }, 420);
            largoWeb.current = { n, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, t, hecho: false };
          },
          onPointerMove: (e: { nativeEvent: PointerEvent }) => {
            const l = largoWeb.current;
            if (l?.t && Math.hypot(e.nativeEvent.clientX - l.x, e.nativeEvent.clientY - l.y) > 10) {
              clearTimeout(l.t);
              l.t = null;
            }
          },
          onPointerUp: () => largoWeb.current?.t && clearTimeout(largoWeb.current.t),
          onPointerCancel: () => largoWeb.current?.t && clearTimeout(largoWeb.current.t),
          onContextMenu: (e: { preventDefault: () => void }) => {
            if (largoWeb.current?.n === n) e.preventDefault();
          },
          // Son eventos del DOM (react-native-web los pasa tal cual); los tipos de RN no los conocen.
        } as object);
  /** El clic que termina un «mantener presionado» de la web no es un toque. */
  const tocarParrafo = (n: number, e: GestureResponderEvent) => {
    if (largoWeb.current?.hecho) {
      largoWeb.current = null;
      return;
    }
    select(n, e);
  };
  /** Mantener presionado: empieza (o sigue) la selección de varios con este versículo. */
  const mantener = (n: number) => {
    ultimoToque.current = n;
    if (Platform.OS === 'web') (globalThis.navigator as Navigator | undefined)?.vibrate?.(12);
    const base = sel.includes(n) && varios ? sel : ordenar([...sel, n]);
    elegirVarios(base);
    empezarArrastre(n, base);
  };

  // Mantener presionado y, sin soltar, arrastrar el dedo: se elige el tramo desde el versículo de partida hasta el
  // que queda bajo el dedo (Mike, 2026-12-20). Cerca del borde de arriba o de abajo, el texto avanza solo.
  const arrastre = useRef<{ ancla: number; base: number[]; ultimo: number; x: number; y: number; ventana: { x: number; y: number } | null; borde: ReturnType<typeof setInterval> | null; soltar?: () => void } | null>(null);
  const finArrastre = useRef(0);
  const [arrastrando, setArrastrando] = useState(false);
  /** Dónde está cada versículo en el contenido (modo versículo e interlineal) y cada párrafo con sus líneas. */
  const posVerso = useRef<Record<number, { y: number; h: number }>>({});
  const parrafos = useRef<Record<number, { y: number; h: number; lineas: { x: number; y: number; width: number; height: number; text: string }[]; tramos: [number, number][] }>>({});
  const paragraphX = useRef(0);
  const cabecera = insets.top + HEADER_HEIGHT + TOOLBAR_HEIGHT;

  const arrastrarA = (n: number | null) => {
    const a = arrastre.current;
    if (!a || n === null || n === a.ultimo) return;
    a.ultimo = n;
    setSelSolo(sumarTramo(a.base, a.ancla, n));
    ultimoToque.current = n;
  };
  /** El versículo bajo el dedo, en coordenadas de la pantalla. */
  const versoEn = (x: number, y: number): number | null => {
    if (Platform.OS === 'web') {
      const d = globalThis.document as Document | undefined;
      const el = d?.elementFromPoint(x, y)?.closest?.('[id^="verso-"]');
      return el ? Number(el.id.slice(6)) : null;
    }
    const v = arrastre.current?.ventana;
    if (!v) return null;
    const cy = y - v.y + scrollY.current;
    const enBloques = Object.entries(posVerso.current);
    if (verseBlocks && enBloques.length) {
      let mejor: number | null = null;
      let dist = Infinity;
      for (const [k, p] of enBloques) {
        const d = cy < p.y ? p.y - cy : cy > p.y + p.h ? cy - p.y - p.h : 0;
        if (d < dist) [mejor, dist] = [Number(k), d];
      }
      return mejor;
    }
    // Párrafos: la línea bajo el dedo y, en ella, la letra; cada versículo ocupa un tramo de letras.
    const py = cy - paragraphY.current;
    const lista = Object.values(parrafos.current).sort((p, q) => p.y - q.y);
    const par = lista.find((p) => py < p.y + p.h) ?? lista[lista.length - 1];
    if (!par || !par.lineas.length) return null;
    const ly = py - par.y;
    let i = par.lineas.findIndex((l) => ly < l.y + l.height);
    if (i < 0) i = par.lineas.length - 1;
    const linea = par.lineas[i];
    const inicio = par.lineas.slice(0, i).reduce((s2, l) => s2 + l.text.length, 0);
    const lx = x - v.x - paragraphX.current - linea.x;
    const letra = inicio + Math.round(Math.min(1, Math.max(0, lx / Math.max(1, linea.width))) * linea.text.length);
    return (par.tramos.find(([, fin]) => letra < fin) ?? par.tramos[par.tramos.length - 1])[0];
  };
  const moverArrastre = (x: number, y: number) => {
    const a = arrastre.current;
    if (!a) return;
    a.x = x;
    a.y = y;
    arrastrarA(versoEn(x, y));
    // Cerca de los bordes, el texto avanza solo mientras el dedo siga ahí.
    const arriba = (a.ventana?.y ?? 0) + cabecera + 40;
    const abajo = (a.ventana?.y ?? 0) + altoVista.current - 60;
    const paso = y < arriba ? -10 : y > abajo ? 10 : 0;
    if (!paso && a.borde) {
      clearInterval(a.borde);
      a.borde = null;
    } else if (paso && !a.borde) {
      a.borde = setInterval(() => {
        const b = arrastre.current;
        if (!b) return;
        const dir = b.y < arriba ? -1 : b.y > abajo ? 1 : 0;
        if (!dir) return;
        scroll.current?.scrollTo({ y: Math.max(0, scrollY.current + dir * 10), animated: false });
        arrastrarA(versoEn(b.x, b.y));
      }, 16);
    }
  };
  const terminarArrastre = () => {
    const a = arrastre.current;
    if (!a) return;
    if (a.borde) clearInterval(a.borde);
    a.soltar?.();
    arrastre.current = null;
    if (a.ultimo !== a.ancla) finArrastre.current = Date.now();
    setArrastrando(false);
    pausarPaseDeHoja(false);
    setSel(sumarTramo(a.base, a.ancla, a.ultimo));
    setVarios(true);
  };
  const empezarArrastre = (n: number, base: number[]) => {
    terminarArrastre();
    arrastre.current = { ancla: n, base, ultimo: n, x: 0, y: 0, ventana: null, borde: null };
    setArrastrando(true);
    pausarPaseDeHoja(true);
    if (Platform.OS !== 'web') {
      scroll.current?.measureInWindow?.((x, y) => {
        if (arrastre.current) arrastre.current.ventana = { x, y };
      });
      return;
    }
    const w = globalThis as unknown as Window;
    const nodo = (scroll.current as unknown as { getScrollableNode?: () => HTMLElement })?.getScrollableNode?.();
    const r = nodo?.getBoundingClientRect();
    arrastre.current.ventana = { x: r?.left ?? 0, y: r?.top ?? 0 };
    const cuerpo = w.document.body.style;
    const antes = cuerpo.userSelect;
    cuerpo.userSelect = 'none';
    // Con el dedo se usan los eventos táctiles: con preventDefault la página no se desplaza mientras se arrastra.
    const tocarMueve = (e: TouchEvent) => {
      e.preventDefault();
      const t = e.touches[0];
      if (t) moverArrastre(t.clientX, t.clientY);
    };
    const ratonMueve = (e: PointerEvent) => e.pointerType !== 'touch' && moverArrastre(e.clientX, e.clientY);
    const ratonSuelta = (e: PointerEvent) => e.pointerType !== 'touch' && terminarArrastre();
    const fin = () => terminarArrastre();
    w.addEventListener('touchmove', tocarMueve, { passive: false });
    w.addEventListener('touchend', fin);
    w.addEventListener('touchcancel', fin);
    w.addEventListener('pointermove', ratonMueve);
    w.addEventListener('pointerup', ratonSuelta);
    arrastre.current.soltar = () => {
      cuerpo.userSelect = antes;
      w.getSelection?.()?.removeAllRanges();
      w.removeEventListener('touchmove', tocarMueve);
      w.removeEventListener('touchend', fin);
      w.removeEventListener('touchcancel', fin);
      w.removeEventListener('pointermove', ratonMueve);
      w.removeEventListener('pointerup', ratonSuelta);
    };
  };
  // Si el lector se cierra a medio arrastrar, se sueltan los oyentes y el pase de hoja vuelve a funcionar.
  useEffect(
    () => () => {
      const a = arrastre.current;
      if (!a) return;
      if (a.borde) clearInterval(a.borde);
      a.soltar?.();
      pausarPaseDeHoja(false);
    },
    [],
  );
  const openFicha = (f: { id: string; nombre: string }) => navigate(() => router.push(fichaHref(f) as never), 'forward');
  /** En el versículo elegido, los nombres con ficha se pueden tocar (solo en la RV1909, que es la de los nombres). */
  const withNames = (n: number, text: string) =>
    n !== selected || multi || settings.version !== 'rv1909'
      ? text
      : marcarNombres(text, fichasDelVersiculo(fichas, n)).map((t, i) =>
          t.ficha ? (
            <Text
              key={i}
              onPress={() => openFicha({ id: t.ficha![0], nombre: t.ficha![1] })}
              style={{ color: colors.accent, fontWeight: '700', textDecorationLine: 'underline', textDecorationStyle: 'dotted', textDecorationColor: colors.accent }}
              accessibilityRole="link"
              accessibilityLabel={tr('Ficha de {ficha}', { ficha: t.ficha[1] })}
            >
              {t.texto}
            </Text>
          ) : (
            t.texto
          ),
        );
  // Llevar el versículo pedido a la vista, justo bajo la cabecera. En Android, scrollTo durante el onLayout de un
  // hijo se queda corto si el ScrollView aún no midió todo el texto: el destino queda pendiente y se repite cuando
  // el contenido crece (onContentSizeChange), hasta que la persona mueve el texto con el dedo.
  const scrollToY = (y: number) => {
    if (movioConDedo.current) return;
    autoHide.pause();
    const dest = Math.max(0, y - insets.top - HEADER_HEIGHT - TOOLBAR_HEIGHT - size * 1.7);
    destino.current = dest;
    scroll.current?.scrollTo({ y: dest, animated: false });
    if (Platform.OS !== 'web') setTimeout(() => destino.current === dest && scroll.current?.scrollTo({ y: dest, animated: false }), 80);
  };

  // En modo párrafo no hay posición por versículo: se estima por la proporción de texto anterior
  const scrollToTargetInParagraph = () => {
    if (!target || !verses) return;
    const total = verses.reduce((s, [, t]) => s + t.length, 0);
    const before = verses.filter(([n]) => n < target).reduce((s, [, t]) => s + t.length, 0);
    // Mejor con el párrafo que lo contiene (medido): la proporción solo se estima dentro de ese párrafo.
    const p = parrafoObjetivo.current;
    const enParrafo = p && p.grupo.some(([n]) => n === target);
    const y = enParrafo
      ? p.y + (p.grupo.filter(([n]) => n < target).reduce((s, [, l]) => s + l, 0) / p.grupo.reduce((s, [, l]) => s + l, 0)) * p.height
      : (before / total) * paragraphHeight.current;
    // Un par de líneas de holgura arriba: la estimación puede quedarse corta y el versículo debe verse entero.
    scrollToY(paragraphY.current + y - size * 1.7 * 2);
  };

  const marks = useChapterHighlights(bookId, chapter);
  const mark = (n: number) => colorDe(marks[n]);
  const propio = useColorPropio();
  const [paleta, setPaleta] = useState(false);
  /** El color está puesto en todos los elegidos: tocarlo lo quita. */
  const pintado = (color: HighlightColor) => sel.length > 0 && sel.every((n) => marks[n] === color);
  const paint = (color: HighlightColor) => {
    if (selected === null) return;
    const quitar = pintado(color);
    tocar('versiculo', 'resaltar');
    for (const n of sel) setHighlight(bookId, chapter, n, quitar ? null : color);
    // Al resaltar un solo versículo la hoja se queda abierta con «¿Qué te llamó la atención?» (Mike, 2026-12-18:
    // resaltar lo usan 24 personas y la nota 3; la pregunta llega justo cuando algo llamó la atención).
    if (quitar || multi) setSelected(null);
  };

  const notes = useChapterNotes(bookId, chapter);
  const deck = useCards();
  // Varios versículos se memorizan juntos, en una sola tarjeta.
  const cardId = selected === null ? '' : verseCardId(bookId, chapter, selected) + (multi ? `-${sel[sel.length - 1]}` : '');
  const memorizing = selected !== null && !!deck[cardId];
  const memorize = () => {
    if (selected === null || !book) return;
    if (memorizing) {
      navigate(() => router.push('/repaso'), 'forward');
      return;
    }
    const reference = cita;
    const words = selectedText.split(/\s+/);
    addCards([
      {
        id: cardId,
        kind: 'versiculo',
        book: bookId,
        chapter,
        verse: selected,
        label: reference,
        front: words.length > 7 ? `${reference}\n«${words.slice(0, 4).join(' ')}…»` : reference,
        back: selectedText,
      },
    ]);
  };
  // Herramientas del capítulo inspiradas en NotebookLM
  const tool = (path: 'podcast' | 'mapa-mental' | 'tarjetas') =>
    navigate(() => router.push(`/${path}/${BOOK_SLUGS[bookId] ?? bookId}/${chapter}` as never), 'forward');
  const noteMark = (n: number) =>
    notes[n] ? <Text style={{ fontSize: size * 0.7, color: colors.accent }} accessibilityLabel={tr('Tiene nota')}>{' ✎'}</Text> : null;

  // Letras de las notas al pie (a, b, c…) en el orden del capítulo
  const footnotes = Object.entries(extras?.notes ?? {})
    .map(([n, texts]) => [Number(n), texts] as const)
    .sort(([a], [b]) => a - b)
    .flatMap(([n, texts]) => texts.map((text) => ({ n, text })))
    .map((f, i) => ({ ...f, letter: i < 26 ? String.fromCharCode(97 + i) : String(i + 1) }));
  const footMark = (n: number) => {
    const letters = footnotes.filter((f) => f.n === n).map((f) => f.letter);
    return letters.length ? (
      <Text style={{ fontSize: size * 0.6, color: colors.accent, fontWeight: '700' }} accessibilityLabel={tr('Tiene nota al pie')}>
        {'\u2009'}
        {letters.join(',')}
      </Text>
    ) : null;
  };

  const verseBlocks = interlinearOn || settings.layout === 'versiculo';
  const selectedText = verses ? textoDe(verses, sel) : '';
  /** «Juan 3:16» o, con varios, «Juan 3:16-18, 20». */
  const cita = book && sel.length ? citaDe(book.name, chapter, sel) : '';
  const title = book ? `${book.name} ${chapter}` : '';
  const version = versions.find((v) => v.id === settings.version);
  const panorama = panoramaDe(bookId);

  // El dramatizado va primero (Mike, 2026-12-04); después la escucha completa y la lectura.
  const listenTools: ChapterTool[] = [
    // Las grabaciones hechas a mano suenan en seguida; los demás capítulos se dramatizan a pedido (DramatizarHoja).
    catalog.dramatizado.includes(recordingId(bookId, chapter))
      ? {
          key: 'dramatizado',
          label: tr('Dramatizado'),
          hint: tr('Escuchar el capítulo dramatizado, con voces, efectos y música'),
          icon: (c: string) => <DramaIcon color={c} size={20} />,
          onPress: () => playDramatized(bookId, chapter, title),
        }
      : {
          key: 'dramatizado',
          label: tr('Dramatizado'),
          hint: tr('Dramatizado: narrador, personajes, ambiente y música'),
          icon: (c: string) => <DramaIcon color={c} size={20} />,
          onPress: () => setDramatizar(true),
        },
    {
      key: 'completa',
      label: tr('Escucha completa'),
      hint: tr('El capítulo, luego la conversación de Ana y Tomás, y al final tus preguntas o el estudio'),
      icon: (c: string) => <CompletaIcon color={c} size={20} />,
      onPress: () => empezarEscucha(bookId, chapter, title, versionPodcast.id),
    },
    {
      key: 'escuchar',
      label: tr('Lectura'),
      hint: tr('Escuchar la lectura del capítulo'),
      icon: (c: string) => <ListenIcon color={c} size={20} />,
      onPress: () => playChapter(bookId, chapter, title),
    },
    {
      key: 'podcast',
      label: tr('Pódcast'),
      hint: tr('Resumen del capítulo en audio, como una conversación'),
      icon: (c: string) => <TalkIcon color={c} size={20} />,
      onPress: () => tool('podcast'),
    },
  ];
  const originalTools: ChapterTool[] = book
    ? [
        ...(book.interlinear
          ? [
              {
                key: 'interlineal',
                label: tr('Interlineal'),
                hint: tr('Ver cada palabra en {original} debajo del texto, con su significado', { original: original(book).name }),
                icon: (c: string) => <InterlinearIcon color={c} size={22} letter={original(book).icon} />,
                // Si lo puso un reto, apagarlo solo quita ese pedido; el ajuste de la persona no cambia.
                onPress: () => (interlinealPedido ? setInterlinealPedido(false) : update({ study: !settings.study })),
                on: settings.study || interlinealPedido,
              },
            ]
          : []),
        ...(catalog.original.includes(recordingId(bookId, chapter))
          ? [
              {
                key: 'original',
                label: `Oír en ${original(book).rtl ? 'hebreo' : 'griego'}`,
                hint: tr('Escuchar el capítulo en {original}, con cada palabra iluminada en el interlineal', { original: original(book).name }),
                icon: (c: string) => <OriginalIcon color={c} size={20} letter={original(book).icon} />,
                onPress: () => playOriginal(bookId, chapter, title),
              },
            ]
          : []),
      ]
    : [];
  const exploreTools: ChapterTool[] = [
    ...(placeCount || journeysFor(bookId, chapter).length
      ? [
          {
            key: 'recorrido',
            label: journeysFor(bookId, chapter).length ? tr('Recorrido') : tr('En el mapa'),
            hint: journeysFor(bookId, chapter).length
              ? tr('Seguir en el mapa: {journeysFor}', { journeysFor: journeysFor(bookId, chapter)[0].title })
              : tr('Seguir en el mapa los lugares del capítulo mientras lees o escuchas'),
            icon: (c: string) => <RouteIcon color={c} size={20} />,
            onPress: () => navigate(() => router.push(recorridoHref(bookId, chapter) as never), 'forward'),
          },
        ]
      : []),
    {
      key: 'conexiones',
      label: tr('Conexiones'),
      hint: tr('Las referencias cruzadas del capítulo como arcos sobre toda la Biblia'),
      icon: (c: string) => <ArcsIcon color={c} size={20} />,
      onPress: () =>
        navigate(() => router.push(`/conexiones?libro=${BOOK_SLUGS[bookId] ?? bookId}&cap=${chapter}` as never), 'forward'),
    },
    {
      key: 'mapa',
      label: tr('Mapa mental'),
      hint: tr('Las ideas del capítulo en un mapa'),
      icon: (c: string) => <MindMapIcon color={c} size={20} />,
      onPress: () => tool('mapa-mental'),
    },
    {
      key: 'tarjetas',
      label: tr('Tarjetas'),
      hint: tr('Tarjetas de repaso del capítulo'),
      icon: (c: string) => <CardsIcon color={c} size={20} />,
      onPress: () => tool('tarjetas'),
    },
  ];
  // Cada herramienta cuenta su toque (src/lib/toques.ts): así se sabe cuáles se usan y cuáles sobran.
  const contada = (t: ChapterTool): ChapterTool => ({
    ...t,
    onPress: () => {
      tocar('capitulo', (t.key === 'escuchar' ? 'lectura' : t.key) as Boton<'capitulo'>);
      t.onPress();
    },
  });
  const toolGroups: ToolGroup[] = [
    { key: 'escuchar', title: 'Escuchar', tools: listenTools.map(contada) },
    { key: 'original', title: book ? (original(book).rtl ? 'Hebreo' : 'Griego') : 'Original', tools: originalTools.map(contada) },
    { key: 'explorar', title: 'Explorar', tools: exploreTools.map(contada) },
  ];

  const promesas = selected === null || multi ? [] : hilosEn(bookId, chapter, selected);
  const copiar = async () => {
    if (!verses || !book || selected === null) return;
    const sigla = version?.abbr ?? tr('RV1909');
    const enlace = verseUrl({ book: book.id, chapter, verse: selected, text: '', reference: cita });
    await Clipboard.setStringAsync(textoParaCopiar(verses, sel, `${cita} (${sigla})`, enlace)).catch(() => {});
    setCopiado(true);
    setTimeout(() => setCopiado(false), 1600);
  };
  const refCount = sel.reduce((s, n) => s + (xrefs[String(n)]?.length ?? 0), 0);
  const ultimo = sel[sel.length - 1];
  const verseActions = (
    selected === null || !book
      ? []
      : [
          // Dos puertas desde el versículo (Mike, 2026-12-18): el devocional y el estudio profundo, cada uno en su pantalla.
          // Varios: los dos van del primero al último elegido.
          {
            key: 'devocional',
            label: tr('Devocional'),
            icon: (c: string) => <HeartIcon color={c} size={21} />,
            onPress: () => navigate(() => router.push(devocionalHref(bookId, chapter, selected, multi ? ultimo : undefined) as never), 'forward'),
          },
          {
            key: 'estudiar',
            label: tr('Estudiar'),
            icon: (c: string) => <SparkIcon color={c} size={21} />,
            // El estudio completo (versión, compartir, pasar a sermón) sigue en su ventana; la pantalla por capítulos
            // (src/app/profundo) se abre con «Ir más hondo» al terminar el devocional.
            onPress: () => setStudy(multi ? { verse: selected, hasta: ultimo } : { verse: selected }),
          },
          ...(book.interlinear
            ? [
                {
                  key: 'original',
                  label: tr('Original'),
                  icon: (c: string) => <Text style={[styles.letter, { color: c }]}>{original(book).icon}</Text>,
                  onPress: () => setPanelTab('interlineal'),
                },
              ]
            : []),
          {
            key: 'versiones',
            label: tr('Versiones'),
            icon: (c: string) => <CompareIcon color={c} size={21} />,
            onPress: () => setPanelTab('versiones'),
          },
          {
            key: 'referencias',
            label: tr('Referencias'),
            badge: refCount || undefined,
            icon: (c: string) => <LinkIcon color={c} size={21} />,
            onPress: () => setPanelTab('referencias'),
          },
          // Un hilo de promesa que pasa por este versículo: se abre; con varios, la pestaña de referencias los lista
          ...(promesas.length
            ? [
                {
                  key: 'promesa',
                  label: tr('Promesa'),
                  badge: promesas.length > 1 ? promesas.length : undefined,
                  icon: (c: string) => <PromiseIcon color={c} size={21} />,
                  onPress: () => (promesas.length > 1 ? setPanelTab('referencias') : abrirHilo(promesas[0].hilo)),
                },
              ]
            : []),
          { key: 'comentario', label: 'Comentario', icon: (c: string) => <CommentaryIcon color={c} size={21} />, onPress: () => setPanelTab('comentario') },
          // La nota ya no es un botón más: es la caja «¿Qué te llamó la atención?» de arriba (AtencionCaja).
          { key: 'compartir', label: 'Compartir', icon: (c: string) => <ShareIcon color={c} size={21} />, onPress: () => setSharing(true) },
          {
            key: 'copiar',
            label: copiado ? tr('Copiado') : tr('Copiar'),
            icon: (c: string) => (copiado ? <CheckIcon color={c} size={21} /> : <CopyIcon color={c} size={21} />),
            onPress: copiar,
          },
          { key: 'orar', label: 'Orar', icon: (c: string) => <PrayIcon color={c} size={21} />, onPress: () => setPraying(true) },
          {
            key: 'memorizar',
            label: memorizing ? tr('En repaso') : tr('Memorizar'),
            icon: (c: string) => (memorizing ? <CheckIcon color={c} size={21} /> : <CardsIcon color={c} size={21} />),
            onPress: memorize,
          },
          {
            key: 'preparar',
            // A una hoja del Taller, nueva o de las que ya escribe (2026-12-28).
            label: tr('A una hoja'),
            icon: (c: string) => <LecternIcon color={c} size={21} />,
            onPress: () =>
              navigate(
                () => router.push(`/taller?libro=${book.id}&capitulo=${chapter}&versiculo=${selected}${multi ? `&hasta=${ultimo}` : ''}`),
                'forward',
              ),
          },
        ]
  ).map((t) => ({
    ...t,
    onPress: () => {
      tocar('versiculo', t.key as Boton<'versiculo'>);
      t.onPress();
    },
  }));

  // Un libro que no existe («/jaun/3») o un capítulo de más («/juan/30»): la página de no encontrada, con la sugerencia.
  const fueraDeLaBiblia =
    !BOOK_SLUGS[bookId] || !Number.isInteger(chapter) || chapter < 1 || (book != null && chapter > book.chapters);
  if (fueraDeLaBiblia) {
    // Con el libro bien escrito y el capítulo de más, se propone el último capítulo del libro.
    const ultimo = book && chapter > book.chapters ? { href: chapterHref(book.id, book.chapters), nombre: String(book.chapters), libro: book.id } : undefined;
    return <NoEncontrada sugerencia={ultimo} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} {...hoja.props}>
      <Stack.Screen options={{ title, headerShown: false }} />
      <ReaderHeader
        title={title}
        progress={progress}
        onSettings={() => setShowSettings(true)}
        toolbar={
          book ? (
            <ChapterTools
              groups={toolGroups}
              onStudy={() => {
                tocar('capitulo', 'estudiar');
                setStudy({});
              }}
              onSheet={(s) => tocar('capitulo', s)}
              colors={colors}
            />
          ) : undefined
        }
      />
      {dramatizar && book && <DramatizarHoja book={bookId} chapter={chapter} title={title} colors={colors} onClose={() => setDramatizar(false)} />}

      <ScrollView
        ref={scroll}
        // En la web el gesto horizontal es para pasar la hoja (usePageSwipe): el navegador solo desplaza en vertical.
        // En el teléfono el texto tiene fondo propio: es la foto de la hoja al pasarla (HojaNativa).
        style={Platform.OS === 'web' ? ({ touchAction: 'pan-y pinch-zoom' } as object) : { backgroundColor: colors.background }}
        onLayout={(e) => {
          altoVista.current = e.nativeEvent.layout.height;
          if (Platform.OS !== 'web') hoja.medir(e);
        }}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + HEADER_HEIGHT + TOOLBAR_HEIGHT + 10 }]}
        scrollEventThrottle={16}
        // Mientras se arrastra el dedo para elegir varios versículos, el texto no se desplaza con él.
        scrollEnabled={!arrastrando}
        onTouchMove={Platform.OS === 'web' ? undefined : (e) => moverArrastre(e.nativeEvent.pageX, e.nativeEvent.pageY)}
        onTouchEnd={Platform.OS === 'web' ? undefined : terminarArrastre}
        onTouchCancel={Platform.OS === 'web' ? undefined : terminarArrastre}
        onScrollBeginDrag={() => {
          movioConDedo.current = true;
          destino.current = null;
        }}
        onContentSizeChange={(_, height) => {
          // El texto puede crecer al terminar de pintarse: se vuelve a ver si el final sigue a la vista.
          revisarFin(scrollY.current);
          // De vuelta al capítulo de antes, en cuanto el texto ocupa lo bastante se deja donde estaba.
          const pedido = destino.current;
          if (pedido !== null && verses && height > pedido) scroll.current?.scrollTo({ y: pedido, animated: false });
          const y = restoreY.current;
          if (y === null || !verses || height < y) return;
          restoreY.current = null;
          scroll.current?.scrollTo({ y, animated: false });
        }}
        onScroll={(e) => {
          const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
          scrollY.current = contentOffset.y;
          const max = contentSize.height - layoutMeasurement.height;
          altoVista.current = layoutMeasurement.height;
          revisarFin(contentOffset.y);
          setProgress(max > 0 ? Math.min(1, Math.max(0, contentOffset.y / max)) : 1);
          autoHide.onScroll(e);
          if (retoCodigo) {
            const lejos = contentOffset.y > 220 && contentOffset.y + layoutMeasurement.height < contentSize.height - colaReto.current + 60;
            if (lejos !== retoLejos) setRetoLejos(lejos);
          }
        }}
      >
        {retoCodigo && <FranjaReto codigo={retoCodigo} colors={colors} />}
        {book && (
          <View style={styles.chapterHead}>
            <Text style={[styles.bookName, { color: colors.accent }]}>{book.name}</Text>
            <Text style={[styles.chapterNumber, { color: colors.text, fontFamily: serif }]}>{chapter}</Text>
            <View style={styles.versionRow}>
              <Pressable
                onPress={() => setShowVersions(true)}
                style={({ pressed }) => [styles.version, { borderColor: colors.border }, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={`Versión: ${version?.name ?? tr('Reina-Valera 1909')}. Cambiar versión`}
              >
                <Text style={[styles.versionText, { color: colors.muted }]}>{version?.abbr ?? 'RV1909'}</Text>
                <ChevronDownIcon color={colors.muted} size={14} strokeWidth={2.2} />
              </Pressable>
              <Pressable
                onPress={() => navigate(() => router.push(compareHref(bookId, chapter) as never), 'forward')}
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                  styles.version,
                  styles.compare,
                  { borderColor: hovered ? colors.accent : colors.border },
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={tr('Comparar versiones de este capítulo')}
              >
                <CompareIcon color={colors.muted} size={15} strokeWidth={2} />
                <Text style={[styles.versionText, { color: colors.muted }]}>{tr('Comparar')}</Text>
              </Pressable>
            </View>
            {/* Las versiones con licencia llevan su aviso a la vista desde que se abre el capítulo, no solo al final. */}
            <AvisoDerechos version={version?.id} colors={colors} forma="corto" />
            {/* Nadie lee solo: cuántas personas tienen abierto este capítulo ahora mismo, sin nombres. */}
            <LeyendoContigo key={`${bookId}/${chapter}`} libro={bookId} capitulo={chapter} colors={colors} />
            {/* El libro de un vistazo: entero al empezar el libro; después, solo en qué parte vas. */}
            {panorama && (chapter === 1 ? (
              <TarjetaPanorama panorama={panorama} nombre={book.name} colors={colors} donde="lector" />
            ) : (
              <ParteActual panorama={panorama} chapter={chapter} colors={colors} />
            ))}

            {interlinearOn && (
              <Text style={[styles.studyHint, { color: colors.muted }]}>
                {listening
                  ? tr('Cada {original} se ilumina mientras suena. Tócala para saltar a ella.', { original: original(book).word })
                  : tr('Toca una {original} para ver su significado y gramática.', { original: original(book).word })}
              </Text>
            )}
          </View>
        )}

        {error === NOT_DOWNLOADED ? (
          <Appear style={{ marginTop: 24 }}>
            <NeedsConnection
              title={tr('Este capítulo no está descargado')}
              intro={`Sin conexión solo se abre lo que guardaste en este dispositivo. Descarga ${book?.name ?? 'este libro'} o toda la Biblia para leerla en cualquier lugar.`}
            />
          </Appear>
        ) : (
          error && <Text style={{ color: colors.muted }}>{error}</Text>
        )}
        {!verses && !error && <ActivityIndicator color={colors.accent} style={{ marginTop: 48 }} />}

        {verses && !verseBlocks && (
          <View
            onLayout={(e) => {
              paragraphHeight.current = e.nativeEvent.layout.height;
              paragraphY.current = e.nativeEvent.layout.y;
              paragraphX.current = e.nativeEvent.layout.x;
              scrollToTargetInParagraph();
            }}
          >
            {paragraphs(verses, paragraphEnds).map((group) => (
              <Text
                key={group[0][0]}
                onLayout={(e) => {
                  const { y, height } = e.nativeEvent.layout;
                  // Para elegir arrastrando en el teléfono: dónde está el párrafo y qué letras ocupa cada versículo
                  let letras = 0;
                  const previo = parrafos.current[group[0][0]];
                  parrafos.current[group[0][0]] = {
                    y,
                    h: height,
                    lineas: previo?.lineas ?? [],
                    tramos: group.map(([n, t, label], i) => [n, (letras += (i ? 1 : 0) + String(label ?? n).length + 1 + t.length)]),
                  };
                  if (target && group.some(([n]) => n === target)) {
                    parrafoObjetivo.current = { y, height, grupo: group.map(([n, t]) => [n, t.length]) };
                    scrollToTargetInParagraph();
                  }
                }}
                onTextLayout={(e) => {
                  const p = parrafos.current[group[0][0]];
                  if (p) p.lineas = e.nativeEvent.lines;
                  else parrafos.current[group[0][0]] = { y: 0, h: 0, lineas: e.nativeEvent.lines, tramos: [] };
                }}
                style={{ fontFamily, fontSize: size, lineHeight: size * 1.7, color: colors.text, marginBottom: size * 0.8 }}
              >
                {group.map(([n, text, label], i) => (
                  <Text
                    key={n}
                    nativeID={`verso-${n}`}
                    onPress={(e) => tocarParrafo(n, e)}
                    onLongPress={() => mantener(n)}
                    {...presionarWeb(n)}
                    style={
                      marcado(n)
                        ? {
                            backgroundColor: mark(n) ?? colors.highlight,
                            textDecorationLine: 'underline',
                            textDecorationColor: colors.accent,
                          }
                        : { backgroundColor: mark(n) }
                    }
                  >
                    <Text style={{ fontSize: size * 0.6, color: colors.accent, fontWeight: '700' }}>
                      {i === 0 ? '' : ' '}
                      {label ?? n}
                      {'\u2009'}
                    </Text>
                    {withNames(n, text)}
                    {footMark(n)}
                    {noteMark(n)}
                  </Text>
                ))}
              </Text>
            ))}
          </View>
        )}

        {verses &&
          verseBlocks &&
          verses.map(([n, text, label]) =>
            interlinearOn ? (
              <View
                key={n}
                nativeID={`verso-${n}`}
                onLayout={(e) => {
                  verseY.current[n] = e.nativeEvent.layout.y;
                  posVerso.current[n] = { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height };
                  if (n === target) scrollToY(e.nativeEvent.layout.y);
                }}
              >
                <StudyVerse
                  listening={listening}
                  n={n}
                  text={text}
                  words={interlinear[String(n)]}
                  rtl={original(book).rtl}
                  refCount={xrefs[String(n)]?.length ?? 0}
                  selected={marcado(n)}
                  mark={mark(n)}
                  fontSize={size}
                  fontFamily={fontFamily}
                  colors={colors}
                  onSelect={(e) => select(n, e)}
                  onLongPress={() => mantener(n)}
                  onWord={(i) => {
                    // Mientras suena la lectura original, tocar una palabra salta a ella; en pausa, abre su ficha.
                    if (!(listening && getPlayer().playing && seekWord(n, i))) setWord({ verse: n, index: i });
                  }}
                  onRefs={() => {
                    setSelected(n);
                    setPanelTab('referencias');
                  }}
                />
              </View>
            ) : (
              <Pressable
                key={n}
                onPress={(e) => select(n, e)}
                onLongPress={() => mantener(n)}
                delayLongPress={380}
                nativeID={`verso-${n}`}
                onLayout={(e) => {
                  posVerso.current[n] = { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height };
                  if (n === target) scrollToY(e.nativeEvent.layout.y);
                }}
                accessibilityState={{ selected: sel.includes(n) }}
                style={[
                  styles.verseLine,
                  { backgroundColor: mark(n) },
                  marcado(n) && { backgroundColor: colors.highlight },
                  multi && sel.includes(n) && styles.verseLineVarios,
                  multi && sel.includes(n) && { borderLeftColor: colors.accent },
                ]}
              >
                <Text style={{ fontFamily, fontSize: size, lineHeight: size * 1.6, color: colors.text }}>
                  <Text style={{ fontSize: size * 0.6, color: colors.accent, fontWeight: '700' }}>{label ?? n} </Text>
                  {withNames(n, text)}
                  {footMark(n)}
                  {noteMark(n)}
                </Text>
              </Pressable>
            ),
          )}

        {/* Donde termina el texto: al tenerlo a la vista el tiempo suficiente, el capítulo cuenta como leído. */}
        {verses && (
          <View
            testID="fin-del-texto"
            onLayout={(e) => {
              finTexto.current = e.nativeEvent.layout.y;
              revisarFin(scrollY.current);
            }}
          />
        )}
        {/* Las notas de la versión van con el texto al que pertenecen, antes del cierre del capítulo. */}
        {verses && footnotes.length > 0 && (
          <View style={[styles.footnotes, { borderColor: colors.border }]}>
            <Text style={[styles.footnotesTitle, { color: colors.muted }]}>Notas de la {version?.abbr ?? 'versión'}</Text>
            {footnotes.map((f) => (
              <Text key={f.letter} style={[styles.footnote, { color: colors.text }]}>
                <Text style={{ color: colors.accent, fontWeight: '700' }}>
                  {chapter}:{f.n}
                  {f.letter}
                </Text>
                {'  '}
                {f.text}
              </Text>
            ))}
          </View>
        )}
        {/* Como en YouVersion: al terminar el texto, una píldora con el titular que abre el aviso completo. */}
        {verses && <CreditoCapitulo version={version} colors={colors} deLaApi={extras?.copyright} />}
        {verses && retoCodigo && book ? (
          // Se mide el alto de todo lo que va desde «Ya lo leí» hasta abajo (en la web onLayout solo avisa si cambia el
          // tamaño, no la posición): con eso a la vista, la píldora sobra.
          <View onLayout={(e) => (colaReto.current = e.nativeEvent.layout.height)}>
            <FinReto codigo={retoCodigo} book={bookId} chapter={chapter} colors={colors} />
            <ChapterEnd book={book} chapter={chapter} colors={colors} alFinal={alFinal === `${bookId}/${chapter}`} />
          </View>
        ) : (
          verses && book && <ChapterEnd book={book} chapter={chapter} colors={colors} alFinal={alFinal === `${bookId}/${chapter}`} />
        )}
      </ScrollView>
      {hoja.capa}
      {retoCodigo && retoLejos && selected === null && !arrastrando && (
        // Encima de la píldora de capítulos; cuando esa se esconde al bajar, esta baja a su sitio y sigue a la vista.
        <Animated.View
          pointerEvents="box-none"
          style={[styles.navWrap, { bottom: 84, transform: [{ translateY: chrome.interpolate({ inputRange: [0, 1], outputRange: [0, 60] }) }] }]}
        >
          <PildoraReto codigo={retoCodigo} colors={colors} />
        </Animated.View>
      )}

      {/* Mientras se arrastra el dedo para elegir varios, la barra no tapa el texto: sale al soltar. */}
      {arrastrando ? null : selected !== null && book && verses ? (
        <Appear
          key="actions"
          onLayout={(e) => (actionBarTop.current = e.nativeEvent.layout.y)}
          style={[styles.actionBar, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <View style={styles.actionHead}>
            <View style={styles.actionRef}>
              <Text style={{ color: colors.accent, fontWeight: '700' }} numberOfLines={1}>
                {cita}
              </Text>
              {varios && (
                <View style={[styles.cuenta, { backgroundColor: colors.accentSoft }]}>
                  <Text style={[styles.cuentaText, { color: colors.accent }]}>{sel.length}</Text>
                </View>
              )}
            </View>
            <View style={styles.swatches}>
              {[...(Object.keys(HIGHLIGHT_COLORS) as HighlightColor[]), ...(propio ? [propio] : [])].map((c) => (
                <Pressable
                  key={c}
                  onPress={() => paint(c)}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={(() => {
                    const nombre = esPropio(c) ? tr('tu color') : c;
                    return pintado(c) ? tr('Quitar resaltado {c}', { c: nombre }) : tr('Resaltar en {c}', { c: nombre });
                  })()}
                  style={({ pressed }) => [
                    styles.swatch,
                    { backgroundColor: colorDe(c), borderColor: pintado(c) ? colors.accent : colors.border },
                    pressed && styles.pressed,
                  ]}
                  testID={esPropio(c) ? 'resaltar-propio' : undefined}
                >
                  {pintado(c) && <CloseIcon color={colors.text} size={12} />}
                </Pressable>
              ))}
              {/* Botón multicolor: abre la paleta para elegir un color propio (Mike, 2026-12-18). */}
              <Pressable
                onPress={() => setPaleta((v) => !v)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={tr('Elegir otro color')}
                accessibilityState={{ expanded: paleta }}
                style={({ pressed }) => [styles.swatch, { borderColor: paleta ? colors.accent : 'transparent', borderWidth: 1.5, overflow: 'hidden' }, pressed && styles.pressed]}
                testID="resaltar-paleta"
              >
                <Multicolor size={22} />
              </Pressable>
            </View>
            <Pressable
              onPress={() => setSelected(null)}
              accessibilityRole="button"
              accessibilityLabel={tr('Quitar selección')}
              hitSlop={8}
              style={({ pressed }) => [styles.close, { backgroundColor: colors.background }, pressed && styles.pressed]}
            >
              <CloseIcon color={colors.muted} size={16} />
            </Pressable>
          </View>
          {paleta && (
            <View style={styles.paleta} testID="paleta-propia">
              {[PALETA_PROPIA.slice(0, 6), PALETA_PROPIA.slice(6)].map((fila, i) => (
                <View key={i} style={styles.paletaFila}>
                  {fila.map((c) => (
                    <Pressable
                      key={c}
                      onPress={() => {
                        setColorPropio(c as `#${string}`);
                        setPaleta(false);
                        paint(c as `#${string}`);
                      }}
                      hitSlop={4}
                      accessibilityRole="button"
                      accessibilityLabel={tr('Resaltar en {c}', { c })}
                      style={({ pressed }) => [styles.paletaColor, { backgroundColor: c, borderColor: propio === c ? colors.text : 'transparent' }, pressed && styles.pressed]}
                    />
                  ))}
                </View>
              ))}
            </View>
          )}
          {varios ? (
            <Text style={[styles.consejo, { color: colors.muted }]}>
              {multi ? tr('{length} versículos elegidos · toca otros para sumarlos o quitarlos', { length: sel.length }) : tr('Toca otros versículos para sumarlos')}
            </Text>
          ) : (
            <>
              <AtencionCaja
                nota={notes[selected]?.text}
                resaltado={!!marks[selected]}
                colors={colors}
                onEscribir={(dictar) => {
                  tocar('versiculo', dictar ? 'atencion-dictar' : 'atencion');
                  setDictarNota(dictar);
                  setWriting(true);
                }}
              />
              <FichaChips rows={fichasDelVersiculo(fichas, selected)} colors={colors} onOpen={openFicha} />
              {!sabeVarios && !(marks[selected] && !notes[selected]) && (
                <Pressable
                  onPress={() => {
                    setSabeVarios(true);
                    AsyncStorage.setItem(SABE_VARIOS, '1').catch(() => {});
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.consejoBoton, pressed && { opacity: 0.6 }]}
                >
                  <Text style={[styles.consejo, { color: colors.muted }]}>
                    {tr('Toca otros versículos para sumarlos, o mantén presionado y arrastra.')} <Text style={{ color: colors.accent, fontWeight: '700' }}>{tr('Entendido')}</Text>
                  </Text>
                </Pressable>
              )}
            </>
          )}
          {/* Todas las acciones a la vista, en una rejilla de cuatro columnas */}
          <View style={styles.actions}>
            {verseActions.map((t, i) => (
              <ToolButton key={t.key} index={i} label={t.label} icon={t.icon} badge={t.badge} colors={colors} onPress={t.onPress} width={verseActions.length > 8 ? '20%' : '25%'} />
            ))}
          </View>
        </Appear>
      ) : (
        // Sigue montada mientras carga otro capítulo: si desapareciera, se cortaría la hoja al pasarla (fixedInTransition).
        book && (
          <Animated.View
            style={[
              styles.navWrap,
              {
                opacity: chrome.interpolate({ inputRange: [0, 0.7], outputRange: [1, 0], extrapolate: 'clamp' }),
                transform: [{ translateY: chrome.interpolate({ inputRange: [0, 1], outputRange: [0, 96] }) }],
              },
            ]}
            pointerEvents="box-none"
          >
            <Appear key="nav" style={[styles.navPill, { backgroundColor: colors.surface, borderColor: colors.border }, fixedInTransition('capitulos')]}>
              <Pressable
                onPress={() => go(-1)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={tr('Capítulo anterior')}
                style={({ pressed }) => [styles.navArrow, pressed && { backgroundColor: colors.accentSoft }]}
              >
                <ChevronLeftIcon color={colors.text} size={20} strokeWidth={2} />
              </Pressable>
              <Pressable onPress={() => navigate(() => router.push('/libros'))} accessibilityRole="button" style={styles.navTitle}>
                <Text style={[styles.navTitleText, { color: colors.text }]} numberOfLines={1}>
                  {title}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => go(1)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={tr('Capítulo siguiente')}
                style={({ pressed }) => [styles.navArrow, pressed && { backgroundColor: colors.accentSoft }]}
              >
                <ChevronRightIcon color={colors.text} size={20} strokeWidth={2} />
              </Pressable>
            </Appear>
          </Animated.View>
        )
      )}

      {book && selected !== null && panelTab && verses && (
        <VersePanel
          book={book}
          books={books}
          chapter={chapter}
          verse={selected}
          verses={multi ? sel : undefined}
          text={selectedText}
          initialTab={panelTab}
          comentario={comentarioPedido}
          onClose={() => setPanelTab(null)}
        />
      )}
      {word && interlinear[String(word.verse)]?.[word.index] && book && (
        <WordCard
          word={interlinear[String(word.verse)][word.index]}
          reference={`${book.name} ${chapter}:${word.verse}`}
          study={{ book, chapter, verse: word.verse, index: word.index }}
          onClose={() => setWord(null)}
        />
      )}
      {study && book && (
        <StudyPanel book={book} chapter={chapter} verse={study.verse} hasta={study.hasta} onClose={() => setStudy(null)} />
      )}
      {sharing && book && selected !== null && (
        <VerseImage
          verse={{
            book: book.id,
            chapter,
            verse: selected,
            ...(multi && { verses: sel }),
            text: selectedText,
            reference: cita,
            version: version?.abbr ?? tr('RV1909'),
          }}
          onClose={() => setSharing(false)}
        />
      )}
      {praying && book && selected !== null && (
        <OrarConVersiculo
          versiculo={{ book: book.id, chapter, verse: selected, reference: cita, text: selectedText }}
          onClose={() => setPraying(false)}
        />
      )}
      {writing && book && selected !== null && !multi && (
        <NoteEditor
          book={book.id}
          chapter={chapter}
          verse={selected}
          reference={`${book.name} ${chapter}:${selected}`}
          text={selectedText}
          dictar={dictarNota}
          onClose={() => setWriting(false)}
        />
      )}
      {showSettings && <ReaderSettings onClose={() => setShowSettings(false)} />}
      {showVersions && <VersionPicker versions={versions} onClose={() => setShowVersions(false)} />}
    </View>
  );
}

/**
 * «¿Qué te llamó la atención?» en la hoja del versículo (Mike, 2026-12-18): una sola invitación, como la hoja de un
 * diario. Recién resaltado y sin nota, crece para invitar; con nota, la muestra. Tocarla abre la escritura a pantalla
 * completa (NoteEditor), y el micrófono la abre escuchando.
 */
// El círculo multicolor del botón de la paleta: seis gajos de colores.
function Multicolor({ size }: { size: number }) {
  const r = size / 2;
  const tonos = ['#F97316', '#EAB308', '#84CC16', '#0EA5E9', '#6366F1', '#EC4899'];
  return (
    <Svg width={size} height={size}>
      {tonos.map((c, i) => {
        const a0 = (i / tonos.length) * 2 * Math.PI - Math.PI / 2;
        const a1 = ((i + 1) / tonos.length) * 2 * Math.PI - Math.PI / 2;
        const d = `M${r},${r} L${r + r * Math.cos(a0)},${r + r * Math.sin(a0)} A${r},${r} 0 0 1 ${r + r * Math.cos(a1)},${r + r * Math.sin(a1)} Z`;
        return <Path key={c} d={d} fill={c} />;
      })}
    </Svg>
  );
}

// El papel de la hoja en claro, el del boceto 2a.
const PAPEL = '#FBF3E7';
const PAPEL_BORDE = '#EBD6B8';
const PAPEL_RENGLON = '#EFDFC6';

function AtencionCaja({
  nota,
  resaltado,
  colors,
  onEscribir,
}: {
  nota?: string;
  resaltado: boolean;
  colors: ReturnType<typeof useColors>;
  onEscribir: (dictar: boolean) => void;
}) {
  // Recién resaltado y sin nota: la hoja de diario del boceto (renglones, pregunta grande, pie y micrófono).
  const grande = resaltado && !nota;
  const mic = voiceSupported() && (
    <Pressable
      onPress={() => onEscribir(true)}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={tr('Dictar')}
      style={({ pressed }) => [styles.atencionMic, { backgroundColor: colors.warm }, grande && styles.atencionMicGrande, pressed && styles.pressed]}
    >
      <MicIcon color="#FFFFFF" size={grande ? 24 : 18} />
    </Pressable>
  );
  return (
    <Pressable
      onPress={() => onEscribir(false)}
      accessibilityRole="button"
      accessibilityLabel={nota ? tr('Tu nota: {nota}. Tocar para editarla', { nota }) : tr('¿Qué te llamó la atención? Toca para escribir o dictar')}
      style={({ pressed }) => [
        styles.atencion,
        { backgroundColor: colors.warmSoft, borderColor: colors.border },
        grande && styles.atencionGrande,
        grande && !isDark(colors) && { backgroundColor: PAPEL, borderColor: PAPEL_BORDE },
        pressed && (grande ? styles.pressedSoft : styles.pressed),
      ]}
      testID="atencion-caja"
    >
      {grande ? (
        <>
          {/* Renglones de cuaderno en el espacio libre, sin cruzar el texto (como el boceto). */}
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            {[0, 1].map((i) => (
              <View key={i} style={[styles.renglon, { top: 134 + i * 34, backgroundColor: isDark(colors) ? colors.border : PAPEL_RENGLON }]} />
            ))}
          </View>
          <Text style={[styles.atencionPreguntaGrande, { color: colors.text, fontFamily: serif }]}>{tr('¿Qué te llamó la atención?')}</Text>
          <Text style={[styles.atencionAyuda, { color: colors.muted }]}>{tr('Toca para escribir o dictar.')}</Text>
          <View style={styles.atencionPie}>
            <Text style={[styles.atencionPieTexto, { color: colors.muted }]} numberOfLines={1}>
              {tr('Queda como tu nota')}
            </Text>
            {mic}
          </View>
        </>
      ) : (
        <View style={styles.atencionFila}>
          <View style={{ flex: 1 }}>
            {nota ? (
              <>
                <Text style={[styles.atencionKicker, { color: colors.warm }]}>{tr('Tu nota')}</Text>
                <Text style={[styles.atencionNota, { color: colors.text, fontFamily: serif }]} numberOfLines={2}>
                  {nota}
                </Text>
              </>
            ) : (
              <Text style={[styles.atencionPregunta, { color: colors.text, fontFamily: serif }]}>{tr('¿Qué te llamó la atención?')}</Text>
            )}
          </View>
          {mic}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  atencion: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 10, paddingLeft: 14, paddingRight: 10, marginTop: 12, overflow: 'hidden' },
  atencionGrande: { minHeight: 250, borderRadius: 22, borderWidth: 1, paddingTop: 20, paddingBottom: 14, paddingLeft: 20, paddingRight: 14 },
  atencionFila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  renglon: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth },
  atencionPregunta: { fontSize: 17, lineHeight: 23 },
  atencionPreguntaGrande: { fontSize: 26, lineHeight: 32, maxWidth: 240 },
  atencionAyuda: { fontSize: 15, marginTop: 8 },
  atencionPie: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 'auto', paddingTop: 16 },
  atencionPieTexto: { fontSize: 13, flex: 1 },
  atencionKicker: { fontSize: 11, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  atencionNota: { fontSize: 16, lineHeight: 22, marginTop: 2 },
  atencionMic: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  atencionMicGrande: { width: 56, height: 56, borderRadius: 28, boxShadow: '0 6px 16px rgba(148, 86, 26, 0.28)' } as never,
  pressed: { opacity: 0.7, transform: [{ scale: 0.94 }] },
  pressedSoft: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  content: { paddingHorizontal: 24, paddingBottom: 140, maxWidth: 680, width: '100%', alignSelf: 'center' },
  chapterHead: { alignItems: 'center', marginTop: 16, marginBottom: 24 },
  bookName: { fontSize: 13, fontWeight: '700', letterSpacing: 2.5, textTransform: 'uppercase' },
  chapterNumber: { fontSize: 64, lineHeight: 72, marginTop: 4 },
  version: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 28,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: 12,
    paddingRight: 9,
  },
  versionRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  compare: { paddingLeft: 10, paddingRight: 12, gap: 5 },
  versionText: { fontSize: 12.5, fontWeight: '700', letterSpacing: 0.4, lineHeight: 16 },
  studyHint: { fontSize: 13, textAlign: 'center', marginTop: 12, maxWidth: 360 },
  verseLine: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3, marginHorizontal: -6 },
  // Con varios elegidos, una raya de acento a la izquierda los une a la vista.
  verseLineVarios: { borderLeftWidth: 3, borderTopLeftRadius: 2, borderBottomLeftRadius: 2, paddingLeft: 3 },
  actionRef: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  cuenta: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  cuentaText: { fontSize: 11.5, fontWeight: '800', lineHeight: 14 },
  consejo: { fontSize: 12.5, lineHeight: 17, marginTop: 8 },
  consejoBoton: { alignSelf: 'flex-start' },
  footnotes: { marginTop: 28, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, gap: 8 },
  footnotesTitle: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  footnote: { fontSize: 14, lineHeight: 21 },
  navWrap: { position: 'absolute', bottom: 24, left: 0, right: 0, alignItems: 'center' },
  navPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 4,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  navArrow: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  navTitle: { height: 38, justifyContent: 'center', paddingHorizontal: 10, minWidth: 96, alignItems: 'center' },
  navTitleText: { fontWeight: '600', fontSize: 15, lineHeight: 20 },
  actionBar: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 20,
    maxWidth: 560,
    alignSelf: 'center',
    marginHorizontal: 'auto',
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    paddingBottom: 12,
    paddingHorizontal: 14,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  actionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  swatches: { flexDirection: 'row', gap: 8, marginLeft: 'auto', marginRight: 2 },
  // Dos filas de seis, de borde a borde.
  paleta: { gap: 12, marginTop: 14, paddingHorizontal: 4 },
  paletaFila: { flexDirection: 'row', justifyContent: 'space-between' },
  paletaColor: { width: 34, height: 34, borderRadius: 17, borderWidth: 2 },
  swatch: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  close: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12, marginTop: 14, marginHorizontal: -6 },
  letter: { fontFamily: serif, fontSize: 21, lineHeight: 24, textAlign: 'center', width: 22, includeFontPadding: false },
});

const SABE_VARIOS = 'lector-sabe-varios';
/** Lo mínimo que lleva abierto un capítulo para que llegar al final cuente como leído. */
const LEER_MIN_MS = 8000;

/** Agrupa los versículos en párrafos según los finales de párrafo del griego o del hebreo (sin datos: un solo párrafo). */
function paragraphs(verses: Verse[], ends: number[]): Verse[][] {
  const groups: Verse[][] = [[]];
  for (const v of verses) {
    groups[groups.length - 1].push(v);
    if (ends.includes(v[0]) && v !== verses[verses.length - 1]) groups.push([]);
  }
  return groups;
}
