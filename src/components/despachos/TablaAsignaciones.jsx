import { Link } from 'react-router';
import { textoDias } from '../../utils/despachos.js';
import { formatearDia } from '../../utils/formato.js';
import Insignia from '../ui/Insignia.jsx';
import Boton from '../ui/Boton.jsx';

export default function TablaAsignaciones({ asignaciones, ocupado, fecha, onCambiar, onQuitar }) {
  if (asignaciones.length === 0) {
    return <p className="estado-vacio">No hay repartidores asignados para el {formatearDia(fecha)}.</p>;
  }
  return (
    <div className="tabla-scroll" aria-busy={ocupado || undefined}>
      <table className="tabla">
        <caption className="solo-lectores">Repartidores asignados a las rutas del día</caption>
        <thead>
          <tr>
            <th scope="col">Ruta</th>
            <th scope="col">Repartidor</th>
            <th scope="col">Pedidos</th>
            <th scope="col">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {asignaciones.map((a) => (
            <tr key={a.id}>
              <td>
                <strong>{a.ruta_nombre}</strong>
                <span className="tabla__sub">{textoDias(a.dias_visita)}</span>
              </td>
              <td>
                {a.repartidor_nombre}{' '}
                {a.repartidor_estado !== 'activo' && <Insignia variante="inactivo">Inactivo</Insignia>}
              </td>
              <td>
                {a.pedidos_despachados} despachados / {a.pedidos_entregados} entregados de {a.total_pedidos}
              </td>
              <td>
                <div className="tabla__acciones">
                  <Link
                    to={`/rutas/asignaciones/${a.id}`}
                    className="boton boton--secundario boton--pequeno"
                    aria-label={`Ver la ruta ${a.ruta_nombre}`}
                  >
                    Ver
                  </Link>
                  <Boton
                    variante="secundario"
                    pequeno
                    onClick={() => onCambiar(a)}
                    aria-label={`Cambiar el repartidor de la ruta ${a.ruta_nombre}`}
                  >
                    Cambiar repartidor
                  </Boton>
                  <Boton
                    variante="peligro-suave"
                    pequeno
                    onClick={() => onQuitar(a)}
                    aria-label={`Quitar la asignación de la ruta ${a.ruta_nombre}`}
                  >
                    Quitar
                  </Boton>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
