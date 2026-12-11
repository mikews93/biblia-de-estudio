import { useEffect, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';

import { api, refreshGroups, useAccount } from './comunidad';
import { PAQUETE_ANDROID, PLAY_MENSUAL, PLAY_UNA_VEZ, enlacePlaySuscripciones } from './sostener';
import type { Frecuencia, SembrarPlay } from './sembrarPlayTipos';

// Nunca desde './sembrarPlay': en Android ese nombre es este mismo archivo (ver sembrarPlayTipos.ts).
export type { Frecuencia, SembrarPlay } from './sembrarPlayTipos';
export { partes } from './sembrarPlayTipos';

// Sembrar en Zarza con la facturación de Google Play (expo-iap). Aportes de 1, 3 y 5 dólares una vez (productos
// consumibles, se pueden repetir) o cada mes (suscripciones con el plan base «mensual»). Las compras se cierran aquí
// mismo (finishTransaction): Google devuelve el dinero si no se confirman en 3 días. Con cuenta abierta, cada compra
// lleva el id ofuscado de la cuenta y se manda al servidor («sembrarPlay», api/_sembrar.ts), que la comprueba con
// Google Play y da el doble de IA y voces mientras valga.

type Iap = typeof import('expo-iap');

/** expo-iap es nativo: una copia de la app compilada antes de añadirlo no lo tiene y no debe caerse por eso. */
function cargar(): Iap | null {
  if (Platform.OS !== 'android') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-iap') as Iap;
  } catch {
    return null;
  }
}

const IAP = cargar();

const UNA_VEZ = new Set(PLAY_UNA_VEZ.map((p) => p.sku));
const MENSUAL = new Set(PLAY_MENSUAL.map((p) => p.sku));

const mensaje = (e: unknown) => {
  const code = (e as { code?: string })?.code;
  if (code === 'network-error' || code === 'service-unavailable' || code === 'service-disconnected')
    return 'No hay conexión con Google Play. Revisa tu internet e inténtalo otra vez.';
  if (code === 'already-owned') return 'Ya tienes este aporte activo. Puedes cambiarlo desde Google Play.';
  if (code === 'item-unavailable') return 'Este aporte todavía no está disponible en Google Play.';
  return 'Google Play no pudo completar el aporte. No se cobró nada; inténtalo otra vez.';
};

export function useSembrarPlay(alSembrar?: () => void): SembrarPlay {
  const [estado, setEstado] = useState<Omit<SembrarPlay, 'sembrar' | 'gestionar'>>({
    listo: !IAP,
    sinTienda: !IAP,
    precios: {},
    activo: null,
    ocupado: null,
    pendiente: false,
    error: null,
  });
  const ofertas = useRef<Record<string, string[]>>({});
  const gracias = useRef(alSembrar);
  const cuenta = useAccount();
  const conCuenta = useRef({ llave: cuenta.llave, cuentaPlay: cuenta.cuentaPlay });
  useEffect(() => {
    gracias.current = alSembrar;
    conCuenta.current = { llave: cuenta.llave, cuentaPlay: cuenta.cuentaPlay };
  });

  useEffect(() => {
    const iap = IAP;
    if (!iap) return;
    let vivo = true;
    const set = (patch: Partial<SembrarPlay>) => vivo && setEstado((s) => ({ ...s, ...patch }));

    /** Cierra una compra: los aportes de una vez se consumen para poder repetirlos; las suscripciones se confirman. */
    const cerrar = async (purchase: import('expo-iap').Purchase) => {
      if (purchase.purchaseState !== 'purchased') return false;
      if (MENSUAL.has(purchase.productId) && (purchase as { isAcknowledgedAndroid?: boolean | null }).isAcknowledgedAndroid) return false;
      await iap.finishTransaction({ purchase, isConsumable: UNA_VEZ.has(purchase.productId) });
      return true;
    };

    /** Une la compra a la cuenta en el servidor (si hay cuenta abierta) y trae el beneficio nuevo. */
    const unir = async (purchase: import('expo-iap').Purchase) => {
      if (!conCuenta.current.llave || purchase.purchaseState !== 'purchased' || !purchase.purchaseToken) return;
      try {
        await api('sembrarPlay', { producto: purchase.productId, token: purchase.purchaseToken });
        await refreshGroups();
      } catch {
        // Sin conexión o la compra es de otra cuenta: el aporte sigue valiendo; se vuelve a intentar al abrir.
      }
    };

    const activo = (compras: import('expo-iap').Purchase[]) => {
      const sub = compras.find((c) => MENSUAL.has(c.productId) && c.purchaseState === 'purchased');
      const p = sub && PLAY_MENSUAL.find((m) => m.sku === sub.productId);
      return p ? { monto: p.monto, sku: p.sku } : null;
    };

    const alComprar = iap.purchaseUpdatedListener(async (purchase) => {
      if (!UNA_VEZ.has(purchase.productId) && !MENSUAL.has(purchase.productId)) return;
      if (purchase.purchaseState === 'pending') {
        set({ ocupado: null, pendiente: true, error: null });
        return;
      }
      try {
        await unir(purchase);
        const nuevo = await cerrar(purchase);
        const m = PLAY_MENSUAL.find((x) => x.sku === purchase.productId);
        set({ ocupado: null, pendiente: false, error: null, ...(m ? { activo: { monto: m.monto, sku: m.sku } } : {}) });
        if (nuevo) gracias.current?.();
      } catch (e) {
        set({ ocupado: null, error: mensaje(e) });
      }
    });
    const alFallar = iap.purchaseErrorListener((e) => {
      set({ ocupado: null, error: e.code === iap.ErrorCode.UserCancelled ? null : mensaje(e) });
    });

    (async () => {
      try {
        await iap.initConnection();
        const [unaVez, mensual] = await Promise.all([
          iap.fetchProducts({ skus: PLAY_UNA_VEZ.map((p) => p.sku), type: 'in-app' }).catch(() => null),
          iap.fetchProducts({ skus: PLAY_MENSUAL.map((p) => p.sku), type: 'subs' }).catch(() => null),
        ]);
        const precios: Record<string, string> = {};
        for (const p of [...(unaVez ?? []), ...(mensual ?? [])] as {
          id: string;
          displayPrice: string;
          subscriptionOffers?: { offerTokenAndroid?: string | null }[] | null;
        }[]) {
          precios[p.id] = p.displayPrice;
          const tokens = (p.subscriptionOffers ?? []).flatMap((o) => (o.offerTokenAndroid ? [o.offerTokenAndroid] : []));
          if (tokens.length) ofertas.current[p.id] = tokens.slice(0, 1);
        }
        // Compras que quedaron sin cerrar (la app se cerró a medio pago, un pago pendiente que ya llegó).
        const compras = await iap.getAvailablePurchases().catch(() => [] as import('expo-iap').Purchase[]);
        let cerroAlguna = false;
        for (const c of compras ?? []) {
          if (!UNA_VEZ.has(c.productId) && !MENSUAL.has(c.productId)) continue;
          await unir(c);
          cerroAlguna = (await cerrar(c).catch(() => false)) || cerroAlguna;
        }
        set({ listo: true, sinTienda: Object.keys(precios).length === 0, precios, activo: activo(compras ?? []) });
        if (cerroAlguna) gracias.current?.();
      } catch {
        set({ listo: true, sinTienda: true });
      }
    })();

    return () => {
      vivo = false;
      alComprar.remove();
      alFallar.remove();
      iap.endConnection().catch(() => {});
    };
  }, []);

  const sembrar = (frecuencia: Frecuencia, monto: number) => {
    const iap = IAP;
    const lista = frecuencia === 'mes' ? PLAY_MENSUAL : PLAY_UNA_VEZ;
    const sku = lista.find((p) => p.monto === monto)?.sku;
    if (!iap || !sku || estado.ocupado) return;
    setEstado((s) => ({ ...s, ocupado: sku, error: null }));
    const pedido =
      frecuencia === 'mes'
        ? iap.requestPurchase({
            type: 'subs',
            request: {
              google: {
                skus: [sku],
                obfuscatedAccountId: conCuenta.current.cuentaPlay ?? null,
                ...(ofertas.current[sku]?.length ? { subscriptionOffers: ofertas.current[sku].map((offerToken) => ({ sku, offerToken })) } : {}),
              },
            },
          })
        : iap.requestPurchase({
            type: 'in-app',
            request: { google: { skus: [sku], obfuscatedAccountId: conCuenta.current.cuentaPlay ?? null } },
          });
    Promise.resolve(pedido).catch((e) => {
      const cancelado = (e as { code?: string })?.code === iap.ErrorCode.UserCancelled;
      setEstado((s) => ({ ...s, ocupado: null, error: cancelado ? null : mensaje(e) }));
    });
  };

  const gestionar = () => {
    const iap = IAP;
    const sku = estado.activo?.sku;
    if (iap) {
      iap.deepLinkToSubscriptions({ skuAndroid: sku ?? null, packageNameAndroid: PAQUETE_ANDROID }).catch(() =>
        Linking.openURL(enlacePlaySuscripciones(sku)),
      );
    } else Linking.openURL(enlacePlaySuscripciones(sku));
  };

  return { ...estado, sembrar, gestionar };
}
