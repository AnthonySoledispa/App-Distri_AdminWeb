import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/services/api/cliente.js', () => ({
  api: { get: vi.fn(async (ruta, opciones) => ({ ruta, opciones })) },
  descargar: vi.fn(async (ruta, opciones) => ({ ruta, opciones })),
}));

import * as Api from '../../src/services/api/reportes.js';
import {
  atajoActivo, atajosFecha, enlaceReporte, errorPlazo, errorRango, erroresPorCampo, estadoVencimiento, filtrosParaApi,
  mapasVencimiento, primerVencimiento, rangoPorDefecto, sumarColumna, textoPlazo, textoVencido, tipoValido,
} from '../../src/utils/reportes.js';
import { camposCambiadosTienda, cuerpoNuevaTienda, validarTienda } from '../../src/utils/validacionesClientes.js';
import { formatearMoneda, hoyLocalISO } from '../../src/utils/formato.js';

const porClave = (hoy) => Object.fromEntries(atajosFecha(hoy).map((a) => [a.clave, a]));

describe('U38 atajos de fecha (zona de Ecuador)', () => {
  it('miércoles 2026-12-09: hoy, semana desde el lunes, mes y mes anterior', () => {
    const a = porClave('2026-12-09');
    expect(a.hoy).toMatchObject({ desde: '2026-12-09', hasta: '2026-12-09' });
    expect(a.semana).toMatchObject({ desde: '2026-12-07', hasta: '2026-12-09' });
    expect(a.mes).toMatchObject({ desde: '2026-12-01', hasta: '2026-12-09' });
    expect(a.mes_anterior).toMatchObject({ desde: '2026-11-01', hasta: '2026-11-30' });
  });

  it('domingo: la semana empieza el lunes anterior; lunes: la semana es solo hoy', () => {
    expect(porClave('2026-12-06').semana.desde).toBe('2026-11-30'); // domingo, cruza de mes
    expect(porClave('2026-12-07').semana.desde).toBe('2026-12-07'); // lunes
  });

  it('cambio de mes y de año: enero tiene como mes anterior diciembre; marzo, febrero (28 o 29 días)', () => {
    expect(porClave('2027-01-15').mes_anterior).toMatchObject({ desde: '2026-12-01', hasta: '2026-12-31' });
    expect(porClave('2026-03-01').mes_anterior).toMatchObject({ desde: '2026-02-01', hasta: '2026-02-28' });
    expect(porClave('2028-03-10').mes_anterior).toMatchObject({ desde: '2028-02-01', hasta: '2028-02-29' });
  });

  it('el día 1 del mes: "este mes" es solo hoy', () => {
    expect(porClave('2026-12-01').mes).toMatchObject({ desde: '2026-12-01', hasta: '2026-12-01' });
  });

  it('usa el día de Ecuador y no el del navegador: 03:00 UTC aún es el día anterior', () => {
    expect(hoyLocalISO(new Date('2026-12-08T03:00:00Z'))).toBe('2026-12-07');
    expect(rangoPorDefecto(hoyLocalISO(new Date('2026-12-08T03:00:00Z')))).toEqual({ desde: '2026-12-01', hasta: '2026-12-07' });
    expect(hoyLocalISO(new Date('2026-12-08T05:00:00Z'))).toBe('2026-12-08');
  });

  it('atajoActivo reconoce el rango elegido y devuelve "" si es manual', () => {
    expect(atajoActivo('2026-12-09', '2026-12-09', '2026-12-09')).toBe('hoy');
    expect(atajoActivo('2026-12-01', '2026-12-09', '2026-12-09')).toBe('mes');
    expect(atajoActivo('2026-12-02', '2026-12-09', '2026-12-09')).toBe('');
  });
});

describe('U38 errorRango', () => {
  const hoy = '2026-12-07';
  it('válido', () => {
    expect(errorRango('2026-12-01', '2026-12-07', hoy)).toBe('');
    expect(errorRango('', '', hoy)).toBe('');
  });
  it('desde posterior a hasta, fechas futuras y más de 366 días', () => {
    expect(errorRango('2026-12-05', '2026-12-01', hoy)).toMatch(/no puede ser posterior/);
    expect(errorRango('2026-12-01', '2026-12-08', hoy)).toBe('La fecha final no puede ser futura.');
    expect(errorRango('2026-12-08', '', hoy)).toBe('La fecha inicial no puede ser futura.');
    expect(errorRango('2025-12-01', '2026-12-07', hoy)).toMatch(/366/);
    expect(errorRango('2025-12-07', '2026-12-07', hoy)).toBe(''); // 366 días exactos
  });
});

describe('U38 filtrosParaApi (armado de los filtros de cada pestaña)', () => {
  const hoy = '2026-12-07';
  it('ventas: agrupar por tienda y mes actual por defecto; nunca envía vacíos ni claves de otras pestañas', () => {
    expect(filtrosParaApi('ventas', { limite: '20', buscar: 'x', ruta_id: '' }, hoy)).toEqual({
      agrupar: 'tienda', desde: '2026-12-01', hasta: '2026-12-07',
    });
  });
  it('ventas: la categoría solo viaja al agrupar por producto', () => {
    const v = { agrupar: 'ruta', categoria_id: '3', ruta_id: '2', cliente_id: '9', desde: '2026-11-01', hasta: '2026-11-30' };
    expect(filtrosParaApi('ventas', v, hoy)).toEqual({ agrupar: 'ruta', desde: '2026-11-01', hasta: '2026-11-30', ruta_id: '2', cliente_id: '9' });
    expect(filtrosParaApi('ventas', { ...v, agrupar: 'producto' }, hoy).categoria_id).toBe('3');
    expect(filtrosParaApi('ventas', { agrupar: 'otra' }, hoy).agrupar).toBe('tienda');
  });
  it('más vendidos: fechas, límite y criterio', () => {
    expect(filtrosParaApi('mas-vendidos', { desde: '2026-12-02', limite: '5', criterio: 'cantidad', estado: 'todos' }, hoy)).toEqual({
      desde: '2026-12-02', hasta: '2026-12-07', limite: '5', criterio: 'cantidad',
    });
  });
  it('stock: sin fechas; "activo" y solo_bajo vacío no se envían', () => {
    expect(filtrosParaApi('stock', { desde: '2026-12-01', estado: 'activo', solo_bajo: '' }, hoy)).toEqual({});
    expect(filtrosParaApi('stock', { estado: 'todos', solo_bajo: 'true', categoria_id: '4', buscar: 'cola' }, hoy)).toEqual({
      estado: 'todos', solo_bajo: 'true', categoria_id: '4', buscar: 'cola',
    });
  });
  it('cuentas por cobrar: solo ruta y búsqueda', () => {
    expect(filtrosParaApi('cuentas', { ruta_id: '2', buscar: 'tienda', desde: '2026-12-01' }, hoy)).toEqual({ ruta_id: '2', buscar: 'tienda' });
  });
  it('pestaña desconocida cae en ventas', () => {
    expect(tipoValido('x')).toBe('ventas');
    expect(tipoValido('stock')).toBe('stock');
    expect(filtrosParaApi('x', {}, hoy).agrupar).toBe('tienda');
  });
});

describe('U38 enlaceReporte', () => {
  it('arma /reportes con la pestaña y los filtros, sin vacíos', () => {
    expect(enlaceReporte('ventas', { agrupar: 'tienda', desde: '2026-12-07', hasta: '2026-12-07', ruta_id: '' })).toBe(
      '/reportes?tipo=ventas&agrupar=tienda&desde=2026-12-07&hasta=2026-12-07',
    );
    expect(enlaceReporte('stock')).toBe('/reportes?tipo=stock');
  });
});

describe('U38 totales y formato', () => {
  it('sumarColumna suma en centavos: 0,1 + 0,2 = 0,3 exacto', () => {
    expect(sumarColumna([{ monto: 0.1 }, { monto: 0.2 }], 'monto')).toBe(0.3);
    expect(sumarColumna([{ monto: '10.05' }, { monto: 20 }, {}], 'monto')).toBe(30.05);
    expect(sumarColumna([], 'monto')).toBe(0);
    expect(sumarColumna(undefined, 'monto')).toBe(0);
  });
  it('montos en dólares con coma decimal', () => {
    expect(formatearMoneda(sumarColumna([{ total: 1234.5 }, { total: 0.25 }], 'total')).replace(/\s/g, '')).toBe('$1.234,75');
  });
  it('erroresPorCampo toma el primer mensaje de cada campo y solo de VALIDACION', () => {
    const e = { codigo: 'VALIDACION', errores: [{ campo: 'hasta', mensaje: 'A' }, { campo: 'hasta', mensaje: 'B' }, { campo: 'desde', mensaje: 'C' }] };
    expect(erroresPorCampo(e)).toEqual({ hasta: 'A', desde: 'C' });
    expect(erroresPorCampo({ codigo: 'RED' })).toEqual({});
    expect(erroresPorCampo(null)).toEqual({});
  });
});

describe('U38 vencimiento y plazo (D7-7 B)', () => {
  it('textoVencido: singular, plural y vacío', () => {
    expect(textoVencido(1)).toBe('Vencido hace 1 día');
    expect(textoVencido(12)).toBe('Vencido hace 12 días');
    expect(textoVencido(0)).toBe('');
    expect(textoVencido(undefined)).toBe('');
  });
  it('textoPlazo', () => {
    expect(textoPlazo(0)).toBe('Sin plazo');
    expect(textoPlazo(1)).toBe('1 día');
    expect(textoPlazo(30)).toBe('30 días');
    expect(textoPlazo(undefined)).toBeNull();
    expect(textoPlazo(null)).toBeNull();
  });
  it('estadoVencimiento', () => {
    expect(estadoVencimiento(null, 0)).toEqual({ variante: 'inactivo', texto: 'Sin plazo' });
    expect(estadoVencimiento('2026-12-20', 0)).toEqual({ variante: 'vigente', texto: 'Al día' });
    expect(estadoVencimiento('2026-12-01', 6)).toEqual({ variante: 'vencido', texto: 'Vencido hace 6 días' });
  });
  it('primerVencimiento y mapasVencimiento', () => {
    const pedidos = [{ pedido_id: 2, fecha_limite: '2026-12-20' }, { pedido_id: 1, fecha_limite: '2026-12-10' }, { pedido_id: 3, fecha_limite: null }];
    expect(primerVencimiento(pedidos)).toBe('2026-12-10');
    expect(primerVencimiento([])).toBe('');
    const { porTienda, porPedido } = mapasVencimiento({
      items: [{ cliente_id: 5, plazo_credito_dias: 15, saldo_vencido: 10, dias_vencido_max: 3, pedidos }],
    });
    expect(porTienda.get(5)).toEqual({ plazo: 15, vencido: 10, diasMax: 3, vence: '2026-12-10' });
    expect(porPedido.get(1).fecha_limite).toBe('2026-12-10');
    expect(mapasVencimiento(null).porTienda.size).toBe(0);
  });
});

describe('U38 plazo de pago en el formulario de tienda', () => {
  it('errorPlazo: vacío, texto, decimal, negativo y más de 90', () => {
    expect(errorPlazo('0')).toBe('');
    expect(errorPlazo(' 90 ')).toBe('');
    expect(errorPlazo('')).toMatch(/Indique/);
    expect(errorPlazo('abc')).toMatch(/entero/);
    expect(errorPlazo('1.5')).toMatch(/entero/);
    expect(errorPlazo('-1')).toMatch(/entero/);
    expect(errorPlazo('91')).toBe('El plazo no puede superar 90 días.');
  });
  const base = { nombre: 'Tienda Uno', contacto: 'Ana Perez', telefono: '0991234567', direccion: 'Calle 1 y 2', ruta_id: '', limite_credito: '50' };
  it('validarTienda solo revisa el plazo si el formulario lo trae', () => {
    expect(validarTienda(base)).toEqual({});
    expect(validarTienda({ ...base, plazo_credito_dias: '15' })).toEqual({});
    expect(validarTienda({ ...base, plazo_credito_dias: '100' }).plazo_credito_dias).toBe('El plazo no puede superar 90 días.');
  });
  it('cuerpoNuevaTienda y camposCambiadosTienda llevan el plazo como entero', () => {
    expect(cuerpoNuevaTienda({ ...base, plazo_credito_dias: '15' }).plazo_credito_dias).toBe(15);
    expect(cuerpoNuevaTienda(base)).not.toHaveProperty('plazo_credito_dias');
    expect(cuerpoNuevaTienda({ ...base, plazo_credito_dias: '0' })).not.toHaveProperty('plazo_credito_dias'); // 0 = valor por defecto
    const original = { nombre: 'Tienda Uno', contacto: 'Ana Perez', telefono: '0991234567', direccion: 'Calle 1 y 2', ruta_id: null, limite_credito: 50, plazo_credito_dias: 15 };
    expect(camposCambiadosTienda(original, { ...base, plazo_credito_dias: '15' })).toEqual({});
    expect(camposCambiadosTienda(original, { ...base, plazo_credito_dias: '30' })).toEqual({ plazo_credito_dias: 30 });
    expect(camposCambiadosTienda({ ...original, plazo_credito_dias: undefined }, { ...base, plazo_credito_dias: '0' })).toEqual({});
  });
});

describe('U38 servicio de reportes', () => {
  it('las rutas del PDF salen de la pestaña y conservan los filtros', async () => {
    const r = await Api.descargarPdf('mas-vendidos', { desde: '2026-12-01' });
    expect(r.ruta).toBe('/reportes/mas-vendidos/pdf');
    expect(r.opciones.query).toEqual({ desde: '2026-12-01' });
    expect((await Api.descargarPdf('cuentas', {})).ruta).toBe('/reportes/cuentas-por-cobrar/pdf');
    expect((await Api.reporteVentas({ agrupar: 'ruta' })).ruta).toBe('/reportes/ventas');
    expect((await Api.obtenerInicio()).ruta).toBe('/reportes/inicio');
  });
});
