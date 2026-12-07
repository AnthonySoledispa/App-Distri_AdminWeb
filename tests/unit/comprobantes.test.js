import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  COMPROBANTE_MAX_BYTES,
  MSJ_CONTENIDO_INVALIDO,
  firmaCoincide,
  leerPrimerosBytes,
  revisarArchivoComprobante,
  tamanoLegible,
  validarArchivoComprobante,
} from '../../src/utils/comprobantes.js';
import { subirArchivo, subirComprobanteAbono } from '../../src/services/api/comprobantes.js';
import { guardarSesion } from '../../src/services/almacenSesion.js';
import { mensajeError } from '../../src/utils/mensajesError.js';

// U37 (plan R2): archivo del comprobante en el panel.
const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PDF = [...new TextEncoder().encode('%PDF-1.7')];

describe('U37 archivo del comprobante: validaciones', () => {
  it('tamanoLegible', () => {
    expect(tamanoLegible(512)).toBe('512 B');
    expect(tamanoLegible(812345)).toBe('793 KB');
    expect(tamanoLegible(5 * 1024 * 1024)).toBe('5 MB');
    expect(tamanoLegible(2.5 * 1024 * 1024)).toBe('2,5 MB');
  });

  it('validarArchivoComprobante: opcional; solo JPG, PNG o PDF; ni vacío ni mayor a 5 MB', () => {
    expect(validarArchivoComprobante(null)).toBe('');
    expect(validarArchivoComprobante({ type: 'image/jpeg', size: 1 })).toBe('');
    expect(validarArchivoComprobante({ type: 'application/pdf', size: COMPROBANTE_MAX_BYTES })).toBe('');
    for (const type of ['image/gif', 'image/webp', 'text/plain', '']) {
      expect(validarArchivoComprobante({ type, size: 10 })).toBe('El comprobante debe ser una imagen JPG o PNG, o un PDF.');
    }
    expect(validarArchivoComprobante({ type: 'image/png', size: 0 })).toBe('El archivo está vacío.');
    expect(validarArchivoComprobante({ type: 'image/png', size: COMPROBANTE_MAX_BYTES + 1 })).toBe('El archivo supera el máximo de 5 MB.');
  });

  it('firmaCoincide: JPEG FF D8 FF, PNG 89 50 4E 47 0D 0A 1A 0A, PDF %PDF; cruzados, cortos o vacíos no', () => {
    expect(firmaCoincide('image/jpeg', JPEG)).toBe(true);
    expect(firmaCoincide('image/png', PNG)).toBe(true);
    expect(firmaCoincide('application/pdf', PDF)).toBe(true);
    expect(firmaCoincide('image/jpeg', PNG)).toBe(false);
    expect(firmaCoincide('image/png', PNG.slice(0, 4))).toBe(false);
    expect(firmaCoincide('application/pdf', [])).toBe(false);
    expect(firmaCoincide('image/gif', [...new TextEncoder().encode('GIF89a')])).toBe(false);
  });

  it('revisarArchivoComprobante: tipo y tamaño primero; después lee solo los primeros 8 bytes', async () => {
    const leidos = [];
    const leerBytes = async (archivo, n) => { leidos.push(n); return archivo.bytes; };
    expect(await revisarArchivoComprobante({ type: 'image/png', size: 100, bytes: PNG }, { leerBytes })).toBe('');
    expect(leidos).toEqual([8]);
    expect(await revisarArchivoComprobante({ type: 'image/jpeg', size: 100, bytes: PNG }, { leerBytes })).toBe(MSJ_CONTENIDO_INVALIDO);
    expect(await revisarArchivoComprobante({ type: 'image/gif', size: 100, bytes: PNG }, { leerBytes })).toMatch(/JPG o PNG/);
    expect(leidos).toHaveLength(2); // el gif no se lee
    expect(await revisarArchivoComprobante({ type: 'image/png', size: 100 }, { leerBytes: async () => { throw new Error('x'); } }))
      .toBe('No se pudo leer el archivo. Elíjalo de nuevo.');
    expect(await revisarArchivoComprobante(null)).toBe('');
  });

  it('leerPrimerosBytes con un Blob real', async () => {
    const blob = new Blob([new Uint8Array([...PDF, 1, 2, 3])], { type: 'application/pdf' });
    expect([...(await leerPrimerosBytes(blob, 8))]).toEqual(PDF);
  });

  it('mensajes de los códigos del almacenamiento (no el 503 genérico)', () => {
    expect(mensajeError({ estado: 503, codigo: 'ALMACENAMIENTO_NO_CONFIGURADO' })).toMatch(/Registre el abono sin archivo/);
    expect(mensajeError({ estado: 503, codigo: 'ALMACENAMIENTO_NO_DISPONIBLE' })).toMatch(/almacenamiento de comprobantes/);
    expect(mensajeError({ estado: 0, codigo: 'SUBIDA_FALLIDA' })).toMatch(/No se pudo subir/);
    expect(mensajeError({ estado: 409, codigo: 'COMPROBANTE_YA_USADO' })).toMatch(/ya está vinculado/);
  });
});

function almacenFalso() {
  const d = new Map();
  return { getItem: (k) => d.get(k) ?? null, setItem: (k, v) => d.set(k, String(v)), removeItem: (k) => d.delete(k), clear: () => d.clear() };
}

describe('U37 archivo del comprobante: subida', () => {
  const archivo = new Blob([new Uint8Array(PNG)], { type: 'image/png' });
  const subida = { llave: 'comprobantes/2026/12/x.png', url_subida: 'https://r2.prueba/x?X-Amz-Signature=abc', metodo: 'PUT', cabeceras: { 'Content-Type': 'image/png' } };
  let fetchFalso;

  beforeEach(() => {
    vi.stubGlobal('sessionStorage', almacenFalso());
    fetchFalso = vi.fn();
    vi.stubGlobal('fetch', fetchFalso);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('subirArchivo: PUT a la URL firmada con sus cabeceras, sin token', async () => {
    fetchFalso.mockResolvedValue({ ok: true, status: 200 });
    await subirArchivo(subida, archivo);
    const [url, opciones] = fetchFalso.mock.calls[0];
    expect(url).toBe(subida.url_subida);
    expect(opciones.method).toBe('PUT');
    expect(opciones.headers).toEqual({ 'Content-Type': 'image/png' });
    expect(opciones.body).toBe(archivo);
  });

  it('subirArchivo: respuesta 403 de R2 o error de red -> SUBIDA_FALLIDA', async () => {
    fetchFalso.mockResolvedValueOnce({ ok: false, status: 403 });
    await expect(subirArchivo(subida, archivo)).rejects.toMatchObject({ codigo: 'SUBIDA_FALLIDA' });
    fetchFalso.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(subirArchivo(subida, archivo)).rejects.toMatchObject({ codigo: 'SUBIDA_FALLIDA' });
  });

  it('subirComprobanteAbono: pide la URL con tipo y tamaño, sube y devuelve la llave', async () => {
    guardarSesion({ token: 't', ultimaActividad: Date.now() });
    fetchFalso
      .mockResolvedValueOnce({ status: 201, json: async () => ({ ok: true, data: subida }) })
      .mockResolvedValueOnce({ ok: true, status: 200 });
    expect(await subirComprobanteAbono(55, archivo)).toBe(subida.llave);
    const [ruta, pedir] = fetchFalso.mock.calls[0];
    expect(ruta).toMatch(/\/pagos\/comprobante$/);
    expect(JSON.parse(pedir.body)).toEqual({ pedido_id: 55, tipo_mime: 'image/png', tamano_bytes: 8 });
    expect(pedir.headers.Authorization).toBe('Bearer t');
    expect(fetchFalso.mock.calls[1][1].headers.Authorization).toBeUndefined();
  });
});
