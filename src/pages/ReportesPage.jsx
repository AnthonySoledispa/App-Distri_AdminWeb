import { useCallback, useEffect, useRef, useState } from 'react';
import { listarRutas } from '../services/api/rutas.js';
import { listarClientes } from '../services/api/clientes.js';
import { listarCategorias } from '../services/api/categorias.js';
import { descargarPdf, reporteCuentas, reporteMasVendidos, reporteStock, reporteVentas } from '../services/api/reportes.js';
import { hoyLocalISO } from '../utils/formato.js';
import { mensajeError } from '../utils/mensajesError.js';
import { CLAVES_URL, TIPOS_REPORTE, errorRango, erroresPorCampo, filtrosParaApi, rangoPorDefecto, tipoValido } from '../utils/reportes.js';
import { useParametrosUrl } from '../hooks/useParametrosUrl.js';
import Boton from '../components/ui/Boton.jsx';
import Alerta from '../components/ui/Alerta.jsx';
import Cargando from '../components/ui/Cargando.jsx';
import FiltrosReporte from '../components/reportes/FiltrosReporte.jsx';
import { TablaCuentasReporte, TablaMasVendidos, TablaStock, TablaVentas } from '../components/reportes/TablasReporte.jsx';

// Módulo 7, RF-45 a RF-49: reportes con filtros en la URL y descarga del PDF. El título lo pone PanelLayout.
const CONSULTAS = { ventas: reporteVentas, 'mas-vendidos': reporteMasVendidos, stock: reporteStock, cuentas: reporteCuentas };
const VACIOS = {
  ventas: 'No hay ventas en este período con esos filtros.',
  'mas-vendidos': 'No hay productos vendidos en este período.',
  stock: 'No hay productos que coincidan con los filtros.',
  cuentas: 'No hay cuentas por cobrar con esos filtros.',
};
const idPestana = (t) => `pestana-${t}`;
const ID_PANEL = 'panel-reporte';

function guardarArchivo({ blob, nombre }) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ReportesPage() {
  const { valores, cambiar, limpiar } = useParametrosUrl(CLAVES_URL);
  const tipo = tipoValido(valores.tipo);
  const hoy = hoyLocalISO();
  const porDefecto = rangoPorDefecto(hoy);
  // Lo que muestran los campos: lo de la URL o, si falta, los valores por defecto del backend.
  const efectivos = { ...valores, desde: valores.desde || porDefecto.desde, hasta: valores.hasta || porDefecto.hasta };

  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [erroresCampo, setErroresCampo] = useState({});
  const [recarga, setRecarga] = useState(0);
  const [listas, setListas] = useState({ rutas: [], tiendas: [], categorias: [] });
  const [descargando, setDescargando] = useState(false);
  const [errorPdf, setErrorPdf] = useState('');
  const refPestanas = useRef({});

  const recargar = useCallback(() => setRecarga((n) => n + 1), []);

  // Listas de los filtros (si fallan, los select quedan con "Todas").
  useEffect(() => {
    const control = new AbortController();
    const opciones = { signal: control.signal };
    const guardar = (clave) => (r) => setListas((l) => ({ ...l, [clave]: Array.isArray(r) ? r : [] }));
    listarRutas({}, opciones).then(guardar('rutas')).catch(() => {});
    listarClientes({}, opciones).then(guardar('tiendas')).catch(() => {});
    listarCategorias({}, opciones).then(guardar('categorias')).catch(() => {});
    return () => control.abort();
  }, []);

  const filtros = filtrosParaApi(tipo, valores, hoy);
  const claveFiltros = JSON.stringify(filtros);
  const conFechas = tipo === 'ventas' || tipo === 'mas-vendidos';
  const errorLocal = conFechas ? errorRango(filtros.desde, filtros.hasta, hoy) : '';

  useEffect(() => {
    setErrorPdf('');
    if (errorLocal) {
      setCargando(false);
      setError('');
      setErroresCampo({});
      return undefined;
    }
    const control = new AbortController();
    setCargando(true);
    setError('');
    setErroresCampo({});
    CONSULTAS[tipo](JSON.parse(claveFiltros), { signal: control.signal })
      .then((d) => {
        setDatos({ tipo, ...d });
        setCargando(false);
      })
      .catch((e) => {
        if (e?.name === 'AbortError') return;
        const porCampo = erroresPorCampo(e);
        setErroresCampo(porCampo);
        setError(Object.keys(porCampo).length ? '' : mensajeError(e));
        setCargando(false);
      });
    return () => control.abort();
  }, [tipo, claveFiltros, errorLocal, recarga]);

  // Al cambiar de pestaña se conservan las fechas y se quitan los filtros que no aplican.
  function elegirPestana(nuevo) {
    if (nuevo === tipo) return;
    const quitar = Object.fromEntries(CLAVES_URL.filter((k) => !['desde', 'hasta'].includes(k)).map((k) => [k, '']));
    setDatos(null);
    cambiar({ ...quitar, tipo: nuevo === 'ventas' ? '' : nuevo });
  }

  function alTeclear(e, i) {
    const pasos = { ArrowRight: 1, ArrowLeft: -1 };
    let destino = null;
    if (e.key in pasos) destino = (i + pasos[e.key] + TIPOS_REPORTE.length) % TIPOS_REPORTE.length;
    else if (e.key === 'Home') destino = 0;
    else if (e.key === 'End') destino = TIPOS_REPORTE.length - 1;
    if (destino === null) return;
    e.preventDefault();
    const t = TIPOS_REPORTE[destino].valor;
    refPestanas.current[t]?.focus();
    elegirPestana(t);
  }

  async function bajarPdf() {
    setDescargando(true);
    setErrorPdf('');
    try {
      guardarArchivo(await descargarPdf(tipo, filtros));
    } catch (e) {
      const porCampo = erroresPorCampo(e);
      setErrorPdf(Object.values(porCampo)[0] || mensajeError(e));
    } finally {
      setDescargando(false);
    }
  }

  const limpiarFiltros = useCallback(() => limpiar(CLAVES_URL.filter((k) => k !== 'tipo')), [limpiar]);
  const hayFiltros = CLAVES_URL.some((k) => k !== 'tipo' && valores[k]);
  const errores = { ...erroresCampo };
  if (errorLocal) errores[errorLocal.includes('final') ? 'hasta' : 'desde'] = errorLocal;
  const vigente = datos && datos.tipo === tipo ? datos : null;
  const puedePdf = Boolean(vigente) && !errorLocal && !error && !cargando;

  return (
    <>
      <div className="pagina__encabezado reportes__encabezado">
        <p>Ventas, productos más vendidos, stock y cuentas por cobrar. Los filtros quedan en la dirección de la página.</p>
        <Boton onClick={bajarPdf} disabled={!puedePdf} cargando={descargando} textoCargando="Generando PDF…">
          Descargar PDF
        </Boton>
      </div>
      {errorPdf && <Alerta tipo="error">{errorPdf}</Alerta>}

      <div className="pestanas" role="tablist" aria-label="Tipo de reporte">
        {TIPOS_REPORTE.map((t, i) => (
          <button
            key={t.valor}
            ref={(el) => {
              refPestanas.current[t.valor] = el;
            }}
            type="button"
            role="tab"
            id={idPestana(t.valor)}
            aria-selected={t.valor === tipo}
            aria-controls={ID_PANEL}
            tabIndex={t.valor === tipo ? 0 : -1}
            className="pestanas__pestana"
            onClick={() => elegirPestana(t.valor)}
            onKeyDown={(e) => alTeclear(e, i)}
          >
            {t.etiqueta}
          </button>
        ))}
      </div>

      <div id={ID_PANEL} role="tabpanel" aria-labelledby={idPestana(tipo)}>
        <FiltrosReporte
          tipo={tipo}
          valores={efectivos}
          hoy={hoy}
          errores={errores}
          listas={listas}
          onCambiar={cambiar}
          onLimpiar={limpiarFiltros}
          hayFiltros={hayFiltros}
        />

        {error ? (
          <div className="tabla-caja estado-error">
            <Alerta tipo="error">{error}</Alerta>
            <Boton variante="secundario" onClick={recargar}>
              Reintentar
            </Boton>
          </div>
        ) : errorLocal ? (
          <div className="tabla-caja estado-error">
            <Alerta tipo="error">{errorLocal}</Alerta>
          </div>
        ) : Object.keys(erroresCampo).length ? (
          <div className="tabla-caja estado-error">
            <Alerta tipo="error">Revise los filtros: {Object.values(erroresCampo).join(' ')}</Alerta>
          </div>
        ) : vigente === null ? (
          <div className="tabla-caja">
            <Cargando texto="Cargando reporte…" />
          </div>
        ) : (
          <div aria-busy={cargando || undefined}>
            {tipo === 'ventas' && <TablaVentas datos={vigente} vacio={VACIOS.ventas} />}
            {tipo === 'mas-vendidos' && <TablaMasVendidos datos={vigente} vacio={VACIOS['mas-vendidos']} />}
            {tipo === 'stock' && <TablaStock datos={vigente} vacio={VACIOS.stock} />}
            {tipo === 'cuentas' && <TablaCuentasReporte datos={vigente} vacio={VACIOS.cuentas} />}
          </div>
        )}
      </div>
    </>
  );
}
