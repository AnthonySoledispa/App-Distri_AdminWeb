import { Link } from 'react-router';
import { formatearDia, formatearMoneda } from '../../utils/formato.js';
import { ESTADOS_PAGO, METODOS_PAGO, TIPOS_REGISTRO, puedeAnular } from '../../utils/cobros.js';
import Insignia from '../ui/Insignia.jsx';
import Boton from '../ui/Boton.jsx';
import BotonVerComprobante from './BotonVerComprobante.jsx';

/**
 * Pagos (RNF-03): compartida por la cuenta de la tienda, la lista de pagos y el pedido. Un pago anulado se ve
 * tachado, con el motivo en `title`. "Anular" solo si `puedeAnular` (abono válido) y si la página pasa `onAnular`.
 * conTienda: añade la columna Tienda (lista general de pagos).
 * Plan R2: si el pago tiene archivo (tiene_archivo), "Ver comprobante" bajo el método (también en pagos anulados).
 */
export default function TablaPagos({ pagos, ocupado, vacioTexto = 'No hay pagos registrados.', onAnular, conTienda = false, titulo = 'Pagos' }) {
  if (pagos.length === 0) return <p className="estado-vacio">{vacioTexto}</p>;
  return (
    <div className="tabla-scroll" aria-busy={ocupado || undefined}>
      <table className="tabla">
        <caption className="solo-lectores">{titulo}</caption>
        <thead>
          <tr>
            <th scope="col">Número</th>
            <th scope="col">Fecha</th>
            {conTienda && <th scope="col">Tienda</th>}
            <th scope="col">Pedido</th>
            <th scope="col" className="tabla__num">Monto</th>
            <th scope="col">Método</th>
            <th scope="col">Tipo</th>
            <th scope="col">Cobrado por</th>
            <th scope="col">Estado</th>
            {onAnular && <th scope="col">Acciones</th>}
          </tr>
        </thead>
        <tbody>
          {pagos.map((p) => {
            const anulado = p.estado === 'anulado';
            return (
              <tr key={p.id} className={anulado ? 'cobros__fila-anulada' : undefined}>
                <td>{p.numero}</td>
                <td>{formatearDia(p.fecha_pago)}</td>
                {conTienda && (
                  <td>
                    <Link to={`/cobros/tiendas/${p.cliente_id}`} className="tabla__enlace">
                      {p.cliente_nombre}
                    </Link>
                  </td>
                )}
                <td>
                  <Link to={`/pedidos/${p.pedido_id}`} className="tabla__enlace">
                    {p.pedido_numero}
                  </Link>
                </td>
                <td className="tabla__num">
                  <span className={anulado ? 'cobros__tachado' : undefined}>{formatearMoneda(p.monto)}</span>
                </td>
                <td>
                  {METODOS_PAGO[p.metodo] ?? p.metodo}
                  {p.comprobante && <span className="tabla__sub">Comp. {p.comprobante}</span>}
                  {p.tiene_archivo && (
                    <span className="tabla__sub">
                      <BotonVerComprobante pago={p} />
                    </span>
                  )}
                </td>
                <td>{TIPOS_REGISTRO[p.tipo] ?? p.tipo}</td>
                <td>{p.cobrado_por_nombre ?? '—'}</td>
                <td>
                  <span title={anulado && p.motivo_anulacion ? `Motivo: ${p.motivo_anulacion}` : undefined}>
                    <Insignia variante={`pago-${p.estado}`}>{ESTADOS_PAGO[p.estado] ?? p.estado}</Insignia>
                  </span>
                  {anulado && p.motivo_anulacion && <span className="tabla__sub">{p.motivo_anulacion}</span>}
                </td>
                {onAnular && (
                  <td>
                    {puedeAnular(p) && (
                      <Boton variante="peligro-suave" pequeno onClick={() => onAnular(p)} aria-label={`Anular el pago ${p.numero}`}>
                        Anular
                      </Boton>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
