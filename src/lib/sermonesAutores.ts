// Los predicadores de la colección de sermones clásicos (pipeline/build_sermones.py). Solo predicadores evangélicos
// cuyos sermones son de dominio público; las reglas de fuentes de la app dejan fuera sectas y fuentes católicas.

export type Predicador = {
  id: string;
  nombre: string;
  corto: string;
  vida: string;
  /** Dónde y cómo predicó, en una frase. */
  breve: string;
  /** Unas líneas para la página del predicador. */
  semblanza: string;
  obra: string;
};

export const PREDICADORES: Record<string, Predicador> = {
  spurgeon: {
    id: 'spurgeon',
    nombre: 'Charles H. Spurgeon',
    corto: 'Spurgeon',
    vida: '1834–1892',
    breve: 'Pastor bautista en Londres, el «príncipe de los predicadores».',
    semblanza:
      'Empezó a predicar a los 17 años y a los 22 llenaba los salones más grandes de Londres. Durante casi cuarenta años predicó en el Tabernáculo Metropolitano a unas cinco mil personas cada domingo. Sus sermones se taquigrafiaban, él los corregía el lunes y se vendían por toda la ciudad el jueves: son la mayor colección de sermones de un solo predicador.',
    obra: 'The New Park Street Pulpit y The Metropolitan Tabernacle Pulpit (1855–1917)',
  },
  wesley: {
    id: 'wesley',
    nombre: 'John Wesley',
    corto: 'Wesley',
    vida: '1703–1791',
    breve: 'Predicador anglicano, padre del avivamiento metodista.',
    semblanza:
      'Después de sentir su corazón «extrañamente ardiente» en 1738, recorrió Inglaterra a caballo más de cuatrocientos mil kilómetros y predicó al aire libre a mineros y obreros que no pisaban una iglesia. Sus Sermones en diversas ocasiones se escribieron para enseñar la fe y la vida santa.',
    obra: 'Sermons on Several Occasions (1771, ed. de 1872)',
  },
  whitefield: {
    id: 'whitefield',
    nombre: 'George Whitefield',
    corto: 'Whitefield',
    vida: '1714–1770',
    breve: 'Evangelista del Gran Despertar en Inglaterra y América.',
    semblanza:
      'Cruzó el Atlántico trece veces y predicó a multitudes de hasta treinta mil personas en los campos, con una voz que se oía a más de un kilómetro. Sus sermones sobre el nuevo nacimiento encendieron el Gran Despertar en las colonias americanas.',
    obra: 'Selected Sermons of George Whitefield',
  },
  edwards: {
    id: 'edwards',
    nombre: 'Jonathan Edwards',
    corto: 'Edwards',
    vida: '1703–1758',
    breve: 'Pastor y teólogo de Nueva Inglaterra, voz del Gran Despertar.',
    semblanza:
      'Pastor congregacional en Northampton, Massachusetts, y uno de los pensadores más profundos de América. Sus sermones, leídos con calma desde el púlpito, unían la razón y el afecto; en 1741 «Pecadores en manos de un Dios airado» sacudió a toda una congregación.',
    obra: 'Select Sermons of Jonathan Edwards',
  },
};

export const ORDEN_PREDICADORES = ['spurgeon', 'wesley', 'whitefield', 'edwards'];
