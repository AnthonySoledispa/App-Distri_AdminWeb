import { useEffect, useMemo, useRef } from 'react';
import { MapContainer, Marker, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import CapaBase from './CapaBase.jsx';
import { iconoTienda } from './iconos.js';
import { CENTRO_DEFECTO, ZOOM_DEFECTO, ZOOM_PUNTO } from '../../utils/ubicacion.js';

/** Mueve la vista cuando cambia el punto (por ejemplo, al pegar coordenadas en el campo). */
function Seguir({ posicion }) {
  const mapa = useMap();
  useEffect(() => {
    if (posicion) mapa.setView(posicion, Math.max(mapa.getZoom(), ZOOM_PUNTO - 1));
  }, [mapa, posicion]);
  return null;
}

function AlHacerClic({ onElegir }) {
  useMapEvents({ click: (e) => onElegir(e.latlng.lat, e.latlng.lng) });
  return null;
}

/**
 * Mapa en tiempo real del formulario de tienda (Módulo 8). Clic en el mapa o arrastrar el pin elige la ubicación.
 * `posicion` = [lat, lng] o null. `onElegir(lat, lng)` se llama con el punto elegido.
 */
export default function MapaUbicacion({ posicion, onElegir, deshabilitado = false }) {
  const pin = useRef(null);
  const eventos = useMemo(() => ({
    dragend() {
      const p = pin.current?.getLatLng();
      if (p) onElegir(p.lat, p.lng);
    },
  }), [onElegir]);

  return (
    <div className="mapa mapa--formulario" data-testid="mapa-ubicacion">
      <MapContainer center={posicion ?? CENTRO_DEFECTO} zoom={posicion ? ZOOM_PUNTO : ZOOM_DEFECTO} scrollWheelZoom className="mapa__lienzo">
        <CapaBase />
        <Seguir posicion={posicion} />
        {!deshabilitado && <AlHacerClic onElegir={onElegir} />}
        {posicion && (
          <Marker position={posicion} icon={iconoTienda} draggable={!deshabilitado} eventHandlers={eventos} ref={pin}
            title="Ubicación de la tienda" />
        )}
      </MapContainer>
    </div>
  );
}
