// Ayudas de las pruebas del Módulo 5: crean rutas, asignaciones y pedidos despachados por la API.
// Las rutas y tiendas se llaman "E2E ..." y el globalTeardown las borra junto con sus asignaciones y pedidos.
// Los usuarios no se borran: por eso solo se usa el repartidor de prueba y un segundo repartidor fijo.
import { API, asegurarRepartidor, conAuth, repartidor } from './credenciales.js';
import { crearClienteApi, crearRutaApi } from './datosClientes.js';
import { crearPedidoApi } from './datosPedidos.js';
import { crearProductoApi, datosBase } from './datosInventario.js';

export { crearRutaApi, tokenAdmin } from './datosClientes.js';

const SEGUNDO = { nombre: 'E2E Repartidor Dos', correo: 'e2e.repartidor.dos@prueba.local', contrasena: 'Aa1E2eRepartidor2x' };

async function listaUsuarios(request, token) {
  const r = await request.get(`${API}/usuarios`, conAuth(token));
  return (await r.json()).data;
}

/** Repartidor de prueba { id, nombre } (lo crea o reactiva si hace falta). */
export async function repartidorPrueba(request, token) {
  await asegurarRepartidor(request);
  const u = (await listaUsuarios(request, token)).find((x) => x.correo === repartidor.correo.toLowerCase());
  return { id: u.id, nombre: u.nombre };
}

/** Segundo repartidor activo (E2E Repartidor Dos); se crea una sola vez. Devuelve { id, nombre }. */
export async function segundoRepartidor(request, token) {
  let u = (await listaUsuarios(request, token)).find((x) => x.correo === SEGUNDO.correo);
  if (!u) {
    await request.post(`${API}/usuarios`, { ...conAuth(token), data: { ...SEGUNDO, rol: 'repartidor' } });
    u = (await listaUsuarios(request, token)).find((x) => x.correo === SEGUNDO.correo);
  } else if (u.estado !== 'activo') {
    await request.patch(`${API}/usuarios/${u.id}/estado`, { ...conAuth(token), data: { estado: 'activo' } });
  }
  return { id: u.id, nombre: u.nombre };
}

/** Crea una asignación por la API y devuelve su ficha. */
export async function crearAsignacionApi(request, token, datos) {
  const r = await request.post(`${API}/asignaciones`, { ...conAuth(token), data: datos });
  const cuerpo = await r.json();
  if (!cuerpo.ok) throw new Error(`POST /asignaciones falló (${r.status()} ${cuerpo.codigo}).`);
  return cuerpo.data;
}

/** Crea una ruta, una tienda en ella y un producto con stock; devuelve el pedido ya despachado en la asignación indicada. */
export async function pedidoDespachadoApi(request, token, { ruta, fecha }) {
  const tienda = await crearClienteApi(request, token, { ruta_id: ruta.id });
  const base = await datosBase(request, token);
  const producto = await crearProductoApi(request, token, { ...base, precio_venta: 10, stock_inicial: 20 });
  const pedido = await crearPedidoApi(request, token, {
    cliente_id: tienda.id,
    tipo_pago: 'contado',
    lineas: [{ producto_id: producto.id, cantidad: 2 }],
  });
  const r = await request.post(`${API}/pedidos/${pedido.id}/despachar`, {
    ...conAuth(token),
    data: { ruta_id: ruta.id, fecha_entrega: fecha },
  });
  const cuerpo = await r.json();
  if (!cuerpo.ok) throw new Error(`POST /pedidos/${pedido.id}/despachar falló (${r.status()} ${cuerpo.codigo}).`);
  return { pedido, tienda };
}
