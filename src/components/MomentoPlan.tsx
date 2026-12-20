// «¿Cuándo vas a leer?» en un plan o un reto de temporada (hilo de la psicología de los retos, boceto F): decir cuándo
// ayuda a hacerlo (intenciones de implementación). Un toque, opcional, y se puede cambiar.
//
// Y que llegue a esa hora (Mike, 2026-12-20: la gente se unía a los planes y no los seguía, y casi nadie tenía avisos):
// al elegir el momento se ofrece el aviso a esa hora, con la lectura del día del plan (src/lib/avisosTexto.ts). Si ya
// hay avisos a otra hora, se ofrece moverlos.

import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Boton, Chip, TextoError } from '@/components/ds';
import { BellIcon } from '@/components/icons';
import { activarAHora, cambiar, soporte, useAvisos } from '@/lib/avisos';
import { horaLabel } from '@/lib/avisosTexto';
import { MOMENTOS_LECTURA, type MyPlan, fijarMomentoPlan } from '@/lib/planes';
import { type Colors } from '@/lib/theme';
import { tocar } from '@/lib/toques';

import { t } from '@/lib/i18n';

export default function MomentoPlan({ plan, colors, acento: _acento }: { plan: MyPlan; colors: Colors; acento?: string }) {
  const elegido = MOMENTOS_LECTURA.find((m) => m.id === plan.momento);
  const avisos = useAvisos();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const puede = soporte() === 'si';
  const activos = !!avisos.endpoint && avisos.avisos.lectura;
  const aEsaHora = !!elegido && activos && avisos.hora === elegido.minuto;
  const hora = elegido ? horaLabel(elegido.minuto) : null;

  const avisame = async () => {
    if (!elegido) return;
    setOcupado(true);
    setError(null);
    try {
      if (avisos.endpoint) {
        tocar('plan', 'aviso-hora');
        await cambiar({ hora: elegido.minuto, avisos: { lectura: true } });
      } else {
        tocar('plan', 'avisame');
        await activarAHora(elegido.minuto);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t('No se pudieron activar. Inténtalo en un momento.'));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <View style={[styles.caja, { backgroundColor: colors.surface, borderColor: colors.border }]} testID="plan-momento">
      <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>
        {elegido ? t('Lees {cuando}', { cuando: t(elegido.frase) }) : t('¿Cuándo vas a leer?')}
      </Text>
      <View style={styles.fila} accessibilityRole="radiogroup">
        {MOMENTOS_LECTURA.map((m) => {
          const sel = plan.momento === m.id;
          return (
            <Chip
              key={m.id}
              label={t(m.label)}
              elegido={sel}
              testID={`plan-momento-${m.id}`}
              onPress={() => {
                if (!sel) tocar('plan', 'momento');
                void fijarMomentoPlan(plan.id, sel ? null : m.id);
              }}
            />
          );
        })}
      </View>
      {elegido && hora && puede && !aEsaHora ? (
        <View style={styles.aviso}>
          <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 18 }}>
            {avisos.endpoint
              ? t('Tu aviso llega a otra hora. ¿Lo pasamos a las {hora} {parte}, con la lectura del día?', { hora: hora.hora, parte: hora.parte })
              : t('¿Te avisamos a las {hora} {parte} con la lectura del día? Un aviso al día, nada más.', { hora: hora.hora, parte: hora.parte })}
          </Text>
          <Boton
            label={avisos.endpoint ? t('Pasar mi aviso a esa hora') : t('Avísame a esa hora')}
            icono={BellIcon}
            variante="secundario"
            tamano="chico"
            ocupado={ocupado}
            onPress={avisame}
            style={{ alignSelf: 'flex-start' }}
            testID="plan-avisame"
          />
          {!!error && <TextoError>{error}</TextoError>}
        </View>
      ) : (
        <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 17 }} testID={aEsaHora ? 'plan-avisame-listo' : undefined}>
          {aEsaHora && hora
            ? t('Te avisamos a las {hora} {parte} con la lectura del día. Si un día no puedes, la lectura te espera.', { hora: hora.hora, parte: hora.parte })
            : elegido
              ? t('Si un día no puedes a esa hora, la lectura te espera. Aquí nada se pierde.')
              : t('Quien decide a qué hora lee lo cumple más. Un toque, y lo puedes cambiar.')}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  caja: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 14, gap: 10, marginTop: 16 },
  fila: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  aviso: { gap: 8 },
});
