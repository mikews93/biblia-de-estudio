// Aviso de derechos de una versión con licencia (NBLA, LBLA, NVI, NTV, NIV), con los enlaces que piden sus editores.
// Va junto al texto cada vez que se muestra: arriba del capítulo en forma corta (con el enlace del editor) y, al terminar
// el texto, como en YouVersion: una píldora con el titular («© The Lockman Foundation ›») que abre el aviso completo.
// Las versiones libres no llevan línea arriba; su crédito es la misma píldora al final del capítulo (CreditoCapitulo).
import { useState } from 'react';
import { Linking, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import Appear from '@/components/Appear';
import { ChevronRightIcon, CloseIcon } from '@/components/icons';
import type { Version } from '@/lib/data';

import { LICENSED, type Licensed, titularCorto } from '@/lib/licenciadas';
import type { Colors } from '@/lib/theme';

import { t } from '@/lib/i18n';
/** La versión con licencia por su id («nbla») o su sigla («NBLA»); null si es libre. */
export function versionConDerechos(idOSigla: string | null | undefined): Licensed | null {
  if (!idOSigla) return null;
  const k = idOSigla.toLowerCase();
  return LICENSED.find((v) => v.id === k || v.abbr.toLowerCase() === k) ?? null;
}

/** «Copyright © 2005 by The Lockman Foundation»: el tramo del aviso con el año y el titular. */
export function titularDe(v: Licensed) {
  return v.credit.split(' · ')[1] ?? v.credit;
}

type Props = {
  /** Id o sigla de la versión que se muestra. */
  version: string | null | undefined;
  colors: Colors;
  /** «corto»: una línea con sigla, titular y enlace; «completo»: el aviso entero con todos los enlaces. */
  forma?: 'corto' | 'completo';
  /** Aviso tal como lo da la API (API.Bible o YouVersion), si llegó con el capítulo y dice algo distinto. */
  deLaApi?: string | null;
  align?: 'center' | 'left';
};

export default function AvisoDerechos({ version, colors, forma = 'completo', deLaApi, align = 'center' }: Props) {
  const v = versionConDerechos(version);
  if (!v) return null;
  const abrir = (url: string) => Linking.openURL(url).catch(() => {});
  const ta = { textAlign: align } as const;

  if (forma === 'corto') {
    const enlace = v.links[0];
    return (
      <Text style={[styles.corto, ta, { color: colors.muted }]} accessibilityRole="text" testID="aviso-derechos-corto">
        {v.abbr} · {titularDe(v).replace(/^Copyright /, '')} · Usado con permiso
        {enlace ? (
          <>
            {' · '}
            <Text
              style={[styles.enlace, { color: colors.accent }]}
              onPress={() => abrir(enlace.url)}
              accessibilityRole="link"
            >
              {enlace.label.replace(/ \(.*\)$/, '')}
            </Text>
          </>
        ) : null}
      </Text>
    );
  }

  const api = deLaApi && !v.credit.includes(deLaApi.trim()) ? deLaApi.trim() : null;
  return (
    <View
      style={[
        styles.caja,
        {
          borderColor: colors.border,
          alignItems: align === 'center' ? 'center' : 'flex-start',
        },
      ]}
      testID="aviso-derechos"
    >
      <Text style={[styles.nombre, ta, { color: colors.text }]}>
        {v.name} ({v.abbr})
      </Text>
      <Text style={[styles.texto, ta, { color: colors.muted }]}>{v.credit.split(' · ').slice(1).join('. ')}</Text>
      {api ? <Text style={[styles.texto, ta, { color: colors.muted }]}>{api}</Text> : null}
      <View style={[styles.enlaces, { justifyContent: align === 'center' ? 'center' : 'flex-start' }]}>
        {v.links.map((l) => (
          <Text
            key={l.url}
            style={[styles.enlace, { color: colors.accent }]}
            onPress={() => abrir(l.url)}
            accessibilityRole="link"
          >
            {l.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  corto: { fontSize: 12, lineHeight: 17, marginTop: 10 },
  caja: {
    marginTop: 20,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  nombre: { fontSize: 13, fontWeight: '700' },
  texto: { fontSize: 12, lineHeight: 17 },
  enlaces: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 2 },
  enlace: { fontSize: 12, fontWeight: '600', textDecorationLine: 'underline' },
});

type CreditoProps = {
  /** La versión que se está leyendo (libre o con licencia). */
  version: Version | null | undefined;
  colors: Colors;
  /** Aviso tal como lo da la API, si llegó con el capítulo. */
  deLaApi?: string | null;
};

/**
 * El crédito al final del capítulo, como lo resuelve YouVersion: una píldora discreta con el titular que, al tocarla,
 * abre una hoja con el aviso completo y los enlaces del editor («Conocer más»). Así el aviso entero sigue a un toque
 * sin ocupar media pantalla después de cada capítulo.
 */
export function CreditoCapitulo({ version, colors, deLaApi }: CreditoProps) {
  const [abierto, setAbierto] = useState(false);
  const { width } = useWindowDimensions();
  const ancho = width >= 700;
  // Sin la lista de versiones (sin conexión) se sabe la versión por el aviso que vino guardado con el capítulo.
  const api = deLaApi?.trim() || null;
  const lic = versionConDerechos(version?.id) ?? (api ? (LICENSED.find((l) => l.credit === api) ?? null) : null);
  const credit = lic?.credit ?? api ?? version?.credit ?? 'Reina-Valera 1909 · dominio público';
  const sigla = lic?.abbr ?? version?.abbr ?? null;
  const nombre = lic?.name ?? version?.name ?? credit.split(' · ')[0];
  const resto = credit.split(' · ').slice(1).join('. ').trim() || credit;
  const cuerpo = resto.charAt(0).toUpperCase() + resto.slice(1);
  const otroAviso = api && !credit.includes(api) ? api : null;
  const enlaces = lic?.links ?? version?.links ?? [];
  const [principal, ...otros] = enlaces;
  const etiqueta = titularCorto(credit);
  const abrir = (url: string) => Linking.openURL(url).catch(() => {});

  return (
    <View style={creditoStyles.fila}>
      <Pressable
        onPress={() => setAbierto(true)}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
          creditoStyles.pildora,
          { borderColor: hovered ? colors.accent : colors.border },
          pressed && { opacity: 0.6 },
        ]}
        accessibilityRole="button"
        accessibilityLabel={`Derechos${sigla ? ` de la ${sigla}` : ''}: ${etiqueta}. Ver el aviso completo`}
        testID="credito-version"
      >
        <Text style={[creditoStyles.pildoraTexto, { color: colors.muted }]} numberOfLines={1}>
          {etiqueta}
        </Text>
        <ChevronRightIcon color={colors.muted} size={14} strokeWidth={2.2} />
      </Pressable>

      {abierto && (
        <Modal transparent animationType="fade" visible onRequestClose={() => setAbierto(false)}>
          <Pressable style={creditoStyles.fondo} onPress={() => setAbierto(false)} accessibilityLabel={t('Cerrar')} />
          <Appear
            from={24}
            style={[
              creditoStyles.hoja,
              ancho ? creditoStyles.hojaAncha : creditoStyles.hojaTelefono,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {!ancho && <View style={[creditoStyles.agarre, { backgroundColor: colors.border }]} />}
            <Pressable
              onPress={() => setAbierto(false)}
              style={({ pressed }) => [creditoStyles.cerrar, { backgroundColor: colors.accentSoft }, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
              accessibilityLabel={t('Cerrar')}
              hitSlop={8}
            >
              <CloseIcon color={colors.muted} size={16} />
            </Pressable>
            <View style={creditoStyles.contenido} testID="aviso-derechos">
              {sigla ? <Text style={[creditoStyles.sigla, { color: colors.accent }]}>{sigla}</Text> : null}
              <Text style={[creditoStyles.nombre, { color: colors.text }]}>{nombre}</Text>
              <Text style={[creditoStyles.texto, { color: colors.text }]}>{cuerpo}</Text>
              {otroAviso ? <Text style={[creditoStyles.texto, { color: colors.muted }]}>{otroAviso}</Text> : null}
            </View>
            {principal ? (
              <View style={creditoStyles.acciones}>
                <Pressable
                  onPress={() => abrir(principal.url)}
                  style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                    creditoStyles.boton,
                    { backgroundColor: hovered ? colors.border : colors.accentSoft },
                    pressed && { opacity: 0.7 },
                  ]}
                  accessibilityRole="link"
                  accessibilityLabel={t('Conocer más en {label}', { label: principal.label })}
                >
                  <Text style={[creditoStyles.botonTexto, { color: colors.text }]}>{t('Conocer más')}</Text>
                </Pressable>
                <View style={creditoStyles.enlaces}>
                  {[principal, ...otros].map((l) => (
                    <Text
                      key={l.url}
                      style={[creditoStyles.enlace, { color: colors.muted }]}
                      onPress={() => abrir(l.url)}
                      accessibilityRole="link"
                    >
                      {l.label}
                    </Text>
                  ))}
                </View>
              </View>
            ) : null}
          </Appear>
        </Modal>
      )}
    </View>
  );
}

const creditoStyles = StyleSheet.create({
  fila: { alignItems: 'center', marginTop: 28 },
  pildora: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
    paddingVertical: 7,
    paddingLeft: 14,
    paddingRight: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  pildoraTexto: { fontSize: 13, fontWeight: '600', flexShrink: 1 },
  fondo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  hoja: {
    position: 'absolute',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 24,
    paddingTop: 14,
    paddingBottom: 30,
    gap: 18,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: -4 },
    elevation: 10,
  },
  hojaTelefono: { left: 0, right: 0, bottom: 0, borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  hojaAncha: { top: '22%', alignSelf: 'center', width: 440, borderRadius: 18, paddingTop: 22 },
  agarre: { alignSelf: 'center', width: 38, height: 4, borderRadius: 2 },
  cerrar: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  contenido: { alignItems: 'center', gap: 6, paddingHorizontal: 24, paddingTop: 8 },
  sigla: { fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  nombre: { fontSize: 17, fontWeight: '700', textAlign: 'center' },
  texto: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  acciones: { alignItems: 'center', gap: 14 },
  boton: { paddingVertical: 13, paddingHorizontal: 34, borderRadius: 999 },
  botonTexto: { fontSize: 16, fontWeight: '700' },
  enlaces: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 18 },
  enlace: { fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' },
});
