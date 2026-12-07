import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../context/useAuth.js';
import { obtenerInicio } from '../services/api/reportes.js';
import { formatearCantidad, formatearMoneda, hoyLocalISO } from '../utils/formato.js';
import { mensajeError } from '../utils/mensajesError.js';
import { enlaceReporte } from '../utils/reportes.js';
import Boton from '../components/ui/Boton.jsx';
import Alerta from '../components/ui/Alerta.jsx';
import Cargando from '../components/ui/Cargando.jsx';

// Accesos rápidos a los módulos (la navegación de siempre, ahora como una fila de enlaces).
const ACCESOS = [
  { ruta: '/usuarios', accion: 'Gestionar usuarios' },
  { ruta: '/productos', accion: 'Gestionar productos' },
  { ruta: '/tiendas', accion: 'Gestionar tiendas' },
  { ruta: '/pedidos', accion: 'Gestionar pedidos' },
  { ruta: '/rutas', accion: 'Organizar rutas' },
  { ruta: '/cobros', accion: 'Gestionar cobros' },
  { ruta: '/reportes', accion: 'Ver reportes' },
];

const plural = (n, uno, varios) => (n === 1 ? `1 ${uno}` : `${n} ${varios}`);

function Tarjeta({ titulo, valor, to, alerta, children }) {
  return (
    <Link to={to} className={`tarjeta-inicio ${alerta ? 'tarjeta-inicio--alerta' : ''}`.trim()}>
      <h3 className="tarjeta-inicio__titulo">{titulo}</h3>
      <p className="tarjeta-inicio__valor">{valor}</p>
      {children}
    </Link>
  );
}

/** Panel de inicio (RF-50): cuatro tarjetas con lo del día. Cada una lleva al detalle. */
export default function InicioPage() {
  const { usuario } = useAuth();
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [recarga, setRecarga] = useState(0);
  const recargar = useCallback(() => setRecarga((n) => n + 1), []);

  useEffect(() => {
    const control = new AbortController();
    setCargando(true);
    setError('');
    obtenerInicio({ signal: control.signal })
      .then((d) => {
        setDatos(d);
        setCargando(false);
      })
      .catch((e) => {
        if (e?.name === 'AbortError') return;
        setError(mensajeError(e));
        setCargando(false);
      });
    return () => control.abort();
  }, [recarga]);

  const hoy = datos?.fecha ?? hoyLocalISO();
  const ventas = datos?.ventas_hoy;
  const pedidos = datos?.pedidos;
  const stock = datos?.stock_bajo;
  const cobrar = datos?.por_cobrar;

  return (
    <>
      <div className="inicio__saludo">
        <h2>Bienvenido, {usuario?.nombre}</h2>
        <p>Así va el día: ventas, pedidos por atender, stock bajo y lo que falta cobrar.</p>
      </div>

      <div className="inicio__acciones">
        <h3 id="titulo-resumen">Resumen de hoy</h3>
        <Boton variante="secundario" onClick={recargar} cargando={cargando && datos !== null} textoCargando="Actualizando…">
          Actualizar
        </Boton>
      </div>

      {error && !datos ? (
        <div className="tabla-caja estado-error">
          <Alerta tipo="error">{error}</Alerta>
          <Boton variante="secundario" onClick={recargar}>
            Reintentar
          </Boton>
        </div>
      ) : !datos ? (
        <div className="tabla-caja" aria-labelledby="titulo-resumen">
          <Cargando texto="Cargando el resumen…" />
        </div>
      ) : (
        <section className="inicio__tarjetas" aria-labelledby="titulo-resumen" aria-busy={cargando || undefined}>
          {error && <Alerta tipo="error">{error}</Alerta>}
          <Tarjeta
            titulo="Ventas de hoy"
            valor={formatearMoneda(ventas.total)}
            to={enlaceReporte('ventas', { agrupar: 'tienda', desde: hoy, hasta: hoy })}
          >
            <p className="tarjeta-inicio__detalle">
              {ventas.pedidos === 0 ? 'Aún no hay ventas hoy' : plural(ventas.pedidos, 'entrega', 'entregas')}
            </p>
          </Tarjeta>
          <Tarjeta titulo="Pedidos pendientes" valor={String(pedidos.pendientes)} to="/pedidos?estado=pendiente">
            <p className="tarjeta-inicio__detalle">
              por despachar · {pedidos.despachados} en camino
            </p>
          </Tarjeta>
          <Tarjeta titulo="Stock bajo" valor={String(stock.cantidad)} to="/productos/alertas" alerta={stock.cantidad > 0}>
            {stock.cantidad === 0 ? (
              <p className="tarjeta-inicio__detalle">Todo el stock está sobre el mínimo</p>
            ) : (
              <ul className="tarjeta-inicio__lista" aria-label="Productos más críticos">
                {stock.criticos.map((p) => (
                  <li key={p.producto_id}>
                    {p.producto_nombre}: {formatearCantidad(p.stock_vendible, p.unidad_abreviatura)}
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>
          <Tarjeta titulo="Total por cobrar" valor={formatearMoneda(cobrar.total)} to="/cobros" alerta={Number(cobrar.vencido) > 0}>
            <p className="tarjeta-inicio__detalle">
              Exigible {formatearMoneda(cobrar.exigible)} · {plural(cobrar.tiendas, 'tienda', 'tiendas')}
            </p>
            <p className="tarjeta-inicio__detalle">Vencido {formatearMoneda(cobrar.vencido)}</p>
          </Tarjeta>
        </section>
      )}

      <nav aria-label="Accesos rápidos">
        <ul className="inicio__accesos">
          {ACCESOS.map((a) => (
            <li key={a.ruta}>
              <Link to={a.ruta} className="boton boton--secundario boton--pequeno">
                {a.accion}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
