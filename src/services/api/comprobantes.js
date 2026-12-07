// Plan R2: archivo del comprobante. El backend firma URL de 5 minutos; el archivo va directo a R2 (no pasa por el
// backend) y la llave resultante se envía como `archivo` en POST /pagos. Las URL firmadas nunca se guardan ni se registran.
import { TIEMPO_MAXIMO_MS } from '../../config.js';
import { ApiError, api } from './cliente.js';

/** POST /pagos/comprobante -> { llave, url_subida, metodo, cabeceras, expira_en, tipo_mime, tamano_bytes }. */
export const solicitarSubidaAbono = (pedidoId, archivo) =>
  api.post('/pagos/comprobante', { pedido_id: pedidoId, tipo_mime: archivo.type, tamano_bytes: archivo.size });

/** GET /pagos/:id/comprobante -> { url_lectura, tipo_mime, expira_en }. */
export const verComprobante = (pagoId) => api.get(`/pagos/${pagoId}/comprobante`);

/**
 * Sube el archivo con PUT a la URL firmada, con las cabeceras que firmó el backend (Content-Type). Sin token: la
 * autorización va en la URL. Cualquier fallo (red, tiempo, 4xx/5xx de R2) -> ApiError SUBIDA_FALLIDA.
 */
export async function subirArchivo(subida, archivo, { fetchImpl = globalThis.fetch } = {}) {
  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), TIEMPO_MAXIMO_MS * 4); // archivos de hasta 5 MB
  try {
    const r = await fetchImpl(subida.url_subida, {
      method: subida.metodo || 'PUT',
      headers: subida.cabeceras ?? { 'Content-Type': archivo.type },
      body: archivo,
      signal: controlador.signal,
    });
    if (!r.ok) throw new Error(`R2 ${r.status}`);
  } catch {
    throw new ApiError({ estado: 0, codigo: 'SUBIDA_FALLIDA', mensaje: 'No se pudo subir el archivo del comprobante.' });
  } finally {
    clearTimeout(temporizador);
  }
}

/** Pide la URL y sube el archivo para un abono del pedido. Devuelve la llave para POST /pagos. */
export async function subirComprobanteAbono(pedidoId, archivo, opciones) {
  const subida = await solicitarSubidaAbono(pedidoId, archivo);
  await subirArchivo(subida, archivo, opciones);
  return subida.llave;
}
