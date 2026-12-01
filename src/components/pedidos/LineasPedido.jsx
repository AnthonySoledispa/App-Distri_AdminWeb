import { formatearCantidad, formatearMoneda } from '../../utils/formato.js';
import { motivoNoAgregar } from '../../utils/pedidos.js';
import CampoTexto from '../ui/CampoTexto.jsx';
import CampoSelect from '../ui/CampoSelect.jsx';
import Boton from '../ui/Boton.jsx';

/**
 * Líneas del pedido (RF-25). `productos` son los activos; un producto ya elegido se deshabilita
 * en las demás líneas. `subtotales[i]` es el subtotal calculado o null. Errores por campo en `errores`.
 */
export default function LineasPedido({ lineas, productos, subtotales, errores, error, onCambiar, onQuitar, onAgregar, deshabilitado }) {
  const porId = new Map(productos.map((p) => [String(p.id), p]));
  // No se agregan líneas vacías: hace falta completar la última y que quede algún producto libre.
  const motivo = motivoNoAgregar(lineas, productos);
  return (
    <fieldset className="grupo-radios" aria-describedby={error ? 'error-lineas' : undefined}>
      <legend>Productos</legend>
      <ul className="lineas-pedido">
        {lineas.map((linea, i) => {
          const producto = porId.get(String(linea.producto_id));
          const usados = new Set(lineas.filter((_, j) => j !== i).map((l) => String(l.producto_id)));
          const permiteDecimales = producto ? Boolean(producto.permite_decimales) : true;
          const abrev = producto?.unidad_abreviatura ?? '';
          return (
            <li key={linea.clave} className="linea-pedido" aria-label={`Línea ${i + 1}`}>
              <CampoSelect
                etiqueta={`Producto ${i + 1}`}
                name={`lineas[${i}].producto_id`}
                value={String(linea.producto_id)}
                onChange={(e) => onCambiar(linea.clave, 'producto_id', e.target.value)}
                error={errores[`lineas[${i}].producto_id`]}
                disabled={deshabilitado}
                ayuda={producto ? `Disponible: ${formatearCantidad(producto.stock_disponible, abrev)}` : undefined}
                opciones={[
                  { valor: '', etiqueta: 'Seleccione un producto…' },
                  ...productos.map((p) => ({
                    valor: String(p.id),
                    etiqueta: `${p.nombre} — ${formatearMoneda(p.precio_venta)} / ${p.unidad_abreviatura ?? 'u'} — Disponible: ${formatearCantidad(p.stock_disponible)}`,
                    deshabilitada: usados.has(String(p.id)),
                  })),
                ]}
              />
              <CampoTexto
                etiqueta={`Cantidad ${i + 1}${abrev ? ` (${abrev})` : ''}`}
                name={`lineas[${i}].cantidad`}
                type="number"
                inputMode={permiteDecimales ? 'decimal' : 'numeric'}
                step={permiteDecimales ? '0.001' : '1'}
                value={linea.cantidad}
                onChange={(e) => onCambiar(linea.clave, 'cantidad', e.target.value)}
                error={errores[`lineas[${i}].cantidad`]}
                disabled={deshabilitado}
                autoComplete="off"
              />
              <div className="linea-pedido__subtotal">
                <span className="campo__etiqueta">Subtotal</span>
                <strong>{subtotales[i] === null || subtotales[i] === undefined ? '—' : formatearMoneda(subtotales[i])}</strong>
              </div>
              <Boton
                variante="secundario"
                pequeno
                className="linea-pedido__quitar"
                onClick={() => onQuitar(linea.clave)}
                disabled={deshabilitado}
                aria-label={`Quitar la línea ${i + 1}`}
              >
                Quitar
              </Boton>
            </li>
          );
        })}
      </ul>
      {error && (
        <span id="error-lineas" className="campo__error">
          {error}
        </span>
      )}
      <div className="lineas-pedido__agregar">
        <Boton
          variante="secundario"
          onClick={onAgregar}
          disabled={deshabilitado || Boolean(motivo)}
          aria-describedby={motivo ? 'motivo-agregar' : undefined}
        >
          Agregar producto
        </Boton>
        {motivo && (
          <span id="motivo-agregar" className="campo__ayuda">
            {motivo}
          </span>
        )}
      </div>
    </fieldset>
  );
}
