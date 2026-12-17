import L from 'leaflet';

// Pines dibujados con CSS (divIcon): no dependen de las imágenes de Leaflet, que Vite no resuelve solas.
export const iconoTienda = L.divIcon({
  className: 'mapa-pin',
  html: '<span class="mapa-pin__punta" aria-hidden="true"></span>',
  iconSize: [28, 36],
  iconAnchor: [14, 34],
});

/** Pin numerado (orden de entrega). `entregado` lo pinta en verde. */
export function iconoParada(numero, entregado = false) {
  return L.divIcon({
    className: `mapa-pin mapa-pin--parada${entregado ? ' mapa-pin--entregado' : ''}`,
    html: `<span class="mapa-pin__punta"><span class="mapa-pin__numero">${Number(numero)}</span></span>`,
    iconSize: [30, 38],
    iconAnchor: [15, 36],
    popupAnchor: [0, -32],
  });
}
