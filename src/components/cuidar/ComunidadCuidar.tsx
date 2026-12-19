import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { PlayIcon } from '@/components/icons';
import {
  type ComunidadUso,
  NOMBRE_REACCION,
  type ResumenGrupo,
  comunidadUso,
  diagnostico,
  embudo,
  extrasEmbudo,
  resumirGrupos,
} from '@/lib/comunidadUso';
import { imagenLigera } from '@/lib/imagenLigera';
import { Colors, isDark, serif } from '@/lib/theme';

const n = (x: number) => x.toLocaleString('es');
const pl = (x: number, uno: string, varios: string) => `${n(x)} ${x === 1 ? uno : varios}`;
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fecha = (iso: string) => {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MESES[m - 1]}`;
};

/**
 * /cuidar → Comunidad: qué publicaciones se ven y cuáles mueven a responder, el camino de Deslizar y cada video o
 * carrusel de Rvela. Todo son sumas: «personas al día» del teléfono (cada aparato cuenta una vez al día) y totales de
 * la base, sin nombres y sin quienes cuidan (api/_comunidadUso.ts).
 */
export default function ComunidadCuidar({ colors }: { colors: Colors }) {
  const [dias, setDias] = useState<7 | 30>(30);
  const [data, setData] = useState<ComunidadUso | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [todos, setTodos] = useState(false);
  useEffect(() => {
    comunidadUso(dias)
      .then((d) => (setData(d), setError(null)))
      .catch((e: Error) => setError(e.message || 'No se pudo cargar'));
  }, [dias]);

  const card = [styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, !isDark(colors) && styles.sombra];
  if (!data || data.dias !== dias) {
    return (
      <View style={card}>
        {error ? <Text style={{ color: colors.muted }}>{error}</Text> : <ActivityIndicator color={colors.accent} style={{ alignSelf: 'flex-start' }} />}
      </View>
    );
  }

  const frases = diagnostico(data);
  const camino = embudo(data);
  const extras = extrasEmbudo(data);
  const grupos = resumirGrupos(data);
  const maxVer = Math.max(1, ...grupos.map((g) => g.ver));
  const medios = todos ? data.medios : data.medios.slice(0, 8);
  const red = data.red;

  return (
    <View style={{ gap: 14 }} testID="cuidar-comunidad">
      <View style={styles.cabeza}>
        <View style={{ flex: 1, minWidth: 200 }}>
          <Text style={[styles.titulo, { color: colors.text }]} testID="comunidad-titulo">
            Qué funciona en Comunidad
          </Text>
          <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 18, marginTop: 2 }}>
            Sumas sin nombres y sin quienes cuidan.{data.desde ? ` El teléfono cuenta desde el ${fecha(data.desde)}.` : ''}
          </Text>
        </View>
        <View style={[styles.selector, { backgroundColor: colors.surface, borderColor: colors.border }]} accessibilityRole="tablist">
          {([7, 30] as const).map((d) => (
            <Pressable
              key={d}
              onPress={() => setDias(d)}
              accessibilityRole="tab"
              aria-selected={d === dias}
              style={[styles.opcion, d === dias && { backgroundColor: colors.accent }]}
            >
              <Text style={{ color: d === dias ? colors.surface : colors.text, fontWeight: '700', fontSize: 13 }}>{d} días</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {frases.length > 0 && (
        <View style={[card, { backgroundColor: colors.warmSoft, borderColor: colors.warm }]} testID="comunidad-diagnostico">
          <Text style={[styles.kicker, { color: colors.text }]}>LO QUE DICEN LOS NÚMEROS</Text>
          <View style={{ gap: 8, marginTop: 10 }}>
            {frases.map((f) => (
              <View key={f} style={{ flexDirection: 'row', gap: 8 }}>
                <Text style={{ color: colors.warm, fontWeight: '800' }}>•</Text>
                <Text style={{ color: colors.text, fontSize: 14, lineHeight: 20, flex: 1 }}>{f}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      <View style={card} testID="comunidad-camino">
        <Text style={[styles.kicker, { color: colors.muted }]}>EL CAMINO</Text>
        <Text style={[styles.nota, { color: colors.muted }]}>Personas al día en cada paso, de abrir Comunidad a responderle a alguien.</Text>
        <View style={{ gap: 9, marginTop: 12 }}>
          {camino.map((p, i) => (
            <View key={p.paso} accessibilityLabel={`${p.paso}: ${p.n}`}>
              <View style={styles.fila}>
                <Text style={{ color: colors.text, fontSize: 13.5, flex: 1 }} numberOfLines={1}>
                  {p.paso}
                </Text>
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13.5 }}>{n(p.n)}</Text>
                <Text style={{ color: colors.muted, fontSize: 12, width: 40, textAlign: 'right' }}>{i && p.de !== null ? `${p.de} %` : ''}</Text>
              </View>
              <View style={[styles.pista, { backgroundColor: colors.accentSoft }]}>
                <View
                  style={[
                    styles.barra,
                    { width: `${camino[0].n ? Math.max(p.n ? 2 : 0, (p.n / camino[0].n) * 100) : 0}%`, backgroundColor: i === camino.length - 1 ? colors.warm : colors.accent },
                  ]}
                />
              </View>
            </View>
          ))}
        </View>
        <View style={[styles.lista, { borderColor: colors.border }]}>
          <Dato label="Abrieron Comunidad sin cuenta" valor={extras.sinCuenta} colors={colors} />
          <Dato label="Con cuenta pero sin amigos" valor={extras.sinAmigos} colors={colors} />
          <Dato label="Abrieron Deslizar y no había nada de personas" valor={extras.deslizarSinAmigos} colors={colors} />
          <Dato label="Vieron publicaciones en el muro" valor={extras.verMuro} colors={colors} />
          <Dato label="Abrieron Publicar → publicaron" valor={extras.publicarAbrir} extra={`→ ${n(extras.publicar)}`} colors={colors} />
          <Dato label="Pidieron una amistad" valor={extras.pedirAmistad} colors={colors} />
          <Dato label="Deslizaron sin cuenta" valor={extras.deslizarSinCuenta} colors={colors} />
          <Dato label="Tocaron algo que pide cuenta" valor={extras.pedirCuenta} colors={colors} />
        </View>
      </View>

      <View style={card} testID="comunidad-clases">
        <Text style={[styles.kicker, { color: colors.muted }]}>POR CLASE DE PUBLICACIÓN</Text>
        <Text style={[styles.nota, { color: colors.muted }]}>
          «Vieron» y «Se quedan» vienen del teléfono (personas al día). Reacciones y comentarios, de la base.
        </Text>
        {grupos.length ? (
          <View style={{ gap: 14, marginTop: 12 }}>
            {grupos.map((g) => (
              <FilaGrupo key={g.grupo} g={g} max={maxVer} colors={colors} />
            ))}
          </View>
        ) : (
          <Text style={{ color: colors.muted, marginTop: 10 }}>Aún no hay nada que contar en estos días.</Text>
        )}
        {data.reacciones.length > 0 && (
          <View style={styles.chips}>
            {data.reacciones.map((r) => (
              <View key={r.reaccion} style={[styles.chip, { backgroundColor: colors.accentSoft }]}>
                <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '700' }}>
                  {NOMBRE_REACCION[r.reaccion] ?? r.reaccion} · {n(r.n)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>

      <View style={card} testID="comunidad-red">
        <Text style={[styles.kicker, { color: colors.muted }]}>LA RED</Text>
        <View style={styles.grandes}>
          <Grande valor={red ? `${n(red.conAmigos)}/${n(red.cuentas)}` : '—'} titulo="Cuentas con amigos" colors={colors} />
          <Grande valor={data.personas ? n(data.personas.alguna) : '—'} titulo={`Hicieron algo (${data.dias} d)`} colors={colors} />
          <Grande valor={red ? n(red.pendientes) : '—'} titulo="Solicitudes sin responder" colors={colors} />
        </View>
        <View style={[styles.lista, { borderColor: colors.border }]}>
          {data.personas && (
            <>
              <Dato label="Publicaron" valor={data.personas.publican} colors={colors} />
              <Dato label="Reaccionaron" valor={data.personas.reaccionan} colors={colors} />
              <Dato label="Comentaron" valor={data.personas.comentan} colors={colors} />
            </>
          )}
          {red && <Dato label="Amistades nuevas" valor={red.nuevasAmistades} colors={colors} />}
          {data.charlas && <Dato label="Charlas de «Leer juntos»" valor={data.charlas.n} extra={`${n(data.charlas.personas)} personas`} colors={colors} />}
          {data.oracion && <Dato label="Pedidos de oración" valor={data.oracion.peticiones} extra={`oraron ${n(data.oracion.oraron)}`} colors={colors} />}
        </View>
      </View>

      <View style={card} testID="comunidad-rvela">
        <Text style={[styles.kicker, { color: colors.muted }]}>VIDEOS Y CARRUSELES DE RVELA</Text>
        <Text style={[styles.nota, { color: colors.muted }]}>
          Del más visto al menos. «Hasta el final» es el video completo o la última imagen del carrusel.
        </Text>
        {data.medios.length ? (
          <View style={{ gap: 12, marginTop: 12 }}>
            {medios.map((m) => (
              <View key={m.id} style={styles.medio} testID="comunidad-medio">
                {m.portada ? (
                  <Image source={{ uri: imagenLigera(m.portada, 96) }} style={[styles.miniatura, { backgroundColor: colors.accentSoft }]} resizeMethod="resize" />
                ) : (
                  <View style={[styles.miniatura, styles.centro, { backgroundColor: '#3a332e' }]}>
                    <PlayIcon color="#FFFFFF" size={18} />
                  </View>
                )}
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ color: colors.text, fontSize: 13.5, lineHeight: 18 }} numberOfLines={2}>
                    {m.texto?.trim() || (m.tipo === 'video' ? 'Video sin texto' : 'Carrusel sin texto')}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>
                    {[
                      `${n(m.uso.ver ?? 0)} vieron`,
                      m.uso.ver ? `${Math.round(((m.uso.fin ?? 0) / m.uso.ver) * 100)} % hasta el final` : null,
                      pl(m.reacciones, 'reacción', 'reacciones'),
                      pl(m.comentarios, 'comentario', 'comentarios'),
                      m.uso.compartir ? pl(m.uso.compartir, 'persona lo compartió', 'personas lo compartieron') : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
              </View>
            ))}
            {data.medios.length > 8 && (
              <Pressable onPress={() => setTodos((t) => !t)} accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
                <Text style={{ color: colors.accent, fontWeight: '700' }}>{todos ? 'Ver menos' : `Ver los ${data.medios.length}`}</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <Text style={{ color: colors.muted, marginTop: 10 }}>Aún no hay videos ni carruseles cargados en Redes.</Text>
        )}
      </View>
    </View>
  );
}

function FilaGrupo({ g, max, colors }: { g: ResumenGrupo; max: number; colors: Colors }) {
  const partes = [
    `${n(g.ver)} vieron`,
    g.sequedan !== null ? `${g.sequedan} % se quedan` : null,
    g.mitad ? `${n(g.fin)} hasta el final` : null,
    pl(g.reacciones, 'reacción', 'reacciones'),
    pl(g.comentarios, 'comentario', 'comentarios'),
    g.publicaciones && g.grupo.startsWith('gente-') ? pl(g.publicaciones, 'publicada', 'publicadas') : null,
  ].filter(Boolean);
  return (
    <View accessibilityLabel={`${g.nombre}: ${partes.join(', ')}`}>
      <View style={styles.fila}>
        <Text style={{ color: colors.text, fontSize: 14, fontWeight: '700', flex: 1 }} numberOfLines={1}>
          {g.nombre}
        </Text>
        {g.engancha !== null && (
          <View style={[styles.engancha, { backgroundColor: g.engancha >= 10 ? colors.warmSoft : colors.accentSoft }]}>
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '800' }}>{g.engancha} % responde</Text>
          </View>
        )}
      </View>
      <View style={[styles.pista, { backgroundColor: colors.accentSoft, marginTop: 6 }]}>
        <View style={[styles.barra, { width: `${g.ver ? Math.max(2, (g.ver / max) * 100) : 0}%`, backgroundColor: colors.accent }]} />
      </View>
      <Text style={{ color: colors.muted, fontSize: 12, marginTop: 5 }}>{partes.join(' · ')}</Text>
    </View>
  );
}

function Grande({ valor, titulo, colors }: { valor: string; titulo: string; colors: Colors }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={[styles.numero, { color: colors.text }]}>{valor}</Text>
      <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 16 }} numberOfLines={2}>
        {titulo}
      </Text>
    </View>
  );
}

function Dato({ label, valor, extra, colors }: { label: string; valor: number; extra?: string; colors: Colors }) {
  return (
    <View style={styles.fila}>
      <Text style={{ color: colors.text, fontSize: 13.5, flex: 1 }}>{label}</Text>
      {extra ? <Text style={{ color: colors.muted, fontSize: 12 }}>{extra}</Text> : null}
      <Text style={{ color: colors.text, fontSize: 13.5, fontWeight: '700', minWidth: 28, textAlign: 'right' }}>{n(valor)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 18 },
  sombra: { boxShadow: '0 1px 2px rgba(60, 40, 20, 0.05), 0 6px 20px rgba(60, 40, 20, 0.05)' },
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 4 },
  titulo: { fontFamily: serif, fontSize: 22, fontWeight: '700' },
  selector: { flexDirection: 'row', borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 3, gap: 3 },
  opcion: { borderRadius: 15, paddingHorizontal: 12, paddingVertical: 6 },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.3 },
  nota: { fontSize: 12.5, lineHeight: 17, marginTop: 4 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pista: { height: 7, borderRadius: 4, overflow: 'hidden', marginTop: 4 },
  barra: { height: '100%', borderRadius: 4 },
  lista: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 14, paddingTop: 10, gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 14 },
  chip: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 },
  engancha: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  grandes: { flexDirection: 'row', gap: 12, marginTop: 12 },
  numero: { fontFamily: serif, fontSize: 26, fontWeight: '700', lineHeight: 32 },
  medio: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  miniatura: { width: 48, height: 60, borderRadius: 8 },
  centro: { alignItems: 'center', justifyContent: 'center' },
});
