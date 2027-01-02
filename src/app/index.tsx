import { tocar } from '@/lib/toques';
import { Stack, router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Boton, PildoraMenu, Recorrido, medirObjetivo, useObjetivo, type Caja } from '@/components/ds';
import MenuPerfil from '@/components/MenuPerfil';

import Appear from '@/components/Appear';
import Bienvenida from '@/components/Bienvenida';
import PlanIcon from '@/components/PlanIcon';
import Accesos from '@/components/hoy/Accesos';
import CieloHoy, { horaDelDia, type Hora } from '@/components/hoy/CieloHoy';
import {
  BellIcon,
  CheckIcon,
  LecternIcon,
  HeartIcon,
  MicIcon,
  OpenBookIcon,
  PersonIcon,
  SearchIcon,
  ShareIcon,
  ArrowRightIcon,
  ChevronRightIcon,
  FlameIcon,
  PrayIcon,
  type IconProps,
  RepeatIcon,
  PeopleIcon,
  LiveIcon,
} from '@/components/icons';
import { avisoHoy, usePropositos } from '@/lib/propositos';
import InvitacionSembrar from '@/components/InvitacionSembrar';
import ParaTiHoy, { useDevocionalParaTi } from '@/components/ParaTi';
import ComunidadHoyCard from '@/components/hoy/ComunidadHoy';
import HoyEnZarza from '@/components/hoy/HoyEnZarza';
import MiAnoHoy from '@/components/hoy/MiAnoHoy';
import { NavidadHoy } from '@/components/hoy/NavidadHoy';
import { AnioNuevoHoy } from '@/components/hoy/AnioNuevoHoy';
import SigueDondeIbas, { FilaHoy, PlanFila, planQueToca } from '@/components/hoy/SigueDondeIbas';
import { kickerReto, retarA, useRetosParaMi } from '@/components/reto/RetosCard';
import { lineaPresencia } from '@/lib/retoTexto';
import { desdeCuando, oracionDeHoy } from '@/lib/orandoHoy';
import { responder, useOraciones } from '@/lib/oraciones';
import HoyJovenes from '@/components/jovenes/HoyJovenes';
import HoyNinos from '@/components/ninos/HoyNinos';
import SermonDelDia from '@/components/hoy/SermonDelDia';
import { Avatar } from '@/components/comunidad/ui';
import { InvitacionCuenta, NubeEstado, useEstadoNube } from '@/components/Sincronia';
import StudyPanel from '@/components/StudyPanel';
import VerseImage from '@/components/VerseImage';
import { debeVerBienvenida, debeVerGuiaPersona, guiaPersonaVista } from '@/lib/bienvenida';
import { useAccount } from '@/lib/comunidad';
import { Book, Version, getBooks, getChapter, getVersions } from '@/lib/data';
import { cerrarInvitacion, soporte, useAvisos } from '@/lib/avisos';
import { greeting, greetingName, questionOfTheDay, verseOfTheDay } from '@/lib/daily';
import { palabraDeLaSemana, palabraHref } from '@/lib/palabras';
import { PLANS, dateKey, nextSeason, usePlans, useWords } from '@/lib/planes';
import { WEEKLY_GOAL, useProgress, weekDays } from '@/lib/progress';
import { useRacha } from '@/lib/racha';
import { useServicio } from '@/lib/servicioUso';
import { useCaminoPropio } from '@/lib/sellosBibliaAnio';
import { RachaChip } from '@/components/Racha';
import { seasonTint } from '@/lib/retos';
import { fraseEnPlan, useEnPlan } from '@/lib/enPlanes';
import { ganadosRecientes, sellosPara, useSellos } from '@/lib/sellos';
import { diaDeHoy, semanaActiva, siguiente, useSemanas } from '@/lib/semanas';
import { chapterHref, devocionalHref, verseHref } from '@/lib/routes';
import { dueCards, useCards } from '@/lib/tarjetas';
import { serif, useColors, useLastRead, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';
import { catalogo } from '@/lib/todo';
import { ordenar, useUso } from '@/lib/usoFunciones';
import { ordenHoy } from '@/lib/tipoPersona';
import { esTerminado, tituloDe, tipoInfo, useTaller } from '@/lib/taller';
import { compilacion, etiqueta } from '@/lib/version';
import { voiceSupported } from '@/lib/voz';

import { idiomaActual, t } from '@/lib/i18n';
/**
 * Inicio («Hoy»). En el Modo Jóvenes, su propio Hoy con la misión del día (src/components/jovenes/HoyJovenes.tsx);
 * en el Espacio Niños, la historia que sigue y el versículo de la semana (src/components/ninos/HoyNinos.tsx).
 */
export default function Hoy() {
  const { settings } = useSettings();
  const { ready, llave } = useAccount();
  const [bienvenida, setBienvenida] = useState(false);
  const [guia, setGuia] = useState(false);
  const yaEligio = (settings.persona ?? 'todo') !== 'todo';
  // La primera vez que se abre Zarza (sin nada leído ni cuenta) sale la bienvenida de tres pasos. A quien ya la usaba,
  // una vez, el recorrido que le enseña dónde elegir cómo la usa (el chevron de la foto).
  useEffect(() => {
    if (!ready || settings.modo !== 'general') return;
    debeVerBienvenida(!!llave).then((b) => {
      setBienvenida(b);
      if (!b) debeVerGuiaPersona(yaEligio).then(setGuia);
    });
    // yaEligio solo cuenta al abrir: elegir durante el recorrido no lo corta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, llave, settings.modo]);
  if (settings.modo === 'jovenes') return <HoyJovenes />;
  if (settings.modo === 'ninos') return <HoyNinos />;
  return (
    <>
      <Today
        guia={guia}
        finGuia={() => {
          setGuia(false);
          guiaPersonaVista();
        }}
      />
      {bienvenida && <Bienvenida onDone={() => setBienvenida(false)} />}
    </>
  );
}

/** Inicio para todos: seguir leyendo, el versículo del día, la semana y accesos. */
function Today({ guia, finGuia }: { guia: boolean; finGuia: () => void }) {
  const version = compilacion();
  const [menu, setMenu] = useState<{ caja: Caja | null } | null>(null);
  const objetivoPerfil = useObjetivo('perfil');
  const colors = useColors();
  const { usuario } = useAccount();
  const saludo = greetingName(usuario);
  const { settings } = useSettings();
  const progress = useProgress();
  const racha = useRacha();
  const servicio = useServicio();
  const camino = useCaminoPropio();
  const plans = usePlans();
  const words = useWords();
  const due = dueCards(useCards()).length;
  const orando = oracionDeHoy(useOraciones());
  const semana = semanaActiva(useSemanas().semanas);
  // Quien predica o enseña (src/lib/tipoPersona.ts) ve arriba el mensaje que está preparando.
  const persona = settings.persona ?? 'todo';
  const { mensajes } = useTaller();
  const preparando = persona === 'predicar' ? [...mensajes].filter((m) => !esTerminado(m)).sort((a, b) => b.actualizado.localeCompare(a.actualizado))[0] : undefined;
  const [books, setBooks] = useState<Book[]>([]);
  const last = useLastRead();
  const nube = useEstadoNube();
  const [verseText, setVerseText] = useState<string | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [sharing, setSharing] = useState(false);
  const [devotional, setDevotional] = useState(false);
  const [estudio, setEstudio] = useState(false);
  const daily = verseOfTheDay();
  const devocionalPT = useDevocionalParaTi(daily);
  const avisos = useAvisos();
  // Los retos de preguntas (PR #418): el que falta por hacer y la tarea a la que me sumé, como filas de «Sigue donde ibas».
  const { retos, miCodigo } = useRetosParaMi(!!usuario);
  const { propositos, encomiendas } = usePropositos();
  const propositosAviso = avisoHoy(propositos, encomiendas);
  const reto = retos?.length ? [...retos].sort((a, b) => Number(a.hecho) - Number(b.hecho))[0] : null;
  const tarea = retos?.find((r) => r.tarea) ?? null;
  // En el computador o la tableta acostada, Hoy va en dos columnas.
  const ancho = useWindowDimensions().width >= 1024;
  const [canNotify, setCanNotify] = useState(false);

  useEffect(() => {
    getBooks().then(setBooks).catch(() => {});
    getVersions().then(setVersions).catch(() => {});
    const s = soporte();
    setCanNotify(s === 'si' || s === 'ios-instalar');
  }, []);

  useEffect(() => {
    getChapter(daily.book, daily.chapter, settings.version)
      .then((verses) => setVerseText(verses.find(([n]) => n === daily.verse)?.[1] ?? null))
      .catch(() => setVerseText(null));
  }, [daily.book, daily.chapter, daily.verse, settings.version]);

  const name = (id: string) => books.find((b) => b.id === id)?.name ?? '';
  const dailyRef = `${name(daily.book)} ${daily.chapter}:${daily.verse}`;
  const week = weekDays(progress.days);
  const daysThisWeek = week.filter((d) => d.read).length;
  const chaptersRead = Object.values(progress.chapters).reduce((s, c) => s + c.length, 0);
  const continueTo = useMemo(() => last ?? { book: 'jhn', chapter: 1 }, [last]);
  const libroActual = books.find((b) => b.id === continueTo.book);
  const hora = horaDelDia();
  const uso = useUso();
  const accesos = useMemo(
    () =>
      ordenar(
        catalogo(continueTo)
          .flatMap((g) => g.funciones)
          .filter((f) => !(f.soloAdultos && settings.modo === 'jovenes') && !(f.soloWeb && Platform.OS !== 'web')),
        uso,
        undefined,
        settings.persona,
      ),
    [continueTo, uso, settings.modo, settings.persona],
  );
  // Los planes que aún no empiezan (un reto de temporada) aparecen tres semanas antes
  const soon = dateKey(new Date(Date.now() + 21 * 86_400_000));
  const activePlans = plans.filter((p) => !p.finished && p.started <= soon);
  // El próximo reto de temporada se anuncia desde un mes antes, si la persona aún no se unió
  const upcoming = PLANS.filter((p) => p.season)
    .map((def) => ({ def, season: nextSeason(def)! }))
    .sort((a, b) => a.season.start.localeCompare(b.season.start))
    .find(({ def, season }) => season.daysToStart <= 30 && !plans.some((p) => p.id === `${def.id}-${season.year}`));
  const upcomingTint = upcoming ? seasonTint(upcoming.def.season!, colors) : null;
  // El día del plan es «lo que hay que leer hoy»: va arriba, como la fila principal, en lugar de «Seguir leyendo».
  const planHoy = planQueToca(plans, books, words);
  const planHoyLectura = planHoy ? planHoy.plan.readings[planHoy.hoy.pendiente!] : null;
  const mismoCapitulo = !!planHoyLectura && planHoyLectura[0] === continueTo.book && planHoyLectura[1] === continueTo.chapter;


  // La invitación del día y los accesos: debajo de todo en el teléfono; en pantallas anchas, en la columna izquierda,
  // para que las dos columnas queden parejas.
  const abajo = (
    <>
          {/* Una sola invitación a la vez: la primera que tenga algo que decir hoy. Sembrar va primero (2026-12-19): sale
              como mucho una vez al mes y se va con una respuesta; detrás de la de la cuenta casi nadie la veía. */}
          <UnaALaVez>
            <InvitacionSembrar key="sembrar" chaptersRead={chaptersRead} colors={colors} />
            <InvitacionCuenta key="cuenta" chapters={chaptersRead} />
            {canNotify && avisos.ready && !avisos.endpoint && !avisos.invitacionVista && <InvitacionAvisosHoy key="avisos" colors={colors} />}
          </UnaALaVez>

          {/* Accesos: lo que cada persona más usa, sin repetir la barra de abajo ni lo que ya está en Hoy. */}
          <Appear delay={160}>
            <Accesos
              colors={colors}
              funciones={accesos}
              // «Estudiar con IA» abre el estudio del capítulo que se está leyendo, no solo la lectura.
              abrir={(f) => {
                tocar('hoy', 'acceso');
                if (f.id === 'estudiar') setEstudio(true);
                else navigate(() => router.push(f.href as never), 'forward');
              }}
              todo={() => navigate(() => router.push('/todo' as never), 'forward')}
            />
          </Appear>

    </>
  );

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={[styles.content, ancho && styles.contentAncho]}>
      <Stack.Screen options={{ headerShown: false, title: 'Hoy' }} />

      <Appear>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.date, { color: colors.muted }]}>
              {capitalize(new Date().toLocaleDateString(idiomaActual(), { weekday: 'long', day: 'numeric', month: 'long' }))}
            </Text>
            <Text style={[styles.hello, { color: colors.text, fontFamily: serif }]} numberOfLines={2}>
              {t(greeting())}
              {saludo ? (
                <>
                  ,{' '}
                  <Text style={styles.helloName}>{saludo}</Text>
                </>
              ) : null}
            </Text>
          </View>
          {canNotify && (
            <Pressable
              onPress={() => {
              tocar('hoy', 'notificaciones');
              navigate(() => router.push('/notificaciones' as never), 'forward');
            }}
              style={({ pressed }) => [styles.bell, { backgroundColor: colors.surface, borderColor: colors.border }, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={t('Notificaciones')}
            >
              <BellIcon color={colors.text} size={20} />
            </Pressable>
          )}
          {/* La foto con su chevron: tu perfil y cómo usas Zarza (src/components/MenuPerfil.tsx). */}
          <PildoraMenu
            abierto={!!menu}
            onPress={(caja) => {
              tocar('hoy', 'tipo');
              setMenu({ caja });
            }}
            viewRef={objetivoPerfil}
            accessibilityLabel={nube ? `${t('Tu perfil y cómo usas Zarza')} · ${nube}` : t('Tu perfil y cómo usas Zarza')}
            testID="hoy-perfil"
          >
            <View>
              {usuario ? <Avatar name={usuario.nombre} foto={usuario.foto} racha={settings.tranquila ? 0 : racha.actual} servicio={settings.tranquila ? 0 : servicio.total} camino={settings.tranquila ? 0 : camino} size={38} /> : <View style={styles.sinFoto}><PersonIcon color={colors.text} /></View>}
              <NubeEstado />
            </View>
          </PildoraMenu>
        </View>
        <SemanaTira week={week} dias={daysThisWeek} colors={colors} />
      </Appear>

      <Appear delay={20}>
        <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Pressable
            onPress={() => {
              tocar('hoy', 'buscar');
              navigate(() => router.push('/buscar'), 'forward');
            }}
            style={styles.searchField}
            accessibilityRole="search"
            accessibilityLabel={t('Buscar una cita, unas palabras o una idea')}
          >
            <SearchIcon color={colors.muted} size={22} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.searchTitle, { color: colors.text }]} numberOfLines={1}>
                {t('Buscar en la Biblia')}
              </Text>
              <Text style={{ color: colors.muted, fontSize: 13, marginTop: 1 }} numberOfLines={1}>
                {t('Una cita, unas palabras o una idea')}
              </Text>
            </View>
          </Pressable>
          {voiceSupported() && (
            <Pressable
              onPress={() => {
              tocar('hoy', 'dictar');
              navigate(() => router.push('/buscar?voz=1' as never), 'forward');
            }}
              style={({ pressed }) => [styles.searchMic, { backgroundColor: colors.accentSoft }, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={t('Dictar la búsqueda')}
            >
              <MicIcon color={colors.text} size={20} />
            </Pressable>
          )}
        </View>
      </Appear>

      {/* El saludo de Navidad, el 24 y el 25 de diciembre (src/lib/navidad.ts). */}
      <NavidadHoy />
      {/* El saludo de Año Nuevo, del 30 de diciembre al 7 de enero (src/lib/anioNuevo.ts). */}
      <AnioNuevoHoy />

      {/* Lo delicado de «Para ti» (No estás solo, ¿Cómo sigues?) va en el camino, nunca escondido en el carrusel. */}
      {books.length > 0 && <ParaTiHoy books={books} comun={daily} colors={colors} parte="ayuda" />}

      {/* Hoy en tres partes (Mike, 2026-12-15: «no tan cargado»): la portada, lo que la persona dejó a medias y lo que hay
          para descubrir hoy. En pantallas anchas, lo segundo a la izquierda y lo tercero a la derecha. */}
      <View style={ancho ? styles.columnas : styles.pila}>
        <View style={ancho ? styles.izquierda : styles.pila}>
          {/* El versículo del día es la portada de Hoy: la luz de la hora detrás y el devocional como acción principal. */}
          <Appear delay={60}>
            <View style={[styles.hero, { borderColor: colors.border, backgroundColor: colors.surface }]} testID="hoy-versiculo">
              <CieloHoy colors={colors} hora={hora} />
              <View style={styles.heroHead}>
                <Text style={[styles.kicker, { color: colors.warm }]}>{t('Versículo del día')}</Text>
                <Text style={[styles.heroHora, { color: colors.muted }]}>{t(HORA_TEXTO[hora])}</Text>
              </View>
              <Text style={[styles.verse, { color: colors.text, fontFamily: serif }]}>{verseText ? `«${verseText}»` : ' '}</Text>
              {/* La cita nunca se parte («Roma / nos / 5:8» en Android, Mike 2026-12-18): va entera con su versión y, si
                  los botones no caben al lado, bajan juntos a la línea siguiente. */}
              <View style={styles.refRow}>
                <View style={styles.refCita} testID="hoy-cita">
                  <View style={[styles.refLine, { backgroundColor: colors.warm }]} />
                  <Text style={[styles.ref, { color: colors.text, fontFamily: serif }]} numberOfLines={1}>
                    {dailyRef}
                  </Text>
                  <Text style={[styles.refVersion, { color: colors.muted }]} numberOfLines={1}>
                    {versions.find((v) => v.id === settings.version)?.abbr ?? 'RV1909'}
                  </Text>
                </View>
                <View style={styles.refAcciones}>
                  <SmallButton
                    label={t('Leer')}
                    a11y="Leer el capítulo"
                    icon={OpenBookIcon}
                    colors={colors}
                    onPress={() => {
                      tocar('hoy', 'versiculo');
                      navigate(() => router.push(verseHref(daily.book, daily.chapter, daily.verse)), 'forward');
                    }}
                  />
                  {verseText && (
                    <SmallButton
                      label={t('Compartir')}
                      icon={ShareIcon}
                      colors={colors}
                      onPress={() => {
                        tocar('hoy', 'compartir');
                        setSharing(true);
                      }}
                    />
                  )}
                </View>
              </View>
              {books.length > 0 && (
                <Pressable
                  onPress={() => {
                    tocar('hoy', 'devocional');
                    // Si la persona ha orado por algo en días anteriores, su devocional sale de ese tema («Para ti»).
                    if (devocionalPT && books.some((b) => b.id === devocionalPT.book)) {
                      navigate(
                        () =>
                          router.push(
                            devocionalHref(devocionalPT.book, devocionalPT.chapter, devocionalPT.verse, devocionalPT.hasta, true, devocionalPT.tema) as never,
                          ),
                        'forward',
                      );
                    } else setDevotional(true);
                  }}
                  style={({ pressed }) => [
                    styles.devotional,
                    racha.hoyHecho ? { backgroundColor: colors.accentSoft } : { backgroundColor: colors.warm },
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole="button"
                >
                  <View style={styles.devotionalLabel}>
                    <HeartIcon color={racha.hoyHecho ? colors.text : colors.background} size={18} strokeWidth={2} />
                    <Text style={{ color: racha.hoyHecho ? colors.text : colors.background, fontWeight: '700', fontSize: 15, flexShrink: 1 }}>
                      {racha.hoyHecho ? t('Devocional de hoy hecho') : t('Haz el devocional de hoy')}
                    </Text>
                  </View>
                  {racha.actual > 0 ? (
                    <RachaChip dias={racha.actual} hecha={racha.hoyHecho} colors={colors} claro={!racha.hoyHecho} />
                  ) : (
                    <Text style={{ color: colors.background, fontSize: 13, fontWeight: '600', opacity: 0.8, flexShrink: 0 }} numberOfLines={1}>
                      {t('10 min')}
                    </Text>
                  )}
                </Pressable>
              )}
            </View>
          </Appear>

          <Appear delay={80}>
            <SigueDondeIbas colors={colors}>
              {planHoy && <PlanFila key="plan-hoy" plan={planHoy.plan} books={books} words={words} colors={colors} destacada />}
              {!mismoCapitulo && (
                <FilaHoy
                  key="leer"
                  colors={colors}
                  icono={<OpenBookIcon color={colors.text} size={24} />}
                  kicker={last ? t('Seguir leyendo') : t('Empieza aquí')}
                  titulo={`${name(continueTo.book)} ${continueTo.chapter}`}
                  detalle={libroActual ? t('Cap. {c} de {n}', { c: continueTo.chapter, n: libroActual.chapters }) : undefined}
                  avance={libroActual ? continueTo.chapter / libroActual.chapters : undefined}
                  onPress={() => {
                    tocar('hoy', 'seguir-leyendo');
                    navigate(() => router.push(chapterHref(continueTo.book, continueTo.chapter)), 'forward');
                  }}
                  label={`${last ? t('Seguir leyendo') : t('Empieza aquí')}: ${name(continueTo.book)} ${continueTo.chapter}`}
                  testID="hoy-seguir-leyendo"
                  destacada={!planHoy}
                />
              )}
              {persona === 'predicar' && (
                <FilaHoy
                  key="mensaje"
                  colors={colors}
                  icono={<LecternIcon color={colors.text} size={22} />}
                  kicker={preparando ? t('Tu mensaje en preparación') : t('Para tu próximo mensaje')}
                  titulo={preparando ? tituloDe(preparando, books) : t('Prepara un mensaje')}
                  detalle={preparando ? t(tipoInfo(preparando.tipo).nombre) : t('Desde un pasaje o un tema; la IA te ayuda con el borrador.')}
                  onPress={() => {
                    tocar('hoy', 'mensaje');
                    navigate(() => router.push((preparando ? `/taller/${preparando.id}` : '/taller') as never), 'forward');
                  }}
                  label={preparando ? t('Sigue preparando {titulo}', { titulo: tituloDe(preparando, books) }) : t('Prepara un mensaje')}
                  testID="hoy-mensaje"
                />
              )}
              {persona === 'guiar' && (
                <FilaHoy
                  key="grupo"
                  colors={colors}
                  icono={<PeopleIcon color={colors.text} size={22} />}
                  kicker={t('Para tu grupo')}
                  titulo={t('Prepara el encuentro de esta semana')}
                  detalle={t('Un reto de preguntas del pasaje, sin puntajes públicos')}
                  onPress={() => {
                    tocar('hoy', 'grupo');
                    navigate(() => router.push('/reto/nuevo' as never), 'forward');
                  }}
                  accion={{
                    label: t('Leer en vivo'),
                    icono: <LiveIcon color={colors.text} size={14} />,
                    testID: 'hoy-grupo-vivo',
                    onPress: () => {
                      tocar('hoy', 'grupo');
                      navigate(() => router.push('/vivo' as never), 'forward');
                    },
                  }}
                  label={t('Prepara el encuentro de esta semana para tu grupo')}
                  testID="hoy-grupo"
                />
              )}
              {propositosAviso && (
                <FilaHoy
                  key="propositos"
                  colors={colors}
                  calida
                  portada="propositos"
                  icono={<PrayIcon color={colors.warm} size={22} />}
                  acento={colors.warm}
                  kicker={propositosAviso.tipo === 'encomendar' ? t('Antes de que empiece {ano}', { ano: propositosAviso.ano }) : t('Tus propósitos para {ano}', { ano: propositosAviso.ano })}
                  titulo={propositosAviso.tipo === 'encomendar' ? t('Encomienda tu {ano} a Dios', { ano: propositosAviso.ano }) : t('¿Cómo vas este mes?')}
                  detalle={
                    propositosAviso.tipo === 'encomendar'
                      ? propositosAviso.antes
                        ? t('Hace un año encomendaste {n} cosas. Mira cómo te fue y encomienda el que viene.', { n: propositosAviso.antes })
                        : t('Mira atrás con gratitud, ora por lo que anhelas y entrégaselo.')
                      : propositosAviso.pendientes === 1
                        ? t('1 propósito espera que lo revises y sigas orando')
                        : t('{n} propósitos esperan que los revises y sigas orando', { n: propositosAviso.pendientes })
                  }
                  onPress={() => {
                    tocar('hoy', 'propositos');
                    navigate(() => router.push(`/propositos?ano=${propositosAviso.ano}` as never), 'forward');
                  }}
                  label={t('Propósitos para {ano}', { ano: propositosAviso.ano })}
                  testID="hoy-propositos"
                />
              )}
              {reto && (
                <FilaHoy
                  key="reto"
                  colors={colors}
                  calida={!reto.hecho}
                  icono={reto.hecho ? <CheckIcon color={colors.warm} size={20} /> : <Text style={[styles.retoSigno, { color: colors.warm, fontFamily: serif }]}>?</Text>}
                  kicker={kickerReto(reto)}
                  acento={colors.warm}
                  titulo={reto.titulo}
                  detalle={
                    lineaPresencia(reto.presencia) ||
                    [reto.pasaje === reto.titulo ? null : reto.pasaje, `${reto.preguntas} preguntas`, reto.hecho ? 'hecho' : null].filter(Boolean).join(' · ')
                  }
                  onPress={() => {
                    tocar('hoy', 'reto');
                    navigate(() => router.push(`/reto/${reto.codigo}` as never), 'forward');
                  }}
                  accion={
                    reto.tipo === 'semana'
                      ? {
                          label: t('Reta a alguien'),
                          icono: <ShareIcon color={colors.warm} size={14} />,
                          testID: 'reto-retar-hoy',
                          onPress: () => {
                            tocar('hoy', 'reto-retar');
                            retarA(reto, miCodigo);
                          },
                        }
                      : undefined
                  }
                  label={`${kickerReto(reto)}: ${reto.titulo}`}
                  testID="retos-hoy"
                />
              )}
              {tarea?.tarea && (
                <FilaHoy
                  key="tarea"
                  colors={colors}
                  icono={<CheckIcon color={colors.text} size={20} />}
                  kicker={t('Te sumaste · esta semana')}
                  titulo={tarea.tarea}
                  onPress={() => {
                    tocar('hoy', 'reto');
                    navigate(() => router.push(`/reto/${tarea.codigo}` as never), 'forward');
                  }}
                  label={t('Te sumaste esta semana: {tarea}', { tarea: tarea.tarea })}
                  testID="reto-tarea-hoy"
                />
              )}
              {orando && (
                <FilaHoy
                  key="orando"
                  colors={colors}
                  calida
                  icono={<PrayIcon color={colors.warm} size={20} />}
                  kicker={t('Sigues orando por')}
                  acento={colors.warm}
                  titulo={orando.oracion.titulo}
                  detalle={[t(desdeCuando(orando.dias)), orando.otras ? (orando.otras === 1 ? t('1 petición más') : t('{n} peticiones más', { n: orando.otras })) : null]
                    .filter(Boolean)
                    .join(' · ')}
                  onPress={() => {
                    tocar('hoy', 'orando');
                    navigate(() => router.push('/diario?vista=oraciones' as never), 'forward');
                  }}
                  accion={{
                    label: t('Dios respondió'),
                    icono: <CheckIcon color={colors.warm} size={14} />,
                    testID: 'orando-respondio',
                    onPress: () => {
                      tocar('hoy', 'dios-respondio');
                      void responder(orando.oracion.id, '');
                    },
                  }}
                  label={t('Sigues orando por {titulo}', { titulo: orando.oracion.titulo })}
                  testID="hoy-orando"
                />
              )}
              {semana && <SemanaFila key="semana" semana={semana} colors={colors} />}
              {activePlans.filter((p) => p.id !== planHoy?.plan.id).map((p) => (
                <PlanFila key={p.id} plan={p} books={books} words={words} colors={colors} />
              ))}
              {due > 0 && (
                <FilaHoy
                  key="repaso"
                  colors={colors}
                  icono={<RepeatIcon color={colors.text} size={20} />}
                  kicker={t('Repaso de hoy')}
                  titulo={due === 1 ? '1 tarjeta te espera' : `${due} tarjetas te esperan`}
                  detalle={t('Para no olvidar lo que estudiaste')}
                  onPress={() => {
                    tocar('hoy', 'repaso');
                    navigate(() => router.push('/repaso' as never), 'forward');
                  }}
                  label={`Repaso de hoy: ${due} ${due === 1 ? 'tarjeta' : 'tarjetas'}`}
                />
              )}
            </SigueDondeIbas>
          </Appear>
          {ancho && abajo}
        </View>

        <View style={ancho ? styles.derecha : styles.pila}>
          <HoyEnZarza colors={colors} columna={ancho}>
            {/* El orden depende de cómo usa Zarza cada quien (src/lib/tipoPersona.ts). */}
            {ordenHoy(persona, [
              { key: 'mi-ano', el: <MiAnoHoy key="mi-ano" /> },
              { key: 'para-ti', el: books.length > 0 ? <ParaTiHoy key="para-ti" books={books} comun={daily} colors={colors} parte="tarjeta" /> : null },
              { key: 'comunidad', el: <ComunidadHoyCard key="comunidad" colors={colors} conCuenta={!!usuario} /> },
              { key: 'reto', el: upcoming && upcomingTint ? <RetoTemporada key="reto" upcoming={upcoming} tint={upcomingTint} colors={colors} /> : null },
              { key: 'palabra', el: <PalabraSemana key="palabra" colors={colors} /> },
              { key: 'sermon', el: books.length > 0 ? <SermonDelDia key="sermon" books={books} colors={colors} /> : null },
            ]).map((x) => x.el)}
          </HoyEnZarza>

          {!ancho && abajo}
        </View>
      </View>

      <Pressable
        onPress={() => navigate(() => router.push('/acerca' as never), 'forward')}
        accessibilityRole="link"
        accessibilityLabel={t('Acerca de Zarza. Versión {etiqueta}', { etiqueta: etiqueta(version) })}
        hitSlop={8}
        style={({ pressed }) => [styles.version, pressed && { opacity: 0.6 }]}
      >
        <FlameIcon color={colors.muted} size={14} />
        <Text style={{ color: colors.muted, fontSize: 13 }}>Zarza {etiqueta(version)}</Text>
      </Pressable>
      {devotional && books.find((b) => b.id === daily.book) && (
        <StudyPanel
          book={books.find((b) => b.id === daily.book)!}
          chapter={daily.chapter}
          verse={daily.verse}
          enfoque="devocional"
          pensar={questionOfTheDay()}
          onClose={() => setDevotional(false)}
        />
      )}
      {estudio && libroActual && (
        <StudyPanel book={libroActual} chapter={continueTo.chapter} enfoque="profundo" onClose={() => setEstudio(false)} />
      )}
      {sharing && verseText && (
        <VerseImage
          verse={{
            book: daily.book,
            chapter: daily.chapter,
            verse: daily.verse,
            text: verseText,
            reference: dailyRef,
            version: versions.find((v) => v.id === settings.version)?.abbr ?? 'RV1909',
          }}
          onClose={() => setSharing(false)}
        />
      )}
      {menu && <MenuPerfil caja={menu.caja} onClose={() => setMenu(null)} />}
      {guia && !menu && (
        <Recorrido
          sobretitulo={t('Nuevo en Zarza')}
          pasos={[
            {
              objetivo: 'perfil',
              titulo: t('Zarza se acomoda a ti'),
              texto: t('Toca tu foto para elegir cómo usas Zarza: leer cada día, estudiar a fondo, predicar o guiar un grupo.'),
            },
            {
              objetivo: 'pestanas',
              titulo: t('Lo tuyo, a la mano'),
              texto: t('Según lo que elijas cambian estas pestañas, tus accesos, lo primero de Hoy y los avisos. Nada se pierde: todo sigue en «Todo en Zarza».'),
            },
          ]}
          final={t('Elegir ahora')}
          onSaltar={finGuia}
          onFinal={() => {
            finGuia();
            tocar('hoy', 'guia');
            medirObjetivo('perfil').then((caja) => setMenu({ caja }));
          }}
        />
      )}
    </ScrollView>
  );
}

type C = ReturnType<typeof useColors>;

const HORA_TEXTO: Record<Hora, string> = { manana: 'Para empezar el día', tarde: 'Para la tarde', noche: 'Para cerrar el día' };

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function SmallButton({ label, a11y, icon: Icon, colors, onPress }: { label: string; a11y?: string; icon?: (p: IconProps) => React.ReactNode; colors: C; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.small, { backgroundColor: colors.accentSoft }, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
    >
      {Icon && <Icon color={colors.text} size={16} />}
      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

/** La semana del sermón en curso como fila de «Sigue donde ibas»: el día que toca. */
function SemanaFila({ semana, colors, primera }: { semana: NonNullable<ReturnType<typeof semanaActiva>>; colors: C; primera?: boolean }) {
  const sig = siguiente(semana)!;
  const hoy = diaDeHoy(semana);
  const titulo = `Día ${sig + 1} · ${semana.dias[sig].titulo}`;
  return (
    <FilaHoy
      colors={colors}
      primera={primera}
      icono={<LecternIcon color={colors.text} size={22} />}
      kicker={t('Del sermón · {referencia}', { referencia: semana.referencia })}
      titulo={titulo}
      detalle={`${sig === hoy ? 'El día de hoy' : `Sigue con el día ${sig + 1}`} · 10 min`}
      avance={sig / semana.dias.length}
      acento={colors.warm}
      onPress={() => {
        tocar('hoy', 'semana');
        navigate(() => router.push(`/semana/${semana.id}/${sig + 1}` as never), 'forward');
      }}
      label={t('Del sermón · {referencia}. {titulo}', { referencia: semana.referencia, titulo })}
      testID="hoy-semana-sermon"
    />
  );
}

/**
 * Tu semana en una tira bajo el saludo (antes una tarjeta entera): los días leídos y los sellos, a un toque de
 * Mis sellos.
 */
function SemanaTira({ week, dias, colors }: { week: ReturnType<typeof weekDays>; dias: number; colors: C }) {
  const estado = useSellos();
  const lista = sellosPara();
  const ganados = ganadosRecientes(estado, lista).length;
  const meta = dias >= WEEKLY_GOAL;
  const texto = `${meta ? t('¡Meta cumplida!') : t('{n} de {meta} días', { n: dias, meta: WEEKLY_GOAL })}${ganados ? ` · ${ganados === 1 ? t('1 sello') : t('{n} sellos', { n: ganados })}` : ''}`;
  return (
    <Pressable
      onPress={() => {
        tocar('hoy', 'sellos');
        navigate(() => router.push('/sellos' as never), 'forward');
      }}
      style={({ pressed }) => [styles.tira, pressed && { opacity: 0.6 }]}
      accessibilityRole="button"
      accessibilityLabel={t('Tu semana: {texto}. Ver Mis sellos', { texto })}
      testID="hoy-semana"
    >
      <View style={styles.tiraDias}>
        {week.map((d, i) => (
          <View
            key={i}
            style={[
              styles.tiraDia,
              { borderColor: d.isToday ? colors.warm : colors.border },
              d.read && { backgroundColor: colors.text, borderColor: d.isToday ? colors.warm : colors.text },
            ]}
          >
            <Text style={{ color: d.read ? colors.background : d.isToday ? colors.warm : colors.muted, fontSize: 10, fontWeight: '700' }}>{d.label}</Text>
          </View>
        ))}
      </View>
      <Text style={{ flex: 1, color: meta ? colors.warm : colors.muted, fontSize: 13, fontWeight: meta ? '700' : '500' }} numberOfLines={1}>
        {texto}
      </Text>
      <ChevronRightIcon color={colors.muted} size={16} />
    </Pressable>
  );
}

/** El próximo reto de temporada (Adviento, Cuaresma…) mientras la persona aún no se unió: va en «Hoy en Zarza». */
function RetoTemporada({
  upcoming,
  tint,
  colors,
  estilo,
}: {
  upcoming: { def: (typeof PLANS)[number]; season: NonNullable<ReturnType<typeof nextSeason>> };
  tint: ReturnType<typeof seasonTint>;
  colors: C;
  estilo?: object;
}) {
  return (
    <Pressable
      onPress={() => {
        tocar('hoy', 'plan');
        navigate(() => router.push(`/planes/${upcoming.def.id}`), 'forward');
      }}
      style={({ pressed }) => [styles.card, styles.reto, { backgroundColor: tint.soft, borderColor: tint.soft }, estilo, pressed && styles.pressed]}
      accessibilityRole="button"
    >
      <View style={styles.retoGlyph} aria-hidden>
        <PlanIcon icono={upcoming.def.icono} color={tint.accent} size={150} strokeWidth={1.2} />
      </View>
      <Text style={[styles.kicker, { color: tint.accent }]}>
        {upcoming.season.running
          ? t('Reto de {name} · en curso', { name: tint.name })
          : upcoming.season.daysToStart === 1
            ? t('Reto de {name} · empieza mañana', { name: tint.name })
            : t('Reto de {name} · empieza en {daysToStart} días', { name: tint.name, daysToStart: upcoming.season.daysToStart })}
      </Text>
      <Text style={[styles.continueTitle, { color: colors.text, fontFamily: serif, fontSize: 22 }]}>{upcoming.def.title}</Text>
      <Text style={{ color: colors.text, marginTop: 6, opacity: 0.85, flexGrow: 1 }}>{upcoming.def.description}</Text>
      <RetoJuntos def={upcoming.def.id} color={tint.accent} />
      <View style={[styles.retoButton, { backgroundColor: tint.accent }]}>
        <Text style={{ color: tint.soft, fontWeight: '700' }}>{t('Ver el reto ›')}</Text>
      </View>
    </Pressable>
  );
}

/** La invitación a elegir la hora del aviso diario, en una línea. */
function InvitacionAvisosHoy({ colors }: { colors: C }) {
  return (
    <View style={[styles.invitacion, { backgroundColor: colors.accentSoft }]} testID="invitacion-avisos">
      <BellIcon color={colors.text} size={20} />
      <Text style={{ flex: 1, color: colors.text, fontSize: 14, fontWeight: '600' }}>{t('¿Te recordamos leer cada día?')}</Text>
      <Boton
        label={t('Elegir hora')}
        tamano="chico"
        onPress={() => {
          tocar('hoy', 'notificaciones');
          navigate(() => router.push('/notificaciones' as never), 'forward');
        }}
      />
      <Pressable onPress={cerrarInvitacion} hitSlop={8} style={styles.invitacionCerrar} accessibilityRole="button" accessibilityLabel={t('Ahora no')}>
        <Text style={{ color: colors.muted, fontSize: 20, lineHeight: 22 }}>×</Text>
      </Pressable>
    </View>
  );
}

/**
 * De varias invitaciones (avisos, cuenta, sembrar), solo la primera que hoy tenga algo que decir. Cada una decide sola
 * si sale; las demás se dibujan fuera de la vista solo para saber si traen algo.
 */
function UnaALaVez({ children }: { children: ReactNode }) {
  const hijos = Children.toArray(children).filter(isValidElement) as ReactElement[];
  const [llenas, setLlenas] = useState<Record<string, boolean>>({});
  const primera = hijos.find((h) => llenas[String(h.key)]);
  // Las que van después de la elegida ni se dibujan: no hace falta medirlas y así no quedan en la página.
  const candidatas = primera ? hijos.slice(0, hijos.indexOf(primera) + 1) : hijos;
  return (
    <View style={!primera && styles.fuera} pointerEvents={primera ? 'auto' : 'none'}>
      {candidatas.map((h) => {
        const k = String(h.key);
        const visible = h === primera;
        return (
          <View
            key={k}
            style={!visible && styles.fuera}
            pointerEvents={visible ? 'auto' : 'none'}
            accessibilityElementsHidden={!visible}
            importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
            onLayout={(e) => {
              const llena = e.nativeEvent.layout.height > 1;
              setLlenas((m) => (m[k] === llena ? m : { ...m, [k]: llena }));
            }}
          >
            {cloneElement(h)}
          </View>
        );
      })}
    </View>
  );
}

/** La palabra de la semana de «La historia de una palabra»: la misma para todos de lunes a domingo. */
function PalabraSemana({ colors, estilo }: { colors: C; estilo?: object }) {
  const p = palabraDeLaSemana();
  return (
    <Pressable
      onPress={() => {
              tocar('hoy', 'palabra');
              navigate(() => router.push(palabraHref(p.id) as never), 'forward');
            }}
      style={({ pressed }) => [styles.card, styles.palabra, { backgroundColor: colors.surface, borderColor: colors.border }, estilo, pressed && styles.pressed]}
      accessibilityRole="link"
      accessibilityLabel={t('Palabra de la semana: {nombre}. {resumen}', { nombre: p.nombre, resumen: p.resumen })}
    >
      {/* La palabra original, grande y de fondo, en el tono del texto (sin colores fuera de la paleta). */}
      <Text style={[styles.palabraOriginal, { color: colors.text, fontFamily: serif }]} numberOfLines={1} aria-hidden>
        {p.original}
      </Text>
      <Text style={[styles.kicker, { color: colors.muted }]}>{t('Palabra de la semana')}</Text>
      <Text style={[styles.palabraNombre, { color: colors.text, fontFamily: serif }]}>{p.nombre}</Text>
      <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 2, maxWidth: '70%' }}>{p.resumen}</Text>
      <View style={styles.palabraLink}>
        <Text style={{ color: colors.text, fontWeight: '700' }}>{t('Seguir su historia')}</Text>
        <ArrowRightIcon color={colors.warm} size={16} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingTop: 44, paddingBottom: 64, gap: 16, maxWidth: 680, width: '100%', alignSelf: 'center' },
  contentAncho: { maxWidth: 1120, paddingHorizontal: 40 },
  pila: { gap: 16 },
  columnas: { flexDirection: 'row', gap: 24, alignItems: 'flex-start' },
  izquierda: { flex: 1.25, gap: 16, minWidth: 0 },
  derecha: { flex: 1, gap: 16, minWidth: 0 },
  tira: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, minHeight: 32 },
  tiraDias: { flexDirection: 'row', gap: 4 },
  tiraDia: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  invitacion: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, paddingVertical: 10, paddingLeft: 16, paddingRight: 8 },
  invitacionBoton: { borderRadius: 18, paddingHorizontal: 14, minHeight: 36, justifyContent: 'center' },
  invitacionCerrar: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  retoSigno: { fontSize: 22, fontWeight: '700' },
  fuera: { position: 'absolute', left: 0, right: 0, top: 0, opacity: 0 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sinFoto: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  bell: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  invite: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  inviteIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  date: { fontSize: 13, fontWeight: '600', letterSpacing: 0.3 },
  hello: { fontSize: 28, lineHeight: 35, marginTop: 2 },
  helloName: { fontStyle: 'italic' },
  search: { flexDirection: 'row', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 30, paddingRight: 8, minHeight: 60 },
  searchField: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 10 },
  searchTitle: { fontSize: 16, fontWeight: '600' },
  searchMic: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  sectionTitle: { marginBottom: 12, marginLeft: 4 },
  hero: { borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, padding: 24, paddingTop: 22, overflow: 'hidden' },
  heroHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heroHora: { fontSize: 12, fontStyle: 'italic' },
  verse: { fontSize: 24, lineHeight: 35, marginTop: 18, letterSpacing: -0.2 },
  refRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12, rowGap: 16, marginTop: 18 },
  refCita: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1, maxWidth: '100%' },
  refLine: { width: 22, height: 2, borderRadius: 1 },
  ref: { fontSize: 18, fontWeight: '600', letterSpacing: 0.1, flexShrink: 1 },
  refVersion: { fontSize: 11, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginTop: 2 },
  refAcciones: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  continue: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16 },
  continueIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  continueTitle: { fontSize: 22, marginTop: 2 },
  continueGo: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  bookProgress: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  bar: { flex: 1, height: 4, borderRadius: 2, overflow: 'hidden' },
  barFill: { height: 4, borderRadius: 2 },
  card: { borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, padding: 20 },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  divider: { height: StyleSheet.hairlineWidth, marginTop: 16 },
  reto: { overflow: 'hidden' },
  palabra: { overflow: 'hidden', paddingVertical: 22 },
  sellos: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  sellosPila: { flexDirection: 'row', alignItems: 'center', minWidth: 58 },
  palabraNombre: { fontSize: 30, fontStyle: 'italic', marginTop: 6 },
  palabraOriginal: { position: 'absolute', right: 18, top: '50%', marginTop: -46, fontSize: 76, lineHeight: 92, opacity: 0.16 },
  palabraLink: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14 },
  retoGlyph: { position: 'absolute', right: -14, top: -18, opacity: 0.12 },
  retoButton: { alignSelf: 'flex-start', borderRadius: 18, paddingHorizontal: 16, paddingVertical: 9, marginTop: 14 },
  row: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  small: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9 },
  question: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 20, paddingTop: 16 },
  week: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  day: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  devotional: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 15,
    marginTop: 22,
    gap: 12,
  },
  devotionalLabel: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.97 }] },
  instalar: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center', marginTop: 16, paddingVertical: 9, paddingHorizontal: 16, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth },
  version: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, alignSelf: 'center', marginTop: 8, paddingVertical: 6, paddingHorizontal: 12 },
});

/** «128 personas están en este reto» en la tarjeta del reto de temporada (solo desde 3). */
function RetoJuntos({ def, color }: { def: string; color: string }) {
  const frase = fraseEnPlan(useEnPlan(def), true);
  if (!frase) return null;
  return <Text style={{ color, fontWeight: '700', fontSize: 14, marginTop: 8 }} testID="reto-juntos">{frase}</Text>;
}
