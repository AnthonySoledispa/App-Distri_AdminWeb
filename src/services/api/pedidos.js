import { api, descargar } from './cliente.js';

export const listarPedidos = (filtros = {}, opciones = {}) => api.get('/pedidos', { ...opciones, query: filtros });
export const obtenerPedido = (id, opciones = {}) => api.get(`/pedidos/${id}`, opciones);
export const crearPedido = (datos) => api.post('/pedidos', datos);
export const cancelarPedido = (id, motivo) => api.patch(`/pedidos/${id}/cancelar`, { motivo });
export const despacharPedido = (id, datos = {}) => api.post(`/pedidos/${id}/despachar`, datos);
// El nombre sale del Content-Disposition del servidor (expuesto por CORS); `nombreDefecto` solo si no viniera.
export const descargarNotaEntrega = (id, nombreDefecto = 'nota-entrega.pdf') =>
  descargar(`/pedidos/${id}/nota-entrega`, { nombreDefecto });
