// Reglas del design system de Zarza (guía en /diseno, componentes en src/components/ds).
// Las usan eslint.config.js (avisos en el editor) y scripts/revisar-diseno.mjs (freno en CI).
// Si una regla salta: primero busca en src/components/ds un componente que sirva; si no hay, créalo allí
// siguiendo los tokens de src/lib/diseno.ts y agrégalo a la guía /diseno.

const DS = 'src/components/ds/**';

const reglas = {
  'no-restricted-imports': [
    'warn',
    {
      paths: [
        {
          name: 'react-native',
          importNames: ['Switch'],
          message: 'Usa Interruptor o FilaInterruptor de @/components/ds (design system).',
        },
        {
          name: 'react-native',
          importNames: ['Button'],
          message: 'Usa Boton de @/components/ds (design system).',
        },
      ],
    },
  ],
  'no-restricted-syntax': [
    'warn',
    {
      // Un Pressable pintado con el acento o el ámbar es un botón hecho a mano.
      selector:
        "JSXOpeningElement[name.name='Pressable'] JSXAttribute[name.name='style'] Property[key.name='backgroundColor'][value.type='MemberExpression'][value.property.name=/^(accent|warm|accentSoft)$/]",
      message:
        'Botón hecho a mano: usa Boton (o Chip, Segmentos, BotonIcono) de @/components/ds. Si ninguno sirve, agrega la variante al design system.',
    },
    {
      // Un Pressable con borde de acento es un botón «contorno» hecho a mano.
      selector:
        "JSXOpeningElement[name.name='Pressable'] JSXAttribute[name.name='style'] Property[key.name='borderColor'][value.type='MemberExpression'][value.property.name='accent']",
      message: 'Botón contorno hecho a mano: usa <Boton variante="contorno"> de @/components/ds.',
    },
  ],
};

module.exports = {
  reglas,
  config: {
    files: ['src/**/*.{ts,tsx}'],
    ignores: [DS, 'src/app/diseno.tsx'],
    rules: reglas,
  },
};
