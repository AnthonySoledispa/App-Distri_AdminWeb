// Utilidades del Módulo 6 en la interfaz. Mismas reglas y textos que el backend (validacionesCobros y
// cobros.service), que valida de nuevo y decide: aquí solo se evita enviar lo que de seguro será rechazado.
import { formatearDia, formatearMoneda, hoyLocalISO } from './formato.js';
import { sumarDias } from './despachos.js';
import { MAX_TOTAL, MOTIVO_MAX, MOTIVO_MIN } from './pedidos.js';

export const METODOS_PAGO = { efectivo: 'Efectivo', transferencia: 'Transferencia' };
export const TIPOS_REGISTRO = { contado: 'Contado', abono: 'Abono' };
export const ESTADOS_PAGO = { valido: 'Válido', anulado: 'Anulado' };

export const MONTO_MAX_CARACTERES = 13;
export const COMPROBANTE_MIN = 3;
export const COMPROBANTE_MAX = 60;
export const OBSERVACION_MAX = 255;
export const AVISO_SEPARADORES = 'Escriba el monto sin separadores de miles.';

/** Dinero a centavos enteros (las comparaciones nunca se hacen con decimales: 0,1 + 0,2 = 0,30 exacto). */
export function aCentavos(valor) {
  return Math.round(Number(valor) * 100);
}

/**
 * Filtro del campo monto mientras se escribe o se pega (pedido del usuario, 05/12): solo dígitos y UN separador
 * decimal (coma o punto), 2 decimales como máximo y 13 caracteres. Letras, espacios, $, signos y demás se quitan.
 * Si el texto trae más de un separador (p. ej. "1.234,50" pegado), el campo no cambia: devuelve `anterior` y el aviso.
 * Devuelve { valor, aviso } (aviso '' si no hay nada que avisar).
 */
export function filtrarMonto(texto, anterior = '') {
  const limpio = String(texto ?? '').replace(/[^\d.,]/g, '');
  const separadores = limpio.match(/[.,]/g) ?? [];
  if (separadores.length > 1) return { valor: String(anterior ?? ''), aviso: AVISO_SEPARADORES };
  let valor = limpio;
  if (separadores.length === 1) {
    const i = limpio.search(/[.,]/);
    valor = limpio.slice(0, i + 1) + limpio.slice(i + 1, i + 3);
  }
  return { valor: valor.slice(0, MONTO_MAX_CARACTERES), aviso: '' };
}

/** Filtro del comprobante: letras (sin tildes), números, espacio y - _ / . #, hasta 60 caracteres. */
export function filtrarComprobante(texto) {
  return String(texto ?? '').replace(/[^A-Za-z0-9 _./#-]/g, '').slice(0, COMPROBANTE_MAX);
}

/** Texto del campo monto ("12,5" o "12.50") a número, o null si no tiene el formato. */
export function parsearMonto(texto) {
  const t = String(texto ?? '').trim();
  if (!/^\d+([.,]\d+)?$/.test(t)) return null;
  return Number(t.replace(',', '.'));
}

/**
 * Valida el abono antes de enviarlo. valores: { monto (texto), fecha_pago, metodo, comprobante, observacion };
 * contexto: { saldo (del pedido), fechaMinima (día de la entrega, 'YYYY-MM-DD'), hoy }.
 * Devuelve { errores, datos } con errores por campo y, si no hay errores, el cuerpo listo para POST /pagos (sin pedido_id).
 */
export function validarAbono(valores = {}, { saldo, fechaMinima, hoy } = {}) {
  const errores = {};
  const textoMonto = String(valores.monto ?? '').trim();
  const monto = parsearMonto(textoMonto);
  if (textoMonto === '') errores.monto = 'Ingrese el monto.';
  else if (monto === null) errores.monto = 'El monto debe ser un número.';
  else if (monto <= 0) errores.monto = 'El monto debe ser mayor que 0.';
  else if (!/^\d+([.,]\d{1,2})?$/.test(textoMonto)) errores.monto = 'El monto admite como máximo 2 decimales.';
  else if (monto > MAX_TOTAL) errores.monto = 'El monto es demasiado grande.';
  else if (saldo !== undefined && saldo !== null && aCentavos(monto) > aCentavos(saldo)) {
    errores.monto = aCentavos(saldo) === 0
      ? 'El pedido no tiene saldo pendiente.'
      : `El abono supera el saldo pendiente del pedido. Saldo: ${formatearMoneda(saldo)}.`;
  }

  const fecha = valores.fecha_pago || hoy;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fecha ?? ''))) errores.fecha_pago = 'Ingrese una fecha válida.';
  else if (hoy && fecha > hoy) errores.fecha_pago = 'La fecha del pago no puede ser futura.';
  else if (fechaMinima && fecha < fechaMinima) {
    errores.fecha_pago = `La fecha del pago no puede ser anterior a la entrega del pedido (${formatearDia(fechaMinima)}).`;
  }

  const metodo = valores.metodo || 'efectivo';
  if (!METODOS_PAGO[metodo]) errores.metodo = 'Seleccione el método de pago.';
  const comprobante = String(valores.comprobante ?? '').trim();
  if (comprobante === '') {
    if (metodo === 'transferencia') errores.comprobante = 'Indique el número de comprobante de la transferencia.';
  } else if (comprobante.length < COMPROBANTE_MIN || comprobante.length > COMPROBANTE_MAX) {
    errores.comprobante = `El comprobante debe tener entre ${COMPROBANTE_MIN} y ${COMPROBANTE_MAX} caracteres.`;
  } else if (filtrarComprobante(comprobante) !== comprobante) {
    errores.comprobante = 'El comprobante solo admite letras, números, espacios y - _ / . #';
  }

  const observacion = String(valores.observacion ?? '').trim();
  if (observacion.length > OBSERVACION_MAX) errores.observacion = `La observación no puede superar ${OBSERVACION_MAX} caracteres.`;

  if (Object.keys(errores).length) return { errores, datos: null };
  const datos = { monto: aCentavos(monto) / 100, fecha_pago: fecha, metodo };
  if (comprobante) datos.comprobante = comprobante;
  if (observacion) datos.observacion = observacion;
  return { errores, datos };
}

/** Antigüedad de la deuda más antigua: null -> "—", 0 -> "Hoy", 1 -> "1 día", n -> "n días". */
export function textoAntiguedad(dias) {
  if (dias === null || dias === undefined || !Number.isFinite(Number(dias))) return '—';
  const n = Math.max(0, Math.trunc(Number(dias)));
  if (n === 0) return 'Hoy';
  return n === 1 ? '1 día' : `${n} días`;
}

/** Solo un abono válido se puede anular; los cobros al contado no se anulan (D5). */
export function puedeAnular(pago) {
  return Boolean(pago) && pago.estado === 'valido' && pago.tipo === 'abono';
}

export const DIAS_POR_DEFECTO = 30;
export const RANGO_MAX_DIAS = 366;

/** Rango por defecto de la lista de pagos: los últimos 30 días, hoy incluido (fechas de Ecuador). */
export function rangoPorDefecto(hoy = hoyLocalISO()) {
  return { desde: sumarDias(hoy, -(DIAS_POR_DEFECTO - 1)), hasta: hoy };
}

/** Error del rango de fechas de pagos ('' si es válido): desde <= hasta y como máximo 366 días (mismo límite del backend). */
export function errorRangoPagos(desde, hasta) {
  if (!desde || !hasta) return '';
  if (desde > hasta) return 'La fecha "Desde" no puede ser posterior a "Hasta".';
  const dias = (Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86400000 + 1;
  if (dias > RANGO_MAX_DIAS) return `El rango no puede superar ${RANGO_MAX_DIAS} días.`;
  return '';
}

/**
 * Día de la entrega de un pedido en Ecuador ('YYYY-MM-DD'), fecha mínima del abono (regla del 05/12): entregado_en
 * (marca UTC) pasado a la zona del negocio; si falta, la fecha del pedido. El backend aplica la misma regla y decide.
 */
export function diaEntrega(pedido) {
  const marca = pedido?.entregado_en ? new Date(pedido.entregado_en) : null;
  if (marca && !Number.isNaN(marca.getTime())) return hoyLocalISO(marca);
  const m = /^\d{4}-\d{2}-\d{2}/.exec(String(pedido?.fecha_pedido ?? ''));
  return m ? m[0] : '';
}

/** Motivo de la anulación de un abono: obligatorio, 3 a 255 caracteres (mismos textos que el backend, D5). '' si es válido. */
export function validarMotivoAnulacion(texto) {
  const t = typeof texto === 'string' ? texto.trim() : '';
  if (t === '') return 'Indique el motivo de la anulación.';
  if (t.length < MOTIVO_MIN) return `El motivo debe tener al menos ${MOTIVO_MIN} caracteres.`;
  if (t.length > MOTIVO_MAX) return `El motivo no puede superar ${MOTIVO_MAX} caracteres.`;
  return '';
}

/**
 * Nota de la sección "Cobro" de un pedido (P7) según su tipo y estado ('' si no hace falta nota).
 * pedido: detalle de GET /pedidos/:id ({ tipo_pago, estado, cobro: { saldo, pagos } }).
 */
export function notaCobroPedido(pedido) {
  if (!pedido) return '';
  if (pedido.estado === 'cancelado') return 'Pedido cancelado: no tiene saldo por cobrar.';
  if (pedido.tipo_pago === 'contado') {
    if (pedido.estado !== 'entregado') return 'Se cobra al contado al entregar.';
    const cobro = (pedido.cobro?.pagos ?? []).find((p) => p.tipo === 'contado' && p.estado === 'valido');
    if (!cobro) return 'Entregado sin cobro al contado registrado.';
    return `Cobrado al contado el ${formatearDia(cobro.fecha_pago)} por ${cobro.cobrado_por_nombre ?? '—'}.`;
  }
  if (aCentavos(pedido.cobro?.saldo ?? 0) === 0) return 'Pagado por completo.';
  if (pedido.estado !== 'entregado') return 'Se podrá abonar al entregarse.';
  return '';
}

/**
 * Datos que necesita DialogoAbono a partir del detalle del pedido. La entrega sale del despacho y, si falta
 * (pedidos antiguos), del historial 'entregado' más reciente; diaEntrega usa la fecha del pedido como último recurso.
 */
export function pedidoParaAbono(pedido) {
  const historial = [...(pedido.historial ?? [])].reverse().find((h) => h.estado_nuevo === 'entregado');
  return {
    pedido_id: pedido.id,
    numero: pedido.numero,
    total: pedido.cobro?.total ?? pedido.total,
    pagado: pedido.cobro?.pagado ?? 0,
    saldo: pedido.cobro?.saldo ?? 0,
    entregado_en: pedido.despacho?.entregado_en ?? historial?.creado_en ?? null,
    fecha_pedido: pedido.fecha_pedido,
  };
}
