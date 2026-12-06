// Ayudas de las pruebas del Módulo 5: crean rutas, asignaciones y pedidos despachados por la API.
// Las rutas y tiendas se llaman "E2E ..." y el globalTeardown las borra junto con sus asignaciones y pedidos.
// Se usa el repartidor de prueba y un segundo repartidor fijo (E2E Repartidor Dos). El globalTeardown lo borra si ya no
// tiene historial (o lo deja desactivado) y esta ayuda lo crea o reactiva al empezar.
import { randomBytes } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import { API, asegurarRepartidor, conAuth, repartidor } from './credenciales.js';
import { crearClienteApi, crearRutaApi } from './datosClientes.js';
import { crearPedidoApi } from './datosPedidos.js';
import { crearProductoApi, datosBase } from './datosInventario.js';

export { crearRutaApi, tokenAdmin } from './datosClientes.js';

export const CORREO_SEGUNDO = 'e2e.repartidor.dos@prueba.local';
const NOMBRE_SEGUNDO = 'E2E Repartidor Dos';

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

/** Segundo repartidor activo (E2E Repartidor Dos); se crea si no existe. Devuelve { id, nombre }. */
export async function segundoRepartidor(request, token) {
  let u = (await listaUsuarios(request, token)).find((x) => x.correo === CORREO_SEGUNDO);
  if (!u) {
    // Contraseña al azar en cada creación (cumple la política: mayúscula, minúscula, número); nadie inicia sesión con ella.
    const contrasena = `Aa1${randomBytes(9).toString('hex')}`;
    const r = await request.post(`${API}/usuarios`, {
      ...conAuth(token),
      data: { nombre: NOMBRE_SEGUNDO, correo: CORREO_SEGUNDO, contrasena, rol: 'repartidor' },
    });
    if (r.status() !== 201) throw new Error(`No se pudo crear a ${NOMBRE_SEGUNDO} (${r.status()}).`);
    u = (await listaUsuarios(request, token)).find((x) => x.correo === CORREO_SEGUNDO);
  } else if (u.estado !== 'activo') {
    await request.patch(`${API}/usuarios/${u.id}/estado`, { ...conAuth(token), data: { estado: 'activo' } });
  }
  return { id: u.id, nombre: u.nombre };
}

/** Cambia el estado de un usuario por la API (activo / inactivo). */
export async function estadoUsuarioApi(request, token, id, estado) {
  const r = await request.patch(`${API}/usuarios/${id}/estado`, { ...conAuth(token), data: { estado } });
  if (r.status() !== 200) throw new Error(`PATCH /usuarios/${id}/estado falló (${r.status()}).`);
}

/**
 * Texto de un PDF de pdfkit: descomprime los flujos (zlib, sin dependencias) y une, por cada operador TJ/Tj,
 * las cadenas hexadecimales o entre paréntesis (latin1). Sirve para comprobar que un nombre aparece en la nota.
 */
export function textoDePdf(buffer) {
  const crudo = buffer.toString('latin1');
  const trozos = [];
  const re = /stream\r?\n/g;
  let m;
  while ((m = re.exec(crudo))) {
    const ini = m.index + m[0].length;
    const fin = crudo.indexOf('endstream', ini);
    if (fin < 0) break;
    try {
      trozos.push(inflateSync(buffer.subarray(ini, fin)).toString('latin1'));
    } catch {
      /* flujo sin comprimir o no zlib */
    }
    re.lastIndex = fin;
  }
  const cadena = /<([0-9a-fA-F]*)>|\(((?:\\.|[^\\)])*)\)/g;
  const lineas = [];
  for (const contenido of trozos) {
    for (const op of contenido.matchAll(/(\[[^\]]*\]|<[0-9a-fA-F]*>|\((?:\\.|[^\\)])*\))\s*T[Jj]/g)) {
      let texto = '';
      for (const c of op[1].matchAll(cadena)) {
        texto += c[1] !== undefined ? Buffer.from(c[1], 'hex').toString('latin1') : c[2].replace(/\\(.)/g, '$1');
      }
      lineas.push(texto);
    }
  }
  return lineas.join('\n');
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
