@AGENTS.md

## Design system de Zarza (obligatorio en toda UI)

La fuente de verdad del diseño es el design system: componentes en `src/components/ds`, tokens en
`src/lib/diseno.ts`, colores en `src/lib/theme.ts` y la guía viva en la pantalla `/diseno`
(`src/app/diseno.tsx`).

Antes de escribir cualquier UI:

1. **Busca primero un componente que sirva** en `src/components/ds` y en `/diseno`:
   `Boton` (variantes primario, fuego, secundario, contorno, quieto, peligro; tamaños; tono cálido;
   icono; ocupado/hecho; `rol="link"` si lleva a otra pantalla), `BotonIcono`, `FilaBotones`, `Chip`,
   `Chips`, `Segmentos`, `Interruptor`, `FilaInterruptor`, `Campo`, `Tarjeta`, `TituloSeccion`,
   `Separador`, `Etiqueta`, `Aviso`, `Vacio`, `TextoError`, `Aparecer`, `Esqueleto` y las ceremonias
   (`Amen`, `Logro`, `Semilla`, `Llama`, `Llamita`).
2. **No hagas botones, interruptores ni campos a mano** con `Pressable` + estilos propios, ni uses
   `Switch` o `Button` de react-native. Si ajustas tamaño o posición, pasa `style` (alignSelf, margin,
   flex) o `ancho` al componente del sistema.
3. **Si de verdad no hay uno**, no lo inventes en la pantalla: agrégalo (o agrega la variante) en
   `src/components/ds`, con los tokens de `src/lib/diseno.ts`, y muéstralo en la guía `/diseno`.
   Dilo en el PR.
4. **Filosofía**: sobrio y cálido, «con personalidad, sin perder la seriedad». Paleta grafito; el
   ámbar (`colors.warm`) solo en acentos activos. El botón fuego es una brasa (rojo hondo a casi café),
   nunca amarillo. Las animaciones son cortas, con propósito (hundirse al tocar, brasas del Amén,
   chulo que se dibuja) y respetan «reducir movimiento». Todo se ve bien en claro, oscuro y escritorio.

El freno automático es `npm run diseno` (lo corre CI): falla si aparece un botón hecho a mano o un
`Switch` nativo nuevo. Lo que existía antes está en `scripts/diseno-pendientes.json` y solo puede bajar;
cuando migres pantallas, corre `npm run diseno -- --anotar` para fijar la cifra nueva. Nunca subas
esa lista para que pase CI: migra al componente del sistema.
