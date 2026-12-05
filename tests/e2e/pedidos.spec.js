import { test, expect } from '@playwright/test';
import {
  API,
  asegurarRepartidor,
  conAuth,
  entrarComoAdmin,
  hayCredenciales,
  hayRepartidor,
  iniciarSesionUI,
  loginApi,
  repartidor,
} from './credenciales.js';
import { estadoClienteApi, json, tiendaSimulada } from './datosClientes.js';
import { crearPedidoApi, detalleSimulado, dinero, pedidoSimulado, prepararDatos } from './datosPedidos.js';

const RUTA_PEDIDOS = /\/api\/pedidos(\?.*)?$/;
const RUTA_CLIENTES = /\/api\/clientes(\?.*)?$/;

const tiendaActiva = tiendaSimulada({ id: 501, nombre: 'E2E Tienda Activa' });
const tiendaInactiva = tiendaSimulada({ id: 502, nombre: 'E2E Tienda Cerrada', estado: 'inactivo' });

/** Simula la lista paginada: total de pedidos y registro de las consultas recibidas. */
async function simularLista(page, { total = 0, peticiones = [], fabricar = (n) => pedidoSimulado(n) } = {}) {
  await page.route(RUTA_CLIENTES, (r) => r.fulfill(json({ ok: true, data: [tiendaActiva, tiendaInactiva] })));
  await page.route(RUTA_PEDIDOS, (r) => {
    const q = Object.fromEntries(new URL(r.request().url()).searchParams);
    peticiones.push(q);
    const pagina = Number(q.pagina || 1);
    const limite = Number(q.limite || 20);
    const inicio = (pagina - 1) * limite;
    const items = Array.from({ length: Math.max(0, Math.min(limite, total - inicio)) }, (_, i) => fabricar(inicio + i + 1));
    return r.fulfill(json({ ok: true, data: { items, total, pagina, limite } }));
  });
  return peticiones;
}

test.describe('Lista de pedidos (RF-31)', () => {
  test.skip(!hayCredenciales, 'Faltan credenciales de prueba (E2E_* o .env del backend).');

  test('W83: /pedidos sin sesión lleva al login y, tras entrar, vuelve a /pedidos', async ({ page }) => {
    await page.goto('/pedidos');
    await expect(page).toHaveURL(/\/login$/);
    await iniciarSesionUI(page);
    await expect(page).toHaveURL(/\/pedidos$/);
    await expect(page.getByRole('link', { name: 'Nuevo pedido' })).toBeVisible();
  });

  test('W84: el menú lleva a Pedidos con título y botón "Nuevo pedido"', async ({ page, request }) => {
    await simularLista(page, { total: 1 });
    await entrarComoAdmin(page, request);
    const barra = page.getByRole('navigation', { name: 'Principal' });
    await barra.getByRole('link', { name: 'Pedidos' }).click();
    await expect(page).toHaveURL(/\/pedidos$/);
    await expect(page).toHaveTitle('Pedidos | DistriGO');
    await expect(page.getByRole('heading', { name: 'Pedidos', level: 1 })).toBeVisible();
    await expect(barra.getByRole('link', { name: 'Pedidos' })).toHaveAttribute('aria-current', 'page');
    const nuevo = page.getByRole('link', { name: 'Nuevo pedido' });
    await expect(nuevo).toHaveAttribute('href', '/pedidos/nuevo');
    const tabla = page.getByRole('table', { name: 'Lista de pedidos' });
    await expect(tabla.getByRole('columnheader')).toHaveText(['Número', 'Fecha', 'Tienda', 'Pago', 'Estado', 'Total', 'Creado por']);
    const f = tabla.getByRole('row').nth(1);
    await expect(f.getByRole('link', { name: 'PED-009001' })).toHaveAttribute('href', '/pedidos/9001');
    await expect(f.getByRole('link', { name: 'E2E Tienda Activa' })).toHaveAttribute('href', '/tiendas/501');
    await expect(f).toContainText('01/11/2026'); // sin desfase de zona horaria
    await expect(f).toContainText('Contado');
    await expect(f).toContainText('Pendiente');
    await expect(f).toContainText(/\$\s?12,50/);
    await expect(f).toContainText('Admin Simulado');
    await nuevo.click();
    await expect(page).toHaveURL(/\/pedidos\/nuevo$/);
  });

  test('W92: filtros en la URL y en la consulta, paginación y aviso desde > hasta', async ({ page, request }) => {
    const peticiones = [];
    await simularLista(page, { total: 45, peticiones });
    await entrarComoAdmin(page, request, '/pedidos');
    await expect(page.getByRole('table', { name: 'Lista de pedidos' })).toBeVisible();
    await expect(page.getByText('45 pedidos')).toBeVisible();
    expect(peticiones.at(-1)).toMatchObject({ pagina: '1', limite: '20' });
    await expect(page.getByText('Página 1 de 3')).toBeVisible();

    // La lista de tiendas incluye las inactivas.
    await expect(page.getByLabel('Tienda').locator('option')).toHaveText(['Todas', 'E2E Tienda Activa', 'E2E Tienda Cerrada (inactiva)']);

    // Paginación.
    await page.getByRole('button', { name: 'Página siguiente' }).click();
    await expect(page).toHaveURL(/pagina=2/);
    await expect(page.getByText('Página 2 de 3')).toBeVisible();
    expect(peticiones.at(-1).pagina).toBe('2');

    // Filtrar reinicia la página y se refleja en URL y consulta.
    await page.getByLabel('Estado').selectOption('pendiente');
    await expect(page).toHaveURL(/estado=pendiente/);
    await expect(page).not.toHaveURL(/pagina=/);
    await page.getByLabel('Tienda').selectOption({ label: 'E2E Tienda Cerrada (inactiva)' });
    await expect(page).toHaveURL(/cliente_id=502/);
    // Cada cambio espera a que la consulta lo refleje antes del siguiente (el doble cambio simultáneo se prueba en W92c).
    const consultaCon = (extra) => () => peticiones.some((q) => Object.entries(extra).every(([k, v]) => q[k] === v));
    await page.getByLabel('Tipo de pago').selectOption('credito');
    await expect(page).toHaveURL(/tipo_pago=credito/);
    await expect.poll(consultaCon({ tipo_pago: 'credito', cliente_id: '502', estado: 'pendiente' })).toBe(true);
    await page.getByLabel('Desde').fill('2026-11-01');
    await expect(page).toHaveURL(/desde=2026-11-01/);
    await expect.poll(consultaCon({ tipo_pago: 'credito', desde: '2026-11-01' })).toBe(true);
    await page.getByLabel('Hasta').fill('2026-11-30');
    await expect(page).toHaveURL(/hasta=2026-11-30/);
    // Se comprueba que alguna consulta lleve todos los filtros (las intermedias pueden llegar en otro orden).
    const completa = {
      estado: 'pendiente',
      cliente_id: '502',
      tipo_pago: 'credito',
      desde: '2026-11-01',
      hasta: '2026-11-30',
      pagina: '1',
    };
    await expect
      .poll(() => peticiones.some((q) => Object.entries(completa).every(([k, v]) => q[k] === v)))
      .toBe(true);

    // desde > hasta: aviso visible y sin petición.
    const antes = peticiones.length;
    await page.getByLabel('Desde').fill('2026-12-15');
    await expect(page.getByText('La fecha "Desde" no puede ser posterior a "Hasta".')).toBeVisible();
    // Sin esperas arbitrarias: una petición centinela pasa por el mismo manejador; si antes no hubo otras, no se consultó.
    await expect(page.getByText('Corrija el rango de fechas para ver los pedidos.')).toBeVisible();
    await page.evaluate((url) => fetch(url, { mode: 'no-cors' }).catch(() => null), `${API}/pedidos?centinela=1`);
    expect(peticiones.slice(antes).map((q) => q.centinela)).toEqual(['1']);

    // Limpiar quita todo de la URL.
    await page.getByRole('button', { name: 'Limpiar filtros' }).click();
    await expect(page).toHaveURL(/\/pedidos$/);
    const reales = () => peticiones.filter((q) => !q.centinela);
    await expect.poll(() => reales().at(-1).estado ?? '').toBe('');
    expect(Object.keys(reales().at(-1)).sort()).toEqual(['limite', 'pagina']);
  });

  test('W92c: dos filtros cambiados antes del render no se pisan en la URL ni en la consulta', async ({ page, request }) => {
    const peticiones = [];
    await simularLista(page, { total: 45, peticiones });
    await entrarComoAdmin(page, request, '/pedidos');
    await expect(page.getByText('45 pedidos')).toBeVisible();
    // Dos cambios en la misma tarea, antes de que React renderice el primero.
    await page.evaluate(() => {
      const poner = (nombre, valor) => {
        const el = document.querySelector(`select[name="${nombre}"]`);
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, valor);
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };
      poner('estado', 'pendiente');
      poner('tipo_pago', 'credito');
    });
    await expect(page).toHaveURL(/estado=pendiente/);
    await expect(page).toHaveURL(/tipo_pago=credito/);
    await expect.poll(() => peticiones.some((q) => q.estado === 'pendiente' && q.tipo_pago === 'credito')).toBe(true);
  });

  test('W92b: los filtros de la URL se aplican al cargar y los vacíos son claros', async ({ page, request }) => {
    const peticiones = [];
    await simularLista(page, { total: 0, peticiones });
    await entrarComoAdmin(page, request, '/pedidos');
    await expect(page.getByText('Aún no hay pedidos registrados.')).toBeVisible();
    await page.goto('/pedidos?estado=cancelado&cliente_id=501');
    await expect(page.getByText('No hay pedidos con esos filtros.')).toBeVisible();
    await expect(page.getByLabel('Estado')).toHaveValue('cancelado');
    await expect(page.getByLabel('Tienda')).toHaveValue('501');
    expect(peticiones.at(-1)).toMatchObject({ estado: 'cancelado', cliente_id: '501' });
  });

  test('W96: un 503 muestra el error y Reintentar recupera la lista', async ({ page, request }) => {
    const servicio = 'El servicio no está disponible en este momento. Intente más tarde.';
    await page.route(RUTA_CLIENTES, (r) => r.fulfill(json({ ok: true, data: [tiendaActiva] })));
    await page.route(RUTA_PEDIDOS, (r) =>
      r.fulfill(json({ ok: false, codigo: 'BD_NO_DISPONIBLE', mensaje: 'x' }, 503)),
    );
    await entrarComoAdmin(page, request, '/pedidos');
    await expect(page.getByText(servicio)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();

    await page.unroute(RUTA_PEDIDOS);
    await simularLista(page, { total: 1 });
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('button', { name: 'Reintentar' })).toHaveCount(0);
    await expect(page.getByRole('table', { name: 'Lista de pedidos' })).toBeVisible();
  });
});

// --- Nuevo pedido (RF-25 a RF-28, RF-39): usa el backend de pruebas real con datos "E2E ..." ---

async function irANuevo(page, request, consulta = '') {
  await entrarComoAdmin(page, request, `/pedidos/nuevo${consulta}`);
  await expect(page.getByRole('form', { name: 'Nuevo pedido' })).toBeVisible();
}

function contarPost(page) {
  const posts = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && /\/api\/pedidos$/.test(r.url())) posts.push(r.postDataJSON());
  });
  return posts;
}

test.describe('Nuevo pedido (RF-25 a RF-28)', () => {
  test.skip(!hayCredenciales, 'Faltan credenciales de prueba (E2E_* o .env del backend).');
  test.describe.configure({ mode: 'serial' });

  test('W85: pedido de contado con 2 líneas: subtotales y total, y navega a la ficha', async ({ page, request }) => {
    const { tienda, prodA, prodB } = await prepararDatos(request);
    await irANuevo(page, request);
    await expect(page.getByText('Total calculado por el sistema')).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Contado' })).toBeChecked();

    // Una línea vacía al inicio.
    await expect(page.getByLabel('Producto 1')).toBeVisible();
    await expect(page.getByLabel('Producto 2')).toHaveCount(0);

    await page.getByLabel('Tienda').selectOption(String(tienda.id));
    await expect(page.getByRole('region', { name: 'Crédito' })).toContainText(dinero('100,00'));

    await page.getByLabel('Producto 1').selectOption(String(prodA.id));
    await page.getByLabel(/^Cantidad 1/).fill('2');
    await page.getByRole('button', { name: 'Agregar producto' }).click();
    // El producto elegido en la línea 1 queda deshabilitado en la 2.
    await expect(page.getByLabel('Producto 2').locator(`option[value="${prodA.id}"]`)).toBeDisabled();
    await page.getByLabel('Producto 2').selectOption(String(prodB.id));
    await page.getByLabel(/^Cantidad 2/).fill('1.5');
    await expect(page.getByLabel(/^Cantidad 2/)).toHaveAttribute('step', '0.001');
    await expect(page.getByLabel(/^Cantidad 1/)).toHaveAttribute('step', '1');

    await expect(page.getByRole('listitem', { name: 'Línea 1' })).toContainText(dinero('20,00'));
    await expect(page.getByRole('listitem', { name: 'Línea 2' })).toContainText(dinero('5,25'));
    await expect(page.getByTestId('total-pedido')).toContainText(dinero('25,25'));

    const posts = contarPost(page);
    await page.getByRole('button', { name: 'Crear pedido' }).click();
    await expect(page).toHaveURL(/\/pedidos\/\d+$/);
    // Aviso de creación en la ficha; no reaparece al recargar.
    await expect(page.getByRole('status').filter({ hasText: /Pedido PED-\d{6} creado\./ })).toBeVisible();
    await expect(page.getByTestId('total-ficha')).toContainText(dinero('25,25'));
    await page.reload();
    await expect(page.getByRole('heading', { name: /^PED-\d{6}$/ })).toBeVisible();
    await expect(page.getByText(/creado\.$/)).toHaveCount(0);
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({ cliente_id: tienda.id, tipo_pago: 'contado' });
    expect(posts[0].lineas).toEqual([
      { producto_id: prodA.id, cantidad: 2 },
      { producto_id: prodB.id, cantidad: 1.5 },
    ]);
  });

  test('W86: la validación local no envía y marca cada campo', async ({ page, request }) => {
    const { tienda, prodA } = await prepararDatos(request);
    await irANuevo(page, request);
    const posts = contarPost(page);

    await page.getByRole('button', { name: 'Crear pedido' }).click();
    await expect(page.getByText('Seleccione una tienda.')).toBeVisible();
    await expect(page.getByText('Seleccione un producto.')).toBeVisible();
    await expect(page.getByLabel('Tienda')).toHaveAttribute('aria-invalid', 'true');

    await page.getByLabel('Tienda').selectOption(String(tienda.id));
    await page.getByLabel('Producto 1').selectOption(String(prodA.id));
    await page.getByLabel(/^Cantidad 1/).fill('0');
    await page.getByRole('button', { name: 'Crear pedido' }).click();
    await expect(page.locator('.campo__error', { hasText: 'mayor que cero' })).toBeVisible();

    await page.getByLabel(/^Cantidad 1/).fill('1.5');
    await page.getByRole('button', { name: 'Crear pedido' }).click();
    await expect(page.locator('.campo__error', { hasText: 'número entero' })).toBeVisible();
    await expect(page.getByLabel(/^Cantidad 1/)).toHaveAttribute('aria-describedby', /error/);

    await page.waitForTimeout(300);
    expect(posts).toHaveLength(0);
    await expect(page).toHaveURL(/\/pedidos\/nuevo$/);
  });

  test('W87 (CA-03, TP-03): stock insuficiente muestra "Disponible: N" en la línea y no navega', async ({ page, request }) => {
    const { tienda, prodA } = await prepararDatos(request, { stockEntero: 3 });
    await irANuevo(page, request);
    await page.getByLabel('Tienda').selectOption(String(tienda.id));
    await page.getByLabel('Producto 1').selectOption(String(prodA.id));
    await page.getByLabel(/^Cantidad 1/).fill('5');
    // Aviso naranja no bloqueante.
    await expect(page.getByText(/supera el stock disponible/)).toBeVisible();

    await page.getByRole('button', { name: 'Crear pedido' }).click();
    const linea = page.getByRole('listitem', { name: 'Línea 1' });
    await expect(linea.locator('.campo__error')).toContainText(/Disponible: 3 /);
    await expect(page.getByRole('alert')).toContainText('Stock insuficiente. Disponible: 3');
    await expect(page).toHaveURL(/\/pedidos\/nuevo$/);
    await expect(page.getByRole('button', { name: 'Crear pedido' })).toBeEnabled();
  });

  test('W88 (CA-04, TP-04): crédito sobre el límite: alerta con disponible y monto, sin navegar', async ({ page, request }) => {
    const { tienda, prodA } = await prepararDatos(request, { limite: 100, stockEntero: 50 });
    await irANuevo(page, request);
    await page.getByLabel('Tienda').selectOption(String(tienda.id));
    await page.getByRole('radio', { name: 'Crédito' }).check();
    await page.getByLabel('Producto 1').selectOption(String(prodA.id));
    await page.getByLabel(/^Cantidad 1/).fill('15'); // 150 > 100
    await expect(page.getByText(/supera el crédito disponible/)).toBeVisible();

    await page.getByRole('button', { name: 'Crear pedido' }).click();
    const alerta = page.getByRole('alert');
    await expect(alerta).toContainText(dinero('100,00'));
    await expect(alerta).toContainText(dinero('150,00'));
    await expect(alerta).toContainText('Crédito disponible');
    await expect(page).toHaveURL(/\/pedidos\/nuevo$/);

    // Con el monto dentro del límite sí se crea.
    await page.getByLabel(/^Cantidad 1/).fill('5');
    await page.getByRole('button', { name: 'Crear pedido' }).click();
    await expect(page).toHaveURL(/\/pedidos\/\d+$/);
  });

  test('W93: ?cliente_id= preselecciona la tienda activa; una inactiva avisa y no preselecciona', async ({ page, request }) => {
    const { token, tienda } = await prepararDatos(request);
    await irANuevo(page, request, `?cliente_id=${tienda.id}`);
    await expect(page.getByLabel('Tienda')).toHaveValue(String(tienda.id));
    await expect(page.getByRole('region', { name: 'Crédito' })).toBeVisible();

    await estadoClienteApi(request, token, tienda.id, 'inactivo');
    await page.goto(`/pedidos/nuevo?cliente_id=${tienda.id}`);
    await expect(page.getByRole('form', { name: 'Nuevo pedido' })).toBeVisible();
    await expect(page.getByText('La tienda indicada no existe o está inactiva.')).toBeVisible();
    await expect(page.getByLabel('Tienda')).toHaveValue('');
    await expect(page.getByLabel('Tienda').locator('option', { hasText: tienda.nombre })).toHaveCount(0);
  });

  test('Cancelar: sin productos vuelve a /pedidos; con productos pide confirmar', async ({ page, request }) => {
    const { prodA } = await prepararDatos(request);
    await irANuevo(page, request);
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/pedidos$/);

    await page.goto('/pedidos/nuevo');
    await page.getByLabel('Producto 1').selectOption(String(prodA.id));
    await page.getByRole('button', { name: 'Cancelar' }).click();
    const dialogo = page.getByRole('dialog');
    await expect(dialogo).toBeVisible();
    await dialogo.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/pedidos\/nuevo$/);
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Descartar y salir' }).click();
    await expect(page).toHaveURL(/\/pedidos$/);
  });
});

test.describe('Nuevo pedido: no se agregan ni envían líneas vacías', () => {
  test.skip(!hayCredenciales, 'Faltan credenciales de prueba (E2E_* o .env del backend).');

  const producto = (id, nombre) => ({
    id, nombre, estado: 'activo', precio_venta: 2.5, unidad_abreviatura: 'u', permite_decimales: false,
    stock_disponible: 50, stock_vendible: 50,
  });

  test('W86b: "Agregar producto" explica por qué está deshabilitado y las líneas vacías no se envían', async ({ page, request }) => {
    await page.route(/\/api\/clientes(\?.*)?$/, (r) => r.fulfill(json({ ok: true, data: [tiendaActiva] })));
    await page.route(/\/api\/productos(\?.*)?$/, (r) =>
      r.fulfill(json({ ok: true, data: [producto(801, 'E2E Producto Uno'), producto(802, 'E2E Producto Dos')] })));
    const posts = [];
    await page.route(/\/api\/pedidos$/, (r) => {
      if (r.request().method() === 'POST') posts.push(r.request().postDataJSON());
      return r.fulfill(json({ ok: false, codigo: 'ERROR_INTERNO', mensaje: 'no debe llegar' }, 500));
    });
    await entrarComoAdmin(page, request, '/pedidos/nuevo');
    await expect(page.getByRole('form', { name: 'Nuevo pedido' })).toBeVisible();

    const agregar = page.getByRole('button', { name: 'Agregar producto' });
    // Línea 1 vacía: no se puede agregar otra.
    await expect(agregar).toBeDisabled();
    await expect(page.getByText('Complete la línea anterior para agregar otro producto')).toBeVisible();
    await expect(agregar).toHaveAttribute('aria-describedby', 'motivo-agregar');

    // Con producto pero sin cantidad, sigue deshabilitado; con cantidad, se habilita.
    await page.getByLabel('Tienda').selectOption(String(tiendaActiva.id));
    await page.getByLabel('Producto 1').selectOption('801');
    await expect(agregar).toBeDisabled();
    await page.getByLabel(/^Cantidad 1/).fill('2');
    await expect(agregar).toBeEnabled();
    await expect(page.locator('#motivo-agregar')).toHaveCount(0);

    // Elegidos los dos productos activos: ya no hay más que agregar.
    await agregar.click();
    await page.getByLabel('Producto 2').selectOption('802');
    await page.getByLabel(/^Cantidad 2/).fill('1');
    await expect(agregar).toBeDisabled();
    await expect(page.getByText('No hay más productos disponibles')).toBeVisible();

    // Si la línea 2 queda vacía, al enviar se pide completarla o quitarla y no se hace POST.
    await page.getByLabel('Producto 2').selectOption('');
    await page.getByLabel(/^Cantidad 2/).fill('');
    await page.getByRole('button', { name: 'Crear pedido' }).click();
    await expect(page.getByText('Complete o quite las líneas vacías')).toBeVisible();
    await page.waitForTimeout(300);
    expect(posts).toHaveLength(0);
    await expect(page).toHaveURL(/\/pedidos\/nuevo$/);

    // Al quitarla, el envío ya sale (el POST simulado responde 500 y se queda en la página).
    await page.getByRole('button', { name: 'Quitar la línea 2' }).click();
    await page.getByRole('button', { name: 'Crear pedido' }).click();
    await expect.poll(() => posts.length).toBe(1);
    expect(posts[0].lineas).toEqual([{ producto_id: 801, cantidad: 2 }]);
  });
});

test.describe('Nuevo pedido: el error del envío queda a la vista', () => {
  test.skip(!hayCredenciales, 'Faltan credenciales de prueba (E2E_* o .env del backend).');

  const producto = (id, nombre) => ({
    id, nombre, estado: 'activo', precio_venta: 50, unidad_abreviatura: 'u', permite_decimales: false,
    stock_disponible: 3, stock_vendible: 3,
  });

  /** Formulario completo con 2 líneas, en una ventana baja para que la alerta quede fuera de vista al enviar. */
  async function prepararEnvio(page, request, respuesta) {
    await page.setViewportSize({ width: 1100, height: 520 });
    await page.route(/\/api\/clientes(\?.*)?$/, (r) => r.fulfill(json({ ok: true, data: [tiendaActiva] })));
    await page.route(/\/api\/productos(\?.*)?$/, (r) =>
      r.fulfill(json({ ok: true, data: [producto(811, 'E2E Producto Uno'), producto(812, 'E2E Producto Dos')] })));
    await page.route(/\/api\/pedidos$/, (r) => (r.request().method() === 'POST' ? r.fulfill(respuesta) : r.continue()));
    await entrarComoAdmin(page, request, '/pedidos/nuevo');
    await page.getByLabel('Tienda').selectOption(String(tiendaActiva.id));
    await page.getByRole('radio', { name: 'Crédito' }).check();
    await page.getByLabel('Producto 1').selectOption('811');
    await page.getByLabel(/^Cantidad 1/).fill('1');
    await page.getByRole('button', { name: 'Agregar producto' }).click();
    await page.getByLabel('Producto 2').selectOption('812');
    await page.getByLabel(/^Cantidad 2/).fill('2');
    const crear = page.getByRole('button', { name: 'Crear pedido' });
    await crear.scrollIntoViewIfNeeded();
    await crear.click();
  }

  test('W88b (CA-04): el error de crédito se desplaza a la vista y recibe el foco', async ({ page, request }) => {
    await prepararEnvio(page, request, json({
      ok: false, codigo: 'CREDITO_INSUFICIENTE', mensaje: 'El monto supera el credito disponible de la tienda.',
      detalles: { cliente_id: tiendaActiva.id, limite_credito: 100, saldo_pendiente: 0, credito_disponible: 100, monto: 150 },
    }, 409));
    const alerta = page.locator('.pedido-nuevo__alerta');
    await expect(alerta).toContainText('Crédito disponible');
    await expect(alerta).toBeInViewport();
    await expect(alerta).toBeFocused();
    await expect(page).toHaveURL(/\/pedidos\/nuevo$/);
  });

  test('W96b: con el servidor caído (503) el mensaje también queda a la vista y enfocado', async ({ page, request }) => {
    await prepararEnvio(page, request, json({ ok: false, codigo: 'BD_NO_DISPONIBLE', mensaje: 'Servicio no disponible.' }, 503));
    const alerta = page.locator('.pedido-nuevo__alerta');
    await expect(alerta).toBeVisible();
    await expect(alerta).toBeInViewport();
    await expect(alerta).toBeFocused();
  });

  test('W87b (CA-03): con stock insuficiente la vista va a la primera línea con error', async ({ page, request }) => {
    await prepararEnvio(page, request, json({
      ok: false, codigo: 'STOCK_INSUFICIENTE', mensaje: 'Stock insuficiente. Disponible: 3 u.',
      detalles: {
        producto_id: 811, disponible: 3,
        lineas: [{ producto_id: 812, producto_nombre: 'E2E Producto Dos', solicitado: 2, disponible: 1, unidad_abreviatura: 'u' }],
      },
    }, 409));
    const cantidad2 = page.getByLabel(/^Cantidad 2/);
    await expect(page.locator('.linea-pedido').nth(1)).toContainText('Disponible: 1');
    await expect(cantidad2).toBeFocused();
    await expect(page.locator('.linea-pedido').nth(1)).toBeInViewport();
  });
});

// --- Ficha del pedido y cancelación (RF-29, RF-30, RB-06, D9) ---

test.describe('Ficha del pedido y cancelación', () => {
  test.skip(!hayCredenciales, 'Faltan credenciales de prueba (E2E_* o .env del backend).');

  test('W90 (RB-06, RF-30, D9): cancelar exige motivo; con motivo el historial queda con 2 entradas', async ({ page, request }) => {
    const { token, tienda, prodA } = await prepararDatos(request);
    const pedido = await crearPedidoApi(request, token, {
      cliente_id: tienda.id,
      tipo_pago: 'contado',
      lineas: [{ producto_id: prodA.id, cantidad: 2 }],
    });
    await entrarComoAdmin(page, request, `/pedidos/${pedido.id}`);
    await expect(page).toHaveTitle(`${pedido.numero} | DistriGO`);
    await expect(page.getByRole('heading', { name: pedido.numero })).toBeVisible();
    await expect(page.getByText('Pendiente').first()).toBeVisible();
    await expect(page.getByRole('link', { name: tienda.nombre })).toHaveAttribute('href', `/tiendas/${tienda.id}`);
    await expect(page.getByTestId('total-ficha')).toContainText(dinero('20,00'));
    await expect(page.getByText(/se gestionarán en el módulo/)).toHaveCount(0);
    const historial = page.getByRole('list', { name: 'Historial de estados' });
    await expect(historial.getByRole('listitem')).toHaveCount(1);
    await expect(historial.getByRole('listitem')).toContainText('Creado (Pendiente)');

    const patches = [];
    page.on('request', (q) => {
      if (q.method() === 'PATCH' && /\/cancelar$/.test(q.url())) patches.push(q.postDataJSON());
    });
    await page.getByRole('button', { name: 'Cancelar pedido' }).click();
    const dialogo = page.getByRole('dialog');
    await expect(dialogo.getByLabel('Motivo de la cancelación')).toBeVisible();

    // Sin motivo y con motivo muy corto: error en el campo y sin PATCH.
    await dialogo.getByRole('button', { name: 'Cancelar pedido' }).click();
    await expect(dialogo.locator('.campo__error')).toHaveText('Indique el motivo de la cancelación.');
    await expect(dialogo.getByLabel('Motivo de la cancelación')).toHaveAttribute('aria-invalid', 'true');
    await dialogo.getByLabel('Motivo de la cancelación').fill('ab');
    await dialogo.getByRole('button', { name: 'Cancelar pedido' }).click();
    await expect(dialogo.locator('.campo__error')).toContainText('al menos 3');
    await page.waitForTimeout(300);
    expect(patches).toHaveLength(0);

    await dialogo.getByLabel('Motivo de la cancelación').fill('  El cliente anuló la compra  ');
    await dialogo.getByRole('button', { name: 'Cancelar pedido' }).click();
    await expect(dialogo).toHaveCount(0);
    expect(patches).toEqual([{ motivo: 'El cliente anuló la compra' }]);
    await expect(page.getByText('Pedido cancelado.')).toBeVisible();
    await expect(page.locator('.insignia--pedido-cancelado')).toHaveText('Cancelado');
    await expect(page.getByRole('button', { name: 'Cancelar pedido' })).toHaveCount(0);
    const items = historial.getByRole('listitem');
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toContainText('Creado (Pendiente)');
    await expect(items.nth(1)).toContainText('De Pendiente a Cancelado');
    await expect(items.nth(1)).toContainText('El cliente anuló la compra');
    await expect(items.nth(1)).toContainText(/\d{4}/);
    await expect(items.nth(1)).not.toContainText('Usuario desconocido');
  });

  test('W91 (RB-06): un pedido despachado no se puede cancelar', async ({ page, request }) => {
    await page.route(/\/api\/pedidos\/9101$/, (r) =>
      r.fulfill(json({ ok: true, data: detalleSimulado(101, { estado: 'despachado', cancelable: false }) })));
    await entrarComoAdmin(page, request, '/pedidos/9101');
    await expect(page.getByRole('heading', { name: 'PED-009101' })).toBeVisible();
    await expect(page.locator('.insignia--pedido-despachado')).toHaveText('Despachado');
    await expect(page.getByRole('button', { name: 'Cancelar pedido' })).toHaveCount(0);
    await expect(page.getByText('Entregar por la tarde')).toBeVisible();
  });

  test('W91b (RB-06): 409 PEDIDO_NO_CANCELABLE cierra el diálogo, avisa y recarga la ficha', async ({ page, request }) => {
    let consultas = 0;
    await page.route(/\/api\/pedidos\/9102$/, (r) => {
      consultas += 1;
      const despachado = consultas > 1;
      return r.fulfill(json({ ok: true, data: detalleSimulado(102, despachado ? { estado: 'despachado', cancelable: false } : {}) }));
    });
    await page.route(/\/api\/pedidos\/9102\/cancelar$/, (r) =>
      r.fulfill(json({ ok: false, codigo: 'PEDIDO_NO_CANCELABLE', mensaje: 'x', detalles: { estado: 'despachado' } }, 409)));
    await entrarComoAdmin(page, request, '/pedidos/9102');
    await page.getByRole('button', { name: 'Cancelar pedido' }).click();
    const dialogo = page.getByRole('dialog');
    await dialogo.getByLabel('Motivo de la cancelación').fill('Motivo de prueba');
    await dialogo.getByRole('button', { name: 'Cancelar pedido' }).click();
    await expect(dialogo).toHaveCount(0);
    await expect(page.getByText('Solo un pedido pendiente puede cancelarse.')).toBeVisible();
    await expect(page.locator('.insignia--pedido-despachado')).toHaveText('Despachado');
    await expect(page.getByRole('button', { name: 'Cancelar pedido' })).toHaveCount(0);
    expect(consultas).toBe(2);
  });

  test('W91c: el diálogo de cancelación tiene "Volver" (no dos "Cancelar") y cierra sin cancelar', async ({ page, request }) => {
    let patches = 0;
    await page.route(/\/api\/pedidos\/9104$/, (r) => r.fulfill(json({ ok: true, data: detalleSimulado(104) })));
    await page.route(/\/api\/pedidos\/9104\/cancelar$/, (r) => {
      patches += 1;
      return r.fulfill(json({ ok: true, data: detalleSimulado(104) }));
    });
    await entrarComoAdmin(page, request, '/pedidos/9104');
    await page.getByRole('button', { name: 'Cancelar pedido' }).click();
    const dialogo = page.getByRole('dialog');
    await expect(dialogo.getByRole('button', { name: 'Volver' })).toBeFocused();
    await expect(dialogo.getByRole('button', { name: 'Cancelar', exact: true })).toHaveCount(0);
    await dialogo.getByRole('button', { name: 'Volver' }).click();
    await expect(dialogo).toHaveCount(0);
    expect(patches).toBe(0);
  });

  test('W94b: al pasar a otro pedido sin recargar no queda el anterior y su error se ve', async ({ page, request }) => {
    await page.route(/\/api\/pedidos\/9105$/, (r) => r.fulfill(json({ ok: true, data: detalleSimulado(105) })));
    await page.route(/\/api\/pedidos\/9106$/, (r) =>
      r.fulfill(json({ ok: false, codigo: 'BD_NO_DISPONIBLE', mensaje: 'Servicio no disponible.' }, 503)));
    await entrarComoAdmin(page, request, '/pedidos/9105');
    await expect(page.getByRole('heading', { name: 'PED-009105' })).toBeVisible();
    // Navegación del router sin desmontar la página (como atrás/adelante).
    await page.evaluate(() => {
      window.history.pushState({}, '', '/pedidos/9106');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await expect(page).toHaveURL(/\/pedidos\/9106$/);
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'PED-009105' })).toHaveCount(0);
  });

  test('W94: pedido inexistente (404) o id inválido muestran "El pedido no existe."', async ({ page, request }) => {
    await entrarComoAdmin(page, request, '/pedidos/999999999');
    await expect(page.getByText('El pedido no existe.')).toBeVisible();
    await page.getByRole('link', { name: 'Volver a pedidos' }).click();
    await expect(page).toHaveURL(/\/pedidos$/);
    await page.goto('/pedidos/abc');
    await expect(page.getByText('El pedido no existe.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Volver a pedidos' })).toHaveAttribute('href', '/pedidos');
  });

  test('Ficha: un error 503 muestra Reintentar y recupera', async ({ page, request }) => {
    await page.route(/\/api\/pedidos\/9103$/, (r) =>
      r.fulfill(json({ ok: false, codigo: 'BD_NO_DISPONIBLE', mensaje: 'x' }, 503)));
    await entrarComoAdmin(page, request, '/pedidos/9103');
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
    await page.unroute(/\/api\/pedidos\/9103$/);
    await page.route(/\/api\/pedidos\/9103$/, (r) => r.fulfill(json({ ok: true, data: detalleSimulado(103) })));
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('heading', { name: 'PED-009103' })).toBeVisible();
  });
});

// --- Integración con la tienda (RF-23, RF-24) ---

test.describe('Pedidos desde la ficha de la tienda', () => {
  test.skip(!hayCredenciales, 'Faltan credenciales de prueba (E2E_* o .env del backend).');
  test.describe.configure({ mode: 'serial' });

  test('W89 (RF-23, RF-24): un pedido a crédito se refleja en saldo, crédito disponible e historial con enlace', async ({ page, request }) => {
    const { token, tienda, prodA } = await prepararDatos(request, { limite: 100 });
    const pedido = await crearPedidoApi(request, token, {
      cliente_id: tienda.id,
      tipo_pago: 'credito',
      lineas: [{ producto_id: prodA.id, cantidad: 3 }], // 3 x 10 = 30
    });
    await entrarComoAdmin(page, request, `/tiendas/${tienda.id}`);
    const credito = page.getByRole('region', { name: 'Crédito' });
    await expect(credito.getByText('Límite de crédito').locator('..')).toContainText(dinero('100,00'));
    await expect(credito.getByText('Saldo pendiente').locator('..')).toContainText(dinero('30,00'));
    await expect(credito.getByText('Crédito disponible').locator('..')).toContainText(dinero('70,00'));

    const tabla = page.getByRole('table', { name: 'Historial de compras de la tienda' });
    const f = tabla.getByRole('row').filter({ hasText: pedido.numero });
    await expect(f).toContainText('Pendiente');
    await expect(f).toContainText('Crédito');
    await expect(f).toContainText(dinero('30,00'));
    await expect(f).toContainText(/\d{1,2} \p{L}{3,4}\.? \d{4}, \d{1,2}:\d{2}/u); // fecha con hora
    await f.getByRole('link', { name: pedido.numero }).click();
    await expect(page).toHaveURL(new RegExp(`/pedidos/${pedido.id}$`));
    await expect(page.getByRole('heading', { name: pedido.numero })).toBeVisible();
  });

  test('W93b: "Nuevo pedido" de la ficha preselecciona la tienda; en una inactiva está deshabilitado y explicado', async ({ page, request }) => {
    const { token, tienda } = await prepararDatos(request);
    await entrarComoAdmin(page, request, `/tiendas/${tienda.id}`);
    const enlace = page.getByRole('link', { name: 'Nuevo pedido' });
    await expect(enlace).toHaveAttribute('href', `/pedidos/nuevo?cliente_id=${tienda.id}`);
    await expect(page.getByText('La tienda está inactiva')).toHaveCount(0);
    await enlace.click();
    await expect(page).toHaveURL(new RegExp(`/pedidos/nuevo\\?cliente_id=${tienda.id}$`));
    await expect(page.getByLabel('Tienda')).toHaveValue(String(tienda.id));

    await estadoClienteApi(request, token, tienda.id, 'inactivo');
    await page.goto(`/tiendas/${tienda.id}`);
    const boton = page.getByRole('button', { name: 'Nuevo pedido' });
    await expect(boton).toBeDisabled();
    await expect(page.getByRole('link', { name: 'Nuevo pedido' })).toHaveCount(0);
    await expect(boton).toHaveAttribute('aria-describedby', 'motivo-nuevo-pedido');
    await expect(page.locator('#motivo-nuevo-pedido')).toHaveText('La tienda está inactiva: actívela para registrar pedidos.');
  });
});

// --- Acceso del repartidor (CA-02, TP-02) ---

test.describe('Acceso del repartidor a pedidos (CA-02, TP-02)', () => {
  test.skip(!hayCredenciales || !hayRepartidor, 'Faltan credenciales de prueba o el repartidor de prueba.');

  test('W95 (CA-02, TP-02): el panel no deja entrar al repartidor y su token recibe 403 en GET y POST /api/pedidos', async ({ page, request }) => {
    await asegurarRepartidor(request);

    // Panel: sin sesión no se llega a /pedidos y el login del repartidor se rechaza (sin sesión guardada).
    await page.goto('/login');
    await iniciarSesionUI(page, repartidor);
    await expect(page.getByRole('alert')).toContainText('Esta cuenta no tiene acceso al panel web');
    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => sessionStorage.getItem('distrigo.sesion'))).toBeNull();
    await page.goto('/pedidos');
    await expect(page).toHaveURL(/\/login$/);

    // API: el token que el repartidor obtiene desde el cliente móvil no sirve para pedidos.
    const { token } = await loginApi(request, repartidor, 'movil');
    const lista = await request.get(`${API}/pedidos`, conAuth(token));
    expect(lista.status()).toBe(403);
    expect((await lista.json()).codigo).toBe('ACCESO_DENEGADO');

    const { tienda, prodA } = await prepararDatos(request);
    const crear = await request.post(`${API}/pedidos`, {
      ...conAuth(token),
      data: { cliente_id: tienda.id, tipo_pago: 'contado', lineas: [{ producto_id: prodA.id, cantidad: 1 }] },
    });
    expect(crear.status()).toBe(403);
    expect((await crear.json()).codigo).toBe('ACCESO_DENEGADO');
  });
});
