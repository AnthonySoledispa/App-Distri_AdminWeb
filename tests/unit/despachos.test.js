import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DIAS_SEMANA,
  alternarDia,
  normalizarDias,
  avisoDiaVisita,
  diaSemana,
  formatearFechaHoraLocal,
  hoyLocal,
  mananaLocal,
  puedeDespachar,
  sumarDias,
  textoDias,
} from '../../src/utils/despachos.js';

describe('U28 utilidades de despachos', () => {
  afterEach(() => vi.useRealTimers());

  it('DIAS_SEMANA: siete días, valores sin tilde y etiquetas con tilde', () => {
    expect(DIAS_SEMANA.map((d) => d.valor)).toEqual(['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo']);
    expect(DIAS_SEMANA[2].etiqueta).toBe('Miércoles');
    expect(DIAS_SEMANA[5].etiqueta).toBe('Sábado');
  });

  it('textoDias ordena por semana y usa "Sin día"', () => {
    expect(textoDias(['jueves', 'lunes'])).toBe('Lunes, Jueves');
    expect(textoDias(['sabado', 'miercoles'])).toBe('Miércoles, Sábado');
    expect(textoDias([])).toBe('Sin día');
    expect(textoDias(null)).toBe('Sin día');
    expect(textoDias(undefined)).toBe('Sin día');
  });

  it('alternarDia y normalizarDias: orden de semana, sin repetidos ni valores raros', () => {
    expect(alternarDia([], 'jueves')).toEqual(['jueves']);
    expect(alternarDia(['jueves'], 'lunes')).toEqual(['lunes', 'jueves']);
    expect(alternarDia(['lunes', 'jueves'], 'lunes')).toEqual(['jueves']);
    expect(alternarDia(['lunes'], 'lunes')).toEqual([]);
    expect(alternarDia(null, 'domingo')).toEqual(['domingo']);
    expect(normalizarDias(['jueves', 'x', 'lunes', 'lunes'])).toEqual(['lunes', 'jueves']);
    expect(normalizarDias('lunes')).toEqual([]);
  });

  it('diaSemana: sin zona horaria, incluye domingo y cambio de año', () => {
    expect(diaSemana('2026-12-02')).toBe('miercoles');
    expect(diaSemana('2026-12-06')).toBe('domingo');
    expect(diaSemana('2026-12-07')).toBe('lunes');
    expect(diaSemana('2026-12-31')).toBe('jueves');
    expect(diaSemana('2027-01-01')).toBe('viernes');
    expect(diaSemana('2027-01-02')).toBe('sabado');
    expect(diaSemana('2026-02-30')).toBe('');
    expect(diaSemana('02/12/2026')).toBe('');
    expect(diaSemana('')).toBe('');
    expect(diaSemana(null)).toBe('');
  });

  it('avisoDiaVisita: aviso solo si hay días y la fecha no coincide', () => {
    expect(avisoDiaVisita('2026-12-02', ['miercoles', 'viernes'])).toBe('');
    expect(avisoDiaVisita('2026-12-03', ['miercoles', 'viernes'])).toBe(
      'El 03/12/2026 es jueves y esta ruta visita: Miércoles, Viernes.',
    );
    expect(avisoDiaVisita('2026-12-03', [])).toBe('');
    expect(avisoDiaVisita('2026-12-03', undefined)).toBe('');
    expect(avisoDiaVisita('', ['lunes'])).toBe('');
  });

  it('puedeDespachar usa `despachable` de la API', () => {
    expect(puedeDespachar({ estado: 'pendiente', despachable: true })).toBe(true);
    expect(puedeDespachar({ estado: 'despachado', despachable: false })).toBe(false);
    expect(puedeDespachar({ estado: 'pendiente' })).toBe(false);
    expect(puedeDespachar(null)).toBe(false);
  });

  it('hoyLocal y mananaLocal usan la fecha de Ecuador, no la UTC', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-03T03:30:00Z')); // 22:30 del 2 de diciembre en Ecuador
    expect(hoyLocal()).toBe('2026-12-02');
    expect(mananaLocal()).toBe('2026-12-03');
  });

  it('sumarDias suma días calendario sin desfase por zona horaria', () => {
    expect(sumarDias('2026-12-03', 30)).toBe('2027-01-02');
    expect(sumarDias('2026-02-28', 1)).toBe('2026-03-01');
    expect(sumarDias('2026-03-01', -1)).toBe('2026-02-28');
    expect(sumarDias('2026-12-03', 0)).toBe('2026-12-03');
  });

  it('mananaLocal cruza fin de mes y de año', () => {
    expect(mananaLocal(new Date('2026-12-31T15:00:00Z'))).toBe('2027-01-01');
    expect(mananaLocal(new Date('2026-02-28T15:00:00Z'))).toBe('2026-03-01');
  });

  it('formatearFechaHoraLocal: hora UTC de la API a Ecuador', () => {
    expect(formatearFechaHoraLocal('2026-12-02T19:53:33.000Z')).toBe('02/12/2026 14:53');
    expect(formatearFechaHoraLocal('2026-12-03T03:30:00Z')).toBe('02/12/2026 22:30');
    expect(formatearFechaHoraLocal(null)).toBe('—');
    expect(formatearFechaHoraLocal('basura', 'N/D')).toBe('N/D');
  });
});
