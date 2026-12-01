import { describe, expect, it } from 'vitest';
import {
  ESTADOS_PEDIDO,
  TIPOS_PAGO,
  avisosPedido,
  erroresDeLineas,
  lineaVacia,
  motivoNoAgregar,
  puedeCancelar,
  subtotalLinea,
  totalPedido,
  validarMotivo,
  validarPedido,
} from '../../src/utils/pedidos.js';

describe('U22 subtotalLinea y totalPedido', () => {
  it('redondea mitad hacia arriba sin ruido de coma flotante', () => {
    expect(subtotalLinea(3, 1.335)).toBe(4.01);
    expect(subtotalLinea(0.333, 2.99)).toBe(1);
    expect(subtotalLinea(0.1, 0.2)).toBe(0.02);
    expect(subtotalLinea(2, 10.5)).toBe(21);
  });

  it('maneja valores grandes', () => {
    expect(subtotalLinea(99999, 99999999.99)).toBe(9999899999000.01);
    expect(subtotalLinea(1000000, 9999.99)).toBe(9999990000);
  });

  it('suma exacta en centavos', () => {
    expect(totalPedido([0.1, 0.2])).toBe(0.3);
    expect(totalPedido([4.01, 1, 0.02])).toBe(5.03);
    expect(totalPedido([])).toBe(0);
  });

  it('las etiquetas están en español', () => {
    expect(ESTADOS_PEDIDO.pendiente).toBe('Pendiente');
    expect(TIPOS_PAGO.credito).toBe('Crédito');
  });
});

const productos = {
  1: { id: 1, nombre: 'Arroz', precio_venta: 1.5, permite_decimales: true, stock_disponible: 10, unidad_abreviatura: 'kg' },
  2: { id: 2, nombre: 'Aceite', precio_venta: 4.99, permite_decimales: false, stock_disponible: 3, unidad_abreviatura: 'u' },
  3: { id: 3, nombre: 'Sal', precio_venta: 2.99, permite_decimales: true, stock_disponible: 5, unidad_abreviatura: 'kg' },
};
const base = { cliente_id: 7, tipo_pago: 'contado' };

describe('U23 validarPedido', () => {
  it('un pedido correcto no tiene errores', () => {
    const { errores } = validarPedido(
      { ...base, lineas: [{ producto_id: 1, cantidad: '2,5' }, { producto_id: 2, cantidad: 3 }] },
      productos,
    );
    expect(errores).toEqual({});
  });

  it('exige tienda, tipo de pago y al menos una línea', () => {
    const { errores } = validarPedido({ cliente_id: '', tipo_pago: '', lineas: [] }, productos);
    expect(errores.cliente_id).toBeTruthy();
    expect(errores.tipo_pago).toBeTruthy();
    expect(errores.lineas).toMatch(/al menos un producto/);
  });

  it('rechaza más de 50 líneas', () => {
    const lineas = Array.from({ length: 51 }, (_, i) => ({ producto_id: i + 1, cantidad: 1 }));
    expect(validarPedido({ ...base, lineas }, productos).errores.lineas).toMatch(/50/);
  });

  it('rechaza productos repetidos en la segunda línea', () => {
    const { errores } = validarPedido(
      { ...base, lineas: [{ producto_id: 1, cantidad: 1 }, { producto_id: 1, cantidad: 2 }] },
      productos,
    );
    expect(errores['lineas[1].producto_id']).toBe('Producto repetido en el pedido');
    expect(errores['lineas[0].producto_id']).toBeUndefined();
  });

  it('cantidad cero, negativa, vacía o con 4 decimales', () => {
    const e = (cantidad) =>
      validarPedido({ ...base, lineas: [{ producto_id: 1, cantidad }] }, productos).errores['lineas[0].cantidad'];
    expect(e(0)).toMatch(/mayor que cero/);
    expect(e('-1')).toBeTruthy();
    expect(e('')).toBeTruthy();
    expect(e('1.2345')).toMatch(/3 decimales/);
    expect(e('1.234')).toBeUndefined();
  });

  it('decimales solo si la unidad lo permite', () => {
    const { errores } = validarPedido({ ...base, lineas: [{ producto_id: 2, cantidad: 1.5 }] }, productos);
    expect(errores['lineas[0].cantidad']).toMatch(/entero/);
  });

  it('total calculado en 0 (0.001 x 4.99) es un error de líneas', () => {
    const p = { 9: { id: 9, precio_venta: 4.99, permite_decimales: true } };
    const { errores } = validarPedido({ ...base, lineas: [{ producto_id: 9, cantidad: 0.001 }] }, p);
    expect(errores.lineas).toMatch(/mayor que cero/);
  });

  it('producto no seleccionado o desconocido', () => {
    const { errores } = validarPedido(
      { ...base, lineas: [{ producto_id: '', cantidad: 1 }, { producto_id: 99, cantidad: 1 }] },
      productos,
    );
    expect(errores['lineas[0].producto_id']).toBeTruthy();
    expect(errores['lineas[1].producto_id']).toBeTruthy();
  });

  it('acepta un Map de productos', () => {
    const mapa = new Map(Object.values(productos).map((p) => [p.id, p]));
    expect(validarPedido({ ...base, lineas: [{ producto_id: 1, cantidad: 1 }] }, mapa).errores).toEqual({});
  });
});

describe('U24 avisosPedido', () => {
  it('avisa si la cantidad supera el stock disponible, sin bloquear', () => {
    const avisos = avisosPedido({ tipo_pago: 'contado', lineas: [{ producto_id: 2, cantidad: 4 }] }, productos, null);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatch(/Aceite/);
    expect(avisos[0]).toMatch(/stock disponible/);
    expect(avisosPedido({ tipo_pago: 'contado', lineas: [{ producto_id: 2, cantidad: 3 }] }, productos, null)).toEqual([]);
  });

  it('avisa si el crédito no alcanza, solo a crédito', () => {
    const lineas = [{ producto_id: 1, cantidad: 10 }]; // 15.00
    expect(avisosPedido({ tipo_pago: 'credito', lineas }, productos, { credito_disponible: 14.99 })).toHaveLength(1);
    expect(avisosPedido({ tipo_pago: 'credito', lineas }, productos, { credito_disponible: 15 })).toEqual([]);
    expect(avisosPedido({ tipo_pago: 'contado', lineas }, productos, { credito_disponible: 0 })).toEqual([]);
  });

  it('I1: una cantidad enorme (1e21 o 22 nueves) no lanza error y se ignora', () => {
    for (const cantidad of ['1e21', '9'.repeat(22), 1e21, '1e+21']) {
      const lineas = [{ producto_id: 2, cantidad }, { producto_id: 1, cantidad: 10 }];
      expect(() => avisosPedido({ tipo_pago: 'credito', lineas }, productos, { credito_disponible: 0 })).not.toThrow();
      // La línea inválida no cuenta; la válida (15,00) sí da su aviso de crédito.
      const avisos = avisosPedido({ tipo_pago: 'credito', lineas }, productos, { credito_disponible: 0 });
      expect(avisos).toHaveLength(1);
      expect(avisos[0]).toMatch(/crédito disponible/);
    }
  });
});

describe('U24 erroresDeLineas', () => {
  const lineas = [{ producto_id: 1, cantidad: 1 }, { producto_id: 2, cantidad: 9 }, { producto_id: 3, cantidad: 9 }];
  it('usa el índice de la línea en el formulario', () => {
    const e = {
      codigo: 'STOCK_INSUFICIENTE',
      detalles: {
        lineas: [
          { producto_id: 3, disponible: 5, unidad_abreviatura: 'kg' },
          { producto_id: 2, disponible: 3, unidad_abreviatura: 'u' },
        ],
      },
    };
    expect(erroresDeLineas(e, lineas)).toEqual({
      'lineas[2].cantidad': 'Disponible: 5 kg.',
      'lineas[1].cantidad': 'Disponible: 3 u.',
    });
  });

  it('M1: el disponible sale con coma decimal y la unidad', () => {
    const e = { codigo: 'STOCK_INSUFICIENTE', detalles: { lineas: [{ producto_id: 3, disponible: 2.5, unidad_abreviatura: 'kg' }] } };
    expect(erroresDeLineas(e, lineas)).toEqual({ 'lineas[2].cantidad': 'Disponible: 2,5 kg.' });
  });

  it('ignora errores sin detalles o productos que ya no están', () => {
    expect(erroresDeLineas({ codigo: 'STOCK_INSUFICIENTE' }, lineas)).toEqual({});
    expect(erroresDeLineas({ detalles: { lineas: [{ producto_id: 99, disponible: 1 }] } }, lineas)).toEqual({});
    expect(erroresDeLineas(null, lineas)).toEqual({});
  });
});

describe('U24 validarMotivo', () => {
  it('es obligatorio, de 3 a 255 caracteres tras recortar (D9)', () => {
    expect(validarMotivo('')).toBe('Indique el motivo de la cancelación.');
    expect(validarMotivo('   ')).toBe('Indique el motivo de la cancelación.');
    expect(validarMotivo(undefined)).toBe('Indique el motivo de la cancelación.');
    expect(validarMotivo(' ab ')).toBe('El motivo debe tener al menos 3 caracteres.');
    expect(validarMotivo('abc')).toBe('');
    expect(validarMotivo('a'.repeat(255))).toBe('');
    expect(validarMotivo('a'.repeat(256))).toBe('El motivo no puede superar 255 caracteres.');
  });
});

describe('U24 puedeCancelar', () => {
  it('solo un pedido pendiente (y cancelable si la API lo indica)', () => {
    expect(puedeCancelar({ estado: 'pendiente' })).toBe(true);
    expect(puedeCancelar({ estado: 'pendiente', cancelable: true })).toBe(true);
    expect(puedeCancelar({ estado: 'pendiente', cancelable: false })).toBe(false);
    expect(puedeCancelar({ estado: 'despachado', cancelable: true })).toBe(false);
    expect(puedeCancelar({ estado: 'cancelado' })).toBe(false);
    expect(puedeCancelar(null)).toBe(false);
  });
});

describe('U25 líneas vacías y "Agregar producto"', () => {
  const productos = [{ id: 1 }, { id: 2 }];

  it('lineaVacia: sin producto ni cantidad', () => {
    expect(lineaVacia({ producto_id: '', cantidad: '' })).toBe(true);
    expect(lineaVacia({ producto_id: '', cantidad: '  ' })).toBe(true);
    expect(lineaVacia({ producto_id: 1, cantidad: '' })).toBe(false);
    expect(lineaVacia({ producto_id: '', cantidad: 2 })).toBe(false);
  });

  it('motivoNoAgregar: última línea incompleta, sin productos libres o máximo', () => {
    expect(motivoNoAgregar([{ producto_id: '', cantidad: '' }], productos)).toBe('Complete la línea anterior para agregar otro producto');
    expect(motivoNoAgregar([{ producto_id: 1, cantidad: '' }], productos)).toBe('Complete la línea anterior para agregar otro producto');
    expect(motivoNoAgregar([{ producto_id: 1, cantidad: 3 }], productos)).toBe('');
    expect(motivoNoAgregar([{ producto_id: 1, cantidad: 3 }, { producto_id: 2, cantidad: 1 }], productos)).toBe(
      'No hay más productos disponibles',
    );
    expect(motivoNoAgregar([{ producto_id: '', cantidad: '' }], [])).toBe('No hay más productos disponibles');
    const muchos = Array.from({ length: 60 }, (_, i) => ({ id: i + 1 }));
    const cincuenta = Array.from({ length: 50 }, (_, i) => ({ producto_id: i + 1, cantidad: 1 }));
    expect(motivoNoAgregar(cincuenta, muchos)).toMatch(/50/);
  });

  it('validarPedido: con varias líneas, una vacía bloquea el envío con su mensaje', () => {
    const mapa = new Map([[1, { precio_venta: 2, permite_decimales: false }]]);
    const { errores } = validarPedido(
      { cliente_id: 1, tipo_pago: 'contado', lineas: [{ producto_id: 1, cantidad: 2 }, { producto_id: '', cantidad: '' }] },
      mapa,
    );
    expect(errores.lineas).toBe('Complete o quite las líneas vacías');
    // Una sola línea vacía sigue marcando el campo (no hay otra que quitar).
    const sola = validarPedido({ cliente_id: 1, tipo_pago: 'contado', lineas: [{ producto_id: '', cantidad: '' }] }, mapa);
    expect(sola.errores['lineas[0].producto_id']).toBe('Seleccione un producto.');
    expect(sola.errores.lineas).toBeUndefined();
  });
});
