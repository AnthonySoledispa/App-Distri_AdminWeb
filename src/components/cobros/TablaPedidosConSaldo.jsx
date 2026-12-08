import { Link } from 'react-router';
import { formatearDia, formatearMoneda } from '../../utils/formato.js';
import { ESTADOS_PEDIDO } from '../../utils/pedidos.js';
import { estadoVencimiento } from '../../utils/reportes.js';
import Insignia from '../ui/Insignia.jsx';
import Boton from '../ui/Boton.jsx';

/** Vence y "Vencido hace N días" de un pedido entregado a crédito (Módulo 7); sin dato (aún no entregado) va un guion. */
function CeldaVence({ venc }) {
  if (!venc) return <td>—</td>;
  if (!venc.fecha_limite) return <td>Sin plazo</td>;
  const estado = estadoVencimiento(venc.fecha_limite, venc.dias_vencido);
  return (
    <td>
      {formatearDia(venc.fecha_limite)}
      <span className="tabla__sub">
        <Insignia variante={estado.variante}>{estado.texto}</Insignia>
      </span>
    </td>
  );
}

/**
 * Pedidos a crédito de una tienda que aún tienen saldo (RF-41). "Registrar abono" solo si `abonable` (crédito,
 * entregado y con saldo, D3) y si la página pasa `onAbonar`; los pendientes o despachados llevan una nota.
 */
export default function TablaPedidosConSaldo({ pedidos, ocupado, onAbonar, vencimientos }) {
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
            {vencimientos && <th scope="col">Vence</th>}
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
              {vencimientos && <CeldaVence venc={vencimientos.get(p.pedido_id)} />}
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
