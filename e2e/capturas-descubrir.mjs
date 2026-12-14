// Capturas de «Descubrir» (no es una prueba): node e2e/capturas-descubrir.mjs <carpeta>
// Con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts) y los datos de pipeline/descubrir.py.
import { chromium, devices } from "@playwright/test";

const BASE = "http://localhost:8081";
const OUT = process.argv[2];

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
async function page({ desktop = false, theme } = {}) {
  const scheme = { colorScheme: theme === "oscuro" ? "dark" : "light", locale: "es-CO" };
  const ctx = await browser.newContext(
    desktop
      ? { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1, ...scheme }
      : { ...devices["Pixel 7"], viewport: { width: 412, height: 915 }, deviceScaleFactor: 1.5, ...scheme },
  );
  // Sin bienvenida ni avisos de primera vez.
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("bienvenida-vista", "1");
    } catch {}
  });
  return ctx.newPage();
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (p, name) => {
  await wait(900);
  await p.screenshot({ path: `${OUT}/${name}.jpg`, type: "jpeg", quality: 80 });
};
const ir = async (p, texto) => {
  await p.getByText(texto, { exact: true }).first().evaluate((el) => {
    el.scrollIntoView({ block: "start" });
    let s = el.parentElement;
    while (s && !(s.scrollHeight > s.clientHeight && getComputedStyle(s).overflowY !== "visible")) s = s.parentElement;
    s?.scrollBy(0, -70);
  });
};

for (const [prefix, opts] of [["movil", {}], ["oscuro", { theme: "oscuro" }], ["escritorio", { desktop: true }]]) {
  const p = await page(opts);
  // Genealogías: lo que muestran las edades.
  await p.goto(`${BASE}/genealogia`);
  await p.getByText("LO QUE MUESTRAN LAS GENEALOGÍAS").first().waitFor({ timeout: 60000 });
  await ir(p, "LO QUE MUESTRAN LAS GENEALOGÍAS");
  await p.getByText("Diluvio", { exact: true }).first().waitFor({ timeout: 20000 }).catch(() => {});
  await shot(p, `${prefix}-1-genealogias`);
  if (prefix === "movil") {
    await ir(p, "Las 28 edades de Génesis 5 solo terminan en estos cinco números");
    await shot(p, `${prefix}-2-genesis5`);
  }
  // Pregúntale a la Biblia: la categoría «Toda la Biblia».
  await p.goto(`${BASE}/preguntar`);
  await p.getByText("Toda la Biblia", { exact: true }).first().click({ timeout: 60000 });
  await shot(p, `${prefix}-3-preguntar`);
  // Línea de tiempo: la etapa de los orígenes.
  await p.goto(`${BASE}/historia?libro=gen&cap=5`);
  await p.getByText("Mirando toda esta etapa", { exact: false }).first().waitFor({ timeout: 20000 }).catch(async () => {
    await p.getByText("Los orígenes").first().click({ timeout: 30000 }).catch(() => {});
  });
  await shot(p, `${prefix}-4-historia`);
  // Lo que vieron los Padres al final de Génesis 22, y los versículos del debate en Herejías y concilios.
  if (prefix !== "escritorio") {
    await p.goto(`${BASE}/genesis/22`);
    await p.getByText("Lo que vieron los Padres").first().waitFor({ timeout: 60000 });
    await p.getByText("Lo que vieron los Padres").first().evaluate((el) => el.scrollIntoView({ block: "center" }));
    await shot(p, `${prefix}-6-padres`);
  }
  await p.goto(`${BASE}/herejias`);
  await p.getByText("Un versículo del debate").first().waitFor({ timeout: 60000 });
  await p.getByText("Arrianismo", { exact: true }).first().evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot(p, `${prefix}-7-concilios`);
  await p.getByText("Macedonianismo", { exact: true }).first().evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot(p, `${prefix}-9-espiritu`);
  if (prefix !== "escritorio") {
    await p.goto(`${BASE}/numeros/21`);
    await p.getByText("Lo que vieron los Padres").first().waitFor({ timeout: 60000 });
    await p.getByText("Lo que vieron los Padres").first().evaluate((el) => el.scrollIntoView({ block: "center" }));
    await shot(p, `${prefix}-8-serpiente`);
    await p.getByText("La serpiente levantada y el Hijo levantado").first().click();
    await p.getByText("Preguntar a fondo", { exact: true }).first().waitFor({ timeout: 10000 });
    await p.getByText("Preguntar a fondo", { exact: true }).first().evaluate((el) => el.scrollIntoView({ block: "center" }));
    await shot(p, `${prefix}-10-cita`);
  }
  if (prefix !== "escritorio") {
    await p.goto(`${BASE}/genesis/5`);
    await p.getByText("¿Te diste cuenta?").first().waitFor({ timeout: 60000 });
    await p.getByText("¿Te diste cuenta?").first().evaluate((el) => el.scrollIntoView({ block: "center" }));
    await shot(p, `${prefix}-5-lector`);
  }
  await p.context().close();
}
await browser.close();
