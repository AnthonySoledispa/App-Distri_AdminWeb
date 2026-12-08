import { Link } from 'react-router';
import { formatearDia, formatearMoneda } from '../../utils/formato.js';
import { textoAntiguedad } from '../../utils/cobros.js';
import { estadoVencimiento } from '../../utils/reportes.js';
import Insignia from '../ui/Insignia.jsx';

function CeldaVence({ datos }) {
  if (!datos || !datos.vence) return <td>{datos ? 'Sin plazo' : '—'}</td>;
  const estado = estadoVencimiento(datos.vence, datos.diasMax);
  return (
    <td>
      {formatearDia(datos.vence)}
      <span className="tabla__sub">
        <Insignia variante={estado.variante}>{estado.texto}</Insignia>
      </span>
    </td>
  );
}

/**
 * Tabla de cuentas por cobrar (RF-43): una fila por tienda con su saldo desglosado. Con `vencimientos` (mapa por tienda
 * de /reportes/cuentas-por-cobrar, D7-7 B) agrega la columna "Vence" con la etiqueta de vencido.
 */
export default function TablaCuentas({ cuentas, ocupado, vacioTexto, vencimientos }) {
  return (
    <div className="tabla-caja">
      <p className="tabla-contador" aria-live="polite">
        {cuentas.length === 1 ? '1 tienda' : `${cuentas.length} tiendas`}
      </p>
      {cuentas.length === 0 ? (
        <p className="estado-vacio">{vacioTexto}</p>
      ) : (
        <div className="tabla-scroll" aria-busy={ocupado || undefined}>
          <table className="tabla">
            <caption className="solo-lectores">Cuentas por cobrar por tienda</caption>
            <thead>
              <tr>
                <th scope="col">Tienda</th>
                <th scope="col">Ruta</th>
                <th scope="col" className="tabla__num">Saldo pendiente</th>
                <th scope="col" className="tabla__num">Exigible</th>
                <th scope="col" className="tabla__num">Por entregar</th>
                <th scope="col" className="tabla__num">Crédito disponible</th>
                <th scope="col">Antigüedad</th>
                <th scope="col">Último pago</th>
                {vencimientos && <th scope="col">Vence</th>}
                <th scope="col">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {cuentas.map((c) => (
                <tr key={c.cliente_id}>
                  <td>
                    <Link to={`/tiendas/${c.cliente_id}`} className="tabla__enlace">
                      {c.cliente_nombre}
                    </Link>
                    {c.cliente_estado !== 'activo' && <span className="tabla__sub">Inactiva</span>}
                  </td>
                  <td>{c.ruta_nombre ?? 'Sin ruta'}</td>
                  <td className="tabla__num cobros__saldo">{formatearMoneda(c.saldo_pendiente)}</td>
                  <td className="tabla__num">{formatearMoneda(c.saldo_exigible)}</td>
                  <td className="tabla__num">{formatearMoneda(c.saldo_por_entregar)}</td>
                  <td className="tabla__num">
                    {formatearMoneda(c.credito_disponible)}
                    {c.credito_excedido && (
                      <span className="tabla__sub">
                        <Insignia variante="credito-excedido">Crédito excedido</Insignia>
                      </span>
                    )}
                  </td>
                  <td>
                    {textoAntiguedad(c.dias_antiguedad)}
                    {c.fecha_mas_antigua && <span className="tabla__sub">Desde {formatearDia(c.fecha_mas_antigua)}</span>}
                  </td>
                  <td>{c.ultimo_pago ? formatearDia(c.ultimo_pago) : 'Sin pagos'}</td>
                  {vencimientos && <CeldaVence datos={vencimientos.get(c.cliente_id)} />}
                  <td>
                    <Link
                      to={`/cobros/tiendas/${c.cliente_id}`}
                      className="boton boton--secundario boton--pequeno"
                      aria-label={`Ver la cuenta de ${c.cliente_nombre}`}
                    >
                      Ver cuenta
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
