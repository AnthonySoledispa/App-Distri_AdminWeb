// Módulo 6: cobros del administrador (cuentas por cobrar y pagos). El backend valida de nuevo y decide.
import { api } from './cliente.js';

export const listarCuentas = (filtros = {}, opciones = {}) => api.get('/cuentas-por-cobrar', { ...opciones, query: filtros });
export const obtenerCuenta = (clienteId, opciones = {}) => api.get(`/cuentas-por-cobrar/${clienteId}`, opciones);
export const listarPagos = (filtros = {}, opciones = {}) => api.get('/pagos', { ...opciones, query: filtros });
export const obtenerPago = (id, opciones = {}) => api.get(`/pagos/${id}`, opciones);
export const registrarPago = (datos) => api.post('/pagos', datos);
export const anularPago = (id, motivo) => api.patch(`/pagos/${id}/anular`, { motivo });
