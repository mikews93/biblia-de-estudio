import { tocar } from '@/lib/toques';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { anotarVisita } from '@/lib/actividad';
import { useAbrirAlarma } from '@/lib/alarma';
import { buildEstado, cuentaCambio, revisar, sincronizar, useAvisos } from '@/lib/avisos';
import { botonDeAviso } from '@/lib/avisosTexto';
import { useAccount } from '@/lib/comunidad';
import { Book, getBooks } from '@/lib/data';
import { dateKey, todayKey, usePlans } from '@/lib/planes';
import { esTerminado, tituloDe, useTaller } from '@/lib/taller';
import { useProgress } from '@/lib/progress';
import { useRachas } from '@/lib/racha';
import { rachaParaAvisos, TIPOS_RACHA } from '@/lib/rachaTexto';
import { useCards } from '@/lib/tarjetas';
import { getLastRead, useSettings } from '@/lib/theme';
import { navigate } from '@/lib/transition';
import { useTranquila } from '@/lib/tranquila';

/**
 * Sin interfaz: con las notificaciones activas, mantiene al día lo que el servidor sabe para el recordatorio
 * diario (lo leído, las tarjetas y los planes), une o separa la suscripción de la cuenta al entrar o salir,
 * rehace la suscripción si se perdió y abre la pantalla de un aviso tocado con la app ya abierta. En la app
 * nativa, al tocar la alarma del despertador abre /despertar.
 */
export default function AvisosSync() {
  const { endpoint, rachas: prefs } = useAvisos();
  const plans = usePlans();
  const cards = useCards();
  const progress = useProgress();
  const r = useRachas();
  // En «Lectura tranquila» no se avisa de las rachas; tampoco de las que la persona apagó.
  const tranquila = useTranquila();
  const rachas = tranquila
    ? []
    : TIPOS_RACHA.filter((t) => prefs.tipos[t]).flatMap((t) => rachaParaAvisos(r[t], t) ?? []);
  const habitual = prefs.habitual ? r.habitual : null;
  const rachaJson = JSON.stringify([rachas, habitual]);
  const { llave, ready } = useAccount();
  // Cómo usa Zarza la persona (src/lib/tipoPersona.ts) y, si predica, el mensaje a medias: cambian sus avisos.
  const persona = useSettings().settings.persona;
  const { mensajes } = useTaller();
  const aMedias = persona === 'predicar' ? [...mensajes].filter((m) => !esTerminado(m)).sort((a, b) => b.actualizado.localeCompare(a.actualizado))[0] : undefined;
  const mensajeJson = aMedias ? JSON.stringify([aMedias.id, aMedias.titulo, aMedias.pasaje, aMedias.actualizado.slice(0, 10)]) : '';
  const [books, setBooks] = useState<Book[]>([]);
  const account = useRef<string | null | undefined>(undefined);
  // El día de hoy, que se vuelve a mirar al volver a la app: así el servidor sabe que hoy se abrió Zarza.
  const [hoy, setHoy] = useState(todayKey);
  useAbrirAlarma();

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setHoy(todayKey()));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (endpoint) getBooks().then(setBooks).catch(() => {});
  }, [endpoint]);

  useEffect(() => {
    if (!endpoint || !books.length) return;
    let alive = true;
    getLastRead().then((last) => {
      const mensaje = aMedias ? { titulo: tituloDe(aMedias, books).slice(0, 60), url: `/taller/${aMedias.id}`, actualizado: dateKey(new Date(aMedias.actualizado)) } : undefined;
      if (alive) sincronizar(buildEstado({ plans, cards, days: progress.days, books, last, today: hoy, rachas, habitual, persona, mensaje }));
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint, books, plans, cards, progress, rachaJson, hoy, persona, mensajeJson]);

  useEffect(() => {
    if (!ready) return;
    if (account.current !== undefined && account.current !== llave) cuentaCambio();
    account.current = llave;
  }, [ready, llave]);

  // Abrir Zarza (o volver a ella) cuenta para la racha de días en Zarza.
  useEffect(() => {
    anotarVisita().catch(() => {});
    const sub = AppState.addEventListener('change', (s) => s === 'active' && anotarVisita().catch(() => {}));
    return () => sub.remove();
  }, []);

  // Al abrir la app, si reinstalarla o borrar sus datos rompió la suscripción, se rehace.
  useEffect(() => {
    revisar().catch(() => {});
  }, []);

  // Al tocar un aviso con la app cerrada, el service worker la abre con «?de=aviso» (public/sw.js): se cuenta.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof location === 'undefined') return;
    const q = new URLSearchParams(location.search);
    if (q.get('de') === 'aviso') tocar('aviso', botonDeAviso(location.pathname + location.search));
  }, []);

  // Al tocar un aviso con la app abierta, el service worker pide abrir su pantalla.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onMessage = (e: MessageEvent) => {
      const url = e.data?.tipo === 'abrir' && typeof e.data.url === 'string' ? e.data.url : null;
      if (url?.startsWith('/') && !url.startsWith('//')) {
        tocar('aviso', botonDeAviso(url));
        navigate(() => router.push(url as never), 'forward');
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, []);

  return null;
}
