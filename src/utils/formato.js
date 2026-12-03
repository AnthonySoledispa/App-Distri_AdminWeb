// El negocio opera en Ecuador: las fechas y horas se muestran en esta zona, sin importar la del navegador.
export const ZONA_HORARIA = 'America/Guayaquil';

const formateador = new Intl.DateTimeFormat('es-EC', {
  timeZone: ZONA_HORARIA,
  dateStyle: 'medium',
  timeStyle: 'short',
});

/** Fecha y hora en formato es-EC (zona de Ecuador); "Nunca" si no hay valor. */
export function formatearFecha(valor, vacio = 'Nunca') {
  if (!valor) return vacio;
  const f = new Date(valor);
  if (Number.isNaN(f.getTime())) return vacio;
  return formateador.format(f);
}

const monedaUSD = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });
const numero = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 3 });

/** Dinero en dólares: 12.5 -> "$12,50". */
export function formatearMoneda(valor) {
  const n = Number(valor);
  if (valor === null || valor === undefined || Number.isNaN(n)) return '—';
  return monedaUSD.format(n);
}

/** Cantidad con coma decimal y la abreviatura de la unidad: (2.5, 'L') -> "2,5 L". */
export function formatearCantidad(valor, abreviatura = '') {
  const n = Number(valor);
  if (valor === null || valor === undefined || Number.isNaN(n)) return '—';
  const texto = numero.format(n);
  return abreviatura ? `${texto} ${abreviatura}` : texto;
}

/** 'YYYY-MM-DD' -> 'DD/MM/YYYY' sin pasar por Date (evita el desfase por zona horaria). */
export function formatearDia(iso, vacio = '—') {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  if (!m) return vacio;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

const formateadorHoy = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_HORARIA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Fecha de hoy en Ecuador (no la del navegador) como 'YYYY-MM-DD'. */
export function hoyLocalISO(ahora = new Date()) {
  const p = Object.fromEntries(formateadorHoy.formatToParts(ahora).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

/** Teléfono ecuatoriano normalizado: '0991234567' -> '099 123 4567', '022345678' -> '02 234 5678'. Otro valor se devuelve igual. */
export function formatearTelefono(valor, vacio = '—') {
  const t = String(valor ?? '').trim();
  if (!t) return vacio;
  if (/^09\d{8}$/.test(t)) return `${t.slice(0, 3)} ${t.slice(3, 6)} ${t.slice(6)}`;
  if (/^0[2-7]\d{7}$/.test(t)) return `${t.slice(0, 2)} ${t.slice(2, 5)} ${t.slice(5)}`;
  return t;
}
