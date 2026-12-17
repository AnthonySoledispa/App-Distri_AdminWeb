import { describe, expect, it } from 'vitest';
import { enlaceGoogleMaps, parsearUbicacion, textoUbicacion, tieneUbicacion } from '../../src/utils/ubicacion.js';
import { camposCambiadosTienda, cuerpoNuevaTienda, validarTienda } from '../../src/utils/validacionesClientes.js';
import { erroresPeriodo, periodoSugerido, textoSueldo, validarPago, validarSueldo } from '../../src/utils/pagosRepartidor.js';

const HOY = '2026-12-11'; // jueves

describe('M8 ubicación de la tienda', () => {
  it('parsea lo pegado de Google Maps y redondea a 6 decimales', () => {
    expect(parsearUbicacion('-0.695300, -80.093600')).toEqual({ valor: { latitud: -0.6953, longitud: -80.0936 } });
    expect(parsearUbicacion(' -0.6953004 -80.0936 ')).toEqual({ valor: { latitud: -0.6953, longitud: -80.0936 } });
    expect(parsearUbicacion('')).toEqual({ valor: null });
    expect(parsearUbicacion('abc').error).toBeTruthy();
    expect(parsearUbicacion('91, 0').error).toMatch(/latitud/);
    expect(parsearUbicacion('0, 181').error).toMatch(/longitud/);
    expect(parsearUbicacion('-0,69, -80,09').error).toBeTruthy(); // coma decimal no
  });

  it('texto, enlace y comprobación', () => {
    expect(textoUbicacion(-0.6953, -80.0936)).toBe('-0.6953, -80.0936');
    expect(textoUbicacion(null, null)).toBe('');
    expect(tieneUbicacion({ latitud: 1, longitud: 2 })).toBe(true);
    expect(tieneUbicacion({ latitud: null, longitud: 2 })).toBe(false);
    expect(enlaceGoogleMaps(-0.69, -80.09)).toBe('https://www.google.com/maps/search/?api=1&query=-0.69%2C-80.09');
  });

  it('formulario de tienda: valida, crea y edita la ubicación', () => {
    const base = { nombre: 'Tienda', contacto: 'Ana', telefono: '0991234567', direccion: 'Calle 10', limite_credito: '0' };
    expect(validarTienda({ ...base, ubicacion: 'x' }).ubicacion).toBeTruthy();
    expect(validarTienda({ ...base, ubicacion: '' }).ubicacion).toBeUndefined();
    expect(cuerpoNuevaTienda({ ...base, ubicacion: '-0.69, -80.09' })).toMatchObject({ latitud: -0.69, longitud: -80.09 });
    expect(cuerpoNuevaTienda({ ...base, ubicacion: '' })).not.toHaveProperty('latitud');
    const original = { ...base, limite_credito: 0, latitud: -0.69, longitud: -80.09, ruta_id: null, plazo_credito_dias: 0 };
    expect(camposCambiadosTienda(original, { ...base, ubicacion: '-0.69, -80.09' })).toEqual({});
    expect(camposCambiadosTienda(original, { ...base, ubicacion: '' })).toEqual({ latitud: null, longitud: null });
    expect(camposCambiadosTienda(original, { ...base, ubicacion: '-0.7, -80.1' })).toEqual({ latitud: -0.7, longitud: -80.1 });
  });
});

describe('M8 pago a repartidores', () => {
  const moneda = (n) => `$${n}`;

  it('sueldo: sin sueldo, válido y errores', () => {
    expect(validarSueldo({ tipo: '', monto: '' }).datos).toEqual({ sueldo_tipo: null, sueldo_monto: null });
    expect(validarSueldo({ tipo: 'diario', monto: '15,5' }).datos).toEqual({ sueldo_tipo: 'diario', sueldo_monto: 15.5 });
    expect(validarSueldo({ tipo: 'diario', monto: '0' }).errores.monto).toBeTruthy();
    expect(validarSueldo({ tipo: 'semanal', monto: '10000' }).errores.monto).toBeTruthy();
    expect(textoSueldo('semanal', 80, moneda)).toBe('$80 por semana');
    expect(textoSueldo(null, null, moneda)).toBe('Sin sueldo');
  });

  it('periodo: futuro, demasiado largo y semanas de lunes a domingo', () => {
    expect(erroresPeriodo('2026-12-01', '2026-12-07', HOY, 'diario')).toEqual({});
    expect(erroresPeriodo('2026-12-08', '2026-12-07', HOY).periodo_desde).toBeTruthy();
    expect(erroresPeriodo('2026-12-01', '2026-12-12', HOY).periodo_hasta).toMatch(/futura/);
    expect(erroresPeriodo('2026-09-01', '2026-12-01', HOY).periodo_hasta).toMatch(/62/);
    expect(erroresPeriodo('2026-11-30', '2026-12-06', HOY, 'semanal')).toEqual({});
    expect(erroresPeriodo('2026-12-01', '2026-12-06', HOY, 'semanal').periodo_desde).toMatch(/lunes/);
  });

  it('periodo sugerido: diario desde lo pendiente; semanal hasta el último domingo', () => {
    expect(periodoSugerido({ desde: '2026-12-03', hasta: HOY }, 'diario', HOY)).toEqual({ desde: '2026-12-03', hasta: HOY });
    expect(periodoSugerido({ dias: 0, desde: null, hasta: null }, 'diario', HOY)).toEqual({ desde: HOY, hasta: HOY });
    expect(periodoSugerido({ desde: '2026-11-25' }, 'semanal', HOY)).toEqual({ desde: '2026-11-23', hasta: '2026-12-06' });
    expect(periodoSugerido({ desde: null }, 'semanal', HOY)).toEqual({ desde: '2026-11-30', hasta: '2026-12-06' });
  });

  it('validarPago arma el cuerpo y marca errores por campo', () => {
    const v = { periodo_desde: '2026-12-01', periodo_hasta: '2026-12-07', monto: '120,50', metodo: 'efectivo', fecha_pago: HOY, observacion: ' ok ' };
    expect(validarPago(v, { hoy: HOY, tipo: 'diario' }).datos).toEqual({
      periodo_desde: '2026-12-01', periodo_hasta: '2026-12-07', monto: 120.5, metodo: 'efectivo', fecha_pago: HOY, observacion: 'ok',
    });
    expect(validarPago({ ...v, monto: '' }, { hoy: HOY }).errores.monto).toBeTruthy();
    expect(validarPago({ ...v, fecha_pago: '2026-11-30' }, { hoy: HOY }).errores.fecha_pago).toBeTruthy();
    expect(validarPago({ ...v, fecha_pago: '2026-12-12' }, { hoy: HOY }).errores.fecha_pago).toBeTruthy();
  });
});
