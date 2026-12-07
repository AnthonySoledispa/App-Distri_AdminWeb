// Pruebas E2E del plan R2 (fase R2-4): archivo del comprobante en el abono del panel y "Ver comprobante".
// Backend real (3100) con R2 SIMULADO (tests/e2e/r2Simulado.js, 3199): el navegador sube con la URL firmada, el
// backend verifica el contenido real y el panel abre la URL de lectura. Sin internet ni cuenta de Cloudflare.
import { test, expect } from '@playwright/test';
import { entrarComoAdmin, hayCredenciales, hayRepartidor } from './credenciales.js';
import { pedidoEntregado, prepararRuta, tokenAdmin } from './datosCobros.js';
import { PUERTO_R2 } from './r2Simulado.js';

test.describe.configure({ mode: 'serial' });

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(2000, 0x41)]);
const PDF = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(3000, 0x20)]);
const URL_R2 = new RegExp(`^http://127\\.0\\.0\\.1:${PUERTO_R2}/`);
const estadoR2 = async (request) => (await request.get(`http://127.0.0.1:${PUERTO_R2}/_estado`)).json();

async function abrirAbono(page, pedido) {
  await page.getByRole('button', { name: `Registrar abono al pedido ${pedido.numero}` }).click();
  return page.getByRole('dialog', { name: 'Registrar abono' });
}

/** Cuenta las peticiones de subida (POST /pagos/comprobante) y de registro (POST /pagos). */
function contar(page) {
  const c = { subidas: 0, abonos: [] };
  page.on('request', (q) => {
    if (q.method() !== 'POST') return;
    if (/\/api\/pagos\/comprobante$/.test(q.url())) c.subidas += 1;
    if (/\/api\/pagos$/.test(q.url())) c.abonos.push(q.postDataJSON());
  });
  return c;
}

async function llenarTransferencia(dialogo, monto = '10') {
  await dialogo.getByLabel('Monto ($)').fill(monto);
  await dialogo.getByLabel('Método de pago').selectOption('transferencia');
  await dialogo.getByLabel('Número de comprobante').fill('TRX-E2E-R2');
}

test.describe('Archivo del comprobante (plan R2)', () => {
  test.skip(!hayCredenciales || !hayRepartidor, 'Faltan credenciales de prueba (E2E_* o .env del backend).');

  test('W133: abono por transferencia con PNG -> se sube a R2, se registra y "Ver comprobante" abre el archivo', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const datos = await prepararRuta(request, token);
    const pedido = await pedidoEntregado(request, token, datos, { cantidad: 5 });
    const c = contar(page);

    await entrarComoAdmin(page, request, `/cobros/tiendas/${datos.tienda.id}`);
    const dialogo = await abrirAbono(page, pedido);
    await expect(dialogo.getByLabel('Archivo del comprobante (opcional)')).toHaveCount(0); // con efectivo no aparece
    await llenarTransferencia(dialogo);
    const campo = dialogo.getByLabel('Archivo del comprobante (opcional)');
    await campo.setInputFiles({ name: 'transferencia.png', mimeType: 'image/png', buffer: PNG });
    await expect(dialogo.getByText('transferencia.png · 2 KB')).toBeVisible();
    await dialogo.getByRole('button', { name: 'Registrar abono' }).click();
    await expect(dialogo).toBeHidden();
    await expect(page.getByText(/^Abono PAG-\d{6} registrado\./)).toBeVisible();

    expect(c.subidas).toBe(1);
    expect(c.abonos).toHaveLength(1);
    expect(c.abonos[0]).toMatchObject({ pedido_id: pedido.id, monto: 10, metodo: 'transferencia', comprobante: 'TRX-E2E-R2' });
    const llave = c.abonos[0].archivo;
    expect(llave).toMatch(/^comprobantes\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.png$/);
    const r2 = await estadoR2(request);
    expect(r2.llaves).toContain(llave);
    expect(r2.llamadas).toEqual(expect.arrayContaining([`PUT ${llave}`, `HEAD ${llave}`, `GET ${llave}`])); // verificado por el backend

    // "Ver comprobante" en la cuenta de la tienda: abre una pestaña con la URL firmada de R2 y el archivo.
    const ver = page.getByRole('button', { name: /^Ver el comprobante del pago PAG-\d{6}$/ });
    await expect(ver).toHaveCount(1);
    const [pestana] = await Promise.all([page.waitForEvent('popup'), ver.click()]);
    await pestana.waitForURL(URL_R2);
    expect(decodeURIComponent(new URL(pestana.url()).pathname)).toContain(llave);
    expect(Buffer.from(await (await request.get(pestana.url())).body())).toEqual(PNG);
    await pestana.close();

    // También en el detalle del pedido (misma tabla de pagos).
    await page.goto(`/pedidos/${pedido.id}`);
    await expect(page.getByRole('button', { name: /^Ver el comprobante del pago PAG-\d{6}$/ })).toBeVisible();
  });

  test('W134: el navegador rechaza GIF, más de 5 MB y un PNG falso sin pedir subida; "Quitar" y efectivo lo sacan', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const datos = await prepararRuta(request, token);
    const pedido = await pedidoEntregado(request, token, datos);
    const c = contar(page);

    await entrarComoAdmin(page, request, `/cobros/tiendas/${datos.tienda.id}`);
    const dialogo = await abrirAbono(page, pedido);
    await llenarTransferencia(dialogo);
    const campo = dialogo.getByLabel('Archivo del comprobante (opcional)');

    await campo.setInputFiles({ name: 'foto.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') });
    await expect(dialogo.getByText('El comprobante debe ser una imagen JPG o PNG, o un PDF.')).toBeVisible();
    await campo.setInputFiles({ name: 'grande.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(5 * 1024 * 1024 + 1, 0x25) });
    await expect(dialogo.getByText('El archivo supera el máximo de 5 MB.')).toBeVisible();
    await campo.setInputFiles({ name: 'falso.png', mimeType: 'image/png', buffer: Buffer.from('esto no es una imagen') });
    await expect(dialogo.getByText('El archivo no es una imagen JPG/PNG ni un PDF válido.')).toBeVisible();
    // Con el archivo malo elegido (se ve con "Quitar"), registrar se bloquea (no se envía nada).
    await expect(dialogo.getByRole('button', { name: 'Quitar el archivo falso.png' })).toBeVisible();
    await dialogo.getByRole('button', { name: 'Registrar abono' }).click();
    await expect(campo).toBeFocused();
    expect(c.subidas + c.abonos.length).toBe(0);

    await campo.setInputFiles({ name: 'bueno.pdf', mimeType: 'application/pdf', buffer: PDF });
    await expect(dialogo.getByText(/^bueno\.pdf · 3 KB$/)).toBeVisible();
    await dialogo.getByRole('button', { name: 'Quitar el archivo bueno.pdf' }).click();
    await expect(dialogo.getByText(/^bueno\.pdf/)).toHaveCount(0);
    await campo.setInputFiles({ name: 'bueno.pdf', mimeType: 'application/pdf', buffer: PDF });
    await dialogo.getByLabel('Método de pago').selectOption('efectivo');
    await expect(dialogo.getByLabel('Archivo del comprobante (opcional)')).toHaveCount(0);
    await dialogo.getByRole('button', { name: 'Registrar abono' }).click();
    await expect(dialogo).toBeHidden();
    expect(c.subidas).toBe(0);
    expect(c.abonos).toHaveLength(1);
    expect(c.abonos[0].archivo).toBeUndefined();
  });

  test('W135: si la subida a R2 falla o el archivo no llegó, el error sale en el campo y no se registra el abono', async ({ page, request }) => {
    const token = await tokenAdmin(request);
    const datos = await prepararRuta(request, token);
    const pedido = await pedidoEntregado(request, token, datos);
    const c = contar(page);

    await entrarComoAdmin(page, request, `/cobros/tiendas/${datos.tienda.id}`);
    const dialogo = await abrirAbono(page, pedido);
    await llenarTransferencia(dialogo);
    const campo = dialogo.getByLabel('Archivo del comprobante (opcional)');

    // 1) R2 responde 403 a la subida.
    await page.route(URL_R2, (ruta) => (ruta.request().method() === 'PUT' ? ruta.fulfill({ status: 403 }) : ruta.continue()));
    await campo.setInputFiles({ name: 'comp.png', mimeType: 'image/png', buffer: PNG });
    await dialogo.getByRole('button', { name: 'Registrar abono' }).click();
    await expect(dialogo.getByText('No se pudo subir el archivo del comprobante. Intente de nuevo o quite el archivo.')).toBeVisible();
    expect(c.abonos).toHaveLength(0);
    await page.unroute(URL_R2);

    // 2) La subida "responde 200" pero el archivo nunca llega a R2: el backend lo detecta al vincular (400 en archivo).
    await page.route(URL_R2, (ruta) => (ruta.request().method() === 'PUT'
      ? ruta.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': 'http://localhost:5174' } })
      : ruta.continue()));
    await dialogo.getByRole('button', { name: 'Registrar abono' }).click();
    await expect(dialogo.getByText('El archivo del comprobante no se subió. Vuelva a adjuntarlo.')).toBeVisible();
    await expect(dialogo.getByText(/^comp\.png/)).toHaveCount(0); // hay que volver a elegirlo
    expect(c.abonos).toHaveLength(1); // el backend lo rechazó: no se registró
    await page.unroute(URL_R2);

    // 3) El campo quedó vacío (sin bloquear): sin archivo, el abono se registra normal.
    await dialogo.getByRole('button', { name: 'Registrar abono' }).click();
    await expect(dialogo).toBeHidden();
    await expect(page.getByRole('button', { name: /^Ver el comprobante del pago/ })).toHaveCount(0);
  });
});
