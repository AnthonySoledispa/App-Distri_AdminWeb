import { useState } from 'react';
import { Link } from 'react-router';
import { formatearMoneda } from '../../utils/formato.js';
import { notaCobroPedido, pedidoParaAbono } from '../../utils/cobros.js';
import Boton from '../ui/Boton.jsx';
import TablaPagos from './TablaPagos.jsx';
import DialogoAbono from './DialogoAbono.jsx';
import DialogoAnularPago from './DialogoAnularPago.jsx';

/**
 * P7, RF-40 y RF-41: sección "Cobro" de la ficha de un pedido. Pagado, saldo, nota según el tipo y estado, todos
 * los pagos del pedido (también los anulados), "Registrar abono" si `cobro.abonable` y "Anular" en los abonos válidos.
 * - onAviso(texto, tipo): aviso flotante de la página.  - onRecargar(): vuelve a pedir el pedido.
 */
export default function SeccionCobro({ pedido, onAviso, onRecargar }) {
  const [abonando, setAbonando] = useState(false);
  const [anulando, setAnulando] = useState(null);
  const { cobro } = pedido;
  if (!cobro) return null;
  const credito = pedido.tipo_pago === 'credito';
  const nota = notaCobroPedido(pedido);

  function hecho(mensaje) {
    setAbonando(false);
    setAnulando(null);
    onAviso(mensaje);
    onRecargar();
  }

  return (
    <section className="seccion" aria-labelledby="titulo-cobro">
      <div className="seccion__titulo">
        <h3 id="titulo-cobro">Cobro</h3>
        {credito && (
          <Link to={`/cobros/tiendas/${pedido.cliente_id}`} className="boton boton--enlace">
            Ver cuenta de la tienda
          </Link>
        )}
      </div>
      <div className="ficha-producto">
        <dl className="ficha-producto__datos">
          <div>
            <dt>Total</dt>
            <dd>{formatearMoneda(cobro.total)}</dd>
          </div>
          <div>
            <dt>Pagado</dt>
            <dd>{formatearMoneda(cobro.pagado)}</dd>
          </div>
          {credito && (
            <div>
              <dt>Saldo</dt>
              <dd className="cobros__saldo">{formatearMoneda(cobro.saldo)}</dd>
            </div>
          )}
        </dl>
        {(nota || cobro.abonable) && (
          <div className="seccion-cobro__pie">
            {nota && <p className="seccion-cobro__nota">{nota}</p>}
            {cobro.abonable && <Boton onClick={() => setAbonando(true)}>Registrar abono</Boton>}
          </div>
        )}
      </div>
      <div className="tabla-caja seccion-cobro__pagos">
        <TablaPagos
          pagos={cobro.pagos ?? []}
          titulo={`Pagos del pedido ${pedido.numero}`}
          vacioTexto="Este pedido aún no tiene pagos."
          onAnular={setAnulando}
        />
      </div>

      {abonando && (
        <DialogoAbono
          pedido={pedidoParaAbono(pedido)}
          tienda={pedido.cliente_nombre}
          onRegistrado={hecho}
          onCambio={onRecargar}
          onCerrar={() => setAbonando(false)}
        />
      )}
      {anulando && (
        <DialogoAnularPago pago={anulando} onAnulado={hecho} onCambio={onRecargar} onCerrar={() => setAnulando(null)} />
      )}
    </section>
  );
}
