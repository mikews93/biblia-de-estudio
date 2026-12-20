// La invitación a un grupo y a la pareja (Mike, 2026-12-20): quien abre el enlace sin cuenta, crea la cuenta y vuelve
// a la invitación aunque se pierda el historial (Google en la misma pestaña recarga la página), y queda unido solo.
// Y la vista previa de WhatsApp de esos enlaces.

import type { APIRequestContext, Page } from '@playwright/test';

import { type Cuenta, conSesion, correoUnico, cuentaNueva, expect, test } from './support/fixtures';

const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function api(request: APIRequestContext, cuenta: Cuenta, accion: string, body: Record<string, unknown> = {}) {
  const res = await request.post('/api/comunidades', { headers: { Authorization: `Bearer ${cuenta.llave}` }, data: { accion, hoy: hoy(), ...body } });
  expect(res.ok(), await res.text()).toBeTruthy();
  return res.json();
}

/** Crea la cuenta en /registro y, como hace Google en la misma pestaña, recarga antes de terminar: se pierde el historial. */
async function registrarseRecargando(page: Page, nombre: string) {
  await page.getByRole('button', { name: 'Crear cuenta gratis' }).click();
  await expect(page).toHaveURL(/\/registro$/);
  await page.reload();
  await page.getByPlaceholder('Así te verán tus grupos y amigos').fill(nombre);
  await page.getByPlaceholder('tu@correo.com').fill(correoUnico(nombre));
  await page.getByPlaceholder('Elige una contraseña').fill('clave-segura-1');
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();
}

test('quien abre la invitación a un grupo sin cuenta, la crea y queda unido sin otro toque', async ({ page, request }) => {
  const ana = await cuentaNueva(request, 'Ana Invita');
  const nombre = `Célula Norte ${Math.random().toString(36).slice(2, 6)}`;
  const { id } = await api(request, ana, 'crearGrupo', { nombre, tipo: 'celula', plan: { libro: 'jhn', inicio: hoy(), porDia: 1 } });
  const { grupo } = await api(request, ana, 'grupo', { grupo: id });

  await page.goto(`/unirse/${grupo.codigo}`);
  await expect(page.getByText(nombre, { exact: true })).toBeVisible();
  await registrarseRecargando(page, 'Beto Invitado');

  await expect(page).toHaveURL(new RegExp(`/grupos/${id}$`));
  await expect(page.getByText('Beto Invitado (tú)')).toBeVisible();
  await expect(page.getByText('Ana Invita · administra')).toBeVisible();
});

test('la invitación de pareja también se acepta sola después de crear la cuenta', async ({ page, request }) => {
  const ana = await cuentaNueva(request, 'Ana Esposa');
  const { pareja } = await api(request, ana, 'parejaInvitar', { etapa: 'casados' });
  const codigo = pareja.codigo as string;

  await page.goto(`/pareja/unirse/${codigo}`);
  await registrarseRecargando(page, 'Beto Esposo');

  await expect(page).toHaveURL(/\/pareja$/);
  await expect(page.getByText('Tú y Ana')).toBeVisible();
});

test('quien ya tiene cuenta ve la invitación y se une con un toque, sin unirse solo', async ({ browser, request }) => {
  const ana = await cuentaNueva(request, 'Ana Guía');
  const carlos = await cuentaNueva(request, 'Carlos Cuenta');
  const { id } = await api(request, ana, 'crearGrupo', { nombre: 'Grupo de un toque', tipo: 'amigos' });
  const { grupo } = await api(request, ana, 'grupo', { grupo: id });
  const page = await (await browser.newContext()).newPage();
  await conSesion(page, carlos);
  await page.goto(`/unirse/${grupo.codigo}`);
  await expect(page.getByRole('button', { name: 'Unirme como Carlos Cuenta' })).toBeVisible();
  await page.waitForTimeout(800);
  await expect(page).toHaveURL(new RegExp(`/unirse/${grupo.codigo}$`));
  await page.getByRole('button', { name: 'Unirme como Carlos Cuenta' }).click();
  await expect(page).toHaveURL(new RegExp(`/grupos/${id}$`));
  await page.context().close();
});

test('los enlaces de grupo y de pareja traen su vista previa para WhatsApp', async ({ request }) => {
  const ana = await cuentaNueva(request, 'Ana María Previa');
  const { id } = await api(request, ana, 'crearGrupo', { nombre: 'Familia <Pérez>', tipo: 'familia' });
  const { grupo } = await api(request, ana, 'grupo', { grupo: id });
  const g = await (await request.get(`/api/pagina?t=grupo&id=${grupo.codigo}`)).text();
  expect(g).toContain('<meta property="og:title" content="Te invitan a leer la Biblia en «Familia &lt;Pérez&gt;»" />');
  expect(g).toContain('<meta name="robots" content="noindex" />');
  expect(g).toContain('<div id="root"></div>');

  const otra = await cuentaNueva(request, 'Ana María Previa');
  const { pareja } = await api(request, otra, 'parejaInvitar', { etapa: 'novios' });
  const p = await (await request.get(`/api/pagina?t=pareja&id=${pareja.codigo}`)).text();
  expect(p).toContain('content="Ana te invita a hacer devocionales en pareja"');

  const nada = await request.get('/api/pagina?t=grupo&id=NOEXISTE');
  expect(nada.status()).toBe(404);
});
