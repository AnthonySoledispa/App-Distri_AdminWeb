// Pruebas E2E del Módulo 7 (reportes): W136 a W146, CA-08. Los datos conocidos se crean por la API (nombres "E2E ..." que borra el
// globalTeardown) y cada total se compara con lo calculado a mano. Los vencidos (que necesitan entregas de hace días) se simulan con page.route.
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { API, conAuth, entrarComoAdmin, hayCredenciales, hayRepartidor, loginApi, repartidor } from './credenciales.js';
import { crearClienteApi, crearRutaApi, json } from './datosClientes.js';
import { crearProductoApi } from './datosInventario.js';
import { pedidoEntregado, prepararRuta, tokenAdmin } from './datosCobros.js';
import { textoDePdf } from './datosDespachos.js';
import { formatearDia, formatearMoneda, hoyLocalISO } from '../../src/utils/formato.js';
import { sumarDias } from '../../src/utils/despachos.js';

test.describe.configure({ mode: 'serial' });

const hoy = hoyLocalISO();
const centavos = (n) => Math.round(Number(n) * 100);
const fila = (zona, texto) => zona.getByRole('row').filter({ hasText: texto });
const tarjeta = (page, titulo) => page.getByRole('link').filter({ has: page.getByRole('heading', { name: titulo }) });
const celda = (f, i) => f.getByRole('cell').nth(i);
const pestana = (page, nombre) => page.getByRole('tab', { name: nombre });
const tabla = (page, nombre) => page.getByRole('table', { name: nombre });

// Datos que crea W136 y usan las demás pruebas.
const d = {};

/** GET con el token del administrador; devuelve la ficha de data. */
async function getApi(request, token, ruta) {
  const r = await request.get(`${API}${ruta}`, conAuth(token));
  const cuerpo = await r.json();
  if (!cuerpo.ok) throw new Error(`GET ${ruta} falló (${r.status()} ${cuerpo.codigo}).`);
  return cuerpo.data;
}

test.describe('Reportes (RF-45 a RF-50, CA-08)', () => {
  test.skip(!hayCredenciales || !hayRepartidor, 'Faltan credenciales de prueba (E2E_* o .env del backend).');

  test('W136 (RF-50): el inicio muestra las 4 tarjetas con lo vendido y lo por cobrar', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const antes = await getApi(request, token, '/reportes/inicio');

    // Ruta con 2 tiendas: A sin plazo (crédito 10 x $10 y contado 3 x $10), B con plazo de 15 días (crédito 5 x $10).
    const base = await prepararRuta(request, token, { limite: 500 });
    const tiendaB = await crearClienteApi(request, token, { ruta_id: base.ruta.id, limite_credito: 500, plazo_credito_dias: 15 });
    const pedidoA1 = await pedidoEntregado(request, token, base, { tipo_pago: 'credito', cantidad: 10 });
    await pedidoEntregado(request, token, base, { tipo_pago: 'contado', cantidad: 3 });
    const pedidoB = await pedidoEntregado(request, token, { ...base, tienda: tiendaB }, { tipo_pago: 'credito', cantidad: 5 });
    Object.assign(d, { ...base, tiendaA: base.tienda, tiendaB, pedidoA1, pedidoB });

    await entrarComoAdmin(page, request, '/');
    await expect(page.getByRole('heading', { name: /^Bienvenido/ })).toBeVisible();
    const ventas = tarjeta(page, 'Ventas de hoy');
    await expect(ventas).toContainText(formatearMoneda((centavos(antes.ventas_hoy.total) + 18000) / 100));
    await expect(ventas).toContainText(`${antes.ventas_hoy.pedidos + 3} entregas`);
    const cobrar = tarjeta(page, 'Total por cobrar');
    await expect(cobrar).toContainText(formatearMoneda((centavos(antes.por_cobrar.total) + 15000) / 100));
    await expect(cobrar).toContainText(`Exigible ${formatearMoneda((centavos(antes.por_cobrar.exigible) + 15000) / 100)}`);
    await expect(cobrar).toContainText('Vencido');
    await expect(tarjeta(page, 'Pedidos pendientes')).toContainText('por despachar');
    await expect(tarjeta(page, 'Stock bajo')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Gestionar productos' })).toBeVisible();

    // La tarjeta de ventas lleva al reporte del día; "Actualizar" vuelve a pedir el resumen.
    const pedida = page.waitForRequest((r) => /\/api\/reportes\/inicio$/.test(r.url()));
    await page.getByRole('button', { name: 'Actualizar' }).click();
    await pedida;
    await ventas.click();
    await expect(page).toHaveURL(new RegExp(`/reportes\\?tipo=ventas&agrupar=tienda&desde=${hoy}&hasta=${hoy}$`));
    await expect(tabla(page, 'Ventas por tienda')).toBeVisible();
  });

  test('W137 (RF-45, CA-08): ventas por tienda, ruta y producto con los totales exactos de la ruta E2E', async ({ page, request }) => {
    await entrarComoAdmin(page, request, `/reportes?tipo=ventas&agrupar=tienda&ruta_id=${d.ruta.id}&desde=${hoy}&hasta=${hoy}`);
    const t = tabla(page, 'Ventas por tienda');
    const a = fila(t, d.tiendaA.nombre);
    await expect(a).toBeVisible();
    // Columnas: Tienda, Ruta, Pedidos, Contado, Crédito, Total
    await expect(celda(a, 2)).toHaveText('2');
    await expect(celda(a, 3)).toContainText(formatearMoneda(30));
    await expect(celda(a, 4)).toContainText(formatearMoneda(100));
    await expect(celda(a, 5)).toContainText(formatearMoneda(130));
    const b = fila(t, d.tiendaB.nombre);
    await expect(celda(b, 2)).toHaveText('1');
    await expect(celda(b, 5)).toContainText(formatearMoneda(50));
    const total = t.locator('tfoot tr');
    // El pie lleva "Total" como encabezado de fila; sus celdas son Pedidos, Contado, Crédito y Total.
    await expect(celda(total, 0)).toHaveText('3');
    await expect(celda(total, 1)).toContainText(formatearMoneda(30));
    await expect(celda(total, 2)).toContainText(formatearMoneda(150));
    await expect(celda(total, 3)).toContainText(formatearMoneda(180));

    // Una tienda: solo su fila.
    await page.getByLabel('Tienda', { exact: true }).selectOption({ label: d.tiendaB.nombre });
    await expect(page).toHaveURL(new RegExp(`cliente_id=${d.tiendaB.id}`));
    await expect(fila(t, d.tiendaA.nombre)).toHaveCount(0);
    await expect(celda(t.locator('tfoot tr'), 3)).toContainText(formatearMoneda(50));
    await page.getByLabel('Tienda', { exact: true }).selectOption({ label: 'Todas' });

    // Por ruta: 2 tiendas, 3 pedidos, $180.
    await page.getByLabel('Agrupar').selectOption('ruta');
    const porRuta = tabla(page, 'Ventas por ruta');
    const r = fila(porRuta, d.ruta.nombre);
    await expect(celda(r, 1)).toHaveText('2');
    await expect(celda(r, 2)).toHaveText('3');
    await expect(celda(r, 5)).toContainText(formatearMoneda(180));

    // Por producto: 18 unidades, 3 pedidos, $180; la categoría solo aparece aquí.
    await page.getByLabel('Agrupar').selectOption('producto');
    const porProducto = tabla(page, 'Ventas por producto');
    const p = fila(porProducto, d.producto.nombre);
    await expect(celda(p, 2)).toHaveText(/^18 /);
    await expect(celda(p, 3)).toHaveText('3');
    await expect(celda(p, 4)).toContainText(formatearMoneda(180));
    await page.getByLabel('Categoría').selectOption(String(d.producto.categoria_id));
    await expect(fila(porProducto, d.producto.nombre)).toBeVisible();
    await page.getByLabel('Agrupar').selectOption('tienda');
    await expect(page.getByLabel('Categoría')).toHaveCount(0);
    await expect(page).not.toHaveURL(/categoria_id/);
  });

  test('W138 (RF-48): más vendidos muestra el producto E2E con su cantidad y monto, y el criterio cambia el orden', async ({ page, request }) => {
    await entrarComoAdmin(page, request, `/reportes?tipo=mas-vendidos&desde=${hoy}&hasta=${hoy}&limite=50`);
    await expect(pestana(page, 'Más vendidos')).toHaveAttribute('aria-selected', 'true');
    const t = tabla(page, 'Productos más vendidos');
    const p = fila(t, d.producto.nombre);
    await expect(p).toBeVisible();
    // Columnas: #, Producto, Categoría, Cantidad, Pedidos, Monto
    await expect(celda(p, 3)).toHaveText(/^18 /);
    await expect(celda(p, 4)).toHaveText('3');
    await expect(celda(p, 5)).toContainText(formatearMoneda(180));
    await page.getByLabel('Ordenar por').selectOption('cantidad');
    await expect(page).toHaveURL(/criterio=cantidad/);
    await expect(fila(t, d.producto.nombre)).toBeVisible();
    await expect(t.locator('tfoot')).toContainText('Total');
  });

  test('W139 (RF-46): stock actual con estado, valor del inventario y solo stock bajo', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    // Segundo producto de la categoría: mínimo 100 con 10 en stock -> "Stock bajo".
    d.bajo = await crearProductoApi(request, token, {
      categoria: { id: d.producto.categoria_id },
      unidad: { id: d.producto.unidad_id },
      stock_minimo: 100,
      stock_inicial: 10,
    });

    await entrarComoAdmin(page, request, `/reportes?tipo=stock&categoria_id=${d.producto.categoria_id}`);
    await expect(pestana(page, 'Stock actual')).toHaveAttribute('aria-selected', 'true');
    const t = tabla(page, 'Stock actual de los productos');
    // Columnas: Producto, Categoría, Stock vendible, Mínimo, Estado, Precio, Valor, Próximo vencimiento
    const normal = fila(t, d.producto.nombre);
    await expect(celda(normal, 2)).toHaveText(/^32 /); // 50 - 18 vendidas
    await expect(celda(normal, 4)).toHaveText('Normal');
    await expect(celda(normal, 6)).toContainText(formatearMoneda(320));
    const bajo = fila(t, d.bajo.nombre);
    await expect(celda(bajo, 2)).toHaveText(/^10 /);
    await expect(celda(bajo, 4)).toHaveText('Stock bajo');
    await expect(celda(bajo, 6)).toContainText(formatearMoneda(100));
    await expect(t.locator('tfoot')).toContainText(formatearMoneda(420));
    await expect(page.getByLabel('Resumen del stock')).toContainText('2 productos · 0 agotados · 1 con stock bajo');

    // La casilla depende de la URL: se hace clic y se espera el cambio (check() lo exige al instante).
    await page.getByLabel('Solo stock bajo').click();
    await expect(page.getByLabel('Solo stock bajo')).toBeChecked();
    await expect(page).toHaveURL(/solo_bajo=true/);
    await expect(fila(t, d.producto.nombre)).toHaveCount(0);
    await expect(fila(t, d.bajo.nombre)).toBeVisible();

    await page.getByLabel('Solo stock bajo').click();
    await expect(page.getByLabel('Solo stock bajo')).not.toBeChecked();
    await page.getByLabel('Buscar producto').fill(d.bajo.nombre);
    await expect(page).toHaveURL(/buscar=/);
    await expect(fila(t, d.producto.nombre)).toHaveCount(0);
    await expect(fila(t, d.bajo.nombre)).toBeVisible();
  });

  test('W140 (RF-47, D7-7 B): cuentas por cobrar con plazo, fecha de vencimiento y antigüedad', async ({ page, request }) => {
    const limiteB = sumarDias(hoy, 15);
    await entrarComoAdmin(page, request, `/reportes?tipo=cuentas&buscar=${encodeURIComponent(d.tiendaB.nombre)}`);
    await expect(pestana(page, 'Cuentas por cobrar')).toHaveAttribute('aria-selected', 'true');
    const t = tabla(page, 'Cuentas por cobrar por tienda');
    // Columnas: Tienda, Ruta, Plazo, Saldo, Exigible, Vencido, Vence, Estado
    const b = fila(t, d.tiendaB.nombre);
    await expect(celda(b, 2)).toHaveText('15 días');
    await expect(celda(b, 3)).toContainText(formatearMoneda(50));
    await expect(celda(b, 4)).toContainText(formatearMoneda(50));
    await expect(celda(b, 5)).toContainText(formatearMoneda(0));
    await expect(celda(b, 6)).toHaveText(formatearDia(limiteB));
    await expect(celda(b, 7)).toHaveText('Al día');
    const antig = tabla(page, 'Antigüedad de la deuda exigible');
    await expect(fila(antig, 'Al día')).toContainText(formatearMoneda(50));
    await expect(antig.locator('tfoot')).toContainText(formatearMoneda(50));

    // Tienda A: sin plazo, no tiene fecha de vencimiento.
    await page.getByLabel('Buscar tienda').fill(d.tiendaA.nombre);
    const a = fila(t, d.tiendaA.nombre);
    await expect(celda(a, 2)).toHaveText('Sin plazo');
    await expect(celda(a, 3)).toContainText(formatearMoneda(100));
    await expect(celda(a, 6)).toHaveText('—');
    await expect(fila(antig, 'Sin plazo')).toContainText(formatearMoneda(100));

    // El enlace de la tienda abre su cuenta; ahí cada pedido con saldo muestra su vencimiento y el plazo sale en el crédito.
    await page.getByLabel('Buscar tienda').fill(d.tiendaB.nombre);
    await page.getByRole('link', { name: d.tiendaB.nombre }).click();
    await expect(page).toHaveURL(new RegExp(`/cobros/tiendas/${d.tiendaB.id}$`));
    const pedidos = tabla(page, 'Pedidos con saldo pendiente');
    const p = fila(pedidos, d.pedidoB.numero);
    await expect(p).toContainText(formatearDia(limiteB));
    await expect(p).toContainText('Al día');
    await expect(page.locator('.resumen-credito')).toContainText('Plazo de pago');
    await expect(page.locator('.resumen-credito')).toContainText('15 días');

    // Lo mismo en la lista de cuentas por cobrar del Módulo 6.
    await page.goto(`/cobros?buscar=${encodeURIComponent(d.tiendaB.nombre)}`);
    const cuentas = tabla(page, 'Cuentas por cobrar por tienda');
    await expect(cuentas.getByRole('columnheader', { name: 'Vence' })).toBeVisible();
    await expect(fila(cuentas, d.tiendaB.nombre)).toContainText(formatearDia(limiteB));
  });

  test('W141 (D7-7 B): una deuda vencida se marca "Vencido hace N días" en el reporte, la cuenta, la lista y el inicio (respuestas simuladas)', async ({ page, request }) => {
    const limite = sumarDias(hoy, -12);
    const item = {
      cliente_id: d.tiendaB.id, cliente_nombre: d.tiendaB.nombre, cliente_estado: 'activo', ruta_id: d.ruta.id, ruta_nombre: d.ruta.nombre,
      saldo_pendiente: 50, saldo_exigible: 50, saldo_por_entregar: 0, plazo_credito_dias: 15, saldo_vencido: 50, dias_vencido_max: 12,
      antiguedad: { sin_plazo: 0, al_dia: 0, de_1_a_15: 50, de_16_a_30: 0, mas_de_30: 0 },
      pedidos: [{ pedido_id: d.pedidoB.id, numero: d.pedidoB.numero, fecha_entrega: sumarDias(hoy, -27), plazo_credito_dias: 15, saldo: 50, fecha_limite: limite, dias_vencido: 12, tramo: 'de_1_a_15' }],
    };
    const cuerpo = {
      ok: true,
      data: {
        filtros: {}, items: [item],
        resumen: { tiendas: 1, total_por_cobrar: 50, total_exigible: 50, total_vencido: 50 },
        antiguedad: { sin_plazo: 0, al_dia: 0, de_1_a_15: 50, de_16_a_30: 0, mas_de_30: 0 },
      },
    };
    await page.route(/\/api\/reportes\/cuentas-por-cobrar(\?|$)/, (r) => r.fulfill(json(cuerpo)));
    await page.route(/\/api\/reportes\/inicio$/, (r) =>
      r.fulfill(json({
        ok: true,
        data: {
          fecha: hoy, ventas_hoy: { pedidos: 0, total: 0 }, pedidos: { pendientes: 0, despachados: 0 },
          stock_bajo: { cantidad: 0, criticos: [] }, por_cobrar: { total: 50, exigible: 50, vencido: 50, tiendas: 1 },
        },
      })),
    );

    await entrarComoAdmin(page, request, '/reportes?tipo=cuentas');
    const f = fila(tabla(page, 'Cuentas por cobrar por tienda'), d.tiendaB.nombre);
    await expect(celda(f, 5)).toContainText(formatearMoneda(50));
    await expect(celda(f, 6)).toHaveText(formatearDia(limite));
    await expect(celda(f, 7)).toHaveText('Vencido hace 12 días');
    await expect(fila(tabla(page, 'Antigüedad de la deuda exigible'), 'Vencido de 1 a 15 días')).toContainText(formatearMoneda(50));
    await expect(tabla(page, 'Cuentas por cobrar por tienda').locator('tfoot')).toContainText(formatearMoneda(50));

    await page.goto(`/cobros/tiendas/${d.tiendaB.id}`);
    await expect(fila(tabla(page, 'Pedidos con saldo pendiente'), d.pedidoB.numero)).toContainText('Vencido hace 12 días');
    await page.goto(`/cobros?buscar=${encodeURIComponent(d.tiendaB.nombre)}`);
    await expect(fila(tabla(page, 'Cuentas por cobrar por tienda'), d.tiendaB.nombre)).toContainText('Vencido hace 12 días');

    await page.goto('/');
    await expect(tarjeta(page, 'Total por cobrar')).toContainText(`Vencido ${formatearMoneda(50)}`);
    await expect(tarjeta(page, 'Ventas de hoy')).toContainText('Aún no hay ventas hoy');
    await expect(tarjeta(page, 'Stock bajo')).toContainText('Todo el stock está sobre el mínimo');
  });

  test('W142 (RF-49): Descargar PDF baja el archivo con el nombre del backend y su contenido de cada reporte', async ({ page, request }) => {
    await entrarComoAdmin(page, request, `/reportes?tipo=ventas&agrupar=tienda&ruta_id=${d.ruta.id}&desde=${hoy}&hasta=${hoy}`);
    await expect(fila(tabla(page, 'Ventas por tienda'), d.tiendaA.nombre)).toBeVisible();

    async function bajar() {
      const descarga = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Descargar PDF' }).click();
      const archivo = await descarga;
      const buffer = readFileSync(await archivo.path());
      expect(buffer.subarray(0, 5).toString('latin1')).toBe('%PDF-');
      return { nombre: archivo.suggestedFilename(), texto: textoDePdf(buffer) };
    }

    const ventas = await bajar();
    expect(ventas.nombre).toBe(`reporte-ventas-tienda-${hoy}_${hoy}.pdf`);
    expect(ventas.texto).toContain(d.tiendaA.nombre);
    expect(ventas.texto).toContain(d.tiendaB.nombre);

    await pestana(page, 'Más vendidos').click();
    await expect(tabla(page, 'Productos más vendidos')).toBeVisible();
    expect((await bajar()).nombre).toBe(`reporte-mas-vendidos-${hoy}_${hoy}.pdf`);

    await pestana(page, 'Stock actual').click();
    await expect(tabla(page, 'Stock actual de los productos')).toBeVisible();
    expect((await bajar()).nombre).toBe(`reporte-stock-${hoy}.pdf`);

    await pestana(page, 'Cuentas por cobrar').click();
    await expect(tabla(page, 'Cuentas por cobrar por tienda')).toBeVisible();
    expect((await bajar()).nombre).toBe(`reporte-cuentas-por-cobrar-${hoy}.pdf`);
  });

  test('W143: si el PDF falla se avisa con un mensaje claro y el botón vuelve a estar disponible', async ({ page, request }) => {
    await page.route(/\/api\/reportes\/stock\/pdf/, (r) =>
      r.fulfill(json({ ok: false, codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor.' }, 500)),
    );
    await entrarComoAdmin(page, request, '/reportes?tipo=stock');
    await expect(tabla(page, 'Stock actual de los productos')).toBeVisible();
    await page.getByRole('button', { name: 'Descargar PDF' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Descargar PDF' })).toBeEnabled();
  });

  test('W144 (RNF-01): el repartidor y quien no inició sesión no acceden a ningún reporte', async ({ request }) => {
    const sesion = await loginApi(request, repartidor, 'movil');
    const rutas = [
      '/reportes/inicio', '/reportes/ventas?agrupar=tienda', '/reportes/mas-vendidos', '/reportes/stock', '/reportes/cuentas-por-cobrar',
      '/reportes/ventas/pdf?agrupar=tienda', '/reportes/stock/pdf',
    ];
    for (const ruta of rutas) {
      const r = await request.get(`${API}${ruta}`, conAuth(sesion.token));
      expect(r.status(), ruta).toBe(403);
      expect((await r.json()).codigo).toBe('ACCESO_DENEGADO');
      expect((await request.get(`${API}${ruta}`)).status(), `${ruta} sin sesión`).toBe(401);
    }
  });

  test('W145: pestañas accesibles, atajos de fecha, filtros que sobreviven a recargar y errores claros', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const rutaVacia = await crearRutaApi(request, token);
    await entrarComoAdmin(page, request, '/reportes');
    await expect(page).toHaveTitle('Reportes | DistriGO');
    await expect(page.getByRole('link', { name: 'Reportes', exact: true })).toHaveAttribute('aria-current', 'page');

    // Pestañas con roles ARIA y teclado.
    await expect(page.getByRole('tablist', { name: 'Tipo de reporte' })).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(4);
    await expect(pestana(page, 'Ventas')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tabpanel')).toBeVisible();
    await pestana(page, 'Ventas').focus();
    await page.keyboard.press('ArrowRight');
    await expect(pestana(page, 'Más vendidos')).toHaveAttribute('aria-selected', 'true');
    await expect(pestana(page, 'Más vendidos')).toBeFocused();
    await expect(page).toHaveURL(/tipo=mas-vendidos/);
    await page.keyboard.press('End');
    await expect(pestana(page, 'Cuentas por cobrar')).toHaveAttribute('aria-selected', 'true');
    await pestana(page, 'Ventas').click();
    await expect(page).not.toHaveURL(/tipo=/);

    // Atajos: Hoy, Esta semana, Este mes (por defecto) y Mes anterior.
    const mes = `${hoy.slice(0, 7)}-01`;
    await expect(page.getByLabel('Desde')).toHaveValue(mes);
    await expect(page.getByLabel('Hasta')).toHaveValue(hoy);
    await page.getByRole('button', { name: 'Hoy' }).click();
    await expect(page).toHaveURL(new RegExp(`desde=${hoy}&hasta=${hoy}`));
    await expect(page.getByRole('button', { name: 'Hoy' })).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(page.getByLabel('Desde')).toHaveValue(hoy);
    await page.getByRole('button', { name: 'Mes anterior' }).click();
    const finAnterior = sumarDias(mes, -1);
    await expect(page.getByLabel('Hasta')).toHaveValue(finAnterior);
    await expect(page.getByLabel('Desde')).toHaveValue(`${finAnterior.slice(0, 7)}-01`);

    // Sin ventas en ese filtro: mensaje de vacío (la ruta es nueva y no tiene entregas).
    await page.getByRole('button', { name: 'Hoy' }).click();
    await page.getByLabel('Ruta').selectOption({ label: rutaVacia.nombre });
    await expect(page.getByText('No hay ventas en este período con esos filtros.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Descargar PDF' })).toBeEnabled();

    // Rango inválido: se explica y no se pide el reporte.
    await page.getByLabel('Desde').fill(sumarDias(hoy, -400));
    await expect(page.getByText('El rango no puede superar 366 días.').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Descargar PDF' })).toBeDisabled();
    await page.getByRole('button', { name: 'Limpiar filtros' }).click();
    await expect(page.getByLabel('Desde')).toHaveValue(mes);
  });

  test('W146: un error de validación del backend sale junto al campo y un fallo del servidor permite reintentar', async ({ page, request }) => {
    let peticiones = 0;
    await page.route(/\/api\/reportes\/ventas\?/, (r) => {
      peticiones += 1;
      if (peticiones === 1) {
        return r.fulfill(json({ ok: false, codigo: 'VALIDACION', mensaje: 'Datos inválidos.', errores: [{ campo: 'ruta_id', mensaje: 'La ruta indicada no es válida.' }] }, 400));
      }
      if (peticiones === 2) return r.fulfill(json({ ok: false, codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor.' }, 500));
      return r.continue();
    });
    await entrarComoAdmin(page, request, '/reportes?tipo=ventas&ruta_id=999999');
    await expect(page.getByText('La ruta indicada no es válida.').first()).toBeVisible();
    await expect(page.getByLabel('Ruta')).toHaveAttribute('aria-invalid', 'true');
    await page.getByLabel('Ruta').selectOption('');
    await expect(page.getByRole('alert')).toContainText('El servicio no está disponible');
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(tabla(page, 'Ventas por tienda')).toBeVisible();
  });

  test('W148 (D7-7 B): la cuenta de una tienda con nombre largo (más de 100 caracteres) muestra "Vence" pidiendo el reporte por cliente_id', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const nombre = `E2E Tienda nombre largo ${Date.now().toString(36)} `.padEnd(115, 'x');
    const tienda = await crearClienteApi(request, token, { nombre, ruta_id: d.ruta.id, limite_credito: 500, plazo_credito_dias: 10 });
    const pedido = await pedidoEntregado(request, token, { ...d, tienda }, { tipo_pago: 'credito', cantidad: 2 });

    const pedida = page.waitForRequest((r) => /\/api\/reportes\/cuentas-por-cobrar\?/.test(r.url()));
    await entrarComoAdmin(page, request, `/cobros/tiendas/${tienda.id}`);
    const url = new URL((await pedida).url());
    expect(url.searchParams.get('cliente_id')).toBe(String(tienda.id));
    expect(url.searchParams.has('buscar')).toBe(false);
    const p = fila(tabla(page, 'Pedidos con saldo pendiente'), pedido.numero);
    await expect(p).toContainText(formatearDia(sumarDias(hoy, 10)));
    await expect(p).toContainText('Al día');
  });

  test('W147 (D7-7 B): el plazo de pago se escribe al crear y editar la tienda, se valida y sale en su ficha', async ({ page, request }) => {
    await entrarComoAdmin(page, request, '/tiendas');
    const nombre = `E2E Tienda Plazo ${Date.now().toString(36)}`;
    await page.getByRole('button', { name: 'Nueva tienda' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Nueva tienda' });
    await expect(dialogo.getByLabel('Plazo de pago (días)')).toHaveValue('0');
    await dialogo.getByLabel('Nombre de la tienda').fill(nombre);
    await dialogo.getByLabel('Persona de contacto').fill('Ana Prueba');
    await dialogo.getByLabel('Teléfono').fill('0991234567');
    await dialogo.getByLabel('Dirección').fill('Av. Prueba 123');
    await dialogo.getByLabel('Límite de crédito (USD)').fill('100');

    // 100 días no se envía.
    let envios = 0;
    page.on('request', (q) => {
      if (q.method() === 'POST' && /\/clientes$/.test(q.url())) envios += 1;
    });
    await dialogo.getByLabel('Plazo de pago (días)').fill('91');
    await dialogo.getByRole('button', { name: 'Crear tienda' }).click();
    await expect(dialogo.getByText('El plazo no puede superar 90 días.')).toBeVisible();
    await dialogo.getByLabel('Plazo de pago (días)').fill('');
    await dialogo.getByRole('button', { name: 'Crear tienda' }).click();
    await expect(dialogo.getByText(/Indique el plazo de pago/)).toBeVisible();
    expect(envios).toBe(0);

    await dialogo.getByLabel('Plazo de pago (días)').fill('20');
    const crear = page.waitForRequest((r) => r.method() === 'POST' && /\/clientes$/.test(r.url()));
    await dialogo.getByRole('button', { name: 'Crear tienda' }).click();
    expect((await crear).postDataJSON().plazo_credito_dias).toBe(20);
    await expect(page.getByText('Tienda creada')).toBeVisible();

    await page.getByLabel('Buscar por nombre, contacto, teléfono o ruta').fill(nombre);
    await expect(page.getByText('1 tienda', { exact: true })).toBeVisible(); // la lista ya se filtró
    await page.getByRole('link', { name: nombre }).click();
    await expect(page).toHaveURL(/\/tiendas\/\d+$/);
    await expect(page.locator('.resumen-credito')).toContainText('Plazo de pago');
    await expect(page.locator('.resumen-credito')).toContainText('20 días');

    await page.getByRole('button', { name: 'Editar' }).click();
    const edicion = page.getByRole('dialog', { name: 'Editar tienda' });
    await expect(edicion.getByLabel('Plazo de pago (días)')).toHaveValue('20');
    await edicion.getByLabel('Plazo de pago (días)').fill('0');
    const guardar = page.waitForRequest((r) => r.method() === 'PUT' && /\/clientes\/\d+$/.test(r.url()));
    await edicion.getByRole('button', { name: 'Guardar cambios' }).click();
    expect((await guardar).postDataJSON()).toEqual({ plazo_credito_dias: 0 });
    await expect(page.getByText('Tienda actualizada')).toBeVisible();
    await expect(page.locator('.resumen-credito')).toContainText('Sin plazo');
  });
});
