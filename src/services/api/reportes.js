// Módulo 7: reportes del administrador. El backend valida los filtros de nuevo y calcula todos los totales.
import { api, descargar } from './cliente.js';

export const obtenerInicio = (opciones = {}) => api.get('/reportes/inicio', opciones);
export const reporteVentas = (filtros = {}, opciones = {}) => api.get('/reportes/ventas', { ...opciones, query: filtros });
export const reporteMasVendidos = (filtros = {}, opciones = {}) => api.get('/reportes/mas-vendidos', { ...opciones, query: filtros });
export const reporteStock = (filtros = {}, opciones = {}) => api.get('/reportes/stock', { ...opciones, query: filtros });
export const reporteCuentas = (filtros = {}, opciones = {}) => api.get('/reportes/cuentas-por-cobrar', { ...opciones, query: filtros });

/** Ruta del backend de cada pestaña de Reportes. */
export const RUTAS_REPORTE = {
  ventas: '/reportes/ventas',
  'mas-vendidos': '/reportes/mas-vendidos',
  stock: '/reportes/stock',
  cuentas: '/reportes/cuentas-por-cobrar',
};

/** PDF del reporte con los mismos filtros: devuelve { blob, nombre } (el nombre lo manda el backend). */
export const descargarPdf = (tipo, filtros = {}, opciones = {}) =>
  descargar(`${RUTAS_REPORTE[tipo]}/pdf`, { ...opciones, query: filtros, nombreDefecto: `reporte-${tipo}.pdf` });
