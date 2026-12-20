// Qué pantallas de «Deslizar lo de hoy» ya vio esta persona en este dispositivo (src/lib/deslizar.ts claveVista).
// Se guardan de la más vieja a la más reciente (ver otra vez algo lo pasa al final), y solo las últimas TOPE.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

const KEY = 'deslizar-vistas';
const TOPE = 300;

let cargadas: Promise<string[]> | null = null;
let lista: string[] = [];

export function vistas(): Promise<Set<string>> {
  cargadas ??= AsyncStorage.getItem(KEY)
    .then((t) => (lista = t ? (JSON.parse(t) as string[]) : []))
    .catch(() => (lista = []));
  return cargadas.then(() => new Set(lista));
}

export async function marcarVista(clave: string) {
  await vistas();
  if (lista[lista.length - 1] === clave) return;
  lista = [...lista.filter((k) => k !== clave), clave].slice(-TOPE);
  await AsyncStorage.setItem(KEY, JSON.stringify(lista)).catch(() => {});
}

/** Las vistas, releídas cada vez que la pantalla vuelve a estar a la vista (al volver del deslizar). */
export function useVistas() {
  const [v, setV] = useState<Set<string> | null>(null);
  useFocusEffect(
    useCallback(() => {
      vistas().then(setV);
    }, []),
  );
  return v;
}

const GUIA = 'deslizar-guia';

/** Si ya aprendió a pasar (deslizó o tocó una vez): la guía no vuelve a salir. */
export const guiaAprendida = () =>
  AsyncStorage.getItem(GUIA)
    .then((v) => v === '1')
    .catch(() => true);
export const aprenderGuia = () => AsyncStorage.setItem(GUIA, '1').catch(() => {});
