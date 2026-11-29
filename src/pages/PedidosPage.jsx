import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { listarPedidos } from '../services/api/pedidos.js';
import { listarClientes } from '../services/api/clientes.js';
import { mensajeError } from '../utils/mensajesError.js';
import { useParametrosUrl } from '../hooks/useParametrosUrl.js';
import Boton from '../components/ui/Boton.jsx';
import Alerta from '../components/ui/Alerta.jsx';
import Cargando from '../components/ui/Cargando.jsx';
import Paginacion from '../components/ui/Paginacion.jsx';
import FiltrosPedidos from '../components/pedidos/FiltrosPedidos.jsx';
import TablaPedidos from '../components/pedidos/TablaPedidos.jsx';

const CLAVES = ['estado', 'cliente_id', 'tipo_pago', 'desde', 'hasta', 'pagina'];
const LIMITE = 20;

export default function PedidosPage() {
  const { valores, cambiar, limpiar } = useParametrosUrl(CLAVES);
  const [tiendas, setTiendas] = useState([]);
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    document.title = 'Pedidos | DistriGO';
  }, []);

  // Todas las tiendas (la API no pagina y sin filtro de estado incluye las inactivas).
  useEffect(() => {
    const control = new AbortController();
    listarClientes({}, { signal: control.signal })
      .then((r) => setTiendas(Array.isArray(r) ? r : []))
      .catch(() => {});
    return () => control.abort();
  }, []);

  const { estado, cliente_id: clienteId, tipo_pago: tipoPago, desde, hasta, pagina } = valores;
  const rangoInvalido = Boolean(desde && hasta && desde > hasta);
  const errorRango = rangoInvalido ? 'La fecha "Desde" no puede ser posterior a "Hasta".' : undefined;
  const paginaActual = /^[1-9]\d{0,6}$/.test(pagina) ? Number(pagina) : 1;

  useEffect(() => {
    if (rangoInvalido) {
      setCargando(false);
      return undefined;
    }
    const control = new AbortController();
    setCargando(true);
    setError('');
    listarPedidos(
      { estado, cliente_id: clienteId, tipo_pago: tipoPago, desde, hasta, pagina: paginaActual, limite: LIMITE },
      { signal: control.signal },
    )
      .then((r) => {
        setResultado(r);
        setCargando(false);
      })
      .catch((e) => {
        if (e?.name === 'AbortError') return;
        setError(mensajeError(e));
        setCargando(false);
      });
    return () => control.abort();
  }, [estado, clienteId, tipoPago, desde, hasta, paginaActual, rangoInvalido, recarga]);

  const recargar = useCallback(() => setRecarga((n) => n + 1), []);
  const limpiarFiltros = useCallback(() => limpiar(CLAVES), [limpiar]);

  const hayFiltros = Boolean(estado || clienteId || tipoPago || desde || hasta);

  return (
    <>
      <div className="pagina__encabezado">
        <p>Consulte los pedidos de las tiendas y siga su estado.</p>
        <div className="pagina__acciones">
          <Link to="/pedidos/nuevo" className="boton boton--primario">
            Nuevo pedido
          </Link>
        </div>
      </div>

      <FiltrosPedidos filtros={valores} tiendas={tiendas} errorRango={errorRango} onCambiar={cambiar} onLimpiar={limpiarFiltros} />

      {error ? (
        <div className="tabla-caja estado-error">
          <Alerta tipo="error">{error}</Alerta>
          <Boton variante="secundario" onClick={recargar}>
            Reintentar
          </Boton>
        </div>
      ) : rangoInvalido ? (
        <div className="tabla-caja">
          <p className="estado-vacio">Corrija el rango de fechas para ver los pedidos.</p>
        </div>
      ) : resultado === null ? (
        <div className="tabla-caja">
          <Cargando texto="Cargando pedidos…" />
        </div>
      ) : (
        <>
          <TablaPedidos
            pedidos={resultado.items ?? []}
            total={resultado.total ?? 0}
            ocupado={cargando}
            vacioTexto={hayFiltros ? 'No hay pedidos con esos filtros.' : 'Aún no hay pedidos registrados.'}
          />
          <Paginacion
            pagina={resultado.pagina}
            total={resultado.total}
            limite={resultado.limite}
            ocupado={cargando}
            onCambiar={(n) => cambiar({ pagina: n > 1 ? String(n) : '' })}
          />
        </>
      )}
    </>
  );
}
