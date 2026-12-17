// Módulo 8: ubicación de las tiendas (latitud/longitud). Mismas reglas que el backend, que valida de nuevo.

/** Centro por defecto del mapa (Chone, Manabí). */
export const CENTRO_DEFECTO = [-0.6979, -80.0936];
export const ZOOM_DEFECTO = 14;
export const ZOOM_PUNTO = 17;

const redondear = (n) => Math.round(n * 1e6) / 1e6;

/** "lat, lng" con 6 decimales como máximo (lo que se muestra en el campo). '' si no hay ubicación. */
export function textoUbicacion(latitud, longitud) {
  if (latitud === null || latitud === undefined || longitud === null || longitud === undefined) return '';
  return `${redondear(Number(latitud))}, ${redondear(Number(longitud))}`;
}

/**
 * Lee el texto pegado de Google Maps ("-0.695300, -80.093600") o escrito a mano.
 * Acepta coma o espacio entre los dos números y punto decimal.
 * Devuelve { valor: null } si está vacío, { valor: { latitud, longitud } } o { error }.
 */
export function parsearUbicacion(texto) {
  const t = String(texto ?? '').trim();
  if (t === '') return { valor: null };
  const m = /^(-?\d{1,3}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/.exec(t);
  if (!m) return { error: 'Escriba la latitud y la longitud separadas por coma, por ejemplo: -0.6953, -80.0936' };
  const latitud = Number(m[1]); const longitud = Number(m[2]);
  if (latitud < -90 || latitud > 90) return { error: 'La latitud debe estar entre -90 y 90.' };
  if (longitud < -180 || longitud > 180) return { error: 'La longitud debe estar entre -180 y 180.' };
  return { valor: { latitud: redondear(latitud), longitud: redondear(longitud) } };
}

/** true si el objeto tiene latitud y longitud numéricas. */
export const tieneUbicacion = (o) => typeof o?.latitud === 'number' && typeof o?.longitud === 'number';

/** Enlace para abrir el punto en Google Maps (navegación del repartidor o revisión del admin). */
export const enlaceGoogleMaps = (latitud, longitud) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${latitud},${longitud}`)}`;
