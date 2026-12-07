// Textos en español para el usuario, elegidos según el `codigo` del backend.
import { formatearCantidad, formatearMoneda } from './formato.js';

export const MENSAJES = {
  GENERICO: 'Ocurrió un error inesperado. Intente de nuevo.',
  CREDENCIALES_INVALIDAS: 'Correo o contraseña incorrectos.',
  USUARIO_INACTIVO: 'Usuario desactivado. Contacte al administrador.',
  CLIENTE_NO_PERMITIDO:
    'Esta cuenta no tiene acceso al panel web. Los repartidores ingresan desde la aplicación móvil.',
  DEMASIADOS_INTENTOS: 'Demasiados intentos fallidos. Intente de nuevo más tarde.',
  CONEXION: 'No se pudo conectar con el servidor. Verifique su conexión e intente de nuevo.',
  SERVICIO_NO_DISPONIBLE: 'El servicio no está disponible en este momento. Intente más tarde.',
  ACCESO_DENEGADO: 'No tiene permisos para realizar esta acción.',
  CORREO_DUPLICADO: 'Ya existe un usuario con ese correo.',
  USUARIO_NO_ENCONTRADO: 'El usuario ya no existe.',
  VALIDACION: 'Revise los datos ingresados.',
  INACTIVIDAD: 'Su sesión expiró por inactividad.',
  SESION_CERRADA: 'Su sesión fue cerrada. Inicie sesión nuevamente.',
  LOGOUT: 'Sesión cerrada correctamente.',
  UNIDAD_DUPLICADA: 'Ya existe una unidad con ese nombre o abreviatura.',
  CATEGORIA_DUPLICADA: 'Ya existe una categoría con ese nombre.',
  PRODUCTO_DUPLICADO: 'Ya existe un producto con ese nombre.',
  SKU_DUPLICADO: 'Ya existe un producto con ese SKU.',
  LOTE_VENCIDO: 'El lote está vencido: solo puede darse de baja, no aumentarse.',
  UNIDAD_NO_ENCONTRADA: 'La unidad ya no existe.',
  CATEGORIA_NO_ENCONTRADA: 'La categoría ya no existe.',
  PRODUCTO_NO_ENCONTRADO: 'El producto no existe o fue eliminado.',
  LOTE_NO_ENCONTRADO: 'El lote no existe para este producto.',
  UNIDAD_EN_USO: 'No se puede desactivar: hay productos activos que la usan.',
  CATEGORIA_EN_USO: 'No se puede desactivar: hay productos activos que la usan.',
  CATEGORIA_INACTIVA: 'La categoría está inactiva. Elija otra.',
  UNIDAD_INACTIVA: 'La unidad está inactiva. Elija otra.',
  PRODUCTO_INACTIVO: 'El producto está inactivo: actívelo para registrar entradas.',
  PRODUCTO_CON_MOVIMIENTOS: 'El producto tiene movimientos de inventario; solo puede desactivarse.',
  CAMBIO_NO_PERMITIDO:
    'No se puede cambiar a una categoría o unidad con distinto control de lotes o decimales: el producto tiene movimientos.',
  CAMBIO_LOTES_NO_PERMITIDO: 'No se puede cambiar el control de lotes: hay productos con movimientos.',
  LOTE_REQUERIDO: 'Indique el código de lote y la fecha de caducidad.',
  LOTE_NO_APLICA: 'Esta categoría no controla lotes.',
  LOTE_CADUCIDAD_DISTINTA: 'Ese lote ya existe con otra fecha de caducidad.',
  PRODUCTO_SIN_LOTES: 'La categoría de este producto no controla lotes.',
  STOCK_INSUFICIENTE: 'Stock insuficiente.',
  CLIENTE_DUPLICADO: 'Ya existe una tienda con ese nombre.',
  CLIENTE_NO_ENCONTRADO: 'La tienda no existe.',
  CLIENTE_INACTIVO: 'La tienda está inactiva.',
  RUTA_DUPLICADA: 'Ya existe una ruta con ese nombre.',
  RUTA_NO_ENCONTRADA: 'La ruta ya no existe.',
  RUTA_INACTIVA: 'La ruta está inactiva. Elija otra.',
  RUTA_EN_USO: 'No se puede desactivar: hay tiendas activas asignadas a esta ruta.',
  CREDITO_INSUFICIENTE: 'El monto supera el crédito disponible de la tienda.',
  PEDIDO_NO_ENCONTRADO: 'El pedido no existe.',
  PEDIDO_NO_CANCELABLE: 'Solo un pedido pendiente puede cancelarse.',
  TRANSICION_NO_PERMITIDA: 'El cambio de estado no está permitido para este pedido.',
  PEDIDO_NO_DESPACHABLE: 'Solo un pedido pendiente puede despacharse.',
  RUTA_SIN_REPARTIDOR: 'Esta ruta no tiene repartidor asignado para esa fecha.',
  REPARTIDOR_INACTIVO: 'El repartidor está inactivo. Elija otro.',
  REPARTIDOR_NO_ENCONTRADO: 'El repartidor no existe.',
  USUARIO_NO_REPARTIDOR: 'El usuario seleccionado no es un repartidor.',
  ASIGNACION_DUPLICADA: 'Esa ruta ya tiene un repartidor asignado en esa fecha.',
  ASIGNACION_EN_USO: 'No se puede eliminar: la asignación tiene pedidos despachados.',
  ASIGNACION_NO_ENCONTRADA: 'La asignación ya no existe.',
  ASIGNACION_PASADA: 'No se puede cambiar el repartidor de una asignación de un día pasado sin entregas pendientes.',
  RUTA_CON_ASIGNACIONES: 'No se puede desactivar: la ruta tiene repartidores asignados desde hoy en adelante. Quite esas asignaciones primero.',
  NOTA_NO_DISPONIBLE: 'La nota de entrega solo existe para pedidos despachados o entregados.',
  ABONO_EXCEDE_SALDO: 'El abono supera el saldo pendiente del pedido.',
  PEDIDO_NO_ABONABLE: 'Solo se registran abonos a pedidos a crédito ya entregados.',
  PEDIDO_CONTADO_NO_ABONABLE: 'Los pedidos al contado se cobran al entregar.',
  PAGO_NO_ENCONTRADO: 'El pago no existe.',
  PAGO_YA_ANULADO: 'Este pago ya estaba anulado.',
  PAGO_NO_ANULABLE: 'Los cobros al contado no se anulan.',
  // Plan R2: archivo del comprobante.
  ALMACENAMIENTO_NO_CONFIGURADO: 'El archivo del comprobante no está disponible en este servidor. Registre el abono sin archivo.',
  ALMACENAMIENTO_NO_DISPONIBLE: 'No se pudo contactar el almacenamiento de comprobantes. Intente de nuevo.',
  SUBIDA_FALLIDA: 'No se pudo subir el archivo del comprobante. Intente de nuevo o quite el archivo.',
  COMPROBANTE_YA_USADO: 'Este archivo de comprobante ya está vinculado a otro pago. Vuelva a adjuntarlo.',
  COMPROBANTE_NO_ENCONTRADO: 'Este pago no tiene archivo de comprobante.',
};

export const CODIGOS_CLIENTES = [
  'CLIENTE_DUPLICADO',
  'CLIENTE_NO_ENCONTRADO',
  'CLIENTE_INACTIVO',
  'RUTA_DUPLICADA',
  'RUTA_NO_ENCONTRADA',
  'RUTA_INACTIVA',
  'RUTA_EN_USO',
  'CREDITO_INSUFICIENTE',
];

export const CODIGOS_PEDIDOS = ['PEDIDO_NO_ENCONTRADO', 'PEDIDO_NO_CANCELABLE', 'TRANSICION_NO_PERMITIDA'];

export const CODIGOS_DESPACHOS = [
  'PEDIDO_NO_DESPACHABLE',
  'RUTA_SIN_REPARTIDOR',
  'REPARTIDOR_INACTIVO',
  'REPARTIDOR_NO_ENCONTRADO',
  'USUARIO_NO_REPARTIDOR',
  'ASIGNACION_DUPLICADA',
  'ASIGNACION_EN_USO',
  'ASIGNACION_NO_ENCONTRADA',
  'ASIGNACION_PASADA',
  'RUTA_CON_ASIGNACIONES',
  'NOTA_NO_DISPONIBLE',
];

export const CODIGOS_INVENTARIO = [
  'UNIDAD_DUPLICADA',
  'CATEGORIA_DUPLICADA',
  'PRODUCTO_DUPLICADO',
  'SKU_DUPLICADO',
  'LOTE_VENCIDO',
  'UNIDAD_NO_ENCONTRADA',
  'CATEGORIA_NO_ENCONTRADA',
  'PRODUCTO_NO_ENCONTRADO',
  'LOTE_NO_ENCONTRADO',
  'UNIDAD_EN_USO',
  'CATEGORIA_EN_USO',
  'CATEGORIA_INACTIVA',
  'UNIDAD_INACTIVA',
  'PRODUCTO_INACTIVO',
  'PRODUCTO_CON_MOVIMIENTOS',
  'CAMBIO_NO_PERMITIDO',
  'CAMBIO_LOTES_NO_PERMITIDO',
  'LOTE_REQUERIDO',
  'LOTE_NO_APLICA',
  'LOTE_CADUCIDAD_DISTINTA',
  'PRODUCTO_SIN_LOTES',
];

export const CODIGOS_COBROS = ['ABONO_EXCEDE_SALDO', 'PEDIDO_NO_ABONABLE', 'PAGO_NO_ENCONTRADO', 'PAGO_YA_ANULADO', 'PAGO_NO_ANULABLE'];

// Plan R2. Van antes que el 503 genérico: ALMACENAMIENTO_* son 503 pero con un mensaje propio.
export const CODIGOS_COMPROBANTES = [
  'ALMACENAMIENTO_NO_CONFIGURADO',
  'ALMACENAMIENTO_NO_DISPONIBLE',
  'SUBIDA_FALLIDA',
  'COMPROBANTE_YA_USADO',
  'COMPROBANTE_NO_ENCONTRADO',
];

const CODIGOS_CONEXION = ['RED', 'TIEMPO_AGOTADO', 'RESPUESTA_INVALIDA'];

function esServicioNoDisponible(e) {
  return e?.codigo === 'BD_NO_DISPONIBLE' || e?.codigo === 'ERROR_INTERNO' || e?.estado === 503 || e?.estado >= 500;
}

/** Mensaje para la pantalla de login. */
export function mensajeLogin(e) {
  if (!e) return MENSAJES.GENERICO;
  if (CODIGOS_CONEXION.includes(e.codigo)) return MENSAJES.CONEXION;
  switch (e.codigo) {
    case 'CREDENCIALES_INVALIDAS':
      return MENSAJES.CREDENCIALES_INVALIDAS;
    case 'USUARIO_INACTIVO':
      return MENSAJES.USUARIO_INACTIVO;
    case 'CLIENTE_NO_PERMITIDO':
      return MENSAJES.CLIENTE_NO_PERMITIDO;
    case 'DEMASIADOS_INTENTOS':
      return e.mensaje || MENSAJES.DEMASIADOS_INTENTOS;
    case 'VALIDACION':
      return MENSAJES.VALIDACION;
    default:
      if (e.estado === 401) return MENSAJES.CREDENCIALES_INVALIDAS;
      if (e.estado === 429) return e.mensaje || MENSAJES.DEMASIADOS_INTENTOS;
      if (esServicioNoDisponible(e)) return MENSAJES.SERVICIO_NO_DISPONIBLE;
      return MENSAJES.GENERICO;
  }
}

/** Mensaje general para acciones dentro del panel. */
export function mensajeError(e) {
  if (!e) return MENSAJES.GENERICO;
  if (CODIGOS_CONEXION.includes(e.codigo)) return MENSAJES.CONEXION;
  switch (e.codigo) {
    case 'ACCESO_DENEGADO':
      return MENSAJES.ACCESO_DENEGADO;
    case 'CORREO_DUPLICADO':
      return MENSAJES.CORREO_DUPLICADO;
    case 'USUARIO_NO_ENCONTRADO':
      return MENSAJES.USUARIO_NO_ENCONTRADO;
    case 'OPERACION_NO_PERMITIDA':
      return e.mensaje || MENSAJES.GENERICO;
    case 'VALIDACION':
      return e.mensaje || MENSAJES.VALIDACION;
    case 'STOCK_INSUFICIENTE': {
      if (e.detalles?.disponible === undefined || e.detalles?.disponible === null) return e.mensaje || MENSAJES.STOCK_INSUFICIENTE;
      // Desde un pedido, detalles.lineas trae la unidad de cada producto.
      const linea = e.detalles.lineas?.find((l) => Number(l.producto_id) === Number(e.detalles.producto_id));
      return `Stock insuficiente. Disponible: ${formatearCantidad(e.detalles.disponible, linea?.unidad_abreviatura ?? '')}.`;
    }
    case 'CREDITO_INSUFICIENTE':
      return e.detalles?.credito_disponible != null && e.detalles?.monto != null
        ? `Crédito disponible: ${formatearMoneda(e.detalles.credito_disponible)}; total del pedido: ${formatearMoneda(e.detalles.monto)}.`
        : MENSAJES.CREDITO_INSUFICIENTE;
    case 'ABONO_EXCEDE_SALDO': {
      // detalles.saldo_pedido: el saldo actual del pedido, leído por el backend con el pedido bloqueado.
      const saldo = e.detalles?.saldo_pedido;
      if (saldo === undefined || saldo === null) return MENSAJES.ABONO_EXCEDE_SALDO;
      return Math.round(Number(saldo) * 100) === 0
        ? 'El pedido no tiene saldo pendiente.'
        : `${MENSAJES.ABONO_EXCEDE_SALDO} Saldo: ${formatearMoneda(saldo)}.`;
    }
    case 'PEDIDO_NO_ABONABLE':
      return e.detalles?.tipo_pago === 'contado' ? MENSAJES.PEDIDO_CONTADO_NO_ABONABLE : MENSAJES.PEDIDO_NO_ABONABLE;
    case 'PRODUCTO_INACTIVO':
      // Desde un pedido el backend indica el producto (detalles.producto_id) y el mensaje trae su nombre.
      return e.detalles?.producto_id != null && e.mensaje ? e.mensaje : MENSAJES.PRODUCTO_INACTIVO;
    default:
      if (
        CODIGOS_INVENTARIO.includes(e.codigo) ||
        CODIGOS_CLIENTES.includes(e.codigo) ||
        CODIGOS_PEDIDOS.includes(e.codigo) ||
        CODIGOS_DESPACHOS.includes(e.codigo) ||
        CODIGOS_COBROS.includes(e.codigo) ||
        CODIGOS_COMPROBANTES.includes(e.codigo)
      )
        return MENSAJES[e.codigo];
      if (esServicioNoDisponible(e)) return MENSAJES.SERVICIO_NO_DISPONIBLE;
      return MENSAJES.GENERICO;
  }
}

/**
 * Flash que se muestra en el login al perder la sesión.
 * SESION_EXPIRADA se atribuye a inactividad solo si ya pasó el límite.
 */
export function mensajeSesionInvalida(codigo, { ultimaActividad, inactividadMinutos, ahora = Date.now() } = {}) {
  if (codigo === 'SESION_EXPIRADA' && ultimaActividad && inactividadMinutos) {
    if (ahora - ultimaActividad >= inactividadMinutos * 60_000 - 5000) return MENSAJES.INACTIVIDAD;
  }
  return MENSAJES.SESION_CERRADA;
}
