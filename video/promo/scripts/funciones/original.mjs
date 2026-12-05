// Pantallas de la serie de redes «En el original»: la palabra en el interlineal y su panel.
import { abrir } from './comun.mjs';

const casos = [
  { id: 'unigenito', ruta: '/juan/3', palabra: 'unigénito' },
  { id: 'jesed', ruta: '/lamentaciones/3', palabra: /^חַסְדֵי/u },
  { id: 'abba', ruta: '/marcos/14', palabra: /^ἀββά|^Ἀββά|^αββα/iu },
];
const solo = process.argv[2];
for (const c of casos) {
  if (solo && solo !== c.id) continue;
  const { p, shot, sinAviso, wait, cerrar } = await abrir(`original-${c.id}`);
  await p.goto(c.ruta);
  await wait(3500);
  await sinAviso();
  const boton = p.getByText('Interlineal', { exact: true }).filter({ visible: true }).first();
  await boton.click();
  await wait(1500);
  await sinAviso();
  const palabra = p.getByText(c.palabra, typeof c.palabra === 'string' ? { exact: true } : {}).filter({ visible: true }).first();
  await palabra.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await wait(1200);
  await shot('1-versiculo');
  await palabra.click();
  await wait(1800);
  await shot('2-palabra');
  const todas = p.getByText('Todas las veces en la Biblia').filter({ visible: true }).first();
  await todas.click();
  await wait(3000);
  await shot('3-concordancia');
  await cerrar();
}
