// Siembra datos para medir Deslizar con carruseles: node sembrar-carrusel.mjs [BASE] > cuenta.json
// Requiere el servidor de pruebas y los medios en dist/fotos-prueba/zarza/demo/{car0..3/1..10.png,vid0..9.webm}.
import { execSync } from 'node:child_process';
const BASE = process.argv[2] ?? 'http://localhost:8081';
const DB = process.env.DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5432/biblia_e2e';
async function api(accion, body = {}, llave) {
  const res = await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(llave ? { Authorization: `Bearer ${llave}` } : {}) },
    body: JSON.stringify({ accion, ...body }),
  });
  if (!res.ok) throw new Error(`${accion}: ${await res.text()}`);
  return res.json();
}
const psql = (q) => execSync(`psql "${DB}" -qAt`, { input: q }).toString().trim();
const r = Math.random().toString(36).slice(2, 8);
const yo = await api('registrarse', { nombre: 'Medidor Carrusel', correo: `medir-${r}@prueba.test`, clave: 'clave-segura-1' });
const amigo = await api('registrarse', { nombre: 'Amigo Medidor', correo: `amigo-${r}@prueba.test`, clave: 'clave-segura-1' });
await api('pedirAmistad', { usuario: amigo.usuario.id }, yo.llave);
await api('responderAmistad', { usuario: yo.usuario.id, aceptar: true }, amigo.llave);
await api('publicar', { tipo: 'resaltado', libro: 'jhn', capitulo: 3, versiculo: 16, datos: { color: 'azul' } }, amigo.llave);
await api('publicar', { tipo: 'pregunta', texto: '¿Qué salmo te acompaña esta semana?' }, amigo.llave);
// Medios de Zarza: 4 carruseles de 10 PNG 1080×1350 (~2,8 MB c/u) y 10 videos webm.
const existentes = Number(psql(`select count(*) from zarza_medios where urls::text like '%/zarza/demo/%';`) || 0);
if (!existentes) {
  let sql = "delete from publicaciones where clave like 'medio:%'; delete from zarza_medios;\n";
  for (let c = 0; c < 4; c++) {
    const urls = JSON.stringify(Array.from({ length: 10 }, (_, i) => `/fotos-prueba/zarza/demo/car${c}/${i + 1}.png`));
    sql += `insert into zarza_medios (tipo, urls, texto, formato) values ('carrusel', '${urls}', 'Carrusel de prueba ${c + 1}: diez imágenes grandes como las de las redes.', 'vertical');\n`;
  }
  for (let v = 0; v < 10; v++)
    sql += `insert into zarza_medios (tipo, urls, texto, formato) values ('video', '["/fotos-prueba/zarza/demo/vid${v}.webm"]', 'Video de prueba ${v + 1}. Una frase corta.', 'historia');\n`;
  psql(sql);
}
console.log(JSON.stringify(yo));
