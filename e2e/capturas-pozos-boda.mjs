// Capturas de los hallazgos de los pozos y la hora sexta (no es una prueba): node e2e/capturas-pozos-boda.mjs <carpeta>
// Con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts).
import { chromium, devices } from "@playwright/test";
const BASE = "http://localhost:8081";
const OUT = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (const [prefix, opts] of [["m", {}], ["o", { theme: "oscuro" }], ["d", { desktop: true }]]) {
  const scheme = { colorScheme: opts.theme ? "dark" : "light", locale: "es-CO" };
  const ctx = await browser.newContext(opts.desktop ? { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1, ...scheme }
    : { ...devices["Pixel 7"], viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, ...scheme });
  await ctx.addInitScript(() => { try { localStorage.setItem("bienvenida-vista", "1"); localStorage.setItem("final-cerradas", JSON.stringify(["app","avisos","pregunta"].flatMap((x) => [x + ":jhn.4", x + ":jhn.19"]))); } catch {} });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date("2026-12-22T15:00:00"));
  for (const [ruta, titulo, n] of [["/juan/4", "Rebeca, Raquel y Séfora… y Jesús junto al pozo de Jacob", 1], ["/juan/19", "«Como la hora de sexta»: junto al pozo y ante Pilato", 2]]) {
    await p.goto(`${BASE}${ruta}`);
    await p.getByText("Ahora no", { exact: true }).filter({ visible: true }).first().click({ timeout: 12000 }).catch(() => {});
    let t = p.getByText(titulo).filter({ visible: true }).first();
    try { await t.waitFor({ timeout: 30000 }); } catch {
      await p.clock.setFixedTime(new Date("2026-12-23T15:00:00")); await p.goto(`${BASE}${ruta}`);
      await p.getByText("Ahora no", { exact: true }).filter({ visible: true }).first().click({ timeout: 12000 }).catch(() => {});
      t = p.getByText(titulo).filter({ visible: true }).first(); await t.waitFor({ timeout: 30000 });
    }
    await t.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await wait(900);
    await p.screenshot({ path: `${OUT}/${prefix}-${n}a-lector.png` });
    await t.click();
    await p.getByText("Preguntar a fondo", { exact: true }).first().waitFor({ timeout: 10000 }).catch(() => {});
    await wait(1200);
    await p.screenshot({ path: `${OUT}/${prefix}-${n}b-abierto.png` });
    const pf = p.getByText("Preguntar a fondo", { exact: true }).first();
    if (await pf.count()) { await pf.evaluate((el) => el.scrollIntoView({ block: "end" })); await wait(700); await p.screenshot({ path: `${OUT}/${prefix}-${n}c-abierto-abajo.png` }); }
  }
  await ctx.close();
}
await browser.close();
