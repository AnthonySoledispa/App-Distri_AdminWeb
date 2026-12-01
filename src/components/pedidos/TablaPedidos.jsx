import { Link } from 'react-router';
import { ESTADOS_PEDIDO, TIPOS_PAGO } from '../../utils/pedidos.js';
import { formatearDia, formatearMoneda } from '../../utils/formato.js';
import Insignia from '../ui/Insignia.jsx';

export default function TablaPedidos({ pedidos, total, ocupado, vacioTexto }) {
  return (
    <div className="tabla-caja">
      <p className="tabla-contador" aria-live="polite">
        {total === 1 ? '1 pedido' : `${total} pedidos`}
      </p>
      {pedidos.length === 0 ? (
        <p className="estado-vacio">{vacioTexto}</p>
      ) : (
        <div className="tabla-scroll" aria-busy={ocupado || undefined}>
          <table className="tabla">
            <caption className="solo-lectores">Lista de pedidos</caption>
            <thead>
              <tr>
                <th scope="col">Número</th>
                <th scope="col">Fecha</th>
                <th scope="col">Tienda</th>
                <th scope="col">Pago</th>
                <th scope="col">Estado</th>
                <th scope="col" className="tabla__num">
                  Total
                </th>
                <th scope="col">Creado por</th>
              </tr>
            </thead>
            <tbody>
              {pedidos.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link to={`/pedidos/${p.id}`} className="tabla__enlace">
                      {p.numero}
                    </Link>
                  </td>
                  <td className="tabla__telefono">{formatearDia(p.fecha_pedido)}</td>
                  <td>
                    <Link to={`/tiendas/${p.cliente_id}`} className="tabla__enlace">
                      {p.cliente_nombre}
                    </Link>
                  </td>
                  <td>{TIPOS_PAGO[p.tipo_pago] ?? p.tipo_pago}</td>
                  <td>
                    <Insignia variante={`pedido-${p.estado}`}>{ESTADOS_PEDIDO[p.estado] ?? p.estado}</Insignia>
                  </td>
                  <td className="tabla__num">{formatearMoneda(p.total)}</td>
                  <td>{p.creado_por_nombre || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
