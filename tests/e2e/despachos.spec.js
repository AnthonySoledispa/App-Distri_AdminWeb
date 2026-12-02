import { test, expect } from '@playwright/test';
import { API, conAuth, entrarComoAdmin, hayCredenciales, hayRepartidor, iniciarSesionUI, loginApi, repartidor } from './credenciales.js';
import { DIAS_SEMANA, diaSemana, hoyLocal } from '../../src/utils/despachos.js';
import { json } from './datosClientes.js';
import {
  crearAsignacionApi,
  crearRutaApi,
  pedidoDespachadoApi,
  repartidorPrueba,
  segundoRepartidor,
  tokenAdmin,
} from './datosDespachos.js';

test.describe.configure({ mode: 'serial' });

const fila = (page, texto) => page.getByRole('row').filter({ hasText: texto });

async function irARutasDelDia(page, request) {
  await entrarComoAdmin(page, request, '/rutas');
  await expect(page.getByRole('button', { name: 'Asignar repartidor' })).toBeVisible();
  await expect(
    page.getByRole('table', { name: 'Repartidores asignados a las rutas del día' }).or(page.getByText(/No hay repartidores asignados/)),
  ).toBeVisible();
}

test.describe('Rutas del día (RF-34)', () => {
  test.skip(!hayCredenciales || !hayRepartidor, 'Faltan credenciales de prueba (E2E_* o .env del backend).');

  test('W97: /rutas sin sesión lleva al login y, tras entrar, vuelve a /rutas', async ({ page }) => {
    await page.goto('/rutas');
    await expect(page).toHaveURL(/\/login$/);
    await iniciarSesionUI(page);
    await expect(page).toHaveURL(/\/rutas$/);
    await expect(page.getByRole('button', { name: 'Asignar repartidor' })).toBeVisible();
    await expect(page).toHaveTitle('Rutas del día | DistriGO');
  });

  test('W99: asignar un repartidor a una ruta para hoy y repetirla muestra la duplicada', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const ruta = await crearRutaApi(request, token);
    const rep = await repartidorPrueba(request, token);
    await irARutasDelDia(page, request);

    await page.getByRole('button', { name: 'Asignar repartidor' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Asignar repartidor' });
    await expect(dialogo.getByLabel('Fecha')).toHaveValue(hoyLocal());
    await dialogo.getByRole('button', { name: 'Asignar repartidor' }).click();
    await expect(dialogo.getByText('Elija una ruta.')).toBeVisible();
    await dialogo.getByLabel('Ruta').selectOption({ label: ruta.nombre });
    await dialogo.getByLabel('Repartidor').selectOption({ value: String(rep.id) });
    await dialogo.getByRole('button', { name: 'Asignar repartidor' }).click();
    await expect(dialogo).toBeHidden();
    await expect(page.getByText('Repartidor asignado.')).toBeVisible();
    const f = fila(page, ruta.nombre);
    await expect(f).toContainText(rep.nombre);
    await expect(f).toContainText('0 despachados / 0 entregados de 0');
    await expect(f).toContainText('Sin día');

    // La misma ruta y fecha: el mensaje queda junto al campo Ruta.
    await page.getByRole('button', { name: 'Asignar repartidor' }).click();
    const dos = page.getByRole('dialog', { name: 'Asignar repartidor' });
    await dos.getByLabel('Ruta').selectOption({ label: ruta.nombre });
    await dos.getByLabel('Repartidor').selectOption({ value: String(rep.id) });
    await dos.getByRole('button', { name: 'Asignar repartidor' }).click();
    await expect(dos.getByText('Esa ruta ya tiene un repartidor asignado en esa fecha.')).toBeVisible();
    await expect(dos.getByLabel('Ruta')).toHaveAttribute('aria-invalid', 'true');
  });

  test('W100: ruta con días que no incluyen la fecha muestra el aviso naranja y aun así se asigna', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const hoy = hoyLocal();
    const otroDia = DIAS_SEMANA.find((d) => d.valor !== diaSemana(hoy)).valor;
    const ruta = await crearRutaApi(request, token, { dias_visita: [otroDia] });
    const rep = await repartidorPrueba(request, token);
    await irARutasDelDia(page, request);

    await page.getByRole('button', { name: 'Asignar repartidor' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Asignar repartidor' });
    await expect(dialogo.getByText(/esta ruta visita/)).toHaveCount(0);
    await dialogo.getByLabel('Ruta').selectOption({ label: ruta.nombre });
    await expect(dialogo.getByText(/esta ruta visita/)).toBeVisible();
    await dialogo.getByLabel('Repartidor').selectOption({ value: String(rep.id) });
    await dialogo.getByRole('button', { name: 'Asignar repartidor' }).click();
    await expect(dialogo).toBeHidden();
    await expect(page.getByText('Repartidor asignado.')).toBeVisible();
    await expect(fila(page, ruta.nombre)).toContainText(DIAS_SEMANA.find((d) => d.valor === otroDia).etiqueta);
  });

  test('W105: cambiar el repartidor, quitar una asignación con pedidos (409) y quitar una sin pedidos', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const rep = await repartidorPrueba(request, token);
    const otro = await segundoRepartidor(request, token);
    const hoy = hoyLocal();
    const rutaCambio = await crearRutaApi(request, token);
    const rutaEnUso = await crearRutaApi(request, token);
    const rutaLibre = await crearRutaApi(request, token);
    await crearAsignacionApi(request, token, { ruta_id: rutaCambio.id, repartidor_id: rep.id, fecha: hoy });
    await crearAsignacionApi(request, token, { ruta_id: rutaEnUso.id, repartidor_id: rep.id, fecha: hoy });
    await crearAsignacionApi(request, token, { ruta_id: rutaLibre.id, repartidor_id: rep.id, fecha: hoy });
    await pedidoDespachadoApi(request, token, { ruta: rutaEnUso, fecha: hoy });
    await irARutasDelDia(page, request);

    // Cambiar repartidor: el actual no aparece como opción.
    await expect(fila(page, rutaEnUso.nombre)).toContainText('1 despachados / 0 entregados de 1');
    await fila(page, rutaCambio.nombre).getByRole('button', { name: `Cambiar el repartidor de la ruta ${rutaCambio.nombre}` }).click();
    const cambio = page.getByRole('dialog', { name: 'Cambiar repartidor' });
    await expect(cambio.getByRole('option', { name: rep.nombre })).toHaveCount(0);
    await cambio.getByRole('button', { name: 'Cambiar repartidor' }).click();
    await expect(cambio.getByText('Elija un repartidor.')).toBeVisible();
    await cambio.getByLabel('Nuevo repartidor').selectOption({ value: String(otro.id) });
    await cambio.getByRole('button', { name: 'Cambiar repartidor' }).click();
    await expect(cambio).toBeHidden();
    await expect(page.getByText('Repartidor cambiado.')).toBeVisible();
    await expect(fila(page, rutaCambio.nombre)).toContainText(otro.nombre);

    // Quitar con un pedido despachado: 409 dentro del diálogo y la fila sigue.
    await fila(page, rutaEnUso.nombre).getByRole('button', { name: `Quitar la asignación de la ruta ${rutaEnUso.nombre}` }).click();
    const quitar = page.getByRole('dialog', { name: 'Quitar asignación' });
    await quitar.getByRole('button', { name: 'Quitar' }).click();
    await expect(quitar.getByRole('alert')).toContainText('No se puede eliminar: la asignación tiene pedidos despachados.');
    await quitar.getByRole('button', { name: 'Volver' }).click();
    await expect(fila(page, rutaEnUso.nombre)).toBeVisible();

    // Quitar sin pedidos: desaparece.
    await fila(page, rutaLibre.nombre).getByRole('button', { name: `Quitar la asignación de la ruta ${rutaLibre.nombre}` }).click();
    await page.getByRole('dialog', { name: 'Quitar asignación' }).getByRole('button', { name: 'Quitar' }).click();
    await expect(page.getByText('Asignación quitada.')).toBeVisible();
    await expect(fila(page, rutaLibre.nombre)).toHaveCount(0);
  });

  test('W106: la ficha de la asignación muestra sus pedidos con enlace al pedido', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const rep = await repartidorPrueba(request, token);
    const hoy = hoyLocal();
    const ruta = await crearRutaApi(request, token);
    const vacia = await crearRutaApi(request, token);
    await crearAsignacionApi(request, token, { ruta_id: ruta.id, repartidor_id: rep.id, fecha: hoy });
    const sinPedidos = await crearAsignacionApi(request, token, { ruta_id: vacia.id, repartidor_id: rep.id, fecha: hoy });
    const { pedido, tienda } = await pedidoDespachadoApi(request, token, { ruta, fecha: hoy });
    await irARutasDelDia(page, request);

    await fila(page, ruta.nombre).getByRole('link', { name: `Ver la ruta ${ruta.nombre}` }).click();
    await expect(page).toHaveURL(/\/rutas\/asignaciones\/\d+$/);
    await expect(page.getByRole('heading', { level: 2, name: ruta.nombre })).toBeVisible();
    await expect(page.getByText('1 despachados / 0 entregados de 1')).toBeVisible();
    const f = fila(page, pedido.numero);
    await expect(f).toContainText(tienda.nombre);
    await expect(f).toContainText('Calle Falsa 123');
    await expect(f).toContainText('Despachado');
    await expect(f).toContainText('Contado');
    await f.getByRole('link', { name: pedido.numero }).click();
    await expect(page).toHaveURL(new RegExp(`/pedidos/${pedido.id}$`));

    // Sin pedidos y con id inexistente.
    await page.goto(`/rutas/asignaciones/${sinPedidos.id}`);
    await expect(page.getByText('Esta asignación aún no tiene pedidos despachados.')).toBeVisible();
    await page.goto('/rutas/asignaciones/999999999');
    await expect(page.getByText('La asignación no existe.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Volver a Rutas del día' })).toBeVisible();
  });
});

test.describe('Rutas del día: permisos y errores', () => {
  test.skip(!hayCredenciales, 'Faltan credenciales de prueba (E2E_* o .env del backend).');

  test('W108: el token de un repartidor no puede listar asignaciones (403)', async ({ request }) => {
    test.skip(!hayRepartidor, 'Falta el repartidor de prueba.');
    await repartidorPrueba(request, await tokenAdmin(request));
    const { token } = await loginApi(request, repartidor, 'movil');
    const r = await request.get(`${API}/asignaciones`, conAuth(token));
    expect(r.status()).toBe(403);
    expect((await r.json()).codigo).toBe('ACCESO_DENEGADO');
  });

  test('W109: un 503 en /api/asignaciones muestra el error y Reintentar recupera', async ({ page, request }) => {
    const RUTA = /\/api\/asignaciones(\?.*)?$/;
    await page.route(RUTA, (r) => r.fulfill(json({ ok: false, codigo: 'BD_NO_DISPONIBLE', mensaje: 'x' }, 503)));
    await entrarComoAdmin(page, request, '/rutas');
    await expect(page.getByText('El servicio no está disponible en este momento. Intente más tarde.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();

    await page.unroute(RUTA);
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('button', { name: 'Reintentar' })).toHaveCount(0);
    await expect(
      page.getByRole('table', { name: 'Repartidores asignados a las rutas del día' }).or(page.getByText(/No hay repartidores asignados/)),
    ).toBeVisible();
  });
});
