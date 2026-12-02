// Utilidades de despachos y rutas. El panel se usa en Ecuador; el backend decide igualmente
// qué fecha es "hoy" y qué asignación aplica, aquí solo se orienta al usuario.
import { formatearDia } from './formato.js';

export const ZONA_HORARIA = 'America/Guayaquil';

// Los valores van sin tilde, igual que el backend.
export const DIAS_SEMANA = [
  { valor: 'lunes', etiqueta: 'Lunes' },
  { valor: 'martes', etiqueta: 'Martes' },
  { valor: 'miercoles', etiqueta: 'Miércoles' },
  { valor: 'jueves', etiqueta: 'Jueves' },
  { valor: 'viernes', etiqueta: 'Viernes' },
  { valor: 'sabado', etiqueta: 'Sábado' },
  { valor: 'domingo', etiqueta: 'Domingo' },
];

/** Deja solo valores válidos y sin repetir, en orden de semana. Cualquier otra cosa -> []. */
export function normalizarDias(dias) {
  if (!Array.isArray(dias)) return [];
  return DIAS_SEMANA.filter((d) => dias.includes(d.valor)).map((d) => d.valor);
}

/** Marca o desmarca un día y devuelve un arreglo nuevo en orden de semana. */
export function alternarDia(dias, valor) {
  const actuales = normalizarDias(dias);
  return normalizarDias(actuales.includes(valor) ? actuales.filter((d) => d !== valor) : [...actuales, valor]);
}

/** ['jueves','lunes'] -> "Lunes, Jueves" (orden de semana); sin días -> "Sin día". */
export function textoDias(dias) {
  if (!Array.isArray(dias) || dias.length === 0) return 'Sin día';
  const etiquetas = DIAS_SEMANA.filter((d) => dias.includes(d.valor)).map((d) => d.etiqueta);
  return etiquetas.length ? etiquetas.join(', ') : 'Sin día';
}

/** 'YYYY-MM-DD' -> valor de día ('lunes'...) sin pasar por la zona horaria local; '' si es inválida. */
export function diaSemana(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ''));
  if (!m) return '';
  const [a, mes, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const f = new Date(Date.UTC(a, mes - 1, d));
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== mes - 1 || f.getUTCDate() !== d) return '';
  // getUTCDay: 0 = domingo
  return DIAS_SEMANA[(f.getUTCDay() + 6) % 7].valor;
}

/** Aviso no bloqueante si la ruta tiene días de visita y la fecha no cae en uno; '' si no aplica. */
export function avisoDiaVisita(fecha, dias) {
  if (!Array.isArray(dias) || dias.length === 0) return '';
  const dia = diaSemana(fecha);
  if (!dia || dias.includes(dia)) return '';
  const etiqueta = DIAS_SEMANA.find((d) => d.valor === dia).etiqueta;
  return `El ${formatearDia(fecha)} es ${etiqueta.toLowerCase()} y esta ruta visita: ${textoDias(dias)}.`;
}

/** Un pedido puede despacharse según `despachable` de la API. */
export function puedeDespachar(pedido) {
  return pedido?.despachable === true;
}

const formateadorDia = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_HORARIA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Fecha de hoy en Ecuador como 'YYYY-MM-DD'. */
export function hoyLocal(ahora = new Date()) {
  const p = Object.fromEntries(formateadorDia.formatToParts(ahora).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

/** Fecha de mañana en Ecuador como 'YYYY-MM-DD'. */
export function mananaLocal(ahora = new Date()) {
  const [a, m, d] = hoyLocal(ahora).split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10);
}

const formateadorHora = new Intl.DateTimeFormat('en-GB', {
  timeZone: ZONA_HORARIA,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Hora UTC de la API -> 'dd/mm/aaaa HH:MM' en Ecuador; `vacio` si no hay valor válido. */
export function formatearFechaHoraLocal(valor, vacio = '—') {
  if (!valor) return vacio;
  const f = new Date(valor);
  if (Number.isNaN(f.getTime())) return vacio;
  const p = Object.fromEntries(formateadorHora.formatToParts(f).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}
