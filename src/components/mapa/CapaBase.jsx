import { TileLayer } from 'react-leaflet';

// Teselas de OpenStreetMap (gratis, sin clave). La atribución es obligatoria por su política de uso.
export default function CapaBase() {
  return (
    <TileLayer
      url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      maxZoom={19}
    />
  );
}
