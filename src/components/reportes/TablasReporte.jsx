import { Link } from 'react-router';
import { formatearCantidad, formatearDia, formatearMoneda } from '../../utils/formato.js';
import { ESTADOS_STOCK_TEXTO, TRAMOS_ANTIGUEDAD, VARIANTE_STOCK, estadoVencimiento, primerVencimiento, textoPlazo } from '../../utils/reportes.js';
import Insignia from '../ui/Insignia.jsx';

/** Caja con contador y tabla; los totales van en <tfoot>. `vacio` es el texto cuando no hay filas. */
function Caja({ contador, vacio, hayFilas, children }) {
  return (
    <div className="tabla-caja">
      <p className="tabla-contador" aria-live="polite">
        {contador}
      </p>
      {hayFilas ? <div className="tabla-scroll">{children}</div> : <p className="estado-vacio">{vacio}</p>}
    </div>
  );
}

const plural = (n, uno, varios) => (n === 1 ? `1 ${uno}` : `${n} ${varios}`);

/** Ventas por tienda, ruta o producto (RF-45). `datos` = { filtros, items, totales }. */
export function TablaVentas({ datos, vacio }) {
  const { items, totales } = datos;
  const agrupar = datos.filtros.agrupar;
  const porProducto = agrupar === 'producto';
  const etiqueta = { tienda: 'tienda', ruta: 'ruta', producto: 'producto' }[agrupar];
  return (
    <Caja contador={plural(items.length, etiqueta, `${etiqueta}s`)} vacio={vacio} hayFilas={items.length > 0}>
      <table className="tabla">
        <caption className="solo-lectores">Ventas {{ tienda: 'por tienda', ruta: 'por ruta', producto: 'por producto' }[agrupar]}</caption>
        <thead>
          <tr>
            {agrupar === 'tienda' && (
              <>
                <th scope="col">Tienda</th>
                <th scope="col">Ruta</th>
              </>
            )}
            {agrupar === 'ruta' && (
              <>
                <th scope="col">Ruta</th>
                <th scope="col" className="tabla__num">Tiendas</th>
              </>
            )}
            {porProducto && (
              <>
                <th scope="col">Producto</th>
                <th scope="col">Categoría</th>
                <th scope="col" className="tabla__num">Cantidad</th>
              </>
            )}
            <th scope="col" className="tabla__num">Pedidos</th>
            {!porProducto && (
              <>
                <th scope="col" className="tabla__num">Contado</th>
                <th scope="col" className="tabla__num">Crédito</th>
              </>
            )}
            <th scope="col" className="tabla__num">{porProducto ? 'Monto' : 'Total'}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((x) => (
            <tr key={x.cliente_id ?? x.ruta_id ?? x.producto_id ?? 'sin-ruta'}>
              {agrupar === 'tienda' && (
                <>
                  <td>{x.cliente_nombre}</td>
                  <td>{x.ruta_nombre ?? 'Sin ruta'}</td>
                </>
              )}
              {agrupar === 'ruta' && (
                <>
                  <td>{x.ruta_nombre ?? 'Sin ruta'}</td>
                  <td className="tabla__num">{x.tiendas}</td>
                </>
              )}
              {porProducto && (
                <>
                  <td>
                    <Link to={`/productos/${x.producto_id}`} className="tabla__enlace">
                      {x.producto_nombre}
                    </Link>
                  </td>
                  <td>{x.categoria_nombre}</td>
                  <td className="tabla__num">{formatearCantidad(x.cantidad, x.unidad_abreviatura)}</td>
                </>
              )}
              <td className="tabla__num">{x.pedidos}</td>
              {!porProducto && (
                <>
                  <td className="tabla__num">{formatearMoneda(x.total_contado)}</td>
                  <td className="tabla__num">{formatearMoneda(x.total_credito)}</td>
                </>
              )}
              <td className="tabla__num reportes__total">{formatearMoneda(porProducto ? x.monto : x.total)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={porProducto ? 3 : 2}>Total</th>
            {porProducto ? (
              <>
                <td className="tabla__num">{items.reduce((t, x) => t + x.pedidos, 0)}</td>
                <td className="tabla__num reportes__total">{formatearMoneda(totales.monto)}</td>
              </>
            ) : (
              <>
                <td className="tabla__num">{totales.pedidos}</td>
                <td className="tabla__num">{formatearMoneda(totales.total_contado)}</td>
                <td className="tabla__num">{formatearMoneda(totales.total_credito)}</td>
                <td className="tabla__num reportes__total">{formatearMoneda(totales.total)}</td>
              </>
            )}
          </tr>
        </tfoot>
      </table>
    </Caja>
  );
}

/** Productos más vendidos (RF-48). */
export function TablaMasVendidos({ datos, vacio }) {
  const { items, totales } = datos;
  return (
    <Caja contador={plural(items.length, 'producto', 'productos')} vacio={vacio} hayFilas={items.length > 0}>
      <table className="tabla">
        <caption className="solo-lectores">Productos más vendidos</caption>
        <thead>
          <tr>
            <th scope="col" className="tabla__num">#</th>
            <th scope="col">Producto</th>
            <th scope="col">Categoría</th>
            <th scope="col" className="tabla__num">Cantidad</th>
            <th scope="col" className="tabla__num">Pedidos</th>
            <th scope="col" className="tabla__num">Monto</th>
          </tr>
        </thead>
        <tbody>
          {items.map((x, i) => (
            <tr key={x.producto_id}>
              <td className="tabla__num">{i + 1}</td>
              <td>
                <Link to={`/productos/${x.producto_id}`} className="tabla__enlace">
                  {x.producto_nombre}
                </Link>
              </td>
              <td>{x.categoria_nombre}</td>
              <td className="tabla__num">{formatearCantidad(x.cantidad, x.unidad_abreviatura)}</td>
              <td className="tabla__num">{x.pedidos}</td>
              <td className="tabla__num reportes__total">{formatearMoneda(x.monto)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={5}>Total</th>
            <td className="tabla__num reportes__total">{formatearMoneda(totales.monto)}</td>
          </tr>
        </tfoot>
      </table>
    </Caja>
  );
}

/** Stock actual (RF-46). */
export function TablaStock({ datos, vacio }) {
  const { items, totales } = datos;
  return (
    <>
      {items.length > 0 && (
        <p className="reportes__resumen" aria-label="Resumen del stock">
          {plural(totales.productos, 'producto', 'productos')} · {plural(totales.agotados, 'agotado', 'agotados')} ·{' '}
          {plural(totales.bajos, 'con stock bajo', 'con stock bajo')}
        </p>
      )}
      <Caja contador={plural(items.length, 'producto', 'productos')} vacio={vacio} hayFilas={items.length > 0}>
        <table className="tabla">
          <caption className="solo-lectores">Stock actual de los productos</caption>
          <thead>
            <tr>
              <th scope="col">Producto</th>
              <th scope="col">Categoría</th>
              <th scope="col" className="tabla__num">Stock vendible</th>
              <th scope="col" className="tabla__num">Mínimo</th>
              <th scope="col">Estado</th>
              <th scope="col" className="tabla__num">Precio</th>
              <th scope="col" className="tabla__num">Valor</th>
              <th scope="col">Próximo vencimiento</th>
            </tr>
          </thead>
          <tbody>
            {items.map((x) => (
              <tr key={x.producto_id}>
                <td>
                  <Link to={`/productos/${x.producto_id}`} className="tabla__enlace">
                    {x.producto_nombre}
                  </Link>
                  {x.estado !== 'activo' && <span className="tabla__sub">Inactivo</span>}
                </td>
                <td>{x.categoria_nombre}</td>
                <td className="tabla__num">{formatearCantidad(x.stock_vendible, x.unidad_abreviatura)}</td>
                <td className="tabla__num">{formatearCantidad(x.stock_minimo, x.unidad_abreviatura)}</td>
                <td>
                  <Insignia variante={VARIANTE_STOCK[x.estado_stock] ?? 'stock-ok'}>{ESTADOS_STOCK_TEXTO[x.estado_stock] ?? x.estado_stock}</Insignia>
                </td>
                <td className="tabla__num">{formatearMoneda(x.precio_venta)}</td>
                <td className="tabla__num reportes__total">{formatearMoneda(x.valor_inventario)}</td>
                <td>{x.proximo_vencimiento ? formatearDia(x.proximo_vencimiento) : '—'}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={6}>Valor del inventario</th>
              <td className="tabla__num reportes__total">{formatearMoneda(totales.valor_inventario)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </Caja>
    </>
  );
}

/** Antigüedad de la deuda exigible por tramo (D7-7 B): una fila por tramo con su monto. */
export function TablaAntiguedad({ antiguedad }) {
  const total = TRAMOS_ANTIGUEDAD.reduce((t, x) => t + Math.round(Number(antiguedad?.[x.clave] ?? 0) * 100), 0) / 100;
  return (
    <div className="tabla-caja reportes__antiguedad">
      <div className="tabla-scroll">
        <table className="tabla">
          <caption className="reportes__caption">Antigüedad de la deuda exigible</caption>
          <thead>
            <tr>
              <th scope="col">Tramo</th>
              <th scope="col" className="tabla__num">Monto</th>
            </tr>
          </thead>
          <tbody>
            {TRAMOS_ANTIGUEDAD.map((x) => (
              <tr key={x.clave}>
                <th scope="row">{x.etiqueta}</th>
                <td className="tabla__num">{formatearMoneda(antiguedad?.[x.clave] ?? 0)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total exigible</th>
              <td className="tabla__num reportes__total">{formatearMoneda(total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

/** Cuentas por cobrar con vencimiento (RF-47, D7-7 B). `datos` = { items, resumen, antiguedad }. */
export function TablaCuentasReporte({ datos, vacio }) {
  const { items, resumen } = datos;
  return (
    <>
      <Caja contador={plural(items.length, 'tienda', 'tiendas')} vacio={vacio} hayFilas={items.length > 0}>
        <table className="tabla">
          <caption className="solo-lectores">Cuentas por cobrar por tienda</caption>
          <thead>
            <tr>
              <th scope="col">Tienda</th>
              <th scope="col">Ruta</th>
              <th scope="col">Plazo</th>
              <th scope="col" className="tabla__num">Saldo pendiente</th>
              <th scope="col" className="tabla__num">Exigible</th>
              <th scope="col" className="tabla__num">Vencido</th>
              <th scope="col">Vence</th>
              <th scope="col">Estado</th>
            </tr>
          </thead>
          <tbody>
            {items.map((c) => {
              const vence = primerVencimiento(c.pedidos);
              const estado = estadoVencimiento(vence, c.dias_vencido_max);
              return (
                <tr key={c.cliente_id}>
                  <td>
                    <Link to={`/cobros/tiendas/${c.cliente_id}`} className="tabla__enlace">
                      {c.cliente_nombre}
                    </Link>
                    {c.cliente_estado !== 'activo' && <span className="tabla__sub">Inactiva</span>}
                  </td>
                  <td>{c.ruta_nombre ?? 'Sin ruta'}</td>
                  <td>{textoPlazo(c.plazo_credito_dias) ?? '—'}</td>
                  <td className="tabla__num cobros__saldo">{formatearMoneda(c.saldo_pendiente)}</td>
                  <td className="tabla__num">{formatearMoneda(c.saldo_exigible)}</td>
                  <td className="tabla__num">{formatearMoneda(c.saldo_vencido)}</td>
                  <td>{vence ? formatearDia(vence) : '—'}</td>
                  <td>{c.pedidos?.length ? <Insignia variante={estado.variante}>{estado.texto}</Insignia> : '—'}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={3}>Total ({plural(resumen.tiendas, 'tienda', 'tiendas')})</th>
              <td className="tabla__num reportes__total">{formatearMoneda(resumen.total_por_cobrar)}</td>
              <td className="tabla__num">{formatearMoneda(resumen.total_exigible)}</td>
              <td className="tabla__num">{formatearMoneda(resumen.total_vencido)}</td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
      </Caja>
      <TablaAntiguedad antiguedad={datos.antiguedad} />
    </>
  );
}
