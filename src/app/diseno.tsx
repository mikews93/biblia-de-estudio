import { Stack } from 'expo-router';
import { ReactNode, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  Aparecer,
  Aviso,
  Boton,
  BotonIcono,
  Brasas,
  Campo,
  Chip,
  ChuloQueSeDibuja,
  Esqueleto,
  Etiqueta,
  FilaBotones,
  FilaInterruptor,
  Segmentos,
  Separador,
  Tarjeta,
  TituloSeccion,
  Vacio,
  alto,
  anchoLectura,
  espacio,
  movimiento,
  radio,
  tipo,
} from '@/components/ds';
import { ArrowRightIcon, BookmarkIcon, CommentIcon, FlameIcon, HeartIcon, PlusIcon, PrayIcon, SearchIcon, ShareIcon } from '@/components/icons';
import { CloseIcon } from '@/components/audioIcons';
import { t } from '@/lib/i18n';
import { ColoresForzados, type Colors, historia, serif, themeSwatches, useColors } from '@/lib/theme';

/**
 * La guía viva del design system de Zarza (/diseno): la filosofía, los colores de los cuatro temas, la letra, las
 * medidas, el movimiento y cada componente en todos sus estados. Todo lo que se ve aquí es el componente real de
 * src/components/ds, así que si algo cambia allí, cambia aquí. Se llega desde Acerca de Zarza.
 */
export default function DisenoScreen() {
  const temaApp = useColors();
  const [tema, setTema] = useState<'app' | 'claro' | 'sepia' | 'oscuro' | 'noche'>('app');
  const paleta: Colors =
    tema === 'app' ? temaApp : tema === 'noche' ? historia : (themeSwatches.find((s) => s.name === tema)?.colors ?? temaApp);
  return (
    <ColoresForzados colors={paleta}>
      <Stack.Screen options={{ title: t('Cómo se ve Zarza') }} />
      <Guia tema={tema} setTema={setTema} />
    </ColoresForzados>
  );
}

function Guia({ tema, setTema }: { tema: string; setTema: (t: 'app' | 'claro' | 'sepia' | 'oscuro' | 'noche') => void }) {
  const colors = useColors();
  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.pagina} testID="diseno">
      <Aparecer>
        <Text style={[tipo.etiqueta, { color: colors.warm }]}>Design system</Text>
        <Text style={[styles.portada, { color: colors.text }]}>La zarza arde y no se consume</Text>
        <Text style={[tipo.cuerpo, { color: colors.muted, marginTop: espacio.xs }]}>
          Así se ve, se mueve y se siente Zarza. Cada pieza de esta página es el componente real que usan las pantallas.
        </Text>
      </Aparecer>

      <View style={{ marginTop: espacio.xl }}>
        <Text style={[tipo.pequeno, { color: colors.muted, marginBottom: espacio.xs }]}>Ver la guía en el tema:</Text>
        <Segmentos
          value={tema as 'app'}
          onChange={setTema}
          options={[
            { value: 'app', label: 'El mío' },
            { value: 'claro', label: 'Claro' },
            { value: 'sepia', label: 'Sepia' },
            { value: 'oscuro', label: 'Oscuro' },
            { value: 'noche', label: 'Noche' },
          ]}
        />
      </View>

      <Seccion n="1" titulo="Filosofía">
        <Text style={[tipo.cuerpo, { color: colors.text }]}>
          Moisés vio una zarza que ardía y no se consumía, y se acercó a mirar (Éxodo 3:2-3). Zarza quiere eso: una luz
          que invita a acercarse, que acompaña sin quemar. De ahí salen siete principios. Están tomados de las guías de
          Apple, Material, Carbon y la «tecnología calmada» de Amber Case, y ajustados a una app para leer la Biblia.
        </Text>
        <View style={{ gap: espacio.s, marginTop: espacio.m }}>
          {PRINCIPIOS.map((p, i) => (
            <Aparecer key={p.titulo} retraso={i * 40}>
              <Tarjeta>
                <View style={{ flexDirection: 'row', gap: espacio.s }}>
                  <Text style={[styles.numero, { color: colors.warm }]}>{i + 1}</Text>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={[tipo.subtitulo, { color: colors.text, fontSize: 18, lineHeight: 23 }]}>{p.titulo}</Text>
                    <Text style={[tipo.cuerpo, { color: colors.muted }]}>{p.texto}</Text>
                  </View>
                </View>
              </Tarjeta>
            </Aparecer>
          ))}
        </View>
      </Seccion>

      <Seccion n="2" titulo="Color">
        <Text style={[tipo.cuerpo, { color: colors.muted }]}>
          Grafito para todo lo de siempre; ámbar solo para lo vivo (lo elegido, lo de hoy, lo nuevo). Cuatro temas, y la
          «noche» de las pantallas como historias. Todos los textos cumplen contraste AA (4,5:1).
        </Text>
        <View style={styles.paletas}>
          {[...themeSwatches.filter((s) => s.colors), { name: 'noche', label: 'Noche', colors: historia }].map((s) => (
            <Paleta key={s.name} nombre={s.label} c={s.colors as Colors} />
          ))}
        </View>
        <Regla si="El ámbar marca el día de hoy, el versículo del día, lo elegido y los numeritos de algo nuevo." no="Un botón ámbar o naranja para la acción de siempre, o degradados de color." />
      </Seccion>

      <Seccion n="3" titulo="Letra">
        <Text style={[tipo.cuerpo, { color: colors.muted, marginBottom: espacio.m }]}>
          Serif para los títulos, como la Biblia impresa; la letra del sistema para todo lo demás, porque se lee mejor en
          pantalla pequeña. El texto bíblico usa el tamaño y la letra que cada quien elige en el lector.
        </Text>
        {(
          [
            ['titulo', 'Título de pantalla', 'Serif 28 / 700'],
            ['subtitulo', 'Título de sección', 'Serif 21 / 700'],
            ['cuerpo', 'Texto corrido que se lee con calma.', 'Sistema 15 / 22'],
            ['pequeno', 'Una nota al pie o un dato de apoyo.', 'Sistema 13 / 18'],
            ['etiqueta', 'Etiqueta sobre un bloque', 'Sistema 12 / 700, mayúsculas'],
            ['boton', 'Etiqueta de botón', 'Sistema 15 / 700'],
          ] as const
        ).map(([k, ejemplo, medida]) => (
          <View key={k} style={styles.filaTipo}>
            <Text style={[tipo[k], { color: colors.text, flex: 1 }]}>{ejemplo}</Text>
            <Text style={[tipo.pequeno, { color: colors.muted }]}>{medida}</Text>
          </View>
        ))}
      </Seccion>

      <Seccion n="4" titulo="Espacio, esquinas y altos">
        <Text style={[tipo.cuerpo, { color: colors.muted }]}>Todo se mide en múltiplos de 4. Nada tocable mide menos de {alto.icono} de alto.</Text>
        <View style={{ gap: 6, marginTop: espacio.m }}>
          {Object.entries(espacio).map(([k, v]) => (
            <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s }}>
              <Text style={[tipo.pequeno, { color: colors.muted, width: 70 }]}>
                {k} · {v}
              </Text>
              <View style={{ width: v * 3, height: 10, borderRadius: 3, backgroundColor: colors.accent }} />
            </View>
          ))}
        </View>
        <View style={[styles.radios, { marginTop: espacio.l }]}>
          {Object.entries(radio).map(([k, v]) => (
            <View key={k} style={{ alignItems: 'center', gap: 6 }}>
              <View style={{ width: 64, height: 48, borderRadius: Math.min(v, 24), borderWidth: 1.5, borderColor: colors.accent, backgroundColor: colors.accentSoft }} />
              <Text style={[tipo.pequeno, { color: colors.muted }]}>
                {k} · {v === 999 ? '∞' : v}
              </Text>
            </View>
          ))}
        </View>
      </Seccion>

      <Seccion n="5" titulo="Movimiento">
        <Text style={[tipo.cuerpo, { color: colors.muted }]}>
          Una sola curva para toda la app, que arranca decidida y se posa despacio. Dos modos, como en Carbon: «de tarea»
          (rápido, casi no se nota: tocar, abrir) y «de momento» (más lento y visible, solo cuando algo importa: terminar,
          decir Amén, sembrar). Con «reducir movimiento» del teléfono todo se queda quieto.
        </Text>
        <View style={styles.duraciones}>
          {(['rapido', 'normal', 'lento'] as const).map((k) => (
            <Etiqueta key={k} tono="contorno">{`${k} · ${movimiento[k]} ms`}</Etiqueta>
          ))}
        </View>
        <DemoMovimiento />
      </Seccion>

      <Seccion n="6" titulo="Botones">
        <Text style={[tipo.cuerpo, { color: colors.muted }]}>
          La píldora grafito es el botón de Zarza. Uno principal por pantalla o tarjeta; la segunda acción va con borde; lo
          que se puede dejar para luego, solo en texto. Al tocarlos se hunden y vuelven con un latido; el principal suelta
          una chispa ámbar.
        </Text>
        <TituloSeccion>Variantes</TituloSeccion>
        <FilaBotones>
          <Boton label="Primario" onPress={nada} />
          <Boton label="Secundario" variante="secundario" onPress={nada} />
          <Boton label="Suave" variante="suave" onPress={nada} />
          <Boton label="Texto" variante="texto" onPress={nada} />
          <Boton label="Peligro" variante="peligro" onPress={nada} />
        </FilaBotones>
        <TituloSeccion>Tamaños</TituloSeccion>
        <FilaBotones>
          <Boton label="Chico" tamano="chico" onPress={nada} />
          <Boton label="Normal" onPress={nada} />
          <Boton label="Grande" tamano="grande" onPress={nada} />
        </FilaBotones>
        <TituloSeccion>Con ícono y estados</TituloSeccion>
        <FilaBotones>
          <Boton label="Compartir" icono={ShareIcon} onPress={nada} />
          <Boton label="Seguir leyendo" icono={ArrowRightIcon} iconoDespues variante="secundario" onPress={nada} />
          <Boton label="Guardando" ocupado onPress={nada} />
          <Boton label="Guardado" hecho variante="suave" onPress={nada} />
          <Boton label="Sin permiso" disabled onPress={nada} />
          <Boton label="Preguntas" icono={CommentIcon} variante="suave" tamano="chico" insignia={3} onPress={nada} />
        </FilaBotones>
        <TituloSeccion>Botón de ancho completo</TituloSeccion>
        <Boton label="Empezar el plan" tamano="grande" ancho onPress={nada} />
        <TituloSeccion>Espacio Niños (tono cálido)</TituloSeccion>
        <FilaBotones>
          <Boton label="¡Vamos!" tono="calido" tamano="grande" onPress={nada} />
          <Boton label="Otra vez" tono="calido" variante="suave" tamano="grande" onPress={nada} />
        </FilaBotones>
        <TituloSeccion>Solo ícono</TituloSeccion>
        <FilaBotones>
          <BotonIcono icono={CloseIcon} accessibilityLabel="Cerrar" onPress={nada} />
          <BotonIcono icono={SearchIcon} variante="suave" accessibilityLabel="Buscar" onPress={nada} />
          <BotonIcono icono={PlusIcon} variante="primario" accessibilityLabel="Añadir" onPress={nada} />
          <BotonIcono icono={CommentIcon} variante="suave" accessibilityLabel="Preguntas" insignia={2} onPress={nada} />
          <BotonIcono icono={HeartIcon} variante="nada" accessibilityLabel="Me gusta" onPress={nada} />
        </FilaBotones>
        <Regla
          si="Un verbo claro en la etiqueta («Guardar», «Empezar el plan»). «Ahora no» siempre al mismo tamaño que el sí, para que decir no sea fácil."
          no="Dibujar un botón propio con Pressable y un color de fondo, o dos botones llenos juntos."
        />
      </Seccion>

      <Seccion n="7" titulo="Elegir y ajustar">
        <TituloSeccion>Chips</TituloSeccion>
        <DemoChips />
        <TituloSeccion>Segmentos</TituloSeccion>
        <DemoSegmentos />
        <TituloSeccion>Interruptor</TituloSeccion>
        <DemoInterruptor />
      </Seccion>

      <Seccion n="8" titulo="Campos">
        <DemoCampos />
      </Seccion>

      <Seccion n="9" titulo="Tarjetas, avisos y etiquetas">
        <View style={{ gap: espacio.s }}>
          <Tarjeta elevada onPress={nada} accessibilityLabel="Tarjeta que se toca">
            <Text style={[tipo.etiqueta, { color: colors.muted }]}>Tarjeta que se toca</Text>
            <Text style={[tipo.subtitulo, { color: colors.text, marginTop: 4 }]}>Juan 3</Text>
            <Text style={[tipo.cuerpo, { color: colors.muted }]}>Tócala: se hunde un poco, como un botón.</Text>
          </Tarjeta>
          <Tarjeta suave>
            <Text style={[tipo.cuerpo, { color: colors.text }]}>Tarjeta suave, para agrupar dentro de otra.</Text>
          </Tarjeta>
          <Aviso titulo="Guardado en tu cuenta">Tus notas ya están en todos tus dispositivos.</Aviso>
          <Aviso tono="exito" titulo="¡Plan terminado!">Leíste los 7 días. Bien hecho.</Aviso>
          <Aviso tono="atencion" titulo="Sin conexión">Lo que escribas se guarda y se envía al volver.</Aviso>
          <Aviso tono="error" titulo="No se pudo enviar" accion={<Boton label="Reintentar" tamano="chico" variante="secundario" onPress={nada} />}>
            Revisa tu conexión e inténtalo otra vez.
          </Aviso>
          <View style={{ flexDirection: 'row', gap: espacio.xs, flexWrap: 'wrap' }}>
            <Etiqueta>Neutra</Etiqueta>
            <Etiqueta tono="calida">Nuevo</Etiqueta>
            <Etiqueta tono="contorno">3 días</Etiqueta>
          </View>
        </View>
      </Seccion>

      <Seccion n="10" titulo="Vacío y cargando">
        <Tarjeta>
          <Vacio icono={BookmarkIcon} titulo="Aún no guardas versículos" texto="Mantén presionado un versículo y toca Guardar." accion={<Boton label="Ir a leer" tamano="chico" onPress={nada} />} />
        </Tarjeta>
        <View style={{ gap: espacio.xs, marginTop: espacio.m }}>
          <Esqueleto alto={20} ancho="60%" />
          <Esqueleto />
          <Esqueleto ancho="85%" />
        </View>
        <View style={{ flexDirection: 'row', gap: espacio.l, alignItems: 'center', marginTop: espacio.m }}>
          <Brasas color={colors.text} />
          <Text style={[tipo.pequeno, { color: colors.muted }]}>Las brasas: la espera de Zarza, en lugar de la ruedita.</Text>
        </View>
      </Seccion>

      <Seccion n="11" titulo="Voz y tono">
        <View style={{ gap: espacio.s }}>
          {VOZ.map(([si, no]) => (
            <Regla key={si} si={si} no={no} />
          ))}
        </View>
      </Seccion>

      <Seccion n="12" titulo="Cómo usarlo en el código">
        <Tarjeta suave>
          <Text style={[styles.codigo, { color: colors.text }]}>
            {`import { Boton, Tarjeta, espacio, tipo } from '@/components/ds';

<Boton label="Guardar" onPress={guardar} ocupado={guardando} />
<Boton label="Ahora no" variante="texto" onPress={cerrar} />`}
          </Text>
        </Tarjeta>
        <Text style={[tipo.pequeno, { color: colors.muted, marginTop: espacio.s }]}>
          Tokens: src/lib/diseno.ts · Colores: src/lib/theme.ts · Componentes: src/components/ds · Esta página: src/app/diseno.tsx
        </Text>
      </Seccion>
    </ScrollView>
  );
}

const nada = () => {};

const PRINCIPIOS = [
  {
    titulo: 'La Palabra primero',
    texto: 'La interfaz se aparta para que se vea el texto. Nada compite con la lectura: sin adornos, sin barras que tapan, sin colores que gritan.',
  },
  {
    titulo: 'Calma, no urgencia',
    texto: 'Zarza informa y tranquiliza. Avisos suaves, sin rojos de alarma ni contadores que presionan. Lo que puede esperar, espera (tecnología calmada).',
  },
  {
    titulo: 'Fuego que no consume',
    texto: 'Tiene personalidad, pero medida. El ámbar es la llama: solo en lo vivo. Las cosas se encienden suave, como una brasa, y celebran solo los momentos que importan.',
  },
  {
    titulo: 'Igual en todas partes',
    texto: 'Un botón se ve y se comporta igual en cada pantalla. Lo que se aprende una vez sirve siempre. Si hace falta algo nuevo, se añade al sistema, no a una pantalla.',
  },
  {
    titulo: 'Para todos',
    texto: 'Contraste AA en los cuatro temas, toques de al menos 44, letra que crece, «reducir movimiento», lector de pantalla y tres idiomas. Desde el principio, no al final.',
  },
  {
    titulo: 'Honesta',
    texto: 'Sin trampas: decir «no» es tan fácil como decir «sí», se pide permiso explicando para qué, y donar nunca se siente como culpa.',
  },
  {
    titulo: 'Con cariño en cada detalle',
    texto: 'Cada pantalla se termina en claro, oscuro, teléfono y computador. Las palabras exactas, los bordes alineados, el movimiento justo.',
  },
];

const VOZ: [string, string][] = [
  ['Hablamos de tú, cálido y corto: «Guarda este versículo».', 'Usted, tecnicismos o mayúsculas que gritan: «ERROR AL PROCESAR SOLICITUD».'],
  ['Errores que dicen qué pasó y qué hacer: «No se pudo enviar. Revisa tu conexión».', 'Culpar a quien usa la app o dejarlo sin salida.'],
  ['Celebrar con sobriedad: «Leíste los 7 días. Bien hecho».', 'Exagerar con signos y emojis: «¡¡¡INCREÍBLE!!! 🎉🔥».'],
];

function Seccion({ n, titulo, children }: { n: string; titulo: string; children: ReactNode }) {
  const colors = useColors();
  return (
    <View style={styles.seccion}>
      <Separador style={{ marginBottom: espacio.xl }} />
      <Text style={[tipo.etiqueta, { color: colors.muted }]}>{n.padStart(2, '0')}</Text>
      <Text style={[tipo.titulo, { color: colors.text, marginBottom: espacio.s }]} accessibilityRole="header">
        {titulo}
      </Text>
      {children}
    </View>
  );
}

function Paleta({ nombre, c }: { nombre: string; c: Colors }) {
  const fichas: [keyof Colors, string][] = [
    ['background', 'Fondo'],
    ['surface', 'Tarjeta'],
    ['text', 'Texto'],
    ['muted', 'Apagado'],
    ['border', 'Borde'],
    ['accent', 'Grafito'],
    ['accentSoft', 'Suave'],
    ['warm', 'Ámbar'],
    ['warmSoft', 'Ámbar suave'],
  ];
  return (
    <View style={[styles.paleta, { backgroundColor: c.background, borderColor: c.border }]}>
      <Text style={[tipo.etiqueta, { color: c.text, marginBottom: espacio.xs }]}>{nombre}</Text>
      <View style={styles.fichas}>
        {fichas.map(([k, label]) => (
          <View key={k} style={styles.ficha}>
            <View style={[styles.muestra, { backgroundColor: c[k], borderColor: c.border }]} />
            <Text style={[styles.fichaTexto, { color: c.text }]} numberOfLines={1}>
              {label}
            </Text>
            <Text style={[styles.fichaTexto, { color: c.muted }]}>{c[k]}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function Regla({ si, no }: { si: string; no: string }) {
  const colors = useColors();
  return (
    <View style={styles.regla}>
      <View style={[styles.reglaCaja, { borderColor: colors.border }]}>
        <Text style={[tipo.etiqueta, { color: colors.text }]}>Sí</Text>
        <Text style={[tipo.pequeno, { color: colors.text }]}>{si}</Text>
      </View>
      <View style={[styles.reglaCaja, { borderColor: colors.border, borderStyle: 'dashed' }]}>
        <Text style={[tipo.etiqueta, { color: colors.muted }]}>No</Text>
        <Text style={[tipo.pequeno, { color: colors.muted }]}>{no}</Text>
      </View>
    </View>
  );
}

function DemoMovimiento() {
  const colors = useColors();
  const [ocupado, setOcupado] = useState(false);
  const [hecho, setHecho] = useState(false);
  const [vez, setVez] = useState(0);
  const guardar = () => {
    setHecho(false);
    setOcupado(true);
    setTimeout(() => {
      setOcupado(false);
      setHecho(true);
    }, 1400);
  };
  return (
    <Tarjeta style={{ marginTop: espacio.m, gap: espacio.m }}>
      <Text style={[tipo.cuerpo, { color: colors.text }]}>Toca «Guardar»: se hunde, suelta la chispa, espera con las brasas y termina con el chulo que se dibuja.</Text>
      <FilaBotones>
        <Boton label={hecho ? 'Guardado' : 'Guardar'} ocupado={ocupado} hecho={hecho} variante={hecho ? 'suave' : 'primario'} onPress={guardar} testID="diseno-guardar" />
        <Boton label="Otra vez" variante="texto" onPress={() => { setHecho(false); setVez((v) => v + 1); }} />
      </FilaBotones>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.m }}>
        <ChuloQueSeDibuja key={vez} color={colors.warm} size={34} />
        <FlameIcon color={colors.warm} size={30} />
        <PrayIcon color={colors.text} size={30} />
      </View>
    </Tarjeta>
  );
}

function DemoChips() {
  const [libro, setLibro] = useState('Juan');
  const [temas, setTemas] = useState<string[]>(['Fe']);
  return (
    <View style={{ gap: espacio.s }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.xs }}>
        {['Mateo', 'Marcos', 'Lucas', 'Juan'].map((l) => (
          <Chip key={l} label={l} elegido={libro === l} onPress={() => setLibro(l)} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.xs }}>
        {['Fe', 'Esperanza', 'Perdón', 'Familia'].map((x) => (
          <Chip
            key={x}
            rol="checkbox"
            label={x}
            icono={temas.includes(x) ? FlameIcon : undefined}
            elegido={temas.includes(x)}
            onPress={() => setTemas((ts) => (ts.includes(x) ? ts.filter((y) => y !== x) : [...ts, x]))}
          />
        ))}
      </View>
    </View>
  );
}

function DemoSegmentos() {
  const [v, setV] = useState<'devocional' | 'profundo'>('devocional');
  return (
    <Segmentos
      value={v}
      onChange={setV}
      options={[
        { value: 'devocional', label: 'Devocional' },
        { value: 'profundo', label: 'Profundo' },
      ]}
    />
  );
}

function DemoInterruptor() {
  const [a, setA] = useState(true);
  const [b, setB] = useState(false);
  return (
    <View>
      <FilaInterruptor titulo="Lectura del día" detalle="Un aviso por la mañana con el versículo." value={a} onValueChange={setA} />
      <Separador />
      <FilaInterruptor titulo="Lectura tranquila" detalle="Sin rachas, insignias ni porcentajes." value={b} onValueChange={setB} />
      <Separador />
      <FilaInterruptor titulo="Comunidad" detalle="Necesita una cuenta." value={false} onValueChange={nada} disabled />
    </View>
  );
}

function DemoCampos() {
  const [nombre, setNombre] = useState('');
  const [nota, setNota] = useState('');
  return (
    <View style={{ gap: espacio.m }}>
      <Campo label="Tu nombre" placeholder="Cómo te llamamos" value={nombre} onChangeText={setNombre} ayuda="Lo verán tus amigos en Comunidad." />
      <Campo label="Correo" placeholder="tu@correo.com" value="mike@" onChangeText={nada} error="Falta el final del correo." />
      <Campo label="Nota" placeholder="Lo que Dios te habló hoy…" value={nota} onChangeText={setNota} multiline />
    </View>
  );
}

const styles = StyleSheet.create({
  pagina: { padding: espacio.l, paddingBottom: 80, width: '100%', maxWidth: anchoLectura + 80, alignSelf: 'center' },
  portada: { fontFamily: serif, fontSize: 34, lineHeight: 40, fontWeight: '700', marginTop: espacio.xs },
  seccion: { marginTop: espacio.xxl },
  numero: { fontFamily: serif, fontSize: 26, fontWeight: '700', width: 26 },
  paletas: { gap: espacio.s, marginTop: espacio.m },
  paleta: { borderRadius: radio.tarjeta, borderWidth: StyleSheet.hairlineWidth, padding: espacio.m },
  fichas: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s },
  ficha: { width: 66, gap: 3 },
  muestra: { height: 36, borderRadius: radio.chico, borderWidth: StyleSheet.hairlineWidth },
  fichaTexto: { fontSize: 10.5 },
  filaTipo: { flexDirection: 'row', alignItems: 'baseline', gap: espacio.s, paddingVertical: espacio.xs },
  radios: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.m },
  duraciones: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.xs, marginTop: espacio.s },
  regla: { flexDirection: 'row', gap: espacio.s, marginTop: espacio.m },
  reglaCaja: { flex: 1, borderWidth: 1, borderRadius: radio.campo, padding: espacio.s, gap: 4 },
  codigo: { fontFamily: 'monospace', fontSize: 12.5, lineHeight: 19 },
});
