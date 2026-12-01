import { api } from './cliente.js';

export const listarPedidos = (filtros = {}, opciones = {}) => api.get('/pedidos', { ...opciones, query: filtros });
export const obtenerPedido = (id, opciones = {}) => api.get(`/pedidos/${id}`, opciones);
export const crearPedido = (datos) => api.post('/pedidos', datos);
export const cancelarPedido = (id, motivo) => api.patch(`/pedidos/${id}/cancelar`, { motivo });
