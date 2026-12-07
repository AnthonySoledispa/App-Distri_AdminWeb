import { describe, expect, it } from 'vitest';
import { diaEntrega, validarMotivoAnulacion } from '../../src/utils/cobros.js';

describe('U36 utilidades de los diálogos de cobros', () => {
  it('diaEntrega: entregado_en (UTC) pasa al día de Ecuador; sin él, la fecha del pedido', () => {
    // 21/11 03:30 UTC = 20/11 22:30 en Ecuador.
    expect(diaEntrega({ entregado_en: '2026-11-21T03:30:00.000Z', fecha_pedido: '2026-11-18' })).toBe('2026-11-20');
    expect(diaEntrega({ entregado_en: '2026-11-21T15:00:00.000Z', fecha_pedido: '2026-11-18' })).toBe('2026-11-21');
    expect(diaEntrega({ entregado_en: null, fecha_pedido: '2026-11-18' })).toBe('2026-11-18');
    expect(diaEntrega({ entregado_en: 'no-es-fecha', fecha_pedido: '2026-11-18T05:00:00.000Z' })).toBe('2026-11-18');
    expect(diaEntrega(null)).toBe('');
  });

  it('validarMotivoAnulacion: obligatorio, de 3 a 255 caracteres tras recortar', () => {
    expect(validarMotivoAnulacion('')).toBe('Indique el motivo de la anulación.');
    expect(validarMotivoAnulacion('   ')).toBe('Indique el motivo de la anulación.');
    expect(validarMotivoAnulacion(undefined)).toBe('Indique el motivo de la anulación.');
    expect(validarMotivoAnulacion(' ab ')).toBe('El motivo debe tener al menos 3 caracteres.');
    expect(validarMotivoAnulacion('x'.repeat(256))).toBe('El motivo no puede superar 255 caracteres.');
    expect(validarMotivoAnulacion('Pago duplicado')).toBe('');
    expect(validarMotivoAnulacion('x'.repeat(255))).toBe('');
  });
});
