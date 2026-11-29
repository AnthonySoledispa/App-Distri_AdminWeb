import { formatearMoneda } from '../../utils/formato.js';
import { totalPedido } from '../../utils/pedidos.js';
import Alerta from '../ui/Alerta.jsx';

/** Total mostrado (lo recalcula el servidor) y avisos NO bloqueantes de stock y crédito. */
export default function ResumenPedido({ subtotales, avisos }) {
  const total = totalPedido(subtotales.filter((s) => s !== null && s !== undefined));
  return (
    <section className="tarjeta-pedido resumen-pedido" aria-labelledby="titulo-resumen-pedido">
      <h3 id="titulo-resumen-pedido">Resumen</h3>
      <p className="resumen-pedido__total">
        <span>Total</span>
        <span aria-live="polite" data-testid="total-pedido">
          {formatearMoneda(total)}
        </span>
      </p>
      <p className="resumen-pedido__nota">Total calculado por el sistema al crear el pedido.</p>
      {avisos.length > 0 && (
        <div className="resumen-pedido__avisos">
          {avisos.map((a) => (
            <Alerta key={a} tipo="aviso">
              {a}
            </Alerta>
          ))}
          <p className="resumen-pedido__nota">Son solo avisos: el sistema valida el stock y el crédito al crear el pedido.</p>
        </div>
      )}
    </section>
  );
}
