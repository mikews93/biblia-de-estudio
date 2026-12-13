// Capturas de «Fuentes y créditos» en Todo en Zarza (no es una prueba): node e2e/capturas-todo-fuentes.mjs <carpeta>, con npx tsx e2e/support/server.ts corriendo.
import { chromium, devices } from '@playwright/test';
const BASE='http://localhost:8081', OUT=process.argv[2];
const b = await chromium.launch({executablePath:'/opt/pw-browsers/chromium'});
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
for (const [pre, desktop, theme] of [['m',false,'claro'],['o',false,'oscuro'],['d',true,'claro']]) {
  const scheme={colorScheme: theme==='oscuro'?'dark':'light', locale:'es-CO'};
  const ctx=await b.newContext(desktop?{viewport:{width:1280,height:900},deviceScaleFactor:2,...scheme}:{...devices['Pixel 7'],viewport:{width:412,height:915},...scheme});
  const p=await ctx.newPage();
  await p.addInitScript(()=>localStorage.setItem('bienvenida-vista','1'));
  await p.goto(`${BASE}/todo`); await wait(2500);
  await p.getByLabel('Buscar una función').fill('fuentes'); await wait(1500);
  await p.screenshot({path:`${OUT}/${pre}-1-buscar-fuentes.png`});
  await p.getByLabel('Buscar una función').fill('libros comentarios'); await wait(1500);
  await p.screenshot({path:`${OUT}/${pre}-2-buscar-comentarios.png`});
  await p.getByLabel('Buscar una función').fill(''); await wait(800);
  await p.getByRole('link',{name:/Fuentes y créditos/}).scrollIntoViewIfNeeded(); await wait(1200);
  await p.screenshot({path:`${OUT}/${pre}-3-en-estudiar.png`});
  await p.getByRole('link',{name:/Fuentes y créditos/}).click(); await wait(2500);
  await p.screenshot({path:`${OUT}/${pre}-4-pagina.png`});
  await ctx.close();
}
await b.close();
