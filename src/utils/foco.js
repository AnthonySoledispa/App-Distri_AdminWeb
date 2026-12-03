/** Foco al encabezado de la página (h2 de la ficha o, si no hay, el h1 de la cabecera). Devuelve true si lo movió. */
export function enfocarEncabezado() {
  const encabezado = document.querySelector('main h2') ?? document.querySelector('h1');
  if (!encabezado) return false;
  if (!encabezado.hasAttribute('tabindex')) encabezado.setAttribute('tabindex', '-1');
  encabezado.focus();
  return true;
}

/** Verdadero si el foco se perdió (nada enfocado o el body). */
export function focoPerdido() {
  return !document.activeElement || document.activeElement === document.body;
}
