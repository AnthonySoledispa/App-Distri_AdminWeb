import { api } from './cliente.js';

export const listarAsignaciones = (filtros = {}, opciones = {}) => api.get('/asignaciones', { ...opciones, query: filtros });
export const obtenerAsignacion = (id, opciones = {}) => api.get(`/asignaciones/${id}`, opciones);
export const crearAsignacion = (datos) => api.post('/asignaciones', datos);
export const cambiarRepartidor = (id, repartidorId) => api.patch(`/asignaciones/${id}`, { repartidor_id: repartidorId });
export const eliminarAsignacion = (id) => api.delete(`/asignaciones/${id}`);
