import { test, expect } from '@playwright/test';
import { API, conAuth, entrarComoAdmin, hayCredenciales, hayRepartidor, iniciarSesionUI, loginApi, repartidor } from './credenciales.js';
import { DIAS_SEMANA, diaSemana, hoyLocal } from '../../src/utils/despachos.js';
import { readFileSync } from 'node:fs';
import { crearClienteApi, json } from './datosClientes.js';
import { crearPedidoApi } from './datosPedidos.js';
import { crearProductoApi, datosBase, enPantalla, obtenerProductoApi } from './datosInventario.js';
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

// ---------------------------------------------------------------------------------------------------------------
// Despacho desde la ficha del pedido (RF-35, RF-38, CA-05)
// ---------------------------------------------------------------------------------------------------------------
async function pedidoPendienteApi(request, token, { ruta, cantidad = 3, stock = 20 }) {
  const tienda = await crearClienteApi(request, token, { ruta_id: ruta.id });
  const base = await datosBase(request, token);
  const producto = await crearProductoApi(request, token, { ...base, precio_venta: 10, stock_inicial: stock });
  const pedido = await crearPedidoApi(request, token, {
    cliente_id: tienda.id,
    tipo_pago: 'contado',
    lineas: [{ producto_id: producto.id, cantidad }],
  });
  return { tienda, producto, pedido, unidad: base.unidad };
}

const botonDespacharDialogo = (dialogo) => dialogo.getByRole('button', { name: 'Despachar', exact: true });

test.describe('Despacho desde la ficha del pedido', () => {
  test.skip(!hayCredenciales || !hayRepartidor, 'Faltan credenciales de prueba (E2E_* o .env del backend).');

  test('W101 (CA-05, TP-05): despachar baja el stock exactamente, queda Despachado y el historial lo registra', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const hoy = hoyLocal();
    const ruta = await crearRutaApi(request, token);
    const rep = await repartidorPrueba(request, token);
    await crearAsignacionApi(request, token, { ruta_id: ruta.id, repartidor_id: rep.id, fecha: hoy });
    const { producto, pedido } = await pedidoPendienteApi(request, token, { ruta, cantidad: 3, stock: 20 });

    await entrarComoAdmin(page, request, `/pedidos/${pedido.id}`);
    await expect(page.getByRole('heading', { name: pedido.numero })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nota de entrega (PDF)' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Despachar', exact: true }).click();

    const dialogo = page.getByRole('dialog', { name: `Despachar pedido ${pedido.numero}` });
    await expect(dialogo.getByLabel('Ruta')).toHaveValue(String(ruta.id));
    await expect(dialogo.getByLabel('Fecha de entrega')).toHaveValue(hoy);
    await expect(dialogo.getByText(`Repartidor: ${rep.nombre}`)).toBeVisible();
    await expect(dialogo.getByText('Al despachar se descuenta este stock del inventario.')).toBeVisible();
    await expect(dialogo.getByRole('list', { name: 'Productos del pedido' })).toContainText(producto.nombre);

    // Sin ruta_id en el cuerpo: se despacha por la ruta de la tienda.
    const envios = [];
    page.on('request', (q) => {
      if (q.method() === 'POST' && /\/despachar$/.test(q.url())) envios.push(q.postDataJSON());
    });
    await botonDespacharDialogo(dialogo).click();
    await expect(dialogo).toHaveCount(0);
    await expect(page.getByText(/Pedido despachado\. Nota NE-\d{6} generada\./)).toBeVisible();
    expect(envios).toEqual([{ fecha_entrega: hoy }]);

    const seccion = page.getByRole('region', { name: 'Despacho' });
    await expect(seccion).toContainText(ruta.nombre);
    await expect(seccion).toContainText(rep.nombre);
    await expect(seccion).toContainText(enPantalla(hoy));
    await expect(seccion).toContainText(/Despachado el\s*\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/);
    await expect(seccion).toContainText(/NE-\d{6}/);
    await expect(seccion.getByRole('link', { name: 'Ver hoja de ruta' })).toHaveAttribute('href', /\/rutas\/asignaciones\/\d+$/);
    await expect(page.getByRole('button', { name: 'Despachar', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cancelar pedido' })).toHaveCount(0);

    const items = page.getByRole('list', { name: 'Historial de estados' }).getByRole('listitem');
    await expect(items).toHaveCount(2);
    await expect(items.nth(1)).toContainText('De Pendiente a Despachado');
    await expect(items.nth(1)).toContainText(`Nota: Ruta ${ruta.nombre}`);

    // El stock bajó exactamente la cantidad del pedido.
    const p = await obtenerProductoApi(request, token, producto.id);
    expect(Number(p.stock_actual)).toBe(17);
  });

  test('W102 (D4): ruta sin repartidor para la fecha avisa con enlace; el backend responde 409 y el pedido sigue pendiente', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const hoy = hoyLocal();
    const ruta = await crearRutaApi(request, token);
    const { pedido } = await pedidoPendienteApi(request, token, { ruta });

    await entrarComoAdmin(page, request, `/pedidos/${pedido.id}`);
    await page.getByRole('button', { name: 'Despachar', exact: true }).click();
    const dialogo = page.getByRole('dialog', { name: `Despachar pedido ${pedido.numero}` });
    const aviso = dialogo.getByRole('status').filter({ hasText: 'Esta ruta no tiene repartidor asignado para esa fecha.' });
    await expect(aviso).toBeVisible();
    await expect(aviso.getByRole('link', { name: 'Asignar en Rutas del día' })).toHaveAttribute('href', `/rutas?fecha=${hoy}`);

    await botonDespacharDialogo(dialogo).click();
    await expect(dialogo.getByRole('alert')).toContainText('Esta ruta no tiene repartidor asignado para esa fecha.');
    await expect(dialogo).toBeVisible();
    await dialogo.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialogo).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Despachar', exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Despacho' })).toHaveCount(0);
  });

  test('W103 (RB-01): 409 STOCK_INSUFICIENTE al despachar muestra "Disponible: N" por línea y nada cambia', async ({ page, request }) => {
    // Con la API pública no hay forma de dejar el stock vendible por debajo de lo ya comprometido
    // (ajustes y pedidos lo respetan), así que el 409 se simula con la forma exacta del backend.
    const token = await tokenAdmin(request);
    const ruta = await crearRutaApi(request, token);
    const rep = await repartidorPrueba(request, token);
    await crearAsignacionApi(request, token, { ruta_id: ruta.id, repartidor_id: rep.id, fecha: hoyLocal() });
    const { producto, pedido, unidad } = await pedidoPendienteApi(request, token, { ruta, cantidad: 3, stock: 20 });
    await page.route(/\/api\/pedidos\/\d+\/despachar$/, (r) =>
      r.fulfill(
        json(
          {
            ok: false,
            codigo: 'STOCK_INSUFICIENTE',
            mensaje: 'Stock insuficiente. Disponible: 1.',
            detalles: {
              producto_id: producto.id,
              disponible: 1,
              lineas: [
                { producto_id: producto.id, producto_nombre: producto.nombre, solicitado: 3, disponible: 1, unidad_abreviatura: unidad.abreviatura },
              ],
            },
          },
          409,
        ),
      ),
    );

    await entrarComoAdmin(page, request, `/pedidos/${pedido.id}`);
    await page.getByRole('button', { name: 'Despachar', exact: true }).click();
    const dialogo = page.getByRole('dialog', { name: `Despachar pedido ${pedido.numero}` });
    await botonDespacharDialogo(dialogo).click();
    await expect(dialogo.getByRole('alert')).toContainText('Stock insuficiente.');
    const faltantes = dialogo.getByRole('list', { name: 'Productos sin stock suficiente' });
    await expect(faltantes).toContainText(producto.nombre);
    await expect(faltantes).toContainText(`Disponible: 1 ${unidad.abreviatura}`);
    await dialogo.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.getByRole('region', { name: 'Despacho' })).toHaveCount(0);
    const p = await obtenerProductoApi(request, token, producto.id);
    expect(Number(p.stock_actual)).toBe(20);
    const ficha = await request.get(`${API}/pedidos/${pedido.id}`, conAuth(token));
    expect((await ficha.json()).data.estado).toBe('pendiente');
  });

  test('W104 (RF-38): la nota de entrega se descarga como NE-xxxxxx.pdf y un 409 muestra NOTA_NO_DISPONIBLE', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const ruta = await crearRutaApi(request, token);
    const rep = await repartidorPrueba(request, token);
    await crearAsignacionApi(request, token, { ruta_id: ruta.id, repartidor_id: rep.id, fecha: hoyLocal() });
    const { pedido } = await pedidoDespachadoApi(request, token, { ruta, fecha: hoyLocal() });

    await entrarComoAdmin(page, request, `/pedidos/${pedido.id}`);
    const [descarga] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Nota de entrega (PDF)' }).click(),
    ]);
    expect(descarga.suggestedFilename()).toMatch(/^NE-\d{6}\.pdf$/);
    expect(readFileSync(await descarga.path()).subarray(0, 4).toString()).toBe('%PDF');

    await page.route(/\/api\/pedidos\/\d+\/nota-entrega$/, (r) =>
      r.fulfill(json({ ok: false, codigo: 'NOTA_NO_DISPONIBLE', mensaje: 'x' }, 409)),
    );
    await page.getByRole('button', { name: 'Nota de entrega (PDF)' }).click();
    await expect(page.getByText('La nota de entrega solo existe para pedidos despachados o entregados.')).toBeVisible();
  });
});

test.describe('Ficha del pedido: cambio de id (pendiente del M4)', () => {
  test.skip(!hayCredenciales, 'Faltan credenciales de prueba (E2E_* o .env del backend).');

  test('W110: de un pedido inexistente a uno válido sin recargar se muestra el pedido', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const ruta = await crearRutaApi(request, token);
    const { pedido } = await pedidoPendienteApi(request, token, { ruta });
    await entrarComoAdmin(page, request, '/pedidos/999999999');
    await expect(page.getByText('El pedido no existe.')).toBeVisible();
    await page.evaluate((id) => {
      window.history.pushState({}, '', `/pedidos/${id}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }, pedido.id);
    await expect(page.getByRole('heading', { name: pedido.numero })).toBeVisible();
    await expect(page.getByText('El pedido no existe.')).toHaveCount(0);
  });
});
