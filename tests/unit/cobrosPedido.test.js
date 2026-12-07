import { describe, expect, it } from 'vitest';
import { diaEntrega, notaCobroPedido, pedidoParaAbono } from '../../src/utils/cobros.js';

const contadoValido = { tipo: 'contado', estado: 'valido', fecha_pago: '2026-12-03', cobrado_por_nombre: 'Juan Josue' };

describe('U37 sección Cobro del pedido', () => {
  it('notaCobroPedido según tipo y estado', () => {
    expect(notaCobroPedido(null)).toBe('');
    expect(notaCobroPedido({ tipo_pago: 'credito', estado: 'cancelado', cobro: { saldo: 0 } })).toBe('Pedido cancelado: no tiene saldo por cobrar.');
    expect(notaCobroPedido({ tipo_pago: 'contado', estado: 'despachado', cobro: { saldo: 0, pagos: [] } })).toBe('Se cobra al contado al entregar.');
    expect(notaCobroPedido({ tipo_pago: 'contado', estado: 'entregado', cobro: { saldo: 0, pagos: [contadoValido] } })).toBe(
      'Cobrado al contado el 03/12/2026 por Juan Josue.',
    );
    // Un contado anulado no cuenta.
    expect(notaCobroPedido({ tipo_pago: 'contado', estado: 'entregado', cobro: { pagos: [{ ...contadoValido, estado: 'anulado' }] } })).toBe(
      'Entregado sin cobro al contado registrado.',
    );
    expect(notaCobroPedido({ tipo_pago: 'credito', estado: 'despachado', cobro: { saldo: 20 } })).toBe('Se podrá abonar al entregarse.');
    expect(notaCobroPedido({ tipo_pago: 'credito', estado: 'entregado', cobro: { saldo: 0.001 } })).toBe('Pagado por completo.');
    expect(notaCobroPedido({ tipo_pago: 'credito', estado: 'entregado', cobro: { saldo: 60 } })).toBe('');
  });

  it('pedidoParaAbono: entrega del despacho, si falta del historial y si no, la fecha del pedido', () => {
    const base = { id: 50, numero: 'PED-000050', total: 100, fecha_pedido: '2026-11-18', cobro: { total: 100, pagado: 40, saldo: 60 } };
    const conDespacho = pedidoParaAbono({ ...base, despacho: { entregado_en: '2026-11-21T03:30:00.000Z' } });
    expect(conDespacho).toEqual({
      pedido_id: 50, numero: 'PED-000050', total: 100, pagado: 40, saldo: 60, entregado_en: '2026-11-21T03:30:00.000Z', fecha_pedido: '2026-11-18',
    });
    expect(diaEntrega(conDespacho)).toBe('2026-11-20');
    const historial = [
      { estado_nuevo: 'entregado', creado_en: '2026-11-19T15:00:00.000Z' },
      { estado_nuevo: 'entregado', creado_en: '2026-11-22T15:00:00.000Z' },
    ];
    expect(diaEntrega(pedidoParaAbono({ ...base, despacho: null, historial }))).toBe('2026-11-22');
    expect(diaEntrega(pedidoParaAbono({ ...base, despacho: null, historial: [] }))).toBe('2026-11-18');
  });
});
