// Utilidades del Módulo 7 en la interfaz. El backend valida de nuevo y calcula los totales; aquí solo se arman
// los filtros (con fechas de Ecuador), los atajos de fecha y los textos de vencimiento.
import { errorRangoPagos } from './cobros.js';
import { sumarDias } from './despachos.js';
import { hoyLocalISO } from './formato.js';

export const TIPOS_REPORTE = [
  { valor: 'ventas', etiqueta: 'Ventas' },
  { valor: 'mas-vendidos', etiqueta: 'Más vendidos' },
  { valor: 'stock', etiqueta: 'Stock actual' },
  { valor: 'cuentas', etiqueta: 'Cuentas por cobrar' },
];
export const AGRUPACIONES = [
  { valor: 'tienda', etiqueta: 'Por tienda' },
  { valor: 'producto', etiqueta: 'Por producto' },
  { valor: 'ruta', etiqueta: 'Por ruta' },
];
export const CRITERIOS = [
  { valor: 'monto', etiqueta: 'Monto vendido' },
  { valor: 'cantidad', etiqueta: 'Cantidad vendida' },
];
export const ESTADOS_STOCK = [
  { valor: 'activo', etiqueta: 'Activos' },
  { valor: 'inactivo', etiqueta: 'Inactivos' },
  { valor: 'todos', etiqueta: 'Todos' },
];
export const LIMITES = [5, 10, 15, 20, 30, 50];
export const LIMITE_DEFECTO = 10;

/** Claves de la URL de /reportes (los filtros se pueden compartir y sobreviven a recargar). */
export const CLAVES_URL = [
  'tipo', 'agrupar', 'desde', 'hasta', 'ruta_id', 'cliente_id', 'categoria_id', 'limite', 'criterio', 'estado', 'solo_bajo', 'buscar',
];

/** Filtros propios de cada pestaña (lo demás de la URL no se envía). */
const CLAVES_POR_TIPO = {
  ventas: ['agrupar', 'desde', 'hasta', 'ruta_id', 'cliente_id', 'categoria_id'],
  'mas-vendidos': ['desde', 'hasta', 'limite', 'criterio'],
  stock: ['categoria_id', 'estado', 'solo_bajo', 'buscar'],
  cuentas: ['ruta_id', 'buscar'],
};
const CON_FECHAS = (tipo) => tipo === 'ventas' || tipo === 'mas-vendidos';

/** Pestaña válida de la URL (por defecto, Ventas). */
export const tipoValido = (tipo) => (TIPOS_REPORTE.some((t) => t.valor === tipo) ? tipo : 'ventas');

/** Primer día del mes de una fecha 'YYYY-MM-DD'. */
export const primerDiaMes = (iso) => `${iso.slice(0, 7)}-01`;

/** Rango del mes actual hasta hoy (D7-5: el que usa el backend si no se indica nada). */
export function rangoPorDefecto(hoy = hoyLocalISO()) {
  return { desde: primerDiaMes(hoy), hasta: hoy };
}

/**
 * Atajos de fecha en la zona de Ecuador. Semana: de lunes a hoy. Mes anterior: del día 1 al último día, aunque
 * cambie el año. Nunca incluyen fechas futuras.
 */
export function atajosFecha(hoy = hoyLocalISO()) {
  const [a, m, d] = hoy.split('-').map(Number);
  const diaSemana = new Date(Date.UTC(a, m - 1, d)).getUTCDay(); // 0 = domingo
  const desdeLunes = (diaSemana + 6) % 7;
  const inicioMes = primerDiaMes(hoy);
  return [
    { clave: 'hoy', etiqueta: 'Hoy', desde: hoy, hasta: hoy },
    { clave: 'semana', etiqueta: 'Esta semana', desde: sumarDias(hoy, -desdeLunes), hasta: hoy },
    { clave: 'mes', etiqueta: 'Este mes', desde: inicioMes, hasta: hoy },
    { clave: 'mes_anterior', etiqueta: 'Mes anterior', desde: primerDiaMes(sumarDias(inicioMes, -1)), hasta: sumarDias(inicioMes, -1) },
  ];
}

/** Atajo que coincide con el rango dado ('' si ninguno). */
export function atajoActivo(desde, hasta, hoy = hoyLocalISO()) {
  return atajosFecha(hoy).find((x) => x.desde === desde && x.hasta === hasta)?.clave ?? '';
}

/** Error del rango ('' si es válido): desde <= hasta, sin fechas futuras y máximo 366 días (como el backend). */
export function errorRango(desde, hasta, hoy = hoyLocalISO()) {
  if (hasta && hasta > hoy) return 'La fecha final no puede ser futura.';
  if (desde && desde > hoy) return 'La fecha inicial no puede ser futura.';
  return errorRangoPagos(desde, hasta);
}

/**
 * Filtros que se envían al backend para la pestaña `tipo` a partir de los valores de la URL. Las fechas vacías
 * toman el mes actual; ventas siempre lleva `agrupar`; la categoría solo se envía al agrupar por producto.
 */
export function filtrosParaApi(tipo, valores = {}, hoy = hoyLocalISO()) {
  const t = tipoValido(tipo);
  const v = { ...valores };
  if (t === 'ventas' && !['tienda', 'producto', 'ruta'].includes(v.agrupar)) v.agrupar = 'tienda';
  if (CON_FECHAS(t)) {
    const porDefecto = rangoPorDefecto(hoy);
    v.desde = v.desde || porDefecto.desde;
    v.hasta = v.hasta || porDefecto.hasta;
  }
  const filtros = {};
  for (const k of CLAVES_POR_TIPO[t]) {
    if (v[k] === undefined || v[k] === null || v[k] === '') continue;
    filtros[k] = v[k];
  }
  if (t === 'ventas' && v.agrupar !== 'producto') delete filtros.categoria_id;
  if (t === 'stock' && filtros.solo_bajo !== 'true') delete filtros.solo_bajo;
  if (t === 'stock' && filtros.estado === 'activo') delete filtros.estado; // es el valor por defecto del backend
  return filtros;
}

/** Enlace a /reportes con los filtros dados (se usa desde las tarjetas del inicio). */
export function enlaceReporte(tipo, filtros = {}) {
  const p = new URLSearchParams({ tipo });
  for (const [k, v] of Object.entries(filtros)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  return `/reportes?${p.toString()}`;
}

/** Suma de una columna en centavos enteros (nunca con decimales): [{monto: 0.1}, {monto: 0.2}] -> 0.3. */
export function sumarColumna(items, clave) {
  const centavos = (items ?? []).reduce((t, x) => t + Math.round(Number(x?.[clave] ?? 0) * 100), 0);
  return centavos / 100;
}

/** Errores del backend { campo, mensaje } como mapa campo -> mensaje (el primero de cada campo). */
export function erroresPorCampo(error) {
  const mapa = {};
  if (error?.codigo !== 'VALIDACION') return mapa;
  for (const e of error.errores ?? []) if (e?.campo && !mapa[e.campo]) mapa[e.campo] = e.mensaje;
  return mapa;
}

export const ESTADOS_STOCK_TEXTO = { agotado: 'Agotado', bajo: 'Stock bajo', normal: 'Normal' };
export const VARIANTE_STOCK = { agotado: 'vencido', bajo: 'stock-bajo', normal: 'stock-ok' };

export const TRAMOS_ANTIGUEDAD = [
  { clave: 'sin_plazo', etiqueta: 'Sin plazo' },
  { clave: 'al_dia', etiqueta: 'Al día' },
  { clave: 'de_1_a_15', etiqueta: 'Vencido de 1 a 15 días' },
  { clave: 'de_16_a_30', etiqueta: 'Vencido de 16 a 30 días' },
  { clave: 'mas_de_30', etiqueta: 'Vencido más de 30 días' },
];

/** "Vencido hace 1 día" / "Vencido hace N días"; '' si no está vencido. */
export function textoVencido(dias) {
  const n = Math.trunc(Number(dias));
  if (!Number.isFinite(n) || n <= 0) return '';
  return n === 1 ? 'Vencido hace 1 día' : `Vencido hace ${n} días`;
}

/** Plazo de pago de una tienda: 0/vacío -> "Sin plazo", 1 -> "1 día", n -> "n días"; null si no se conoce. */
export function textoPlazo(dias) {
  if (dias === null || dias === undefined || dias === '') return null;
  const n = Number(dias);
  if (!Number.isFinite(n)) return null;
  if (n <= 0) return 'Sin plazo';
  return n === 1 ? '1 día' : `${n} días`;
}

/** Estado de vencimiento de un pedido o tienda: { variante, texto } según fecha límite y días de atraso. */
export function estadoVencimiento(fechaLimite, diasVencido) {
  if (!fechaLimite) return { variante: 'inactivo', texto: 'Sin plazo' };
  const texto = textoVencido(diasVencido);
  if (texto) return { variante: 'vencido', texto };
  return { variante: 'vigente', texto: 'Al día' };
}

/** Fecha límite más próxima entre los pedidos con plazo ('' si ninguno), para la columna "Vence" de la tienda. */
export function primerVencimiento(pedidos) {
  const fechas = (pedidos ?? []).map((p) => p.fecha_limite).filter(Boolean).sort();
  return fechas[0] ?? '';
}

/** Mapas de vencimiento por tienda y por pedido a partir de /reportes/cuentas-por-cobrar. */
export function mapasVencimiento(datos) {
  const porTienda = new Map();
  const porPedido = new Map();
  for (const c of datos?.items ?? []) {
    porTienda.set(c.cliente_id, {
      plazo: c.plazo_credito_dias,
      vencido: c.saldo_vencido,
      diasMax: c.dias_vencido_max,
      vence: primerVencimiento(c.pedidos),
    });
    for (const p of c.pedidos ?? []) porPedido.set(p.pedido_id, p);
  }
  return { porTienda, porPedido };
}

/** Plazo escrito en el formulario de tienda: entero de 0 a 90. Devuelve '' si es válido o el mensaje de error. */
export const PLAZO_MAX = 90;
export function errorPlazo(entrada) {
  const t = String(entrada ?? '').trim();
  if (t === '') return 'Indique el plazo de pago en días (0 = sin plazo).';
  if (!/^\d+$/.test(t)) return 'El plazo debe ser un número entero de días.';
  if (Number(t) > PLAZO_MAX) return `El plazo no puede superar ${PLAZO_MAX} días.`;
  return '';
}
