// Utilidades del Módulo 4 en la interfaz (mismas reglas que el backend, que valida de nuevo y decide).
import { formatearCantidad, formatearMoneda } from './formato.js';
import { parsearCantidad } from './validacionesInventario.js';

export const ESTADOS_PEDIDO = {
  pendiente: 'Pendiente',
  despachado: 'Despachado',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};
export const TIPOS_PAGO = { contado: 'Contado', credito: 'Crédito' };

export const MAX_LINEAS = 50;
export const MAX_TOTAL = 9999999999.99;
export const MOTIVO_MIN = 3;
export const MOTIVO_MAX = 255;

// --- Montos (copia del algoritmo exacto del backend; solo para mostrar, el servidor calcula el total) ---

function aEscala(numero, decimales) {
  if (typeof numero !== 'number' || !Number.isFinite(numero)) throw new TypeError('Valor numérico inválido.');
  return BigInt(numero.toFixed(decimales).replace('.', ''));
}

function subtotalCentavos(cantidad, precio) {
  const milesimas = aEscala(cantidad, 3);
  const micros = aEscala(precio, 6);
  const producto = milesimas * micros;
  const divisor = 10000000n;
  const mitad = divisor / 2n;
  let c = (producto + mitad) / divisor;
  if (producto + mitad < 0n && (producto + mitad) % divisor !== 0n) c -= 1n;
  return c;
}

/** Subtotal de una línea con 2 decimales (cantidad en milésimas x precio, mitad hacia arriba). */
export function subtotalLinea(cantidad, precio) {
  return Number(subtotalCentavos(Number(cantidad), Number(precio))) / 100;
}

/** Total: suma exacta en centavos de los subtotales. */
export function totalPedido(subtotales) {
  let total = 0n;
  for (const s of subtotales) total += aEscala(Number(s), 2);
  return Number(total) / 100;
}

// --- Validación ---

const buscarProducto = (productosPorId, id) => {
  if (!productosPorId) return undefined;
  if (productosPorId instanceof Map) return productosPorId.get(Number(id)) ?? productosPorId.get(String(id));
  return productosPorId[id];
};

const idValido = (v) => v !== '' && v !== null && v !== undefined && Number.isInteger(Number(v)) && Number(v) > 0;
const textoVacio = (v) => v === null || v === undefined || String(v).trim() === '';

export const MENSAJE_LINEAS_VACIAS = 'Complete o quite las líneas vacías';
export const MENSAJE_COMPLETAR_LINEA = 'Complete la línea anterior para agregar otro producto';
export const MENSAJE_SIN_PRODUCTOS = 'No hay más productos disponibles';

/** Una línea vacía no tiene producto ni cantidad. */
export const lineaVacia = (l) => textoVacio(l?.producto_id) && textoVacio(l?.cantidad);

/**
 * Motivo por el que no se puede agregar otra línea, o '' si se puede.
 * productos: los activos que se pueden pedir. Orden: sin productos libres, última línea incompleta, máximo.
 */
export function motivoNoAgregar(lineas = [], productos = []) {
  const elegidos = new Set(lineas.filter((l) => !textoVacio(l.producto_id)).map((l) => String(l.producto_id)));
  const libres = productos.filter((p) => !elegidos.has(String(p.id))).length;
  if (libres === 0) return MENSAJE_SIN_PRODUCTOS;
  const ultima = lineas[lineas.length - 1];
  if (ultima && (textoVacio(ultima.producto_id) || textoVacio(ultima.cantidad))) return MENSAJE_COMPLETAR_LINEA;
  if (lineas.length >= MAX_LINEAS) return `Máximo ${MAX_LINEAS} productos por pedido.`;
  return '';
}

/**
 * Valida el pedido antes de enviarlo. lineas: [{ producto_id, cantidad }] (cantidad número o texto);
 * productosPorId: objeto o Map con { precio_venta, permite_decimales, ... }.
 * Devuelve { errores } con claves: cliente_id, tipo_pago, lineas, lineas[i].producto_id, lineas[i].cantidad.
 */
export function validarPedido({ cliente_id, tipo_pago, lineas } = {}, productosPorId) {
  const errores = {};
  if (!idValido(cliente_id)) errores.cliente_id = 'Seleccione una tienda.';
  if (!Object.keys(TIPOS_PAGO).includes(tipo_pago)) errores.tipo_pago = 'Seleccione el tipo de pago.';

  const lista = Array.isArray(lineas) ? lineas : [];
  if (lista.length < 1) {
    errores.lineas = 'Agregue al menos un producto.';
    return { errores };
  }
  if (lista.length > MAX_LINEAS) {
    errores.lineas = `El pedido puede tener como máximo ${MAX_LINEAS} productos.`;
    return { errores };
  }

  const vistos = new Set();
  const subtotales = [];
  let todasOk = true;
  lista.forEach((linea, i) => {
    let ok = true;
    const producto = idValido(linea?.producto_id) ? buscarProducto(productosPorId, linea.producto_id) : undefined;
    if (!idValido(linea?.producto_id)) {
      errores[`lineas[${i}].producto_id`] = 'Seleccione un producto.';
      ok = false;
    } else {
      const clave = Number(linea.producto_id);
      if (vistos.has(clave)) {
        errores[`lineas[${i}].producto_id`] = 'Producto repetido en el pedido';
        ok = false;
      }
      vistos.add(clave);
      if (!producto) {
        errores[`lineas[${i}].producto_id`] ||= 'El producto no está disponible.';
        ok = false;
      }
    }
    const r = parsearCantidad(String(linea?.cantidad ?? ''), {
      decimales: producto ? Boolean(producto.permite_decimales) : true,
    });
    if (r.error) {
      errores[`lineas[${i}].cantidad`] = r.error;
      ok = false;
    }
    if (ok) subtotales.push(subtotalLinea(r.valor, producto.precio_venta));
    else todasOk = false;
  });

  // Con más de una línea, las vacías se señalan aparte: no se envían (el formulario no hace POST).
  if (lista.length > 1 && lista.some(lineaVacia)) {
    errores.lineas = MENSAJE_LINEAS_VACIAS;
  } else if (todasOk) {
    const total = totalPedido(subtotales);
    if (total <= 0) errores.lineas = 'El total del pedido debe ser mayor que cero.';
    else if (total > MAX_TOTAL) errores.lineas = 'El total del pedido es demasiado grande.';
  }
  return { errores };
}

/**
 * Avisos NO bloqueantes (decide el backend): cantidad sobre el stock disponible y crédito insuficiente.
 * credito: { credito_disponible } de la tienda elegida (o null).
 */
export function avisosPedido({ lineas, tipo_pago } = {}, productosPorId, credito) {
  const avisos = [];
  const subtotales = [];
  for (const linea of Array.isArray(lineas) ? lineas : []) {
    const producto = buscarProducto(productosPorId, linea?.producto_id);
    if (!producto) continue;
    // Misma validación que el formulario: descarta textos como "1e21" o cantidades por encima del máximo,
    // que harían fallar el cálculo exacto (BigInt) durante el render y dejarían la página en blanco.
    const r = parsearCantidad(String(linea?.cantidad ?? ''), { decimales: Boolean(producto.permite_decimales) });
    if (r.error) continue;
    const cantidad = r.valor;
    if (producto.stock_disponible !== undefined && producto.stock_disponible !== null) {
      if (Math.round(cantidad * 1000) > Math.round(Number(producto.stock_disponible) * 1000)) {
        avisos.push(
          `${producto.nombre ?? 'El producto'}: la cantidad supera el stock disponible (${formatearCantidad(
            producto.stock_disponible,
            producto.unidad_abreviatura ?? '',
          )}).`,
        );
      }
    }
    subtotales.push(subtotalLinea(cantidad, producto.precio_venta));
  }
  if (tipo_pago === 'credito' && credito && credito.credito_disponible !== undefined && credito.credito_disponible !== null) {
    const total = totalPedido(subtotales);
    if (total > Number(credito.credito_disponible)) {
      avisos.push(
        `El total (${formatearMoneda(total)}) supera el crédito disponible de la tienda (${formatearMoneda(
          credito.credito_disponible,
        )}).`,
      );
    }
  }
  return avisos;
}

/** Solo un pedido pendiente puede cancelarse (RB-06). Usa `cancelable` de la API si viene. */
export function puedeCancelar(p) {
  if (!p) return false;
  if (typeof p.cancelable === 'boolean') return p.cancelable && p.estado === 'pendiente';
  return p.estado === 'pendiente';
}

/** Motivo de cancelación obligatorio, 3 a 255 caracteres (D9). Devuelve el mensaje de error o ''. */
export function validarMotivo(texto) {
  const t = typeof texto === 'string' ? texto.trim() : '';
  if (t === '') return 'Indique el motivo de la cancelación.';
  if (t.length < MOTIVO_MIN) return `El motivo debe tener al menos ${MOTIVO_MIN} caracteres.`;
  if (t.length > MOTIVO_MAX) return `El motivo no puede superar ${MOTIVO_MAX} caracteres.`;
  return '';
}

/**
 * Del 409 STOCK_INSUFICIENTE (detalles.lineas) a errores por línea del formulario:
 * { 'lineas[i].cantidad': 'Disponible: N abrev.' }, con i = índice de la línea en `lineas`.
 */
export function erroresDeLineas(apiError, lineas) {
  const porCampo = {};
  const faltantes = apiError?.detalles?.lineas;
  if (!Array.isArray(faltantes) || !Array.isArray(lineas)) return porCampo;
  for (const f of faltantes) {
    const i = lineas.findIndex((l) => Number(l?.producto_id) === Number(f.producto_id));
    if (i < 0) continue;
    // Con el formato del panel (es-EC): 2,5 kg, no 2.5 kg.
    porCampo[`lineas[${i}].cantidad`] = `Disponible: ${formatearCantidad(f.disponible, f.unidad_abreviatura ?? '')}.`;
  }
  return porCampo;
}
