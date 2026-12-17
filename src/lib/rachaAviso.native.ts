// Avisos para no perder las rachas en la app nativa cuando no están activas las notificaciones del servidor (por
// ejemplo, si la persona solo dio permiso con el despertador): notificaciones locales el último día de cada racha
// (src/lib/rachaTexto.ts), una a su hora de siempre y otra, la última, antes de dormir. Se vuelven a programar cada
// vez que algo cambia: al hacer el devocional o leer, el aviso pasa al siguiente último día.
//
// Con las notificaciones del servidor activas, los avisos llegan por push (api/notificaciones.ts) y aquí no se
// programa nada, para no recibirlos dos veces.

import { tocar } from './toques';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';

import { AjustesRacha, useAvisos } from './avisos';
import { enSilencio, Silencio } from './avisosTexto';
import { useRachas } from './racha';
import { EstadoRacha, fechaLocal, horaDelAviso, MomentoRacha, rachaMessage, rachaParaAvisos, TIPOS_RACHA } from './rachaTexto';
import { useTranquila } from './tranquila';
import { traducirAviso } from './avisosIdioma';
import { idiomaActual } from './i18n';

const TIPO = 'racha';

async function programar(rachas: EstadoRacha[], habitual: number | null, prefs: AjustesRacha, silencio: Silencio, activo: boolean) {
  const programadas = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    programadas.filter((n) => n.content.data?.tipo === TIPO).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
  if (!activo || !rachas.length || !(await Notifications.getPermissionsAsync()).granted) return;
  const final = prefs.final.activo ? prefs.final.hora : null;
  const momentos: [MomentoRacha, number][] = [];
  if (prefs.habitual) momentos.push(['habitual', horaDelAviso(habitual, final)]);
  if (final != null) momentos.push(['final', final]);
  const hoy = fechaLocal();
  for (const fecha of new Set(rachas.map((r) => r.vence).filter((v) => v >= hoy))) {
    for (const [momento, minutos] of momentos) {
      if (silencio.activo && enSilencio(minutos, silencio.desde, silencio.hasta)) continue;
      const [y, m, d] = fecha.split('-').map(Number);
      const cuando = new Date(y, m - 1, d, Math.floor(minutos / 60), minutos % 60);
      const r = rachaMessage(rachas, momento, fecha);
      const aviso = r && traducirAviso(r, idiomaActual());
      if (!aviso || cuando.getTime() <= Date.now()) continue;
      await Notifications.scheduleNotificationAsync({
        content: { title: aviso.title, body: aviso.body, data: { tipo: TIPO, url: aviso.url } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: cuando },
      });
    }
  }
}

export function useAvisoRacha() {
  const { avisos, ready, silencio, endpoint, rachas: prefs } = useAvisos();
  const r = useRachas();
  const tranquila = useTranquila();
  const rachas = TIPOS_RACHA.filter((t) => prefs.tipos[t]).flatMap((t) => rachaParaAvisos(r[t], t) ?? []);
  const habitual = prefs.habitual ? r.habitual : null;
  // Ni en «Lectura tranquila», ni con el aviso apagado, ni si ya llegan por el servidor.
  const activo = avisos.racha !== false && !tranquila && !endpoint;
  const clave = JSON.stringify([rachas, habitual, prefs, silencio, activo]);
  useEffect(() => {
    if (ready) programar(rachas, habitual, prefs, silencio, activo).catch(() => {});
  }, [clave, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // Al tocar el aviso se abre la pantalla que corresponde (el devocional de hoy, o Hoy).
  const ultima = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const data = ultima?.notification.request.content.data;
    if (data?.tipo === TIPO && typeof data.url === 'string') {
      tocar('aviso', 'racha');
      router.push(data.url as never);
    }
  }, [ultima]);
}
