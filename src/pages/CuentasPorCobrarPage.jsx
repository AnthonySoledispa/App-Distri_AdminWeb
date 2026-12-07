import { useCallback, useEffect, useState } from 'react';
import { listarRutas } from '../services/api/rutas.js';
import { listarCuentas } from '../services/api/cobros.js';
import { reporteCuentas } from '../services/api/reportes.js';
import { formatearMoneda } from '../utils/formato.js';
import { mapasVencimiento } from '../utils/reportes.js';
import { mensajeError } from '../utils/mensajesError.js';
import { useParametrosUrl } from '../hooks/useParametrosUrl.js';
import Boton from '../components/ui/Boton.jsx';
import Alerta from '../components/ui/Alerta.jsx';
import Cargando from '../components/ui/Cargando.jsx';
import SubnavCobros from '../components/cobros/SubnavCobros.jsx';
import FiltrosCuentas from '../components/cobros/FiltrosCuentas.jsx';
import TablaCuentas from '../components/cobros/TablaCuentas.jsx';

// Módulo 6, RF-43: cuentas por cobrar por tienda. El título de la pestaña lo pone PanelLayout.
const CLAVES = ['buscar', 'ruta_id', 'estado', 'incluir_sin_saldo', 'orden'];

export default function CuentasPorCobrarPage() {
  const { valores: filtros, cambiar, limpiar } = useParametrosUrl(CLAVES);
  const [datos, setDatos] = useState(null); // { items, resumen }
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [recarga, setRecarga] = useState(0);
  const [rutas, setRutas] = useState([]);
  const [vencimientos, setVencimientos] = useState(null); // Map por tienda (Módulo 7); null si no se pudo leer

  const recargar = useCallback(() => setRecarga((n) => n + 1), []);

  // Rutas para el filtro (si fallan, el select queda con "Todas").
  useEffect(() => {
    const control = new AbortController();
    listarRutas({}, { signal: control.signal })
      .then((r) => setRutas(Array.isArray(r) ? r : []))
      .catch(() => {});
    return () => control.abort();
  }, [recarga]);

  const { buscar, ruta_id: rutaId, estado, incluir_sin_saldo: incluirSinSaldo, orden } = filtros;
  useEffect(() => {
    const control = new AbortController();
    setCargando(true);
    setError('');
    listarCuentas({ buscar, ruta_id: rutaId, estado, incluir_sin_saldo: incluirSinSaldo, orden }, { signal: control.signal })
      .then((d) => {
        setDatos({ items: Array.isArray(d?.items) ? d.items : [], resumen: d?.resumen ?? null });
        setCargando(false);
      })
      .catch((e) => {
        if (e?.name === 'AbortError') return;
        setError(mensajeError(e));
        setCargando(false);
      });
    return () => control.abort();
  }, [buscar, rutaId, estado, incluirSinSaldo, orden, recarga]);

  // Vence / vencido (Módulo 7, D7-7 B): el plazo vive en el reporte, no en /cuentas-por-cobrar. Si falla, no se muestra la columna.
  useEffect(() => {
    const control = new AbortController();
    reporteCuentas({ buscar, ruta_id: rutaId }, { signal: control.signal })
      .then((d) => setVencimientos(mapasVencimiento(d).porTienda))
      .catch((e) => {
        if (e?.name !== 'AbortError') setVencimientos(null);
      });
    return () => control.abort();
  }, [buscar, rutaId, recarga]);

  const limpiarFiltros = useCallback(() => limpiar(CLAVES), [limpiar]);
  const hayFiltros = Boolean(buscar || rutaId || estado || incluirSinSaldo);
  const resumen = datos?.resumen;

  return (
    <>
      <SubnavCobros />
      <div className="pagina__encabezado">
        <p>Saldo pendiente de cada tienda, separado en lo ya entregado (exigible) y lo que falta entregar.</p>
      </div>

      <FiltrosCuentas filtros={filtros} rutas={rutas} onCambiar={cambiar} onLimpiar={limpiarFiltros} />

      {error ? (
        <div className="tabla-caja estado-error">
          <Alerta tipo="error">{error}</Alerta>
          <Boton variante="secundario" onClick={recargar}>
            Reintentar
          </Boton>
        </div>
      ) : datos === null ? (
        <div className="tabla-caja">
          <Cargando texto="Cargando cuentas por cobrar…" />
        </div>
      ) : (
        <div aria-busy={cargando || undefined}>
          {resumen && (
            <dl className="resumen-cobros" aria-label="Resumen de cuentas por cobrar">
              <div className="resumen-cobros__tarjeta">
                <dt>Total por cobrar</dt>
                <dd>{formatearMoneda(resumen.total_por_cobrar)}</dd>
              </div>
              <div className="resumen-cobros__tarjeta resumen-cobros__tarjeta--exigible">
                <dt>Exigible (ya entregado)</dt>
                <dd>{formatearMoneda(resumen.total_exigible)}</dd>
              </div>
              <div className="resumen-cobros__tarjeta resumen-cobros__tarjeta--tiendas">
                <dt>Tiendas con saldo</dt>
                <dd>{resumen.tiendas}</dd>
              </div>
            </dl>
          )}
          <TablaCuentas
            cuentas={datos.items}
            ocupado={cargando}
            vencimientos={vencimientos}
            vacioTexto={hayFiltros ? 'No hay cuentas que coincidan con los filtros.' : 'No hay cuentas por cobrar.'}
          />
        </div>
      )}
    </>
  );
}
