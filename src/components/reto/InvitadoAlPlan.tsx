// Quien llega a La Biblia en un año con el enlace de alguien (/planes/biblia-anio?de=CODIGO; Mike, 2026-12-27:
// «darle la opción para que las personas empiecen por donde va quien los invitó»): ve dónde va esa persona y puede
// empezar ahí o desde el principio. En los dos casos quedan amigos y lee en el grupo de quien invitó, que así gana su
// regalo cuando lleve una semana. Sin cuenta también: la invitación espera a la cuenta (src/lib/juntos.ts).
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Aparecer, Boton, FilaBotones, Tarjeta, TextoError, espacio, tipo } from '@/components/ds';
import { Avatar } from '@/components/comunidad/ui';
import { useAccount } from '@/lib/comunidad';
import type { Book } from '@/lib/data';
import { t } from '@/lib/i18n';
import { type AmigoEnPlan, guardarLeerCon, leerCon, planDeAmigo } from '@/lib/juntos';
import { dondeVa } from '@/lib/juntosAnio';
import { type PlanDef, seguirDesde, startPlan } from '@/lib/planes';
import type { Tint } from '@/lib/retos';
import type { Colors } from '@/lib/theme';
import { navigate } from '@/lib/transition';

export default function InvitadoAlPlan({
  def,
  books,
  de,
  planId,
  unido,
  tint,
  colors,
}: {
  def: PlanDef;
  books: Book[];
  de: string;
  planId: string;
  /** Si ya está en el plan: entonces solo se ofrece leer en el grupo de quien invitó. */
  unido: boolean;
  tint: Tint;
  colors: Colors;
}) {
  const { usuario } = useAccount();
  const [amigo, setAmigo] = useState<AmigoEnPlan | null>(null);
  const [ocupado, setOcupado] = useState<'donde' | 'inicio' | 'grupo' | null>(null);
  const [listo, setListo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    planDeAmigo(de, planId)
      .then(setAmigo)
      .catch(() => setAmigo(null));
  }, [de, planId]);

  if (!amigo || amigo.soyYo) return null;
  const nombre = amigo.nombre.split(' ')[0];
  const puedeDonde = amigo.enPlan && amigo.siguiente !== null && amigo.siguiente > 0;

  const unirse = async (como: 'donde' | 'inicio' | 'grupo') => {
    setOcupado(como);
    setError(null);
    try {
      if (como !== 'grupo') {
        const p = await startPlan(def, books, { minutes: 5, daysPerWeek: 7 });
        if (como === 'donde' && amigo.siguiente) await seguirDesde(p.id, amigo.siguiente);
      }
      if (usuario) {
        const grupo = await leerCon(de, planId);
        setListo(grupo);
      } else {
        await guardarLeerCon(de, planId);
        setListo('');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t('No se pudo'));
    } finally {
      setOcupado(null);
    }
  };

  if (listo !== null) {
    return (
      <Aparecer>
        <Tarjeta style={[styles.tarjeta, { borderColor: tint.accent + '55', backgroundColor: tint.soft }]} testID="invitado-listo">
          <Text style={[tipo.etiqueta, { color: colors.text }]}>
            {listo ? t('Ya lees con {nombre}', { nombre }) : t('Empezaste. Crea tu cuenta para leer en el grupo de {nombre}', { nombre })}
          </Text>
          <Text style={[tipo.nota, { color: colors.muted, marginTop: 4 }]}>
            {listo
              ? t('Están en el mismo grupo: verán quién leyó cada día y se pueden recordar la lectura.')
              : t('Cuando entres, quedan amigos y te sumamos a su grupo.')}
          </Text>
          <Boton
            label={listo ? t('Ver el grupo') : t('Entrar o crear mi cuenta')}
            variante="contorno"
            rol="link"
            style={{ alignSelf: 'flex-start', marginTop: espacio.m }}
            onPress={() => navigate(() => router.push(listo ? `/grupos/${listo}` : '/comunidades'), 'forward')}
          />
        </Tarjeta>
      </Aparecer>
    );
  }

  return (
    <Aparecer>
      <Tarjeta style={[styles.tarjeta, { borderColor: tint.accent + '55' }]} testID="invitado-al-plan">
        <View style={styles.cabeza}>
          <Avatar name={amigo.nombre} foto={amigo.foto} size={52} filled />
          <View style={{ flex: 1 }}>
            <Text style={[tipo.sobretitulo, { color: tint.accent }]}>{t('Te invitó {nombre}', { nombre })}</Text>
            <Text style={[styles.titulo, { color: colors.text }]}>{dondeVa(amigo.nombre, amigo.enPlan ? amigo.siguiente : 0, amigo.hechos)}</Text>
          </View>
        </View>
        <Text style={[tipo.cuerpo, { color: colors.text, marginTop: espacio.s }]}>
          {unido
            ? t('Ya estás en el plan. Lee en el grupo de {nombre}: verán quién leyó cada día y se animan a seguir.', { nombre })
            : puedeDonde
              ? t('Puedes empezar donde va {nombre} y leer al mismo paso, o empezar desde el principio. Lo de antes te espera para cuando quieras.', { nombre })
              : t('Empiecen juntos: leerán en el mismo grupo y verán quién leyó cada día.')}
        </Text>
        <FilaBotones style={{ marginTop: espacio.m }}>
          {unido ? (
            <Boton label={t('Leer en el grupo de {nombre}', { nombre })} ocupado={ocupado === 'grupo'} onPress={() => unirse('grupo')} testID="leer-con" />
          ) : puedeDonde ? (
            <>
              <Boton
                label={t('Empezar en el día {n}, como {nombre}', { n: (amigo.siguiente ?? 0) + 1, nombre })}
                ocupado={ocupado === 'donde'}
                disabled={!!ocupado}
                onPress={() => unirse('donde')}
                testID="empezar-donde-va"
              />
              <Boton label={t('Desde el principio')} variante="contorno" ocupado={ocupado === 'inicio'} disabled={!!ocupado} onPress={() => unirse('inicio')} testID="empezar-inicio" />
            </>
          ) : (
            <Boton label={t('Empezar con {nombre}', { nombre })} ocupado={ocupado === 'inicio'} onPress={() => unirse('inicio')} testID="empezar-inicio" />
          )}
        </FilaBotones>
        <TextoError>{error}</TextoError>
      </Tarjeta>
    </Aparecer>
  );
}

const styles = StyleSheet.create({
  tarjeta: { marginBottom: espacio.m },
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: espacio.m },
  titulo: { fontSize: 20, lineHeight: 26, marginTop: 2, fontWeight: '600' },
});
