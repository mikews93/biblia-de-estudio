// Pasa los .svg de esta carpeta a .png (los que recibe el modelo como imagen de partida).
import { chromium } from 'playwright';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const p = await b.newPage({ viewport: { width: 800, height: 600 } });
for (const f of readdirSync(aqui).filter((f) => f.endsWith('.svg'))) {
  await p.setContent(`<body style="margin:0">${readFileSync(join(aqui, f), 'utf8')}</body>`);
  await p.screenshot({ path: join(aqui, f.replace('.svg', '.png')) });
  console.log('✓', f.replace('.svg', '.png'));
}
await b.close();
