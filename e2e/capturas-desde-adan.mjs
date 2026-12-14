// Capturas de «Desde Adán» (no es una prueba): node e2e/capturas-desde-adan.mjs <carpeta>
// Con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts) y los datos de pipeline/descubrir.py.
import { chromium, devices } from "@playwright/test";
const BASE = "http://localhost:8081";
const OUT = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
async function page({ desktop = false, theme, reel = false } = {}) {
  const scheme = { colorScheme: theme === "oscuro" ? "dark" : "light", locale: "es-CO" };
  const ctx = await browser.newContext(
    desktop ? { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, ...scheme }
    : { ...devices["Pixel 7"], viewport: { width: 412, height: reel ? 732 : 915 }, deviceScaleFactor: reel ? 2.625 : 1.5, ...scheme },
  );
  await ctx.addInitScript(() => { try { localStorage.setItem("bienvenida-vista", "1"); } catch {} });
  return ctx.newPage();
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (p, name, full = false) => { await wait(1000); await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: full }); };
for (const [prefix, opts] of [["m", {}], ["o", { theme: "oscuro" }], ["d", { desktop: true }]]) {
  const p = await page(opts);
  await p.goto(`${BASE}/desde-adan?p=matusalen`);
  await p.getByText("Vidas que se cruzan, de Adán a José").first().waitFor({ timeout: 60000 });
  await p.getByText("Matusalén conoció a Adán", { exact: false }).first().waitFor({ timeout: 20000 });
  await shot(p, `${prefix}-1-matusalen`);
  await p.getByText("¿TE DISTE CUENTA?").first().scrollIntoViewIfNeeded();
  await shot(p, `${prefix}-2-hallazgos`);
  await p.goto(`${BASE}/desde-adan?p=sem`);
  await p.getByText("Vidas que se cruzan, de Adán a José").first().waitFor({ timeout: 60000 });
  await shot(p, `${prefix}-3-sem`);
  await p.goto(`${BASE}/desde-adan?ver=cadena`);
  await p.getByText("LA CUENTA SIGUE · DE ADÁN A JESÚS").first().waitFor({ timeout: 60000 });
  await shot(p, `${prefix}-5-cadena`);
  await p.getByText("Israel sale de Egipto").first().scrollIntoViewIfNeeded();
  await shot(p, `${prefix}-6-cadena-exodo`);
  await p.getByText("Babilonia destruye Jerusalén").first().scrollIntoViewIfNeeded();
  await p.getByText("reyes de Judá ›", { exact: false }).first().click();
  await shot(p, `${prefix}-7-cadena-reyes`);
  await p.goto(`${BASE}/historia?periodo=exodo`);
  await p.getByText("CONTANDO DESDE ADÁN").first().waitFor({ timeout: 60000 });
  await shot(p, `${prefix}-8-linea-exodo`);
  await p.goto(`${BASE}/historia?libro=gen&cap=5`);
  await p.getByText("Vidas que se cruzan, desde Adán").first().waitFor({ timeout: 60000 });
  await shot(p, `${prefix}-4-linea-tiempo`);
  await p.context().close();
}
// Para reels: 9:16 en alta resolución, sin la barra del navegador
for (const theme of ["claro", "oscuro"]) for (const who of ["matusalen", "noe", "sem", "adan", "enoc"]) {
  const p = await page({ reel: true, theme });
  await p.goto(`${BASE}/desde-adan?p=${who}`);
  await p.getByText("Vidas que se cruzan, de Adán a José").first().waitFor({ timeout: 60000 });
  await shot(p, `reel-${theme}-${who}`);
  // Solo la gráfica: casi 9:16, para fondo de un reel
  await p.setViewportSize({ width: 412, height: 1400 });
  await p.evaluate(() => window.scrollTo(0, 0));
  await wait(600);
  await p.getByText("Vivieron a la vez").first().waitFor();
  await p.locator("text=Año 0").first().evaluate((el) => {
    let c = el; while (c && !(getComputedStyle(c).borderTopLeftRadius === "18px")) c = c.parentElement;
    c?.setAttribute("data-grafica", "1");
  });
  await p.locator("[data-grafica]").screenshot({ path: `${OUT}/grafica-${theme}-${who}.png` });
  await p.context().close();
}
await browser.close();
