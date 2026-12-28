import '@/lib/polyfills';
import '@/lib/reproducirWeb';
// Los planes que escribe la gente: trae la copia de un plan empezado en otro dispositivo y sincroniza «Guardados».
import '@/lib/planesComunidad';
// Los propósitos del año (se sincronizan con la cuenta aunque no se abra /propositos).
import '@/lib/propositos';

import { Stack, router, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, Platform, View } from 'react-native';

import AudioBar from '@/components/AudioBar';
import AvisoActualizacion from '@/components/AvisoActualizacion';
import AvisosSync from '@/components/AvisosSync';
import InvitacionSync from '@/components/InvitacionSync';
import InvitarApp from '@/components/InvitarApp';
import Celebracion from '@/components/Celebracion';
import { LuceroNuevo } from '@/components/Servicio';
import Confeti from '@/components/Confeti';
import LlamaArranque from '@/components/LlamaArranque';
import PantallaRota from '@/components/PantallaRota';
import SincroniaCuenta from '@/components/Sincronia';
import { OfflineBanner } from '@/components/SinConexion';
import TabBar from '@/components/TabBar';
import { init as initDownloads } from '@/lib/descargas';
import { instalarAvisosDeErrores, seguirRuta } from '@/lib/errores';
import { instalarEscuchado } from '@/lib/escuchado';
import { avisarAppAbierta, contarPantalla, enviarUso, plataforma } from '@/lib/medir';
import { claveDeVersion } from '@/lib/usoClaves';
import { compilacion, numeroVersion } from '@/lib/version';
import { fixedInTransition } from '@/lib/transition';
import { usarRuta } from '@/lib/usoFunciones';
import { t } from '@/lib/i18n';
import { ESPACIO_NINOS, SettingsProvider, ajustesListos, isDark, useColors, useSettings } from '@/lib/theme';

// La cabecera queda quieta en las transiciones (src/lib/transition.ts). headerStyle descarta los estilos
// que no conoce, así que se fija cada parte por separado; el Stack de la web pasa estas opciones a Header
// aunque los tipos de NativeStack no las declaren.
const fixedHeader = {
  headerBackgroundContainerStyle: fixedInTransition('cabecera'),
  headerLeftContainerStyle: fixedInTransition('cabecera-izq'),
  headerTitleContainerStyle: fixedInTransition('cabecera-titulo'),
  headerRightContainerStyle: fixedInTransition('cabecera-der'),
};

// En el Espacio Niños no hay comunidad, cuentas, Taller ni lecturas en vivo: si un enlace lleva ahí, vuelve a Hoy.
const SIN_NINOS = /^\/(comunidades|amigo|grupos|unirse|cuenta|entrar|registro|recuperar|taller|vivo|eventos?|semana|notificaciones|jovenes|pareja|circulo|iglesia|cuidar|p)(\/|$)/;

// Los fallos se escuchan desde que carga el código, antes de la primera pantalla.
instalarAvisosDeErrores();
// Escuchar un capítulo cuenta como leerlo (src/lib/escuchado.ts).
instalarEscuchado();

// Si una pantalla se rompe, se ve PantallaRota (con reintentar y volver a Hoy) y llega el aviso a /cuidar.
export const ErrorBoundary = PantallaRota;

/** Recuerda la pantalla abierta para decir dónde pasó un fallo (src/lib/errores.ts). */
function RutaDeErrores() {
  const path = usePathname();
  useEffect(() => seguirRuta(path), [path]);
  return null;
}

/** Cuenta, solo en el dispositivo, qué funciones se abren: así los accesos de Hoy salen en el orden de cada uno. */
function UsoDeFunciones() {
  const path = usePathname();
  useEffect(() => usarRuta(path), [path]);
  // Y una suma anónima por pantalla y día, para saber qué se usa (src/lib/medir.ts).
  useEffect(() => contarPantalla(path), [path]);
  return null;
}

function GuardaNinos() {
  const path = usePathname();
  const { modo } = useSettings().settings;
  useEffect(() => {
    if (modo === 'ninos' && SIN_NINOS.test(path)) router.replace('/');
    // El Círculo de solteros es solo para adultos: en el Modo Jóvenes su portada lo explica y no se entra más allá.
    else if (modo === 'jovenes' && /^\/circulo\/./.test(path)) router.replace('/circulo');
    // En el teléfono no hay Espacio Niños (ver ESPACIO_NINOS en src/lib/theme.ts).
    else if (!ESPACIO_NINOS && /^\/ninos(\/|$)/.test(path)) router.replace('/');
  }, [modo, path]);
  return null;
}

function AppStack() {
  const colors = useColors();

  // Fondo de la página con el color del tema: lo que se ve debajo durante las transiciones. Si quedaba
  // blanco, el fundido entre pantallas destellaba (sobre todo en modo oscuro y sepia).
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    document.documentElement.style.backgroundColor = colors.background;
    document.documentElement.style.setProperty('--papel', colors.background);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors.background);
  }, [colors.background]);

  useEffect(() => {
    if (Platform.OS === 'web') hidePortadaWhenReady();
  }, []);

  // Cada aparato avisa una vez al día que se abrió, sin decir quién; al irse, manda lo que juntó (src/lib/medir.ts).
  useEffect(() => {
    const c = compilacion();
    const version = claveDeVersion(plataforma(), numeroVersion(c), c.commit);
    avisarAppAbierta(version);
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? avisarAppAbierta(version) : enviarUso()));
    const oculta = () => document.visibilityState === 'hidden' && enviarUso();
    if (Platform.OS === 'web') document.addEventListener('visibilitychange', oculta);
    return () => {
      sub.remove();
      if (Platform.OS === 'web') document.removeEventListener('visibilitychange', oculta);
    };
  }, []);

  // Lee qué hay descargado y, en la web, mantiene al día la copia de la app para abrirla sin conexión.
  useEffect(() => {
    initDownloads().catch(() => {});
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style={isDark(colors) ? 'light' : 'dark'} />
      <View nativeID="pantallas" style={{ flex: 1 }}>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.background },
            ...fixedHeader,
            headerTintColor: colors.text,
            headerShadowVisible: false,
            contentStyle: { backgroundColor: colors.background },
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="[book]/[chapter]/index" options={{ title: '' }} />
          <Stack.Screen name="[book]/[chapter]/[verse]" options={{ title: '' }} />
          <Stack.Screen name="mapa/[book]/[chapter]" options={{ title: t('Lugares') }} />
          <Stack.Screen name="recorrido/[book]/[chapter]" options={{ title: t('En el mapa') }} />
          <Stack.Screen name="recorridos" options={{ title: t('Recorridos') }} />
          <Stack.Screen name="ocasiones" options={{ title: t('Para alguien') }} />
          <Stack.Screen name="recibidos" options={{ title: t('Versículos para ti') }} />
          <Stack.Screen name="mi-ano" options={{ title: t('Mi año') }} />
          <Stack.Screen name="propositos" options={{ title: t('Propósitos del año') }} />
          <Stack.Screen name="podcast/[book]/[chapter]" options={{ title: t('Resumen en audio') }} />
          <Stack.Screen name="comparar/[book]/[chapter]" options={{ title: t('Comparar versiones') }} />
          <Stack.Screen name="concordancia/[strong]" options={{ title: t('Concordancia') }} />
          <Stack.Screen name="diccionario/index" options={{ title: t('Diccionario bíblico') }} />
          <Stack.Screen name="diccionario/[id]" options={{ title: t('Diccionario bíblico') }} />
          <Stack.Screen name="fuentes" options={{ title: t('Fuentes y créditos') }} />
          <Stack.Screen name="objeto/[id]" options={{ title: '' }} />
          <Stack.Screen name="palabras/index" options={{ title: t('La historia de una palabra') }} />
          <Stack.Screen name="palabras/[id]/index" options={{ title: t('La historia de una palabra') }} />
          <Stack.Screen name="palabras/[id]/podcast" options={{ title: t('Pódcast de la palabra') }} />
          <Stack.Screen name="mapa-mental/[book]/[chapter]" options={{ title: t('Mapa mental') }} />
          <Stack.Screen name="tarjetas/[book]/[chapter]" options={{ title: t('Tarjetas de repaso') }} />
          <Stack.Screen name="repaso" options={{ title: t('Repaso') }} />
          <Stack.Screen name="buscar" options={{ title: '' }} />
          <Stack.Screen name="preguntar" options={{ title: '' }} />
          <Stack.Screen name="libros" options={{ title: t('Libros'), presentation: 'modal' }} />
          <Stack.Screen name="genealogia/index" options={{ title: t('Genealogías') }} />
          <Stack.Screen name="genealogia/[id]" options={{ title: '' }} />
          <Stack.Screen name="ficha/[id]" options={{ title: '' }} />
          <Stack.Screen name="historia" options={{ title: t('Línea de tiempo') }} />
          <Stack.Screen name="promesas/index" options={{ title: t('Promesa y cumplimiento') }} />
          <Stack.Screen name="promesas/[id]" options={{ title: '' }} />
          <Stack.Screen name="conexiones" options={{ title: t('Conexiones') }} />
          <Stack.Screen name="comunidades/index" options={{ title: t('Comunidad') }} />
          <Stack.Screen name="comunidades/amigos" options={{ title: t('Amigos') }} />
          <Stack.Screen name="comunidades/publicar" options={{ title: t('Publicar') }} />
          <Stack.Screen name="comunidades/deslizar" options={{ headerShown: false, title: t('Deslizar lo de hoy') }} />
          <Stack.Screen name="comunidades/nueva-historia" options={{ headerShown: false, title: t('Tu historia') }} />
          <Stack.Screen name="video/[id]" options={{ headerShown: false, title: t('Video de Zarza') }} />
          <Stack.Screen name="comunidades/publicacion/[id]" options={{ title: '' }} />
          <Stack.Screen name="comunidades/persona/[id]" options={{ title: '' }} />
          <Stack.Screen name="comunidades/charla/[libro]/[capitulo]" options={{ title: t('Leer juntos') }} />
          <Stack.Screen name="comunidades/privacidad" options={{ title: t('Tu privacidad') }} />
          <Stack.Screen name="amigo/[codigo]" options={{ title: t('Amistad') }} />
          <Stack.Screen name="i/[codigo]" options={{ title: t('Invitación') }} />
          <Stack.Screen name="r/[codigo]" options={{ headerShown: false }} />
          <Stack.Screen name="reto/[codigo]/index" options={{ headerShown: false, title: t('Reto de preguntas') }} />
          <Stack.Screen name="reto/[codigo]/como-va" options={{ title: t('Cómo va el reto') }} />
          <Stack.Screen name="reto/nuevo" options={{ title: t('Nuevo reto') }} />
          <Stack.Screen name="invitar" options={{ title: t('Invitar amigos') }} />
          <Stack.Screen name="grupos/index" options={{ title: t('Planes en grupo') }} />
          <Stack.Screen name="grupos/[id]" options={{ title: '' }} />
          <Stack.Screen name="grupos/nuevo" options={{ title: t('Nuevo grupo') }} />
          <Stack.Screen name="cuenta" options={{ title: t('Tu cuenta') }} />
          <Stack.Screen name="notificaciones" options={{ title: t('Notificaciones') }} />
          <Stack.Screen name="despertador" options={{ title: t('Despertador') }} />
          <Stack.Screen name="despertar" options={{ headerShown: false }} />
          <Stack.Screen name="entrar" options={{ title: '' }} />
          <Stack.Screen name="registro" options={{ title: '' }} />
          <Stack.Screen name="recuperar/index" options={{ title: '' }} />
          <Stack.Screen name="recuperar/[enlace]" options={{ title: '' }} />
          <Stack.Screen name="unirse/[codigo]" options={{ title: t('Invitación') }} />
          <Stack.Screen name="vivo/index" options={{ title: t('Lectura en vivo') }} />
          <Stack.Screen name="vivo/[codigo]" options={{ headerShown: false }} />
          <Stack.Screen name="planes/index" options={{ title: t('Planes de lectura') }} />
          <Stack.Screen name="planes/[id]" options={{ title: '' }} />
          <Stack.Screen name="planes/descubrir" options={{ title: t('Descubrir planes') }} />
          <Stack.Screen name="planes/crear" options={{ title: t('Crear un plan') }} />
          <Stack.Screen name="planes/mios" options={{ title: t('Planes que creaste') }} />
          <Stack.Screen name="p/[codigo]" options={{ headerShown: false }} />
          <Stack.Screen name="notas" options={{ title: t('Mis resaltados y notas') }} />
          <Stack.Screen name="diario" options={{ title: t('Mi diario') }} />
          <Stack.Screen name="descargas" options={{ title: t('Sin conexión') }} />
          <Stack.Screen name="privacidad" options={{ title: t('Privacidad') }} />
          <Stack.Screen name="terminos" options={{ title: t('Términos') }} />
          <Stack.Screen name="acerca" options={{ title: t('Acerca de Zarza') }} />
          <Stack.Screen name="diseno" options={{ title: t('Cómo se ve Zarza') }} />
          <Stack.Screen name="todo" options={{ title: '' }} />
          <Stack.Screen name="exportar" options={{ title: '' }} />
          <Stack.Screen name="sostener" options={{ title: t('Sostén Zarza') }} />
          <Stack.Screen name="gracias" options={{ title: t('Gracias') }} />
          <Stack.Screen name="iglesia/index" options={{ title: t('Iglesia anfitriona') }} />
          <Stack.Screen name="iglesia/postular" options={{ title: t('Postular mi iglesia') }} />
          <Stack.Screen name="iglesia/[codigo]" options={{ title: t('Iglesia anfitriona') }} />
          <Stack.Screen name="cuidar" options={{ title: t('Cuidar Zarza') }} />
          <Stack.Screen name="modo" options={{ title: '' }} />
          <Stack.Screen name="jovenes/index" options={{ title: t('Misiones') }} />
          <Stack.Screen name="jovenes/[ruta]/index" options={{ title: '' }} />
          <Stack.Screen name="jovenes/[ruta]/[mision]" options={{ title: '' }} />
          <Stack.Screen name="ninos/index" options={{ title: '' }} />
          <Stack.Screen name="ninos/memoria" options={{ title: '' }} />
          <Stack.Screen name="ninos/[historia]" options={{ title: '' }} />
          <Stack.Screen name="taller/index" options={{ title: t('Taller') }} />
          <Stack.Screen name="taller/dinamicas" options={{ title: t('Dinámicas') }} />
          <Stack.Screen name="taller/[id]/index" options={{ title: '' }} />
          <Stack.Screen name="taller/[id]/presentar" options={{ headerShown: false }} />
          <Stack.Screen name="taller/[id]/bosquejo" options={{ title: t('Bosquejo') }} />
          <Stack.Screen name="taller/[id]/documento" options={{ title: t('Documento') }} />
          <Stack.Screen name="semana/index" options={{ title: t('Del sermón a tu semana') }} />
          <Stack.Screen name="semana/nueva" options={{ title: t('Del sermón a tu semana') }} />
          <Stack.Screen name="semana/[id]/index" options={{ title: '' }} />
          <Stack.Screen name="semana/[id]/[dia]" options={{ title: '' }} />
          <Stack.Screen name="eventos" options={{ title: t('Eventos') }} />
          <Stack.Screen name="sellos" options={{ title: t('Mis sellos') }} />
          <Stack.Screen name="pareja/index" options={{ title: t('En pareja') }} />
          <Stack.Screen name="pareja/[plan]/[dia]" options={{ title: '' }} />
          <Stack.Screen name="pareja/unirse/[codigo]" options={{ title: t('Invitación') }} />
          <Stack.Screen name="pareja/ayuda" options={{ title: t('Ayuda') }} />
          <Stack.Screen name="circulo/index" options={{ title: t('Círculo de solteros') }} />
          <Stack.Screen name="circulo/conocer/[id]" options={{ title: t('Conocernos') }} />
          <Stack.Screen name="circulo/lider/[id]" options={{ title: t('Liderar el círculo') }} />
          <Stack.Screen name="circulo/camino/index" options={{ title: t('Camino de preparación') }} />
          <Stack.Screen name="circulo/camino/[n]" options={{ title: t('Etapa') }} />
          <Stack.Screen name="circulo/importa" options={{ title: t('Lo que sí importa') }} />
          <Stack.Screen name="hombres/index" options={{ title: t('Hombres de pie') }} />
          <Stack.Screen name="hombres/[n]" options={{ title: t('Semana') }} />
          <Stack.Screen name="evento/[codigo]/index" options={{ title: '' }} />
          <Stack.Screen name="evento/[codigo]/proyectar" options={{ headerShown: false }} />
          <Stack.Screen name="+not-found" options={{ title: '' }} />
        </Stack>
      </View>
      <AudioBar />
      <OfflineBanner />
      <AvisoActualizacion />
      {Platform.OS === 'web' && <InvitarApp />}
      <TabBar />
      {Platform.OS === 'web' && <AvisosSync />}
      <InvitacionSync />
      <SincroniaCuenta />
      <Celebracion />
      <LuceroNuevo />
      <Confeti />
      <GuardaNinos />
      <RutaDeErrores />
      <UsoDeFunciones />
      {Platform.OS !== 'web' && <LlamaArranque />}
      {Platform.OS === 'web' && (
        <>
          <View nativeID="pliegue-sombra" pointerEvents="none" style={fixedInTransition('pliegue-sombra')} />
          <View nativeID="pliegue" pointerEvents="none" style={fixedInTransition('pliegue')} />
          <View nativeID="pliegue-brillo" pointerEvents="none" style={fixedInTransition('pliegue-brillo')} />
        </>
      )}
    </View>
  );
}

// En la web cada pantalla llega en su propio archivo de código. La portada de public/index.html sigue a la vista
// hasta que la primera pantalla tiene algo que mostrar; si no, se veía un momento la barra de abajo sola.
function hidePortadaWhenReady() {
  const portada = document.getElementById('portada');
  if (!portada) return;
  const started = Date.now();
  const check = () => {
    const screens = document.getElementById('pantallas');
    if (screens?.innerText.trim() || Date.now() - started > 8000) {
      portada.classList.add('fuera');
      setTimeout(() => portada.remove(), 300);
    } else requestAnimationFrame(check);
  };
  requestAnimationFrame(check);
}

export default function RootLayout() {
  // En el teléfono los ajustes se leen del almacenamiento antes de pintar: el idioma elegido (src/lib/i18n.ts) tiene
  // que estar desde el primer texto. Tarda milisegundos; en la web ya están leídos.
  const [listos, setListos] = useState(Platform.OS === 'web');
  useEffect(() => {
    if (!listos) ajustesListos().then(() => setListos(true));
  }, [listos]);
  if (!listos) return null;
  return (
    <SettingsProvider>
      <AppStack />
    </SettingsProvider>
  );
}
