// Módulo 8: sueldo y pagos al repartidor (solo administrador). El backend valida de nuevo y calcula los montos.
import { api, descargar } from './cliente.js';

export const resumenRepartidores = (filtros = {}, opciones = {}) => api.get('/pagos-repartidor/resumen', { ...opciones, query: filtros });
export const sugeridoPago = (filtros, opciones = {}) => api.get('/pagos-repartidor/sugerido', { ...opciones, query: filtros });
export const listarPagosRepartidor = (filtros = {}, opciones = {}) => api.get('/pagos-repartidor', { ...opciones, query: filtros });
export const cambiarSueldo = (repartidorId, datos) => api.put(`/pagos-repartidor/repartidores/${repartidorId}/sueldo`, datos);
export const registrarPagoRepartidor = (datos) => api.post('/pagos-repartidor', datos);
export const anularPagoRepartidor = (id, motivo) => api.patch(`/pagos-repartidor/${id}/anular`, { motivo });
export const descargarComprobanteRepartidor = (id) =>
  descargar(`/pagos-repartidor/${id}/pdf`, { nombreDefecto: `pago-repartidor-${id}.pdf` });
