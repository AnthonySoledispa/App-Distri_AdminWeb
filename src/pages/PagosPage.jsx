import { useCallback, useEffect, useRef, useState } from 'react';
import { listarPagos } from '../services/api/cobros.js';
import { listarClientes } from '../services/api/clientes.js';
import { listarUsuarios } from '../services/api/usuarios.js';
import { formatearMoneda } from '../utils/formato.js';
import { errorRangoPagos, rangoPorDefecto } from '../utils/cobros.js';
import { mensajeError } from '../utils/mensajesError.js';
import { useParametrosUrl } from '../hooks/useParametrosUrl.js';
import { useAviso } from '../hooks/useAviso.js';
import Boton from '../components/ui/Boton.jsx';
import Alerta from '../components/ui/Alerta.jsx';
import Cargando from '../components/ui/Cargando.jsx';
import Paginacion from '../components/ui/Paginacion.jsx';
import SubnavCobros from '../components/cobros/SubnavCobros.jsx';
import FiltrosPagos from '../components/cobros/FiltrosPagos.jsx';
import TablaPagos from '../components/cobros/TablaPagos.jsx';
import DialogoAnularPago from '../components/cobros/DialogoAnularPago.jsx';

// Módulo 6, RNF-03: todos los pagos (contado y abonos, también anulados). El título lo pone PanelLayout.
// Al entrar sin filtros se fijan los últimos 30 días en la URL; desde la cuenta de una tienda (?cliente_id=) se ven
// todos sus pagos sin límite de fechas. Vaciar una fecha la quita del filtro.
const CLAVES = ['desde', 'hasta', 'cliente_id', 'cobrado_por', 'tipo', 'metodo', 'estado', 'pagina'];
const LIMITE = 20;

export default function PagosPage() {
  const { valores, cambiar, limpiar } = useParametrosUrl(CLAVES);
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [recarga, setRecarga] = useState(0);
  const [tiendas, setTiendas] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [anulando, setAnulando] = useState(null); // pago con el diálogo de anulación abierto
  const { aviso, mostrarAviso } = useAviso();

  const recargar = useCallback(() => setRecarga((n) => n + 1), []);

  // Primera visita sin filtros: últimos 30 días ("hoy" en Ecuador). Solo al montar; después, las fechas son elección
  // del usuario. `cambiar` cambia de identidad con cada cambio de la URL: si fuera dependencia del efecto, este
  // volvería a fijar el rango por defecto tras cada fecha escrita y la revertiría. Se usa el del primer render
  // (lee la URL vigente de window.location, así que no queda desactualizado).
  const [entroSinFiltros] = useState(() => CLAVES.every((k) => !valores[k]));
  const [defectoListo, setDefectoListo] = useState(!entroSinFiltros);
  const cambiarAlMontar = useRef(cambiar);
  useEffect(() => {
    if (!entroSinFiltros) return;
    cambiarAlMontar.current(rangoPorDefecto());
    setDefectoListo(true);
  }, [entroSinFiltros]);

  // Listas de los filtros (si fallan, los select quedan con "Todas"/"Todos").
  useEffect(() => {
    const control = new AbortController();
    listarClientes({}, { signal: control.signal })
      .then((r) => setTiendas(Array.isArray(r) ? r : []))
      .catch(() => {});
    listarUsuarios({}, { signal: control.signal })
      .then((r) => setUsuarios(Array.isArray(r) ? r : []))
      .catch(() => {});
    return () => control.abort();
  }, []);

  const { desde, hasta, cliente_id: clienteId, cobrado_por: cobradoPor, tipo, metodo, estado, pagina } = valores;
  const errorRango = errorRangoPagos(desde, hasta);
  const paginaActual = /^[1-9]\d{0,6}$/.test(pagina) ? Number(pagina) : 1;
  // Mientras se fijan los 30 días no se pide nada (evita una consulta sin fechas).
  const esperandoDefecto = !defectoListo || (entroSinFiltros && !desde && !hasta && !resultado);

  useEffect(() => {
    if (errorRango || esperandoDefecto) {
      setCargando(false);
      return undefined;
    }
    const control = new AbortController();
    setCargando(true);
    setError('');
    listarPagos(
      { desde, hasta, cliente_id: clienteId, cobrado_por: cobradoPor, tipo, metodo, estado, pagina: paginaActual, limite: LIMITE },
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
  }, [desde, hasta, clienteId, cobradoPor, tipo, metodo, estado, paginaActual, errorRango, esperandoDefecto, recarga]);

  const limpiarFiltros = useCallback(() => {
    limpiar(CLAVES);
    cambiar(rangoPorDefecto());
  }, [limpiar, cambiar]);

  const total = resultado?.total ?? 0;

  return (
    <>
      <SubnavCobros />
      <div className="pagina__encabezado">
        <p>Registro de todos los cobros: contado al entregar y abonos a crédito, incluidos los anulados.</p>
      </div>

      <FiltrosPagos
        filtros={valores}
        tiendas={tiendas}
        usuarios={usuarios}
        errorRango={errorRango || undefined}
        onCambiar={cambiar}
        onLimpiar={limpiarFiltros}
      />

      {error ? (
        <div className="tabla-caja estado-error">
          <Alerta tipo="error">{error}</Alerta>
          <Boton variante="secundario" onClick={recargar}>
            Reintentar
          </Boton>
        </div>
      ) : errorRango ? (
        <div className="tabla-caja">
          <p className="estado-vacio">Corrija el rango de fechas para ver los pagos.</p>
        </div>
      ) : resultado === null ? (
        <div className="tabla-caja">
          <Cargando texto="Cargando pagos…" />
        </div>
      ) : (
        <div className="tabla-caja">
          <div className="pagos__cabecera">
            <p className="tabla-contador" aria-live="polite">
              {total === 1 ? '1 pago' : `${total} pagos`}
            </p>
            <p className="pagos__total">
              Total cobrado (válido): <strong>{formatearMoneda(resultado.resumen?.total_valido ?? 0)}</strong>
            </p>
          </div>
          <TablaPagos
            pagos={resultado.items}
            conTienda
            ocupado={cargando}
            titulo="Lista de pagos"
            vacioTexto="No hay pagos que coincidan con los filtros."
            onAnular={setAnulando}
          />
          <Paginacion
            pagina={resultado.pagina}
            total={resultado.total}
            limite={resultado.limite}
            ocupado={cargando}
            onCambiar={(n) => cambiar({ pagina: n > 1 ? String(n) : '' })}
          />
        </div>
      )}

      {anulando && (
        <DialogoAnularPago
          pago={anulando}
          onAnulado={(m) => {
            setAnulando(null);
            mostrarAviso(m);
            recargar();
          }}
          onCambio={recargar}
          onCerrar={() => setAnulando(null)}
        />
      )}
      {aviso && (
        <Alerta tipo={aviso.tipo} className="aviso-flotante">
          {aviso.texto}
        </Alerta>
      )}
    </>
  );
}
