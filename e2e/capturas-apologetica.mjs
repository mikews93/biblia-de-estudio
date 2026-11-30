// Capturas de «Defender la fe» (no es una prueba): node e2e/capturas-apologetica.mjs <carpeta>
// Con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts). Para el lector, las dos partes del capítulo 1
// de Morison tienen que estar traducidas en fichas_es («apo:morison:0» y «apo:morison:1»).
import { chromium, devices } from "@playwright/test";

const BASE = "http://localhost:8081";
const OUT = process.argv[2];

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
async function page({ desktop = false, theme } = {}) {
  const scheme = { colorScheme: theme === "oscuro" ? "dark" : "light", locale: "es-CO" };
  const ctx = await browser.newContext(
    desktop
      ? { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2, ...scheme }
      : { ...devices["Pixel 7"], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  return p;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (p, name) => {
  await wait(900);
  await p.screenshot({ path: `${OUT}/${name}.png` });
};
// Lleva un título arriba de la pantalla, con un poco de aire.
const ir = async (p, texto) => {
  await p.getByText(texto, { exact: true }).first().evaluate((el) => {
    el.scrollIntoView({ block: "start" });
    let s = el.parentElement;
    while (s && !(s.scrollHeight > s.clientHeight && getComputedStyle(s).overflowY !== "visible")) s = s.parentElement;
    s?.scrollBy(0, -60);
  });
};

async function recorrido(prefix, opts) {
  const p = await page(opts);
  await p.goto(`${BASE}/apologetica`);
  await p.getByText("1 Pedro 3:15").first().waitFor({ timeout: 60000 });
  await p.getByText("estad siempre", { exact: false }).first().waitFor({ timeout: 30000 }).catch(() => {});
  await shot(p, `${prefix}-1-inicio`);
  await ir(p, "¿Quién es Jesús?");
  await shot(p, `${prefix}-2-jesus`);
  await ir(p, "Los clásicos");
  await shot(p, `${prefix}-3-clasicos`);
  await ir(p, "Libros recomendados");
  await shot(p, `${prefix}-4-libros`);
  await p.goto(`${BASE}/apologetica/morison`);
  await p.getByText("El libro que se negó a ser escrito").waitFor({ timeout: 60000 });
  await shot(p, `${prefix}-5-obra`);
  await p.goto(`${BASE}/apologetica/morison/1`);
  await p.getByText("Supongo que la mayoría", { exact: false }).waitFor({ timeout: 60000 });
  await shot(p, `${prefix}-6-capitulo`);
  await p.goto(`${BASE}/preguntar`);
  await p.getByText("Defender la fe", { exact: true }).first().click({ timeout: 60000 });
  await shot(p, `${prefix}-7-preguntas`);
  await p.context().close();
}

await recorrido("m", {});
await recorrido("o", { theme: "oscuro" });
await recorrido("d", { desktop: true });
await browser.close();
