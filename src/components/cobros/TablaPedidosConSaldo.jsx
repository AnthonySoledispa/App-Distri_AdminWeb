import { Link } from 'react-router';
import { formatearDia, formatearMoneda } from '../../utils/formato.js';
import { ESTADOS_PEDIDO } from '../../utils/pedidos.js';
import Insignia from '../ui/Insignia.jsx';
import Boton from '../ui/Boton.jsx';

/**
 * Pedidos a crédito de una tienda que aún tienen saldo (RF-41). "Registrar abono" solo si `abonable` (crédito,
 * entregado y con saldo, D3) y si la página pasa `onAbonar`; los pendientes o despachados llevan una nota.
 */
export default function TablaPedidosConSaldo({ pedidos, ocupado, onAbonar }) {
  if (pedidos.length === 0) return <p className="estado-vacio">Esta tienda no tiene pedidos con saldo pendiente.</p>;
  return (
    <div className="tabla-scroll" aria-busy={ocupado || undefined}>
      <table className="tabla">
        <caption className="solo-lectores">Pedidos con saldo pendiente</caption>
        <thead>
          <tr>
            <th scope="col">Pedido</th>
            <th scope="col">Fecha</th>
            <th scope="col">Estado</th>
            <th scope="col" className="tabla__num">Total</th>
            <th scope="col" className="tabla__num">Pagado</th>
            <th scope="col" className="tabla__num">Saldo</th>
            <th scope="col">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {pedidos.map((p) => (
            <tr key={p.pedido_id}>
              <td>
                <Link to={`/pedidos/${p.pedido_id}`} className="tabla__enlace">
                  {p.numero}
                </Link>
              </td>
              <td>{formatearDia(p.fecha_pedido)}</td>
              <td>
                <Insignia variante={`pedido-${p.estado}`}>{ESTADOS_PEDIDO[p.estado] ?? p.estado}</Insignia>
              </td>
              <td className="tabla__num">{formatearMoneda(p.total)}</td>
              <td className="tabla__num">{formatearMoneda(p.pagado)}</td>
              <td className="tabla__num cobros__saldo">{formatearMoneda(p.saldo)}</td>
              <td>
                {p.abonable ? (
                  onAbonar && (
                    <Boton pequeno onClick={() => onAbonar(p)} aria-label={`Registrar abono al pedido ${p.numero}`}>
                      Registrar abono
                    </Boton>
                  )
                ) : (
                  <span className="tabla__sub cobros__nota">Se podrá abonar al entregarse</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
