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
  await p.goto(`${BASE}/descubrir`);
  await p.getByText("Cuatro formas de mirar").first().waitFor({ timeout: 60000 });
  await shot(p, `${prefix}-1-descubrir`);
  await ir(p, "Lo que casi nadie nota");
  await p.getByText("Diluvio", { exact: true }).first().waitFor({ timeout: 20000 }).catch(() => {});
  await shot(p, `${prefix}-2-edades`);
  if (prefix === "movil") {
    await p.getByRole("button", { name: /terminan en 5|termina en 5/ }).first().click().catch(() => {});
    await ir(p, "Las 28 edades de Génesis 5 solo terminan en estos cinco números");
    await shot(p, `${prefix}-3-genesis5`);
    await ir(p, "De Génesis a Apocalipsis");
    await shot(p, `${prefix}-4-recorrido`);
  }
  if (prefix !== "escritorio") {
    await p.goto(`${BASE}/genesis/5`);
    await p.getByText("¿Te diste cuenta?").first().waitFor({ timeout: 60000 });
    await ir(p, "¿Te diste cuenta?");
    await shot(p, `${prefix}-5-lector`);
  }
  await p.context().close();
}
await browser.close();
