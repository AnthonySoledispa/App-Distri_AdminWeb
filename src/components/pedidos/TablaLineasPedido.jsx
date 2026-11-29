import { formatearCantidad, formatearMoneda } from '../../utils/formato.js';

export default function TablaLineasPedido({ lineas = [], total }) {
  return (
    <div className="tabla-scroll">
      <table className="tabla">
        <caption className="solo-lectores">Productos del pedido</caption>
        <thead>
          <tr>
            <th scope="col">Producto</th>
            <th scope="col" className="tabla__num">
              Cantidad
            </th>
            <th scope="col" className="tabla__num">
              Precio unitario
            </th>
            <th scope="col" className="tabla__num">
              Subtotal
            </th>
          </tr>
        </thead>
        <tbody>
          {lineas.map((l) => (
            <tr key={l.id ?? l.producto_id}>
              <td>{l.producto_nombre}</td>
              <td className="tabla__num">{formatearCantidad(l.cantidad, l.unidad_abreviatura ?? '')}</td>
              <td className="tabla__num">{formatearMoneda(l.precio_unitario)}</td>
              <td className="tabla__num">{formatearMoneda(l.subtotal)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="tabla__total">
            <th scope="row" colSpan={3}>
              Total
            </th>
            <td className="tabla__num" data-testid="total-ficha">
              {formatearMoneda(total)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
