// Módulo 8: reglas del formulario de sueldo y de pago al repartidor (las mismas del backend, que valida de nuevo).
import { parsearMonto } from './cobros.js';

export const TIPOS_SUELDO = { diario: 'Diario', semanal: 'Semanal' };
export const MAX_SUELDO = 9999.99;
export const MAX_PAGO = 99999.99;
export const MAX_PERIODO_DIAS = 62;

const dosDecimales = (n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
const REGEX_ISO = /^\d{4}-\d{2}-\d{2}$/;
const utc = (iso) => { const [a, m, d] = iso.split('-').map(Number); return Date.UTC(a, m - 1, d); };
export const diasEntre = (a, b) => Math.round((utc(b) - utc(a)) / 86400000);
export const sumarDias = (iso, n) => new Date(utc(iso) + n * 86400000).toISOString().slice(0, 10);
/** 0 = domingo ... 6 = sábado. */
export const diaSemana = (iso) => new Date(utc(iso)).getUTCDay();

/** "$15,50 por día" / "Sin sueldo". */
export function textoSueldo(tipo, monto, formatear) {
  if (!tipo) return 'Sin sueldo';
  return `${formatear(monto)} ${tipo === 'semanal' ? 'por semana' : 'por día'}`;
}

function errorMonto(texto, max, etiqueta) {
  const n = parsearMonto(texto);
  if (n === null) return { error: `${etiqueta} debe ser un número, por ejemplo 15,50.` };
  if (n <= 0) return { error: `${etiqueta} debe ser mayor que 0.` };
  if (!dosDecimales(n)) return { error: `${etiqueta} admite como máximo 2 decimales.` };
  if (n > max) return { error: `${etiqueta} no puede superar ${max}.` };
  return { valor: n };
}

/** Sueldo: { tipo ('' = sin sueldo), monto (texto) } -> { errores, datos } con datos listos para el PUT. */
export function validarSueldo({ tipo, monto }) {
  if (!tipo) return { errores: {}, datos: { sueldo_tipo: null, sueldo_monto: null } };
  const errores = {};
  if (!TIPOS_SUELDO[tipo]) errores.tipo = 'Elija diario o semanal.';
  const m = errorMonto(monto, MAX_SUELDO, 'El sueldo');
  if (m.error) errores.monto = m.error;
  return { errores, datos: Object.keys(errores).length ? null : { sueldo_tipo: tipo, sueldo_monto: m.valor } };
}

/** Errores del periodo { desde, hasta } (o {} si es válido). Con semanal exige de lunes a domingo. */
export function erroresPeriodo(desde, hasta, hoy, tipo) {
  const e = {};
  if (!REGEX_ISO.test(desde ?? '')) e.periodo_desde = 'Elija la fecha de inicio.';
  if (!REGEX_ISO.test(hasta ?? '')) e.periodo_hasta = 'Elija la fecha final.';
  if (Object.keys(e).length) return e;
  if (desde > hasta) e.periodo_desde = 'El inicio no puede ser posterior al final.';
  else if (hasta > hoy) e.periodo_hasta = 'El periodo no puede terminar en una fecha futura.';
  else if (diasEntre(desde, hasta) + 1 > MAX_PERIODO_DIAS) e.periodo_hasta = `El periodo no puede superar ${MAX_PERIODO_DIAS} días.`;
  else if (tipo === 'semanal' && diaSemana(desde) !== 1) e.periodo_desde = 'Con sueldo semanal, el periodo empieza un lunes.';
  else if (tipo === 'semanal' && diaSemana(hasta) !== 0) e.periodo_hasta = 'Con sueldo semanal, el periodo termina un domingo.';
  return e;
}

/** Periodo sugerido: desde el primer día pendiente (o el de la semana) hasta hoy (o el último domingo con semanal). */
export function periodoSugerido(pendiente, tipo, hoy) {
  if (tipo === 'semanal') {
    const domingo = sumarDias(hoy, -diaSemana(hoy)); // último domingo (hoy si es domingo)
    const base = pendiente?.desde && pendiente.desde <= domingo ? pendiente.desde : sumarDias(domingo, -6);
    const lunes = sumarDias(base, -((diaSemana(base) + 6) % 7));
    return { desde: lunes, hasta: domingo };
  }
  const desde = pendiente?.desde ?? hoy;
  const hasta = pendiente?.hasta ?? hoy;
  return { desde: diasEntre(desde, hasta) + 1 > MAX_PERIODO_DIAS ? sumarDias(hasta, -(MAX_PERIODO_DIAS - 1)) : desde, hasta };
}

/** Pago: valores del formulario -> { errores, datos } con datos listos para el POST (sin repartidor_id). */
export function validarPago(valores, { hoy, tipo }) {
  const errores = erroresPeriodo(valores.periodo_desde, valores.periodo_hasta, hoy, tipo);
  const m = errorMonto(valores.monto, MAX_PAGO, 'El monto');
  if (m.error) errores.monto = m.error;
  if (!REGEX_ISO.test(valores.fecha_pago ?? '')) errores.fecha_pago = 'Elija la fecha del pago.';
  else if (valores.fecha_pago > hoy) errores.fecha_pago = 'La fecha del pago no puede ser futura.';
  else if (REGEX_ISO.test(valores.periodo_desde ?? '') && valores.fecha_pago < valores.periodo_desde) {
    errores.fecha_pago = 'La fecha del pago no puede ser anterior al inicio del periodo.';
  }
  if (String(valores.observacion ?? '').trim().length > 255) errores.observacion = 'La observación no puede superar 255 caracteres.';
  if (Object.keys(errores).length) return { errores, datos: null };
  const datos = {
    periodo_desde: valores.periodo_desde, periodo_hasta: valores.periodo_hasta, monto: m.valor,
    metodo: valores.metodo, fecha_pago: valores.fecha_pago,
  };
  const obs = String(valores.observacion ?? '').trim();
  if (obs) datos.observacion = obs;
  return { errores, datos };
}
