import { describe, expect, it } from 'vitest';
import { errorRangoPagos, rangoPorDefecto } from '../../src/utils/cobros.js';

describe('U35 rango de fechas de la lista de pagos', () => {
  it('por defecto los últimos 30 días, hoy incluido (cruza meses y años)', () => {
    expect(rangoPorDefecto('2026-12-05')).toEqual({ desde: '2026-11-06', hasta: '2026-12-05' });
    expect(rangoPorDefecto('2027-01-10')).toEqual({ desde: '2026-12-12', hasta: '2027-01-10' });
    expect(rangoPorDefecto().hasta).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('desde > hasta y más de 366 días son errores; vacío o válido no', () => {
    expect(errorRangoPagos('2026-12-06', '2026-12-05')).toBe('La fecha "Desde" no puede ser posterior a "Hasta".');
    expect(errorRangoPagos('2025-12-04', '2026-12-05')).toBe('El rango no puede superar 366 días.');
    expect(errorRangoPagos('2025-12-05', '2026-12-05')).toBe(''); // 366 días exactos
    expect(errorRangoPagos('', '2026-12-05')).toBe('');
    expect(errorRangoPagos('2026-12-01', '')).toBe('');
    expect(errorRangoPagos('2026-12-05', '2026-12-05')).toBe('');
  });
});
