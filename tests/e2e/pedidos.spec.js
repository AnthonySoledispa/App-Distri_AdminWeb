import { test, expect } from '@playwright/test';
import { entrarComoAdmin, hayCredenciales, iniciarSesionUI } from './credenciales.js';
import { json, tiendaSimulada } from './datosClientes.js';

const RUTA_PEDIDOS = /\/api\/pedidos(\?.*)?$/;
const RUTA_CLIENTES = /\/api\/clientes(\?.*)?$/;

const tiendaActiva = tiendaSimulada({ id: 501, nombre: 'E2E Tienda Activa' });
const tiendaInactiva = tiendaSimulada({ id: 502, nombre: 'E2E Tienda Cerrada', estado: 'inactivo' });

function pedidoSimulado(n, extra = {}) {
  return {
    id: 9000 + n,
    numero: `PED-${String(9000 + n).padStart(6, '0')}`,
    cliente_id: 501,
    cliente_nombre: 'E2E Tienda Activa',
    fecha_pedido: '2026-11-01',
    estado: 'pendiente',
    tipo_pago: 'contado',
    total: 12.5,
    total_lineas: 1,
    creado_por_nombre: 'Admin Simulado',
    creado_en: '2026-11-01T05:30:00.000Z',
    ...extra,
  };
}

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
    await page.getByLabel('Tipo de pago').selectOption('credito');
    await page.getByLabel('Desde').fill('2026-11-01');
    await expect(page).toHaveURL(/desde=2026-11-01/);
    await page.getByLabel('Hasta').fill('2026-11-30');
    await expect(page).toHaveURL(/hasta=2026-11-30/);
    await expect.poll(() => peticiones.at(-1)).toMatchObject({
      estado: 'pendiente',
      cliente_id: '502',
      tipo_pago: 'credito',
      desde: '2026-11-01',
      hasta: '2026-11-30',
      pagina: '1',
    });

    // desde > hasta: aviso visible y sin petición.
    const antes = peticiones.length;
    await page.getByLabel('Desde').fill('2026-12-15');
    await expect(page.getByText('La fecha "Desde" no puede ser posterior a "Hasta".')).toBeVisible();
    await page.waitForTimeout(400);
    expect(peticiones.length).toBe(antes);

    // Limpiar quita todo de la URL.
    await page.getByRole('button', { name: 'Limpiar filtros' }).click();
    await expect(page).toHaveURL(/\/pedidos$/);
    await expect.poll(() => peticiones.at(-1).estado ?? '').toBe('');
    expect(Object.keys(peticiones.at(-1)).sort()).toEqual(['limite', 'pagina']);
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
