import { test, expect } from '@playwright/test';
import { API, TEXTO, conAuth, entrarComoAdmin, hayCredenciales, hayRepartidor, iniciarSesionUI, loginApi, repartidor } from './credenciales.js';
import { DIAS_SEMANA, diaSemana, hoyLocal } from '../../src/utils/despachos.js';
import { readFileSync } from 'node:fs';
import { crearClienteApi, estadoClienteApi, json } from './datosClientes.js';
import { crearPedidoApi, totalPedidoApi } from './datosPedidos.js';
import { crearProductoApi, datosBase, enPantalla, obtenerProductoApi } from './datosInventario.js';
import {
  crearAsignacionApi,
  crearRutaApi,
  estadoUsuarioApi,
  pedidoDespachadoApi,
  repartidorPrueba,
  segundoRepartidor,
  textoDePdf,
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

// ---------------------------------------------------------------------------------------------------------------
// Fase 4: D3 completo, D5, D13, 401 en la descarga, zona horaria y foco de los diálogos
// ---------------------------------------------------------------------------------------------------------------
const ZONA = 'America/Guayaquil';
const dd = (seccion, rotulo) => seccion.locator('dt', { hasText: new RegExp(`^${rotulo}$`) }).locator('xpath=following-sibling::dd');
const plano = (t) => t.replace(/\s+/g, ' ').trim();
const abrirDespacho = async (page) => {
  await page.getByRole('button', { name: 'Despachar', exact: true }).click();
};

test.describe('Despachos: D3, D5, D13 y sesión', () => {
  test.skip(!hayCredenciales || !hayRepartidor, 'Faltan credenciales de prueba (E2E_* o .env del backend).');

  test('W111 (D3): reasignar la ruta no cambia quién entregó; ficha, hoja de ruta y nota PDF lo reflejan', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const hoy = hoyLocal();
    const ruta = await crearRutaApi(request, token);
    const r1 = await repartidorPrueba(request, token);
    const r2 = await segundoRepartidor(request, token);
    const asignacion = await crearAsignacionApi(request, token, { ruta_id: ruta.id, repartidor_id: r1.id, fecha: hoy });
    const { pedido: entregado } = await pedidoDespachadoApi(request, token, { ruta, fecha: hoy });
    const { pedido: pendiente } = await pedidoDespachadoApi(request, token, { ruta, fecha: hoy });

    // R1 confirma una entrega (app móvil: login 'movil'). Desde el M6 un pedido al contado se confirma con su cobro
    // por el total exacto (COBRO_CONTADO_OBLIGATORIO): el total se lee del pedido, no se fija a mano.
    const sesionR1 = await loginApi(request, repartidor, 'movil');
    const total = await totalPedidoApi(request, token, entregado.id);
    const confirmada = await request.patch(`${API}/repartidor/entregas/${entregado.id}/confirmar`, {
      ...conAuth(sesionR1.token),
      data: { cobro: { monto: total, metodo: 'efectivo' } },
    });
    expect(confirmada.status()).toBe(200);

    // El administrador cambia el repartidor de la ruta a R2 por la UI.
    await irARutasDelDia(page, request);
    await fila(page, ruta.nombre).getByRole('button', { name: `Cambiar el repartidor de la ruta ${ruta.nombre}` }).click();
    const cambio = page.getByRole('dialog', { name: 'Cambiar repartidor' });
    await cambio.getByLabel('Nuevo repartidor').selectOption({ value: String(r2.id) });
    await cambio.getByRole('button', { name: 'Cambiar repartidor' }).click();
    await expect(page.getByText('Repartidor cambiado.')).toBeVisible();
    await expect(fila(page, ruta.nombre)).toContainText(r2.nombre);

    // Ficha del pedido entregado: "Entregado por" R1. Ficha del pendiente: "Repartidor" R2.
    await page.goto(`/pedidos/${entregado.id}`);
    const despachoEntregado = page.getByRole('region', { name: 'Despacho' });
    await expect(dd(despachoEntregado, 'Entregado por')).toHaveText(r1.nombre);
    await expect(despachoEntregado.locator('dt', { hasText: /^Repartidor$/ })).toHaveCount(0);
    await page.goto(`/pedidos/${pendiente.id}`);
    const despachoPendiente = page.getByRole('region', { name: 'Despacho' });
    await expect(dd(despachoPendiente, 'Repartidor')).toHaveText(r2.nombre);
    await expect(despachoPendiente.locator('dt', { hasText: /^Entregado por$/ })).toHaveCount(0);

    // Hoja de ruta: cabecera con el repartidor actual y la fila entregada con quien entregó.
    await page.goto(`/rutas/asignaciones/${asignacion.id}`);
    await expect(dd(page.getByRole('region', { name: 'Datos de la asignación' }), 'Repartidor asignado')).toContainText(r2.nombre);
    await expect(fila(page, entregado.numero)).toContainText(new RegExp(`Entregado por ${r1.nombre}, \\d{2}/\\d{2}/\\d{4} \\d{2}:\\d{2}`));
    await expect(fila(page, pendiente.numero)).not.toContainText('Entregado por');

    // Nota PDF: el texto está comprimido; se descomprime con zlib y se busca el nombre.
    const notaEntregado = await request.get(`${API}/pedidos/${entregado.id}/nota-entrega`, conAuth(token));
    expect(notaEntregado.status()).toBe(200);
    const textoEntregado = textoDePdf(await notaEntregado.body());
    expect(textoEntregado).toContain(entregado.numero);
    expect(textoEntregado).toContain(r1.nombre);
    const notaPendiente = await request.get(`${API}/pedidos/${pendiente.id}/nota-entrega`, conAuth(token));
    const textoPendiente = textoDePdf(await notaPendiente.body());
    expect(textoPendiente).toContain(r2.nombre);
    expect(textoPendiente).not.toContain(r1.nombre);
  });

  test('W112 (D5): despachar a una tienda inactiva muestra CLIENTE_INACTIVO y el pedido sigue pendiente', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const ruta = await crearRutaApi(request, token);
    const rep = await repartidorPrueba(request, token);
    await crearAsignacionApi(request, token, { ruta_id: ruta.id, repartidor_id: rep.id, fecha: hoyLocal() });
    const { tienda, pedido } = await pedidoPendienteApi(request, token, { ruta });
    await estadoClienteApi(request, token, tienda.id, 'inactivo');

    await entrarComoAdmin(page, request, `/pedidos/${pedido.id}`);
    await abrirDespacho(page);
    const dialogo = page.getByRole('dialog', { name: `Despachar pedido ${pedido.numero}` });
    await botonDespacharDialogo(dialogo).click();
    await expect(dialogo.getByRole('alert')).toContainText('La tienda está inactiva.');
    await dialogo.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialogo).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Despacho' })).toHaveCount(0);
    const ficha = await request.get(`${API}/pedidos/${pedido.id}`, conAuth(token));
    expect((await ficha.json()).data.estado).toBe('pendiente');
  });

  test('W113 (D13): con el repartidor de la asignación inactivo avisa y el 409 REPARTIDOR_INACTIVO se muestra', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const ruta = await crearRutaApi(request, token);
    const otro = await segundoRepartidor(request, token);
    await crearAsignacionApi(request, token, { ruta_id: ruta.id, repartidor_id: otro.id, fecha: hoyLocal() });
    const { pedido } = await pedidoPendienteApi(request, token, { ruta });
    try {
      await estadoUsuarioApi(request, token, otro.id, 'inactivo');
      await entrarComoAdmin(page, request, `/pedidos/${pedido.id}`);
      await abrirDespacho(page);
      const dialogo = page.getByRole('dialog', { name: `Despachar pedido ${pedido.numero}` });
      await expect(dialogo.getByText('El repartidor asignado está inactivo.')).toBeVisible();
      await botonDespacharDialogo(dialogo).click();
      await expect(dialogo.getByRole('alert')).toContainText('El repartidor está inactivo. Elija otro.');
      await dialogo.getByRole('button', { name: 'Cancelar' }).click();
      await expect(page.getByRole('region', { name: 'Despacho' })).toHaveCount(0);
      const ficha = await request.get(`${API}/pedidos/${pedido.id}`, conAuth(token));
      expect((await ficha.json()).data.estado).toBe('pendiente');
    } finally {
      await estadoUsuarioApi(request, token, otro.id, 'activo');
    }
  });

  test('W114: un 401 SESION_EXPIRADA al descargar la nota PDF lleva al login con su mensaje', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const ruta = await crearRutaApi(request, token);
    const rep = await repartidorPrueba(request, token);
    await crearAsignacionApi(request, token, { ruta_id: ruta.id, repartidor_id: rep.id, fecha: hoyLocal() });
    const { pedido } = await pedidoDespachadoApi(request, token, { ruta, fecha: hoyLocal() });
    await entrarComoAdmin(page, request, `/pedidos/${pedido.id}`);
    await page.route(/\/api\/pedidos\/\d+\/nota-entrega$/, (r) =>
      r.fulfill(json({ ok: false, codigo: 'SESION_EXPIRADA', mensaje: 'x' }, 401)),
    );
    await page.getByRole('button', { name: 'Nota de entrega (PDF)' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('status')).toContainText(TEXTO.sesionCerrada);
  });
});

test.describe('Despachos: el navegador está en otra zona horaria (Asia/Tokyo)', () => {
  test.skip(!hayCredenciales || !hayRepartidor, 'Faltan credenciales de prueba (E2E_* o .env del backend).');
  test.use({ timezoneId: 'Asia/Tokyo' });

  test('W115: Hoy/Mañana y las horas del historial y de "Despachado el" son las de Ecuador', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const ruta = await crearRutaApi(request, token);
    const rep = await repartidorPrueba(request, token);
    const hoy = hoyLocal();
    await crearAsignacionApi(request, token, { ruta_id: ruta.id, repartidor_id: rep.id, fecha: hoy });
    const { pedido } = await pedidoDespachadoApi(request, token, { ruta, fecha: hoy });
    const ficha = (await (await request.get(`${API}/pedidos/${pedido.id}`, conAuth(token))).json()).data;

    // Valores esperados con Intl y la zona de Ecuador (independientes del código del panel).
    const ahora = new Date();
    const diaEc = (f) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(f);
    const hoyEsperado = diaEc(ahora);
    const mananaEsperado = diaEc(new Date(Date.parse(`${hoyEsperado}T12:00:00Z`) + 86_400_000));
    const horaDespacho = new Intl.DateTimeFormat('en-GB', {
      timeZone: ZONA, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    })
      .format(new Date(ficha.despacho.despachado_en))
      .replace(',', '');
    const creadoDespacho = ficha.historial[ficha.historial.length - 1].creado_en;
    const horaHistorial = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short', timeZone: ZONA }).format(
      new Date(creadoDespacho),
    );

    await entrarComoAdmin(page, request, '/rutas');
    const fecha = page.getByLabel('Fecha', { exact: true });
    await expect(fecha).toHaveValue(hoyEsperado);
    await expect(page.getByRole('button', { name: 'Hoy' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Mañana' }).click();
    await expect(fecha).toHaveValue(mananaEsperado);
    await expect(page.getByRole('button', { name: 'Mañana' })).toHaveAttribute('aria-pressed', 'true');

    await page.goto(`/pedidos/${pedido.id}`);
    const seccion = page.getByRole('region', { name: 'Despacho' });
    await expect(dd(seccion, 'Despachado el')).toHaveText(horaDespacho);
    const meta = page.getByRole('list', { name: 'Historial de estados' }).getByRole('listitem').last().locator('.historial-estados__meta');
    await expect.poll(async () => plano((await meta.textContent()) ?? '')).toContain(plano(horaHistorial));
  });
});

test.describe('Despachos: foco de los diálogos y estilo de Hoy/Mañana', () => {
  test.skip(!hayCredenciales || !hayRepartidor, 'Faltan credenciales de prueba (E2E_* o .env del backend).');

  test('W116 (M-1, M-2): el primer campo recibe el foco, Escape lo devuelve y, si el botón desaparece, va al encabezado', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const hoy = hoyLocal();
    const rep = await repartidorPrueba(request, token);
    const rutaCambio = await crearRutaApi(request, token);
    const rutaQuitar = await crearRutaApi(request, token);
    const rutaDespacho = await crearRutaApi(request, token);
    await crearAsignacionApi(request, token, { ruta_id: rutaCambio.id, repartidor_id: rep.id, fecha: hoy });
    await crearAsignacionApi(request, token, { ruta_id: rutaQuitar.id, repartidor_id: rep.id, fecha: hoy });
    await crearAsignacionApi(request, token, { ruta_id: rutaDespacho.id, repartidor_id: rep.id, fecha: hoy });
    const { pedido } = await pedidoPendienteApi(request, token, { ruta: rutaDespacho });
    const encabezadoEnfocado = () => page.evaluate(() => /^H[12]$/.test(document.activeElement?.tagName ?? ''));

    await irARutasDelDia(page, request);

    // Asignar repartidor
    const abrirAsignar = page.getByRole('button', { name: 'Asignar repartidor' });
    await abrirAsignar.click();
    const asignar = page.getByRole('dialog', { name: 'Asignar repartidor' });
    await expect(asignar.getByLabel('Ruta')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(asignar).toBeHidden();
    await expect(abrirAsignar).toBeFocused();

    // Cambiar repartidor
    const abrirCambio = fila(page, rutaCambio.nombre).getByRole('button', { name: `Cambiar el repartidor de la ruta ${rutaCambio.nombre}` });
    await abrirCambio.click();
    const cambio = page.getByRole('dialog', { name: 'Cambiar repartidor' });
    await expect(cambio.getByLabel('Nuevo repartidor')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(cambio).toBeHidden();
    await expect(abrirCambio).toBeFocused();

    // Quitar: la fila desaparece y el foco no se pierde en el body.
    await fila(page, rutaQuitar.nombre).getByRole('button', { name: `Quitar la asignación de la ruta ${rutaQuitar.nombre}` }).click();
    await page.getByRole('dialog', { name: 'Quitar asignación' }).getByRole('button', { name: 'Quitar' }).click();
    await expect(fila(page, rutaQuitar.nombre)).toHaveCount(0);
    await expect.poll(encabezadoEnfocado).toBe(true);

    // Despachar: foco en Ruta, Escape devuelve el foco al botón; al despachar el botón desaparece y el foco va al encabezado.
    await page.goto(`/pedidos/${pedido.id}`);
    const botonDespachar = page.getByRole('button', { name: 'Despachar', exact: true });
    await botonDespachar.click();
    const dialogo = page.getByRole('dialog', { name: `Despachar pedido ${pedido.numero}` });
    await expect(dialogo.getByLabel('Ruta')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialogo).toHaveCount(0);
    await expect(botonDespachar).toBeFocused();
    await botonDespachar.click();
    await expect(dialogo.getByText(`Repartidor: ${rep.nombre}`)).toBeVisible();
    await botonDespacharDialogo(dialogo).click();
    await expect(page.getByText(/Pedido despachado\./)).toBeVisible();
    await expect(botonDespachar).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: pedido.numero })).toBeFocused();
  });

  test('W117 (M-3): un error de campo del servidor lleva el foco al campo (cambiar repartidor y ruta del despacho)', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const hoy = hoyLocal();
    const rep = await repartidorPrueba(request, token);
    const otro = await segundoRepartidor(request, token);
    const rutaCambio = await crearRutaApi(request, token);
    const rutaDespacho = await crearRutaApi(request, token);
    await crearAsignacionApi(request, token, { ruta_id: rutaCambio.id, repartidor_id: rep.id, fecha: hoy });
    await crearAsignacionApi(request, token, { ruta_id: rutaDespacho.id, repartidor_id: rep.id, fecha: hoy });
    const { pedido } = await pedidoPendienteApi(request, token, { ruta: rutaDespacho });
    const invalido = (campo, mensaje) => json({ ok: false, codigo: 'VALIDACION', mensaje: 'Datos inválidos.', errores: [{ campo, mensaje }] }, 400);

    await page.route(/\/api\/asignaciones\/\d+$/, (r) =>
      r.request().method() === 'PATCH' ? r.fulfill(invalido('repartidor_id', 'Repartidor no válido (simulado).')) : r.continue(),
    );
    await irARutasDelDia(page, request);
    await fila(page, rutaCambio.nombre).getByRole('button', { name: `Cambiar el repartidor de la ruta ${rutaCambio.nombre}` }).click();
    const cambio = page.getByRole('dialog', { name: 'Cambiar repartidor' });
    await cambio.getByLabel('Nuevo repartidor').selectOption({ value: String(otro.id) });
    await cambio.getByLabel('Nuevo repartidor').blur();
    await cambio.getByRole('button', { name: 'Cambiar repartidor' }).click();
    await expect(cambio.getByText('Repartidor no válido (simulado).')).toBeVisible();
    await expect(cambio.getByLabel('Nuevo repartidor')).toBeFocused();

    await page.route(/\/api\/pedidos\/\d+\/despachar$/, (r) => r.fulfill(invalido('ruta_id', 'Ruta no válida (simulada).')));
    await page.goto(`/pedidos/${pedido.id}`);
    await abrirDespacho(page);
    const dialogo = page.getByRole('dialog', { name: `Despachar pedido ${pedido.numero}` });
    await dialogo.getByLabel('Fecha de entrega').focus();
    await botonDespacharDialogo(dialogo).click();
    await expect(dialogo.getByText('Ruta no válida (simulada).')).toBeVisible();
    await expect(dialogo.getByLabel('Ruta')).toBeFocused();
  });

  test('W118 (M-4, M-5): Hoy/Mañana tienen estilo de seleccionado y el formulario abre con hoy si la fecha del filtro es pasada', async ({ page, request }) => {
    await entrarComoAdmin(page, request, '/rutas?fecha=2020-01-06');
    await expect(page.getByRole('button', { name: 'Asignar repartidor' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Hoy' })).toHaveAttribute('aria-pressed', 'false');
    await page.getByRole('button', { name: 'Asignar repartidor' }).click();
    await expect(page.getByRole('dialog', { name: 'Asignar repartidor' }).getByLabel('Fecha')).toHaveValue(hoyLocal());
    await page.keyboard.press('Escape');

    const hoy = page.getByRole('button', { name: 'Hoy' });
    const manana = page.getByRole('button', { name: 'Mañana' });
    await hoy.click();
    await expect(hoy).toHaveAttribute('aria-pressed', 'true');
    await expect(hoy).toHaveCSS('background-color', 'rgb(10, 11, 120)'); // --color-principal
    await expect(manana).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  });
});
