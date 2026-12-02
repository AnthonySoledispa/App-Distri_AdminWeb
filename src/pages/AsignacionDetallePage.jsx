import { useEffect } from 'react';
import { Link } from 'react-router';

export default function AsignacionDetallePage() {
  useEffect(() => {
    document.title = 'Asignación | DistriGO';
  }, []);

  return (
    <div className="pagina__encabezado">
      <p>
        <Link to="/rutas">Volver a Rutas del día</Link>
      </p>
    </div>
  );
}
