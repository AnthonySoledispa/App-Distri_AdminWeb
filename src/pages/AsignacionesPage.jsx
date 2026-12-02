import { useEffect } from 'react';

export default function AsignacionesPage() {
  useEffect(() => {
    document.title = 'Rutas del día | DistriGO';
  }, []);

  return (
    <div className="pagina__encabezado">
      <p>Organice las rutas de reparto de cada día y asígnelas a los repartidores.</p>
    </div>
  );
}
