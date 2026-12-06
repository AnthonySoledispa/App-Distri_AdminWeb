// Pruebas E2E del Módulo 6 (ventas y cobros): W119 a W132 (con W126b y W126c). Datos reales por la API (datosCobros.js) y, donde hace
// falta volumen o un error del servidor, respuestas simuladas con page.route.
import { test, expect } from '@playwright/test';
import { API, conAuth, entrarComoAdmin, hayCredenciales, hayRepartidor, iniciarSesionUI, loginApi, repartidor } from './credenciales.js';
import { crearRutaApi, json } from './datosClientes.js';
import { dinero } from './datosPedidos.js';
import {
  abonoApi,
  confirmarEntregaApi,
  pagoSimulado,
  pedidoDespachado,
  pedidoEntregado,
  prepararRuta,
  tokenAdmin,
  totalPedidoApi,
} from './datosCobros.js';
import { formatearDia, hoyLocalISO } from '../../src/utils/formato.js';
import { sumarDias } from '../../src/utils/despachos.js';

test.describe.configure({ mode: 'serial' });

const fila = (zona, texto) => zona.getByRole('row').filter({ hasText: texto });
const seccionCobro = (page) => page.locator('section', { has: page.getByRole('heading', { name: 'Cobro', exact: true }) });
const tablaPedidosSaldo = (page) => page.getByRole('table', { name: 'Pedidos con saldo pendiente' });

/** Cuenta los POST /pagos que salen del navegador (para probar que el cliente bloquea sin enviar). */
function contarAbonos(page) {
  const envios = [];
  page.on('request', (q) => {
    if (q.method() === 'POST' && /\/api\/pagos$/.test(q.url())) envios.push(q.postDataJSON());
  });
  return envios;
}

/** Pega un texto en un campo como lo haría el usuario (evento paste con clipboardData). */
async function pegar(campo, texto) {
  await campo.evaluate((el, t) => {
    const dt = new DataTransfer();
    dt.setData('text', t);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, texto);
}

async function abrirAbono(page, pedido) {
  await page.getByRole('button', { name: `Registrar abono al pedido ${pedido.numero}` }).click();
  return page.getByRole('dialog', { name: 'Registrar abono' });
}

test.describe('Cobros (RF-40 a RF-43)', () => {
  test.skip(!hayCredenciales || !hayRepartidor, 'Faltan credenciales de prueba (E2E_* o .env del backend).');

  test('W119: /cobros sin sesión lleva al login y, tras entrar, vuelve a /cobros', async ({ page }) => {
    await page.goto('/cobros');
    await expect(page).toHaveURL(/\/login$/);
    await iniciarSesionUI(page);
    await expect(page).toHaveURL(/\/cobros$/);
    await expect(page).toHaveTitle('Cuentas por cobrar | DistriGO');
    await expect(page.getByRole('search', { name: 'Filtros de cuentas por cobrar' })).toBeVisible();
  });

  test('W120 (RF-43): la tienda E2E aparece con su saldo y el filtro de ruta funciona', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const datos = await prepararRuta(request, token);
    await pedidoEntregado(request, token, datos); // crédito, 10 x $10
    const otraRuta = await crearRutaApi(request, token);

    await entrarComoAdmin(page, request, '/cobros');
    await page.getByLabel('Buscar tienda').fill(datos.tienda.nombre);
    const tabla = page.getByRole('table', { name: 'Cuentas por cobrar por tienda' });
    const f = fila(tabla, datos.tienda.nombre);
    await expect(f).toBeVisible();
    await expect(f).toContainText(datos.ruta.nombre);
    await expect(f.getByRole('cell').nth(2)).toHaveText(dinero('100,00'));

    await page.getByLabel('Ruta').selectOption({ label: datos.ruta.nombre });
    await expect(page).toHaveURL(new RegExp(`ruta_id=${datos.ruta.id}`));
    await expect(f).toBeVisible();
    await page.getByLabel('Ruta').selectOption({ label: otraRuta.nombre });
    await expect(page.getByText('1 tienda').or(page.getByText(/^\d+ tiendas$/))).toBeVisible();
    await expect(fila(page, datos.tienda.nombre)).toHaveCount(0);

    await page.getByLabel('Ruta').selectOption({ label: datos.ruta.nombre });
    await page.getByRole('link', { name: `Ver la cuenta de ${datos.tienda.nombre}` }).click();
    await expect(page).toHaveURL(new RegExp(`/cobros/tiendas/${datos.tienda.id}$`));
    await expect(page.getByRole('heading', { name: datos.tienda.nombre })).toBeVisible();
  });

  test('W121 (CA-07, RF-41): abono de 40 sobre 100 baja el saldo a 60 en la cuenta, la ficha de la tienda y el pedido', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const datos = await prepararRuta(request, token);
    const pedido = await pedidoEntregado(request, token, datos);

    await entrarComoAdmin(page, request, `/cobros/tiendas/${datos.tienda.id}`);
    const dialogo = await abrirAbono(page, pedido);
    await expect(dialogo.locator('.dialogo-abono__saldo dd')).toHaveText(dinero('100,00'));
    await expect(dialogo.getByLabel('Fecha del pago')).toHaveValue(hoyLocalISO());
    await dialogo.getByLabel('Monto ($)').fill('40');
    await dialogo.getByRole('button', { name: 'Registrar abono' }).click();
    await expect(dialogo).toBeHidden();
    await expect(page.getByText(/^Abono PAG-\d{6} registrado\. Saldo de la tienda: \$60,00\.$/)).toBeVisible();
    await expect(fila(tablaPedidosSaldo(page), pedido.numero)).toContainText(dinero('60,00'));
    await expect(fila(page.getByRole('table', { name: 'Pagos recientes de la tienda' }), '$40,00')).toContainText('Abono');

    await page.goto(`/tiendas/${datos.tienda.id}`);
    const credito = page.locator('section.resumen-credito');
    await expect(credito.locator('div', { hasText: 'Saldo pendiente' }).locator('dd')).toHaveText(dinero('60,00'));

    await page.goto(`/pedidos/${pedido.id}`);
    const cobro = seccionCobro(page);
    await expect(cobro.locator('div', { hasText: /^Saldo/ }).locator('dd')).toHaveText(dinero('60,00'));
    await expect(cobro.locator('div', { hasText: /^Pagado/ }).locator('dd')).toHaveText(dinero('40,00'));
  });

  test('W122 (TP-06, RF-42): un abono mayor que el saldo lo bloquea el cliente; forzado, el 409 muestra el saldo real', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const datos = await prepararRuta(request, token);
    const pedido = await pedidoEntregado(request, token, datos);
    const envios = contarAbonos(page);

    await entrarComoAdmin(page, request, `/cobros/tiendas/${datos.tienda.id}`);
    let dialogo = await abrirAbono(page, pedido);
    await dialogo.getByLabel('Monto ($)').fill('100,01');
    await dialogo.getByRole('button', { name: 'Registrar abono' }).click();
    await expect(dialogo.getByText('El abono supera el saldo pendiente del pedido. Saldo: $100,00.')).toBeVisible();
    expect(envios).toHaveLength(0);
    await dialogo.getByRole('button', { name: 'Cancelar' }).click();

    // Cliente forzado: la cuenta llega con un saldo inflado, así el panel deja enviar y decide el backend.
    const real = await (await request.get(`${API}/cuentas-por-cobrar/${datos.tienda.id}`, conAuth(token))).json();
    real.data.pedidos = real.data.pedidos.map((p) => ({ ...p, saldo: 1000 }));
    await page.route(new RegExp(`/api/cuentas-por-cobrar/${datos.tienda.id}$`), (r) => r.fulfill(json(real)));
    await page.reload();
    dialogo = await abrirAbono(page, pedido);
    await dialogo.getByLabel('Monto ($)').fill('150');
    const respuesta = page.waitForResponse((r) => r.request().method() === 'POST' && /\/api\/pagos$/.test(r.url()));
    await dialogo.getByRole('button', { name: 'Registrar abono' }).click();
    const r409 = await respuesta;
    expect(r409.status()).toBe(409);
    expect((await r409.json()).codigo).toBe('ABONO_EXCEDE_SALDO');
    await expect(dialogo.getByText('El abono supera el saldo pendiente del pedido. Saldo: $100,00.')).toBeVisible();
    await expect(dialogo.locator('.dialogo-abono__saldo dd')).toHaveText(dinero('100,00'));
    expect(envios).toHaveLength(1);
  });

  test('W123 (D3): un pedido a crédito despachado no tiene botón de abono', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const datos = await prepararRuta(request, token);
    const pedido = await pedidoDespachado(request, token, datos);

    await entrarComoAdmin(page, request, `/cobros/tiendas/${datos.tienda.id}`);
    const f = fila(tablaPedidosSaldo(page), pedido.numero);
    await expect(f).toContainText('Despachado');
    await expect(f).toContainText('Se podrá abonar al entregarse');
    await expect(f.getByRole('button')).toHaveCount(0);

    await page.goto(`/pedidos/${pedido.id}`);
    await expect(seccionCobro(page).getByText('Se podrá abonar al entregarse.')).toBeVisible();
    await expect(seccionCobro(page).getByRole('button', { name: 'Registrar abono' })).toHaveCount(0);
  });

  test('W124 (D5, RNF-03): anular un abono con motivo devuelve el saldo y aparece "Anulado" en Pagos', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const datos = await prepararRuta(request, token);
    const pedido = await pedidoEntregado(request, token, datos);
    const { pago } = await abonoApi(request, token, { pedido_id: pedido.id, monto: 40 });

    await entrarComoAdmin(page, request, `/cobros/tiendas/${datos.tienda.id}`);
    await expect(fila(tablaPedidosSaldo(page), pedido.numero)).toContainText(dinero('60,00'));
    await page.getByRole('button', { name: `Anular el pago ${pago.numero}` }).click();
    const dialogo = page.getByRole('dialog', { name: 'Anular pago' });
    await expect(dialogo.getByLabel('Motivo de la anulación')).toBeFocused();
    await dialogo.getByRole('button', { name: 'Anular pago' }).click();
    await expect(dialogo.getByText('Indique el motivo de la anulación.')).toBeVisible();
    await dialogo.getByLabel('Motivo de la anulación').fill('Abono registrado por error');
    await dialogo.getByRole('button', { name: 'Anular pago' }).click();
    await expect(dialogo).toBeHidden();
    await expect(page.getByText(`Pago ${pago.numero} anulado. Saldo de la tienda: $100,00.`)).toBeVisible();
    await expect(fila(tablaPedidosSaldo(page), pedido.numero)).toContainText(dinero('100,00'));

    await page.goto(`/cobros/pagos?cliente_id=${datos.tienda.id}`);
    const f = fila(page.getByRole('table', { name: 'Lista de pagos' }), pago.numero);
    await expect(f).toContainText('Anulado');
    await expect(f).toContainText('Abono registrado por error');
    await expect(f.getByRole('button', { name: /Anular/ })).toHaveCount(0);
    await expect(page.getByText('Total cobrado (válido):')).toContainText('$0,00');
  });

  test('W125 (D5): el pago al contado de una entrega confirmada no se puede anular', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const datos = await prepararRuta(request, token);
    const pedido = await pedidoEntregado(request, token, datos, { tipo_pago: 'contado', cantidad: 3 });

    await entrarComoAdmin(page, request, `/cobros/pagos?cliente_id=${datos.tienda.id}`);
    const f = fila(page.getByRole('table', { name: 'Lista de pagos' }), pedido.numero);
    await expect(f).toContainText('Contado');
    await expect(f).toContainText(dinero('30,00'));
    await expect(f).toContainText(datos.repartidor.nombre);
    await expect(f.getByRole('button', { name: /Anular/ })).toHaveCount(0);

    await page.goto(`/pedidos/${pedido.id}`);
    const cobro = seccionCobro(page);
    await expect(cobro.getByText(`Cobrado al contado el ${formatearDia(hoyLocalISO())} por ${datos.repartidor.nombre}.`)).toBeVisible();
    await expect(cobro.getByRole('button', { name: /Anular|Registrar abono/ })).toHaveCount(0);
  });

  test('W126 (RNF-03): Pagos con los últimos 30 días, filtros, paginación y total válido (simulado)', async ({ page, request }) => {
    const pedidas = [];
    await page.route(/\/api\/pagos\?/, (r) => {
      const url = new URL(r.request().url());
      pedidas.push(url.searchParams);
      const pagina = Number(url.searchParams.get('pagina') || 1);
      const items = Array.from({ length: pagina === 1 ? 20 : 5 }, (_, i) => pagoSimulado((pagina - 1) * 20 + i));
      return r.fulfill(json({ ok: true, data: { items, total: 25, pagina, limite: 20, resumen: { total_valido: 1234.5 } } }));
    });

    await entrarComoAdmin(page, request, '/cobros/pagos');
    await expect(page).toHaveURL(/desde=\d{4}-\d{2}-\d{2}&hasta=\d{4}-\d{2}-\d{2}/);
    await expect(page.getByText('25 pagos')).toBeVisible();
    await expect(page.getByText('Total cobrado (válido):')).toContainText('$1.234,50');
    await expect(page.getByText('Página 1 de 2')).toBeVisible();
    expect(pedidas.at(-1).get('hasta')).toBe(hoyLocalISO());

    await page.getByRole('button', { name: 'Siguiente' }).click();
    await expect(page).toHaveURL(/pagina=2/);
    await expect(page.getByText('Página 2 de 2')).toBeVisible();

    await page.getByLabel('Tipo').selectOption('abono');
    await expect(page).toHaveURL(/tipo=abono/);
    await expect(page).not.toHaveURL(/pagina=2/);
    await expect.poll(() => pedidas.at(-1).get('tipo')).toBe('abono');

    await page.getByLabel('Desde').fill('2026-12-31');
    await page.getByLabel('Hasta').fill('2026-01-01');
    await expect(page.getByText('La fecha "Desde" no puede ser posterior a "Hasta".')).toBeVisible();
    await expect(page.getByText('Corrija el rango de fechas para ver los pagos.')).toBeVisible();

    await page.getByRole('button', { name: 'Limpiar filtros' }).click();
    await expect(page).toHaveURL(new RegExp(`hasta=${hoyLocalISO()}`));
    await expect(page).not.toHaveURL(/tipo=/);
  });

  test('W126b (RNF-03): con el reloj a las 20:00 de Ecuador (01:00 UTC del día siguiente) "hoy" es el día de Ecuador', async ({ page, request }) => {
    // Reloj del navegador fijo en el pasado (la sesión creada ahora no caduca por inactividad).
    const ahora = new Date('2026-12-05T20:00:00-05:00');
    await page.clock.setFixedTime(ahora);
    const pedidas = [];
    await page.route(/\/api\/pagos\?/, (r) => {
      pedidas.push(new URL(r.request().url()).searchParams);
      return r.fulfill(json({ ok: true, data: { items: [], total: 0, pagina: 1, limite: 20, resumen: { total_valido: 0 } } }));
    });

    await entrarComoAdmin(page, request, '/cobros/pagos');
    await expect(page).toHaveURL(/desde=2026-11-06&hasta=2026-12-05/);
    await expect(page.getByLabel('Hasta')).toHaveValue('2026-12-05');
    await expect.poll(() => pedidas.at(-1)?.get('hasta')).toBe(hoyLocalISO(ahora));
    expect(hoyLocalISO(ahora)).toBe('2026-12-05');
    expect(ahora.toISOString().slice(0, 10)).toBe('2026-12-06'); // en UTC ya sería el día siguiente

    // Con el reloj fijo, escribir una fecha tampoco se revierte.
    await page.getByLabel('Desde').fill('2026-11-20');
    await expect.poll(() => pedidas.at(-1)?.get('desde')).toBe('2026-11-20');
    await expect(page).toHaveURL(/desde=2026-11-20&hasta=2026-12-05/);
    await expect(page.getByLabel('Desde')).toHaveValue('2026-11-20');
  });

  test('W126c (RNF-03): las fechas escritas en Pagos se quedan (no vuelven a los últimos 30 días)', async ({ page, request }) => {
    const pedidas = [];
    await page.route(/\/api\/pagos\?/, (r) => {
      pedidas.push(new URL(r.request().url()).searchParams);
      return r.fulfill(json({ ok: true, data: { items: [], total: 0, pagina: 1, limite: 20, resumen: { total_valido: 0 } } }));
    });
    const hoy = hoyLocalISO();
    const desde = sumarDias(hoy, -45);
    const hasta = sumarDias(hoy, -10);

    await entrarComoAdmin(page, request, '/cobros/pagos');
    await expect(page).toHaveURL(new RegExp(`desde=${sumarDias(hoy, -29)}&hasta=${hoy}`));

    await page.getByLabel('Desde').fill(desde);
    await expect.poll(() => pedidas.at(-1)?.get('desde')).toBe(desde);
    await page.getByLabel('Hasta').fill(hasta);
    await expect.poll(() => pedidas.at(-1)?.get('hasta')).toBe(hasta);
    // La última consulta lleva las dos fechas escritas y la URL y los campos las conservan.
    expect(pedidas.at(-1).get('desde')).toBe(desde);
    await expect(page).toHaveURL(new RegExp(`desde=${desde}&hasta=${hasta}`));
    await expect(page.getByLabel('Desde')).toHaveValue(desde);
    await expect(page.getByLabel('Hasta')).toHaveValue(hasta);

    // Al recargar la página, la URL ya trae filtros: no se fija el rango por defecto.
    await page.reload();
    await expect(page.getByLabel('Desde')).toHaveValue(desde);
    await expect(page.getByLabel('Hasta')).toHaveValue(hasta);
    expect(pedidas.at(-1).get('desde')).toBe(desde);
  });

  test('W127 (CA-02): un token de repartidor recibe 403 en pagos y cuentas por cobrar', async ({ request }) => {
    const sesion = await loginApi(request, repartidor, 'movil');
    const auth = conAuth(sesion.token);
    for (const r of [
      await request.get(`${API}/pagos`, auth),
      await request.get(`${API}/cuentas-por-cobrar`, auth),
      await request.post(`${API}/pagos`, { ...auth, data: { pedido_id: 1, monto: 1 } }),
      await request.patch(`${API}/pagos/1/anular`, { ...auth, data: { motivo: 'prueba' } }),
    ]) {
      expect(r.status()).toBe(403);
    }
  });

  test('W128 (RNF-05): un 503 en cobros muestra "Reintentar" y al volver el servicio carga', async ({ page, request }) => {
    const servicio = 'El servicio no está disponible en este momento. Intente más tarde.';
    const cuerpo503 = { ok: false, codigo: 'BD_NO_DISPONIBLE', mensaje: 'x' };
    await entrarComoAdmin(page, request, '/usuarios');

    await page.route(/\/api\/cuentas-por-cobrar(\?.*)?$/, (r) => r.fulfill(json(cuerpo503, 503)));
    await page.goto('/cobros');
    await expect(page.getByText(servicio)).toBeVisible();
    await page.unroute(/\/api\/cuentas-por-cobrar(\?.*)?$/);
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('button', { name: 'Reintentar' })).toHaveCount(0);
    await expect(page.getByText(/^\d+ tiendas?$/)).toBeVisible();

    await page.route(/\/api\/pagos\?/, (r) => r.fulfill(json(cuerpo503, 503)));
    await page.goto('/cobros/pagos');
    await expect(page.getByText(servicio)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
  });

  test('W129 (RF-40): del pedido al abono desde la sección Cobro', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const datos = await prepararRuta(request, token);
    const pedido = await pedidoEntregado(request, token, datos, { cantidad: 5 });

    await entrarComoAdmin(page, request, `/pedidos/${pedido.id}`);
    const cobro = seccionCobro(page);
    await expect(cobro.getByRole('link', { name: 'Ver cuenta de la tienda' })).toHaveAttribute('href', `/cobros/tiendas/${datos.tienda.id}`);
    await cobro.getByRole('button', { name: 'Registrar abono' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Registrar abono' });
    await expect(dialogo.getByText(pedido.numero)).toBeVisible();
    await dialogo.getByRole('button', { name: 'Saldo completo' }).click();
    await expect(dialogo.getByLabel('Monto ($)')).toHaveValue('50,00');
    await dialogo.getByRole('button', { name: 'Registrar abono' }).click();
    await expect(dialogo).toBeHidden();
    await expect(page.getByText(/^Abono PAG-\d{6} registrado\. Saldo de la tienda: \$0,00\.$/)).toBeVisible();
    await expect(cobro.getByText('Pagado por completo.')).toBeVisible();
    await expect(cobro.getByRole('button', { name: 'Registrar abono' })).toHaveCount(0);
    await expect(fila(cobro.getByRole('table'), '$50,00')).toContainText('Válido');
  });

  test('W130: el monto solo admite números, pegar "1.234,50" no cambia el campo y la transferencia exige comprobante', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const datos = await prepararRuta(request, token);
    const pedido = await pedidoEntregado(request, token, datos);
    const envios = contarAbonos(page);

    await entrarComoAdmin(page, request, `/cobros/tiendas/${datos.tienda.id}`);
    const dialogo = await abrirAbono(page, pedido);
    const monto = dialogo.getByLabel('Monto ($)');
    await expect(monto).toBeFocused();
    await monto.pressSequentially('4a0,5x9');
    await expect(monto).toHaveValue('40,59');
    await pegar(monto, '1.234,50');
    await expect(monto).toHaveValue('40,59');
    await expect(dialogo.getByText('Escriba el monto sin separadores de miles.')).toBeVisible();

    await dialogo.getByLabel('Método de pago').selectOption('transferencia');
    await dialogo.getByRole('button', { name: 'Registrar abono' }).click();
    await expect(dialogo.getByText('Indique el número de comprobante de la transferencia.')).toBeVisible();
    await expect(dialogo.getByLabel('Número de comprobante')).toBeFocused();
    expect(envios).toHaveLength(0);

    await dialogo.getByLabel('Número de comprobante').fill('TRX;12');
    await expect(dialogo.getByLabel('Número de comprobante')).toHaveValue('TRX12');
    await dialogo.getByRole('button', { name: 'Registrar abono' }).click();
    await expect(dialogo).toBeHidden();
    expect(envios).toEqual([{ pedido_id: pedido.id, monto: 40.59, fecha_pago: hoyLocalISO(), metodo: 'transferencia', comprobante: 'TRX12' }]);
  });

  test('W131 (D2): confirmar un pedido al contado SIN cobro da 400 con el total y el pedido sigue despachado', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const datos = await prepararRuta(request, token);
    const pedido = await pedidoDespachado(request, token, datos, { tipo_pago: 'contado', cantidad: 3 });
    const total = await totalPedidoApi(request, token, pedido.id);

    const r = await confirmarEntregaApi(request, pedido.id, {});
    expect(r.status()).toBe(400);
    const cuerpo = await r.json();
    expect(cuerpo.ok).toBe(false);
    expect(cuerpo.errores).toEqual([{ campo: 'cobro', mensaje: `Indique el cobro de este pedido al contado: $${total.toFixed(2)}.` }]);

    const ficha = (await (await request.get(`${API}/pedidos/${pedido.id}`, conAuth(token))).json()).data;
    expect(ficha.estado).toBe('despachado');
    expect(ficha.cobro.pagos).toEqual([]);

    await entrarComoAdmin(page, request, `/pedidos/${pedido.id}`);
    await expect(page.locator('.ficha-producto__titulo')).toContainText('Despachado');
    await expect(seccionCobro(page).getByText('Se cobra al contado al entregar.')).toBeVisible();
    await expect(seccionCobro(page).getByText('Este pedido aún no tiene pagos.')).toBeVisible();
  });

  test('W132 (RF-41): un abono con fecha anterior a la entrega lo rechaza el backend con 400 en fecha_pago y no cambia el saldo', async ({ request }) => {
    const token = await tokenAdmin(request);
    const datos = await prepararRuta(request, token);
    const pedido = await pedidoEntregado(request, token, datos, { cantidad: 4 });
    const entrega = hoyLocalISO(); // se entregó hoy (hora de Ecuador)

    const r = await request.post(`${API}/pagos`, {
      ...conAuth(token),
      data: { pedido_id: pedido.id, monto: 10, fecha_pago: sumarDias(entrega, -1), metodo: 'efectivo' },
    });
    expect(r.status()).toBe(400);
    const cuerpo = await r.json();
    expect(cuerpo.ok).toBe(false);
    expect(cuerpo.errores).toEqual([
      { campo: 'fecha_pago', mensaje: `La fecha del pago no puede ser anterior a la entrega del pedido (${formatearDia(entrega)}).` },
    ]);

    const ficha = (await (await request.get(`${API}/pedidos/${pedido.id}`, conAuth(token))).json()).data;
    expect(ficha.cobro.pagos).toEqual([]);
    expect(Number(ficha.cobro.saldo)).toBe(40);
  });
});
