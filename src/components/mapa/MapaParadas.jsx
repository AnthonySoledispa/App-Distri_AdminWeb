import { useEffect } from 'react';
import { MapContainer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import CapaBase from './CapaBase.jsx';
import { iconoParada } from './iconos.js';
import { CENTRO_DEFECTO, ZOOM_DEFECTO, ZOOM_PUNTO, enlaceGoogleMaps } from '../../utils/ubicacion.js';
import { formatearMoneda } from '../../utils/formato.js';

/** Ajusta la vista para que se vean todas las paradas. */
function Encuadrar({ paradas }) {
  const mapa = useMap();
  useEffect(() => {
    if (paradas.length === 1) mapa.setView([paradas[0].latitud, paradas[0].longitud], ZOOM_PUNTO);
    else if (paradas.length > 1) {
      mapa.fitBounds(L.latLngBounds(paradas.map((p) => [p.latitud, p.longitud])), { padding: [32, 32], maxZoom: ZOOM_PUNTO });
    }
  }, [mapa, paradas]);
  return null;
}

/**
 * Mapa de solo lectura con paradas numeradas (Módulo 8): hoja de ruta de una asignación o la ficha de una tienda.
 * paradas: [{ clave, numero, titulo, detalle?, total?, latitud, longitud, entregado? }] (solo las que tienen ubicación).
 */
export default function MapaParadas({ paradas, etiqueta = 'Mapa', alto }) {
  return (
    <div className="mapa" style={alto ? { height: alto } : undefined} role="region" aria-label={etiqueta} data-testid="mapa-paradas">
      <MapContainer center={CENTRO_DEFECTO} zoom={ZOOM_DEFECTO} scrollWheelZoom={false} className="mapa__lienzo">
        <CapaBase />
        <Encuadrar paradas={paradas} />
        {paradas.map((p) => (
          <Marker key={p.clave} position={[p.latitud, p.longitud]} icon={iconoParada(p.numero, p.entregado)} title={p.titulo}>
            <Popup>
              <strong>{p.numero}. {p.titulo}</strong>
              {p.detalle && <><br />{p.detalle}</>}
              {p.total !== undefined && <><br />{formatearMoneda(p.total)}</>}
              <br />
              <a href={enlaceGoogleMaps(p.latitud, p.longitud)} target="_blank" rel="noopener noreferrer">Abrir en Google Maps</a>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
