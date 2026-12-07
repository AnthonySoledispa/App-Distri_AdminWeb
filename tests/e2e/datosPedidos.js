// Ayudas de las pruebas del Módulo 4: crean tiendas, productos y pedidos por la API con nombres "E2E ..."
// y fabrican pedidos con la forma de la API para las respuestas simuladas (page.route).
// El globalTeardown borra las tiendas y los productos "E2E ..." (y con ellos sus pedidos de prueba).
import { API, conAuth } from './credenciales.js';
import { crearClienteApi, tokenAdmin } from './datosClientes.js';
import { crearProductoApi, datosBase } from './datosInventario.js';

export { tokenAdmin } from './datosClientes.js';

/** Expresión regular para un importe en pantalla, p. ej. dinero('30,00') -> $30,00. */
export const dinero = (n) => new RegExp(`\\$\\s?${n}`);

/** Crea un pedido por la API y devuelve su ficha; lanza un error si el backend lo rechaza. */
export async function crearPedidoApi(request, token, datos) {
  const r = await request.post(`${API}/pedidos`, { ...conAuth(token), data: datos });
  const cuerpo = await r.json();
  if (!cuerpo.ok) throw new Error(`POST /pedidos falló (${r.status()} ${cuerpo.codigo}).`);
  return cuerpo.data;
}

/** Total actual de un pedido leído de GET /pedidos/:id (número). Lanza un error si el backend lo rechaza. */
export async function totalPedidoApi(request, token, id) {
  const r = await request.get(`${API}/pedidos/${id}`, conAuth(token));
  const cuerpo = await r.json();
  if (!cuerpo.ok) throw new Error(`GET /pedidos/${id} falló (${r.status()} ${cuerpo.codigo}).`);
  return Number(cuerpo.data.total);
}

/** Tienda y productos reales con stock; unidad entera (prodA, $10) y unidad decimal (prodB, $3,50). */
export async function prepararDatos(request, { limite = 100, stockEntero = 20, stockDecimal = 10 } = {}) {
  const token = await tokenAdmin(request);
  const tienda = await crearClienteApi(request, token, { limite_credito: limite });
  const entera = await datosBase(request, token);
  const decimal = await datosBase(request, token, { decimales: true });
  const prodA = await crearProductoApi(request, token, { ...entera, precio_venta: 10, stock_inicial: stockEntero });
  const prodB = await crearProductoApi(request, token, { ...decimal, precio_venta: 3.5, stock_inicial: stockDecimal });
  return { token, tienda, prodA, prodB };
}

/** Fila de la lista de pedidos con la forma de la API (para respuestas simuladas). */
export function pedidoSimulado(n, extra = {}) {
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

/** Ficha de un pedido con la forma de la API (líneas e historial incluidos). */
export function detalleSimulado(n, extra = {}) {
  const estado = extra.estado ?? 'pendiente';
  return {
    ...pedidoSimulado(n),
    cliente_estado: 'activo',
    observacion: 'Entregar por la tarde',
    cancelable: estado === 'pendiente',
    creado_por: 1,
    actualizado_en: '2026-11-01T05:30:00.000Z',
    lineas: [
      { id: 1, producto_id: 1, producto_nombre: 'E2E Producto Simulado', unidad_abreviatura: 'u', cantidad: 2, precio_unitario: 6.25, subtotal: 12.5 },
    ],
    historial: [
      { id: 1, estado_anterior: null, estado_nuevo: 'pendiente', motivo: null, usuario_id: 1, usuario_nombre: 'Admin Simulado', creado_en: '2026-11-01T05:30:00.000Z' },
    ],
    ...extra,
  };
}
