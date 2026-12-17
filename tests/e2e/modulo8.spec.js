import { test, expect } from '@playwright/test';
import { API, conAuth, entrarComoAdmin, hayCredenciales, usuarioNuevo } from './credenciales.js';
import { crearClienteApi, crearRutaApi, marca, tokenAdmin } from './datosClientes.js';
import { crearAsignacionApi, pedidoDespachadoApi } from './datosDespachos.js';
import { hoyLocal } from '../../src/utils/despachos.js';

// Módulo 8: mapa de la tienda (crear, ficha), mapa de la hoja de ruta y pago a repartidores.
// Con E2E_CAPTURAS=<carpeta> guarda capturas de pantalla para revisar el diseño.
test.describe.configure({ mode: 'serial' });

const CAPTURAS = process.env.E2E_CAPTURAS;
const captura = async (page, nombre) => { if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/${nombre}.png`, fullPage: true }); };
const fila = (page, texto) => page.getByRole('row').filter({ hasText: texto });

async function enviar(request, metodo, ruta, token, data) {
  const r = await request[metodo](`${API}${ruta}`, { ...conAuth(token), data });
  const cuerpo = await r.json();
  if (!cuerpo.ok) throw new Error(`${metodo.toUpperCase()} ${ruta} falló (${r.status()} ${cuerpo.codigo}).`);
  return cuerpo.data;
}

test.describe('Módulo 8: mapas y pago a repartidores', () => {
  test.skip(!hayCredenciales, 'Faltan credenciales de prueba (E2E_* o .env del backend).');

  test('W149: nueva tienda con ubicación: clic en el mapa llena el campo y pegar coordenadas mueve el pin', async ({ page, request }) => {
    await entrarComoAdmin(page, request, '/tiendas');
    await page.getByRole('button', { name: 'Nueva tienda' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Nueva tienda' });
    const nombre = `E2E Tienda ${marca()}`;
    await dialogo.getByLabel('Nombre de la tienda').fill(nombre);
    await dialogo.getByLabel('Persona de contacto').fill('Ana Prueba');
    await dialogo.getByLabel('Teléfono').fill('0991234567');
    await dialogo.getByLabel('Dirección').fill('Av. Amazonas y 7 de Agosto');
    await dialogo.getByLabel('Límite de crédito (USD)').fill('0');
    const campo = dialogo.getByLabel('Ubicación en el mapa (opcional)');
    await expect(dialogo.getByText('Sin ubicación: el repartidor solo verá la dirección.')).toBeVisible();

    await dialogo.getByTestId('mapa-ubicacion').click({ position: { x: 120, y: 90 } });
    await expect(campo).toHaveValue(/^-?\d+(\.\d+)?, -?\d+(\.\d+)?$/);
    await expect(dialogo.locator('.mapa-pin')).toHaveCount(1);
    await expect(dialogo.getByRole('link', { name: 'Ver en Google Maps' })).toBeVisible();

    await campo.fill('abc');
    await dialogo.getByRole('button', { name: 'Crear tienda' }).click();
    await expect(dialogo.getByText(/Escriba la latitud y la longitud/)).toBeVisible();

    await campo.fill('-0.695300, -80.093600');
    await expect(dialogo.locator('.mapa-pin')).toHaveCount(1);
    await captura(page, 'w149-nueva-tienda-mapa');
    const peticion = page.waitForRequest((r) => r.method() === 'POST' && /\/clientes$/.test(r.url()));
    await dialogo.getByRole('button', { name: 'Crear tienda' }).click();
    const cuerpo = (await peticion).postDataJSON();
    expect(cuerpo.latitud).toBe(-0.6953);
    expect(cuerpo.longitud).toBe(-80.0936);
    await expect(page.getByText('Tienda creada')).toBeVisible();
  });

  test('W150: la ficha de la tienda muestra la ubicación con enlace y mapa; sin ubicación dice "Sin ubicación"', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const con = await crearClienteApi(request, token, { latitud: -0.6953, longitud: -80.0936 });
    const sin = await crearClienteApi(request, token);
    await entrarComoAdmin(page, request, `/tiendas/${con.id}`);
    const datos = page.getByRole('region', { name: 'Datos de la tienda' });
    await expect(datos.getByRole('link', { name: '-0.6953, -80.0936' })).toHaveAttribute('href', /google\.com\/maps/);
    await expect(page.getByRole('region', { name: 'Ubicación de la tienda en el mapa' })).toBeVisible();
    await captura(page, 'w150-ficha-tienda');
    await page.goto(`/tiendas/${sin.id}`);
    await expect(page.getByRole('region', { name: 'Datos de la tienda' })).toContainText('Sin ubicación');
    await expect(page.getByRole('region', { name: 'Ubicación de la tienda en el mapa' })).toHaveCount(0);
  });

  test('W151: la hoja de ruta muestra el mapa con una parada numerada por tienda ubicada y lista las que no tienen', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const hoy = hoyLocal();
    const rep = await enviar(request, 'post', '/usuarios', token, { ...usuarioNuevo('e2e.m8'), rol: 'repartidor' });
    const ruta = await crearRutaApi(request, token);
    const asig = await crearAsignacionApi(request, token, { ruta_id: ruta.id, repartidor_id: rep.id, fecha: hoy });
    const a = await pedidoDespachadoApi(request, token, { ruta, fecha: hoy });
    const b = await pedidoDespachadoApi(request, token, { ruta, fecha: hoy });
    await enviar(request, 'put', `/clientes/${a.tienda.id}`, token, { latitud: -0.6953, longitud: -80.0936 });
    await entrarComoAdmin(page, request, `/rutas/asignaciones/${asig.id}`);
    await expect(page.getByRole('heading', { name: 'Mapa de la ruta' })).toBeVisible();
    await expect(page.locator('.mapa-pin--parada')).toHaveCount(1);
    await expect(page.locator('.mapa-sin-ubicacion')).toContainText(b.tienda.nombre);
    await captura(page, 'w151-hoja-ruta-mapa');
  });

  test('W152: configurar sueldo diario, registrar el pago sugerido, descargar el PDF y anularlo', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const hoy = hoyLocal();
    const datos = usuarioNuevo('e2e.m8');
    const rep = await enviar(request, 'post', '/usuarios', token, { ...datos, rol: 'repartidor' });
    const ruta = await crearRutaApi(request, token);
    await crearAsignacionApi(request, token, { ruta_id: ruta.id, repartidor_id: rep.id, fecha: hoy });

    await entrarComoAdmin(page, request, '/cobros/repartidores');
    await expect(page.getByRole('link', { name: 'Pago a repartidores' })).toHaveAttribute('aria-current', 'page');
    const f = page.getByRole('table', { name: 'Sueldo y pendiente por repartidor' }).getByRole('row').filter({ hasText: datos.nombre });
    await expect(f).toContainText('Sin sueldo');
    await expect(f.getByRole('button', { name: `Registrar pago a ${datos.nombre}` })).toBeDisabled();

    await f.getByRole('button', { name: `Sueldo de ${datos.nombre}` }).click();
    const dSueldo = page.getByRole('dialog', { name: `Sueldo de ${datos.nombre}` });
    await dSueldo.getByLabel('Tipo de sueldo').selectOption('diario');
    await dSueldo.getByLabel('Monto por día (USD)').fill('15abc');
    await expect(dSueldo.getByLabel('Monto por día (USD)')).toHaveValue('15');
    await dSueldo.getByRole('button', { name: 'Guardar sueldo' }).click();
    await expect(page.getByText(`Sueldo de ${datos.nombre} guardado.`)).toBeVisible();
    await expect(f).toContainText('por día');
    await expect(f).toContainText('1 día');
    await expect(f).toContainText(/\$\s?15,00/);
    await captura(page, 'w152-resumen');

    await f.getByRole('button', { name: `Registrar pago a ${datos.nombre}` }).click();
    const dPago = page.getByRole('dialog', { name: `Pagar a ${datos.nombre}` });
    await expect(dPago.getByLabel('Monto a pagar (USD)')).toHaveValue('15');
    await expect(dPago.getByText(/1 día\(s\) con ruta en el periodo, 1 sin pagar/)).toBeVisible();
    await captura(page, 'w152-dialogo-pago');
    await dPago.getByRole('button', { name: 'Registrar pago' }).click();
    await expect(page.getByText(new RegExp(`Pago PR-\\d{6} de \\$\\s?15,00 registrado para ${datos.nombre}`))).toBeVisible();
    await expect(f).toContainText('Al día');

    const filaPago = page.getByRole('row').filter({ hasText: datos.nombre }).filter({ hasText: /PR-\d{6}/ });
    const descarga = page.waitForEvent('download');
    await filaPago.getByRole('button', { name: /Comprobante PDF de PR-/ }).click();
    expect((await descarga).suggestedFilename()).toMatch(/^PR-\d{6}\.pdf$/);

    await filaPago.getByRole('button', { name: /Anular PR-/ }).click();
    const dAnular = page.getByRole('dialog', { name: 'Anular pago al repartidor' });
    await dAnular.getByRole('button', { name: 'Anular pago' }).click();
    await expect(dAnular.locator('.campo__error')).toBeVisible();
    await dAnular.getByLabel('Motivo de la anulación').fill('Prueba E2E');
    await dAnular.getByRole('button', { name: 'Anular pago' }).click();
    await expect(filaPago).toContainText('Anulado');
    await expect(f).toContainText(/\$\s?15,00/);
    await captura(page, 'w152-anulado');
  });
});
