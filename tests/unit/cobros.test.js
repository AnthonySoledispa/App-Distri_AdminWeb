import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/services/api/cliente.js', () => ({
  api: {
    get: vi.fn(async (ruta, opciones) => ({ ruta, opciones })),
    post: vi.fn(async (ruta, cuerpo) => ({ ruta, cuerpo })),
    patch: vi.fn(async (ruta, cuerpo) => ({ ruta, cuerpo })),
  },
}));

import * as Api from '../../src/services/api/cobros.js';
import {
  AVISO_SEPARADORES, ESTADOS_PAGO, METODOS_PAGO, TIPOS_REGISTRO, aCentavos, filtrarComprobante, filtrarMonto, parsearMonto,
  puedeAnular, textoAntiguedad, validarAbono,
} from '../../src/utils/cobros.js';
import { CODIGOS_COBROS, MENSAJES, mensajeError } from '../../src/utils/mensajesError.js';

const CTX = { saldo: 60, fechaMinima: '2026-11-20', hoy: '2026-12-05' };
const valido = { monto: '40', fecha_pago: '2026-12-05', metodo: 'efectivo' };

describe('U31 validarAbono', () => {
  it('abono válido: cuerpo listo para POST /pagos (coma o punto decimal)', () => {
    expect(validarAbono(valido, CTX)).toEqual({ errores: {}, datos: { monto: 40, fecha_pago: '2026-12-05', metodo: 'efectivo' } });
    expect(validarAbono({ ...valido, monto: '12,5' }, CTX).datos.monto).toBe(12.5);
    expect(validarAbono({ ...valido, monto: '12.50' }, CTX).datos.monto).toBe(12.5);
    const completo = validarAbono({ monto: '60', fecha_pago: '2026-11-20', metodo: 'transferencia', comprobante: ' TRX-1 ', observacion: '  Pago  ' }, CTX);
    expect(completo.datos).toEqual({ monto: 60, fecha_pago: '2026-11-20', metodo: 'transferencia', comprobante: 'TRX-1', observacion: 'Pago' });
  });

  it('sin fecha usa hoy; sin método, efectivo', () => {
    expect(validarAbono({ monto: '1' }, CTX).datos).toEqual({ monto: 1, fecha_pago: '2026-12-05', metodo: 'efectivo' });
  });

  it('monto vacío, texto, 0, más de 2 decimales y demasiado grande', () => {
    const err = (monto) => validarAbono({ ...valido, monto }, CTX).errores.monto;
    expect(err('')).toBe('Ingrese el monto.');
    expect(err('abc')).toBe('El monto debe ser un número.');
    expect(err('-5')).toBe('El monto debe ser un número.');
    expect(err('0')).toBe('El monto debe ser mayor que 0.');
    expect(err('0,00')).toBe('El monto debe ser mayor que 0.');
    expect(err('1,005')).toBe('El monto admite como máximo 2 decimales.');
    expect(validarAbono({ ...valido, monto: '10000000000' }, { ...CTX, saldo: null }).errores.monto).toBe('El monto es demasiado grande.');
  });

  it('60,01 sobre saldo 60 se rechaza; 60 exacto pasa; sin saldo, cualquier monto lo excede', () => {
    expect(validarAbono({ ...valido, monto: '60,01' }, CTX).errores.monto).toBe('El abono supera el saldo pendiente del pedido. Saldo: $60,00.');
    expect(validarAbono({ ...valido, monto: '60' }, CTX).errores).toEqual({});
    expect(validarAbono({ ...valido, monto: '0,01' }, { ...CTX, saldo: 0 }).errores.monto).toBe('El pedido no tiene saldo pendiente.');
  });

  it('en centavos: 0,1 + 0,2 cubre exactamente un saldo de 0,30', () => {
    expect(0.1 + 0.2 > 0.3).toBe(true); // con decimales fallaría
    expect(validarAbono({ ...valido, monto: '0,3' }, { ...CTX, saldo: 0.1 + 0.2 }).errores).toEqual({});
    expect(aCentavos(0.1 + 0.2)).toBe(30);
  });

  it('fecha futura, anterior al día de la entrega o inválida', () => {
    expect(validarAbono({ ...valido, fecha_pago: '2026-12-06' }, CTX).errores.fecha_pago).toBe('La fecha del pago no puede ser futura.');
    expect(validarAbono({ ...valido, fecha_pago: '2026-11-19' }, CTX).errores.fecha_pago).toBe(
      'La fecha del pago no puede ser anterior a la entrega del pedido (20/11/2026).',
    );
    expect(validarAbono({ ...valido, fecha_pago: '05/12/2026' }, CTX).errores.fecha_pago).toBe('Ingrese una fecha válida.');
  });

  it('transferencia exige comprobante; comprobante corto o con símbolos; observación de 256', () => {
    expect(validarAbono({ ...valido, metodo: 'transferencia' }, CTX).errores.comprobante).toBe(
      'Indique el número de comprobante de la transferencia.',
    );
    expect(validarAbono({ ...valido, comprobante: 'ab' }, CTX).errores.comprobante).toBe('El comprobante debe tener entre 3 y 60 caracteres.');
    expect(validarAbono({ ...valido, comprobante: 'TRX;12' }, CTX).errores.comprobante).toBe(
      'El comprobante solo admite letras, números, espacios y - _ / . #',
    );
    expect(validarAbono({ ...valido, metodo: 'tarjeta' }, CTX).errores.metodo).toBe('Seleccione el método de pago.');
    expect(validarAbono({ ...valido, observacion: 'x'.repeat(256) }, CTX).errores.observacion).toBe(
      'La observación no puede superar 255 caracteres.',
    );
    expect(validarAbono({ ...valido, metodo: 'transferencia' }, CTX).datos).toBeNull();
  });
});

describe('U32 textos y estados de cobros', () => {
  it('etiquetas', () => {
    expect(METODOS_PAGO).toEqual({ efectivo: 'Efectivo', transferencia: 'Transferencia' });
    expect(TIPOS_REGISTRO).toEqual({ contado: 'Contado', abono: 'Abono' });
    expect(ESTADOS_PAGO).toEqual({ valido: 'Válido', anulado: 'Anulado' });
  });

  it('textoAntiguedad', () => {
    expect([null, undefined, 'x', 0, 1, 2, 45, -3].map(textoAntiguedad)).toEqual(['—', '—', '—', 'Hoy', '1 día', '2 días', '45 días', 'Hoy']);
  });

  it('puedeAnular: solo un abono válido', () => {
    expect(puedeAnular({ tipo: 'abono', estado: 'valido' })).toBe(true);
    expect(puedeAnular({ tipo: 'abono', estado: 'anulado' })).toBe(false);
    expect(puedeAnular({ tipo: 'contado', estado: 'valido' })).toBe(false);
    expect(puedeAnular(null)).toBe(false);
  });

  it('parsearMonto', () => {
    expect(['12,5', '12.50', '7', '', ',5', '1,2,3', '1e3', ' 3 '].map(parsearMonto)).toEqual([12.5, 12.5, 7, null, null, null, null, 3]);
  });
});

describe('U33 mensajes del Módulo 6', () => {
  it('cada código de cobros tiene texto en español', () => {
    expect(CODIGOS_COBROS.length).toBe(5);
    for (const codigo of CODIGOS_COBROS) {
      const texto = mensajeError({ estado: 409, codigo });
      expect(texto, codigo).not.toBe(MENSAJES.GENERICO);
    }
    expect(mensajeError({ estado: 409, codigo: 'PAGO_YA_ANULADO' })).toBe('Este pago ya estaba anulado.');
    expect(mensajeError({ estado: 409, codigo: 'PAGO_NO_ANULABLE' })).toBe('Los cobros al contado no se anulan.');
    expect(mensajeError({ estado: 404, codigo: 'PAGO_NO_ENCONTRADO' })).toBe('El pago no existe.');
  });

  it('ABONO_EXCEDE_SALDO muestra el saldo actual de detalles.saldo_pedido', () => {
    expect(mensajeError({ estado: 409, codigo: 'ABONO_EXCEDE_SALDO' })).toBe('El abono supera el saldo pendiente del pedido.');
    expect(mensajeError({ estado: 409, codigo: 'ABONO_EXCEDE_SALDO', detalles: { pedido_id: 1, saldo_pedido: 60, monto: 60.01 } })).toBe(
      'El abono supera el saldo pendiente del pedido. Saldo: $60,00.',
    );
    expect(mensajeError({ estado: 409, codigo: 'ABONO_EXCEDE_SALDO', detalles: { saldo_pedido: 0 } })).toBe('El pedido no tiene saldo pendiente.');
  });

  it('PEDIDO_NO_ABONABLE distingue contado de crédito no entregado', () => {
    expect(mensajeError({ estado: 409, codigo: 'PEDIDO_NO_ABONABLE', detalles: { estado: 'entregado', tipo_pago: 'contado' } })).toBe(
      'Los pedidos al contado se cobran al entregar.',
    );
    expect(mensajeError({ estado: 409, codigo: 'PEDIDO_NO_ABONABLE', detalles: { estado: 'despachado', tipo_pago: 'credito' } })).toBe(
      'Solo se registran abonos a pedidos a crédito ya entregados.',
    );
  });
});

describe('U34 filtros del monto y del comprobante (solo números al escribir)', () => {
  const v = (texto, anterior) => filtrarMonto(texto, anterior);
  it('quita letras, símbolos y signos', () => {
    expect(v('12a,5b')).toEqual({ valor: '12,5', aviso: '' });
    expect(v('-5')).toEqual({ valor: '5', aviso: '' });
    expect(v('$40')).toEqual({ valor: '40', aviso: '' });
    expect(v('4a0,5x9')).toEqual({ valor: '40,59', aviso: '' });
    expect(v(' 1 0 ')).toEqual({ valor: '10', aviso: '' });
    expect(v('abc')).toEqual({ valor: '', aviso: '' });
  });

  it('2 decimales como máximo y 13 caracteres', () => {
    expect(v('12,505').valor).toBe('12,50');
    expect(v('12.5').valor).toBe('12.5');
    expect(v('12,').valor).toBe('12,');
    expect(v('12345678901234567').valor).toBe('1234567890123');
    expect(v('9999999999,999').valor).toBe('9999999999,99');
  });

  it('con más de un separador ("1.234,50" pegado) no cambia el campo y avisa', () => {
    expect(v('1.234,50', '40')).toEqual({ valor: '40', aviso: AVISO_SEPARADORES });
    expect(v('12,5,', '12,5')).toEqual({ valor: '12,5', aviso: 'Escriba el monto sin separadores de miles.' });
    expect(v('1.234,50')).toEqual({ valor: '', aviso: AVISO_SEPARADORES });
  });

  it('filtrarComprobante', () => {
    expect(filtrarComprobante('TRX;12')).toBe('TRX12');
    expect(filtrarComprobante('Nº 12-A/3_b.#')).toBe('N 12-A/3_b.#');
    expect(filtrarComprobante('x'.repeat(70)).length).toBe(60);
    expect(filtrarComprobante(null)).toBe('');
  });
});

describe('servicio de API de cobros', () => {
  it('rutas y métodos', async () => {
    expect(await Api.listarCuentas({ orden: 'saldo' }, { signal: 's' })).toEqual({ ruta: '/cuentas-por-cobrar', opciones: { signal: 's', query: { orden: 'saldo' } } });
    expect((await Api.obtenerCuenta(7)).ruta).toBe('/cuentas-por-cobrar/7');
    expect(await Api.listarPagos({ pagina: 2 })).toEqual({ ruta: '/pagos', opciones: { query: { pagina: 2 } } });
    expect((await Api.obtenerPago(3)).ruta).toBe('/pagos/3');
    expect(await Api.registrarPago({ pedido_id: 1, monto: 5 })).toEqual({ ruta: '/pagos', cuerpo: { pedido_id: 1, monto: 5 } });
    expect(await Api.anularPago(9, 'Error')).toEqual({ ruta: '/pagos/9/anular', cuerpo: { motivo: 'Error' } });
  });
});
