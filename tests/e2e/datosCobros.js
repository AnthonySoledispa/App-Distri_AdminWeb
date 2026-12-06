// Ayudas de las pruebas del Módulo 6: crean por la API pedidos entregados (a crédito o al contado con su cobro).
// Todo se llama "E2E ..." y el globalTeardown lo borra (el script del backend borra primero los pagos de esos pedidos).
// Las entregas las confirma el repartidor de prueba con su propio token (login 'movil'), como en la app.
import { API, conAuth, loginApi, repartidor } from './credenciales.js';
import { crearClienteApi, crearRutaApi } from './datosClientes.js';
import { crearPedidoApi, totalPedidoApi } from './datosPedidos.js';
import { crearProductoApi, datosBase } from './datosInventario.js';
import { crearAsignacionApi, repartidorPrueba } from './datosDespachos.js';
import { hoyLocal } from '../../src/utils/despachos.js';

export { tokenAdmin } from './datosClientes.js';
export { totalPedidoApi } from './datosPedidos.js';

async function cuerpoDe(r, que) {
  const cuerpo = await r.json();
  if (!cuerpo.ok) throw new Error(`${que} falló (${r.status()} ${cuerpo.codigo}).`);
  return cuerpo.data;
}

/** PATCH /repartidor/entregas/:id/confirmar con el token del repartidor de prueba. Devuelve la respuesta cruda. */
export async function confirmarEntregaApi(request, pedidoId, cuerpo = {}) {
  const sesion = await loginApi(request, repartidor, 'movil');
  return request.patch(`${API}/repartidor/entregas/${pedidoId}/confirmar`, { ...conAuth(sesion.token), data: cuerpo });
}

/**
 * Ruta nueva con el repartidor de prueba asignado hoy, una tienda en ella y un producto de $10 con stock.
 * Devuelve { ruta, tienda, producto }. limite: límite de crédito de la tienda.
 */
export async function prepararRuta(request, token, { limite = 500 } = {}) {
  const ruta = await crearRutaApi(request, token);
  const rep = await repartidorPrueba(request, token);
  await crearAsignacionApi(request, token, { ruta_id: ruta.id, repartidor_id: rep.id, fecha: hoyLocal() });
  const tienda = await crearClienteApi(request, token, { ruta_id: ruta.id, limite_credito: limite });
  const base = await datosBase(request, token);
  const producto = await crearProductoApi(request, token, { ...base, precio_venta: 10, stock_inicial: 50 });
  return { ruta, tienda, producto, repartidor: rep };
}

/** Crea un pedido de la tienda (cantidad x $10) y lo despacha hoy por su ruta. Devuelve la ficha creada. */
export async function pedidoDespachado(request, token, { ruta, tienda, producto }, { tipo_pago = 'credito', cantidad = 10 } = {}) {
  const pedido = await crearPedidoApi(request, token, {
    cliente_id: tienda.id,
    tipo_pago,
    lineas: [{ producto_id: producto.id, cantidad }],
  });
  await cuerpoDe(
    await request.post(`${API}/pedidos/${pedido.id}/despachar`, { ...conAuth(token), data: { ruta_id: ruta.id, fecha_entrega: hoyLocal() } }),
    `POST /pedidos/${pedido.id}/despachar`,
  );
  return pedido;
}

/**
 * Pedido entregado: a crédito se confirma sin cobro; al contado, con su cobro por el total exacto leído del pedido.
 * Devuelve la ficha creada.
 */
export async function pedidoEntregado(request, token, datos, opciones = {}) {
  const pedido = await pedidoDespachado(request, token, datos, opciones);
  const cuerpo = {};
  if ((opciones.tipo_pago ?? 'credito') === 'contado') {
    cuerpo.cobro = { monto: await totalPedidoApi(request, token, pedido.id), metodo: 'efectivo' };
  }
  await cuerpoDe(await confirmarEntregaApi(request, pedido.id, cuerpo), `PATCH /repartidor/entregas/${pedido.id}/confirmar`);
  return pedido;
}

/** Abono por la API (POST /pagos) con el token del administrador. Devuelve { pago, pedido, tienda }. */
export async function abonoApi(request, token, datos) {
  return cuerpoDe(await request.post(`${API}/pagos`, { ...conAuth(token), data: datos }), 'POST /pagos');
}

/** Pago con la forma de la API (para respuestas simuladas). */
export function pagoSimulado(n, extra = {}) {
  return {
    id: 8000 + n,
    numero: `PAG-${String(8000 + n).padStart(6, '0')}`,
    pedido_id: 9000 + n,
    pedido_numero: `PED-${String(9000 + n).padStart(6, '0')}`,
    cliente_id: 501,
    cliente_nombre: 'E2E Tienda Simulada',
    tipo: 'abono',
    monto: 10 + n,
    metodo: 'efectivo',
    comprobante: null,
    fecha_pago: '2026-12-01',
    observacion: null,
    cobrado_por: 1,
    cobrado_por_nombre: 'Admin Simulado',
    estado: 'valido',
    motivo_anulacion: null,
    ...extra,
  };
}
