// Plan R2: archivo del comprobante (foto o PDF) de un abono por transferencia. Funciones puras.
// El backend vuelve a validar todo: tipo, tamaño (firmado en la URL) y el contenido real (primeros bytes).

/** Tipos aceptados (mismos que el backend) y su nombre corto. */
export const TIPOS_COMPROBANTE = Object.freeze({
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
  'application/pdf': 'PDF',
});
export const ACEPTA_COMPROBANTE = Object.keys(TIPOS_COMPROBANTE).join(',');
export const COMPROBANTE_MAX_BYTES = 5 * 1024 * 1024; // R2_COMPROBANTE_MAX_MB por defecto
export const BYTES_FIRMA = 8;

const FIRMAS = Object.freeze({
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/png': [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  'application/pdf': [0x25, 0x50, 0x44, 0x46], // %PDF
});

/** 812345 -> "793 KB"; 2.5 MB -> "2,5 MB". */
export function tamanoLegible(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(Math.round((n / (1024 * 1024)) * 10) / 10).toString().replace('.', ',')} MB`;
}

/**
 * Archivo elegido ({ type, size } de un File) -> mensaje de error o '' si sirve. null/undefined -> '' (es opcional).
 */
export function validarArchivoComprobante(archivo, maxBytes = COMPROBANTE_MAX_BYTES) {
  if (!archivo) return '';
  if (!TIPOS_COMPROBANTE[archivo.type]) return 'El comprobante debe ser una imagen JPG o PNG, o un PDF.';
  if (!Number.isFinite(archivo.size) || archivo.size <= 0) return 'El archivo está vacío.';
  if (archivo.size > maxBytes) return `El archivo supera el máximo de ${tamanoLegible(maxBytes)}.`;
  return '';
}

/** ¿Los primeros bytes (Uint8Array/Array) corresponden al tipo? */
export function firmaCoincide(tipo, bytes) {
  const firma = FIRMAS[tipo];
  if (!firma || !bytes || bytes.length < firma.length) return false;
  return firma.every((b, i) => bytes[i] === b);
}

export const MSJ_CONTENIDO_INVALIDO = 'El archivo no es una imagen JPG/PNG ni un PDF válido.';

/**
 * Validación completa en el navegador: tipo y tamaño, y después la firma leyendo solo los primeros bytes.
 * leerBytes(archivo, n) -> Promise<Uint8Array> (inyectable en pruebas). Devuelve el mensaje de error o ''.
 */
export async function revisarArchivoComprobante(archivo, { leerBytes = leerPrimerosBytes, maxBytes } = {}) {
  const error = validarArchivoComprobante(archivo, maxBytes);
  if (error || !archivo) return error;
  try {
    return firmaCoincide(archivo.type, await leerBytes(archivo, BYTES_FIRMA)) ? '' : MSJ_CONTENIDO_INVALIDO;
  } catch {
    return 'No se pudo leer el archivo. Elíjalo de nuevo.';
  }
}

/** Primeros n bytes de un File/Blob (sin leerlo entero). */
export async function leerPrimerosBytes(archivo, n) {
  return new Uint8Array(await archivo.slice(0, n).arrayBuffer());
}
