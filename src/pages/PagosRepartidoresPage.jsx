import { useCallback, useEffect, useState } from 'react';
import { descargarComprobanteRepartidor, listarPagosRepartidor, resumenRepartidores } from '../services/api/pagosRepartidor.js';
import { formatearDia, formatearMoneda } from '../utils/formato.js';
import { ESTADOS_PAGO, METODOS_PAGO } from '../utils/cobros.js';
import { mensajeError } from '../utils/mensajesError.js';
import { textoSueldo } from '../utils/pagosRepartidor.js';
import { useAviso } from '../hooks/useAviso.js';
import Boton from '../components/ui/Boton.jsx';
import Alerta from '../components/ui/Alerta.jsx';
import Cargando from '../components/ui/Cargando.jsx';
import Insignia from '../components/ui/Insignia.jsx';
import CampoSelect from '../components/ui/CampoSelect.jsx';
import Paginacion from '../components/ui/Paginacion.jsx';
import SubnavCobros from '../components/cobros/SubnavCobros.jsx';
import DialogoSueldo from '../components/repartidores/DialogoSueldo.jsx';
import DialogoPagoRepartidor from '../components/repartidores/DialogoPagoRepartidor.jsx';
import DialogoAnularPagoRepartidor from '../components/repartidores/DialogoAnularPagoRepartidor.jsx';

const LIMITE = 20;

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

/** "3 días (01/12/2026 al 03/12/2026)" o "Al día". */
function textoPendiente(p) {
  if (!p || p.dias === 0) return 'Al día';
  const rango = p.desde === p.hasta ? formatearDia(p.desde) : `${formatearDia(p.desde)} al ${formatearDia(p.hasta)}`;
  return `${p.dias} ${p.dias === 1 ? 'día' : 'días'} (${rango})`;
}

/** Módulo 8: sueldo fijo de los repartidores, lo que se les debe y sus pagos (solo administrador). */
export default function PagosRepartidoresPage() {
  const [resumen, setResumen] = useState(null);
  const [pagos, setPagos] = useState(null);
  const [error, setError] = useState('');
  const [errorPagos, setErrorPagos] = useState('');
  const [recarga, setRecarga] = useState(0);
  const [filtroRep, setFiltroRep] = useState('');
  const [pagina, setPagina] = useState(1);
  const [editandoSueldo, setEditandoSueldo] = useState(null);
  const [pagando, setPagando] = useState(null);
  const [anulando, setAnulando] = useState(null);
  const [descargando, setDescargando] = useState(null);
  const { aviso, mostrarAviso } = useAviso();
  const recargar = useCallback(() => setRecarga((n) => n + 1), []);

  useEffect(() => {
    const control = new AbortController();
    setError('');
    resumenRepartidores({}, { signal: control.signal })
      .then(setResumen)
      .catch((e) => { if (e?.name !== 'AbortError') setError(mensajeError(e)); });
    return () => control.abort();
  }, [recarga]);

  useEffect(() => {
    const control = new AbortController();
    setErrorPagos('');
    listarPagosRepartidor({ repartidor_id: filtroRep || undefined, pagina, limite: LIMITE }, { signal: control.signal })
      .then(setPagos)
      .catch((e) => { if (e?.name !== 'AbortError') setErrorPagos(mensajeError(e)); });
    return () => control.abort();
  }, [filtroRep, pagina, recarga]);

  async function descargar(p) {
    setDescargando(p.id);
    try {
      guardarArchivo(await descargarComprobanteRepartidor(p.id));
    } catch (e) {
      mostrarAviso(mensajeError(e), 'error');
    } finally {
      setDescargando(null);
    }
  }

  const cerrarYAvisar = (cerrar) => (m) => { cerrar(null); mostrarAviso(m); recargar(); };
  const items = resumen?.items ?? [];
  const opcionesRep = [{ valor: '', etiqueta: 'Todos' }, ...items.map((r) => ({ valor: String(r.id), etiqueta: r.nombre }))];

  return (
    <>
      <SubnavCobros />
      <div className="pagina__encabezado">
        <p>Sueldo fijo de cada repartidor (por día o por semana con ruta asignada), lo que se le debe y los pagos hechos.</p>
      </div>

      <section className="seccion" aria-labelledby="titulo-repartidores">
        <div className="seccion__titulo">
          <h3 id="titulo-repartidores">Repartidores</h3>
        </div>
        {error ? (
          <div className="tabla-caja estado-error">
            <Alerta tipo="error">{error}</Alerta>
            <Boton variante="secundario" onClick={recargar}>Reintentar</Boton>
          </div>
        ) : !resumen ? (
          <div className="tabla-caja"><Cargando texto="Cargando repartidores…" /></div>
        ) : (
          <div className="tabla-caja">
            <div className="repartidores__totales">
              <span>Pendiente de pago: <strong>{formatearMoneda(resumen.totales.pendiente)}</strong></span>
              <span>Pagado este mes: <strong>{formatearMoneda(resumen.totales.pagado)}</strong></span>
            </div>
            {items.length === 0 ? (
              <p className="estado-vacio">No hay repartidores registrados.</p>
            ) : (
              <div className="tabla-scroll">
                <table className="tabla">
                  <caption className="solo-lectores">Sueldo y pendiente por repartidor</caption>
                  <thead>
                    <tr>
                      <th scope="col">Repartidor</th>
                      <th scope="col">Sueldo</th>
                      <th scope="col" className="tabla__num">Días con ruta (mes)</th>
                      <th scope="col" className="tabla__num">Ganado (mes)</th>
                      <th scope="col" className="tabla__num">Pagado (mes)</th>
                      <th scope="col">Sin pagar</th>
                      <th scope="col" className="tabla__num">Pendiente</th>
                      <th scope="col">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((r) => (
                      <tr key={r.id}>
                        <td>
                          {r.nombre} {r.estado !== 'activo' && <Insignia variante="inactivo">Inactivo</Insignia>}
                        </td>
                        <td>{textoSueldo(r.sueldo_tipo, r.sueldo_monto, formatearMoneda)}</td>
                        <td className="tabla__num">{r.dias_trabajados}</td>
                        <td className="tabla__num">{formatearMoneda(r.devengado)}</td>
                        <td className="tabla__num">{formatearMoneda(r.pagado)}</td>
                        <td>{textoPendiente(r.pendiente)}</td>
                        <td className={`tabla__num ${r.pendiente.monto > 0 ? 'repartidores__pendiente' : ''}`}>{formatearMoneda(r.pendiente.monto)}</td>
                        <td>
                          <div className="repartidores__acciones">
                            <Boton pequeno variante="secundario" onClick={() => setEditandoSueldo(r)} aria-label={`Sueldo de ${r.nombre}`}>
                              Sueldo
                            </Boton>
                            <Boton pequeno onClick={() => setPagando(r)} disabled={!r.sueldo_tipo} aria-label={`Registrar pago a ${r.nombre}`}
                              title={r.sueldo_tipo ? undefined : 'Configure primero el sueldo'}>
                              Registrar pago
                            </Boton>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="seccion" aria-labelledby="titulo-pagos-rep">
        <div className="seccion__titulo">
          <h3 id="titulo-pagos-rep">Pagos realizados</h3>
        </div>
        <form className="filtros" aria-label="Filtros de pagos a repartidores" onSubmit={(e) => e.preventDefault()}>
          <CampoSelect etiqueta="Repartidor" name="repartidor_id" opciones={opcionesRep} value={filtroRep}
            onChange={(e) => { setFiltroRep(e.target.value); setPagina(1); }} />
        </form>
        {errorPagos ? (
          <div className="tabla-caja estado-error">
            <Alerta tipo="error">{errorPagos}</Alerta>
            <Boton variante="secundario" onClick={recargar}>Reintentar</Boton>
          </div>
        ) : !pagos ? (
          <div className="tabla-caja"><Cargando texto="Cargando pagos…" /></div>
        ) : (
          <div className="tabla-caja">
            {pagos.items.length === 0 ? (
              <p className="estado-vacio">Todavía no hay pagos a repartidores.</p>
            ) : (
              <div className="tabla-scroll">
                <table className="tabla">
                  <caption className="solo-lectores">Lista de pagos a repartidores</caption>
                  <thead>
                    <tr>
                      <th scope="col">Pago</th>
                      <th scope="col">Repartidor</th>
                      <th scope="col">Periodo</th>
                      <th scope="col">Fecha</th>
                      <th scope="col">Método</th>
                      <th scope="col" className="tabla__num">Monto</th>
                      <th scope="col">Estado</th>
                      <th scope="col">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagos.items.map((p) => (
                      <tr key={p.id}>
                        <td>{p.numero}</td>
                        <td>{p.repartidor_nombre}</td>
                        <td>{formatearDia(p.periodo_desde)} al {formatearDia(p.periodo_hasta)}</td>
                        <td>{formatearDia(p.fecha_pago)}</td>
                        <td>{METODOS_PAGO[p.metodo] ?? p.metodo}</td>
                        <td className="tabla__num">{formatearMoneda(p.monto)}</td>
                        <td>
                          <Insignia variante={p.estado === 'valido' ? 'activo' : 'inactivo'}>{ESTADOS_PAGO[p.estado] ?? p.estado}</Insignia>
                          {p.estado === 'anulado' && p.motivo_anulacion && <div className="campo-ubicacion__nota">{p.motivo_anulacion}</div>}
                        </td>
                        <td>
                          <div className="repartidores__acciones">
                            <Boton pequeno variante="secundario" onClick={() => descargar(p)} cargando={descargando === p.id}
                              textoCargando="Descargando…" aria-label={`Comprobante PDF de ${p.numero}`}>
                              PDF
                            </Boton>
                            {p.estado === 'valido' && (
                              <Boton pequeno variante="peligro-suave" onClick={() => setAnulando(p)} aria-label={`Anular ${p.numero}`}>
                                Anular
                              </Boton>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Paginacion pagina={pagos.pagina} total={pagos.total} limite={pagos.limite} onCambiar={setPagina} />
          </div>
        )}
      </section>

      {editandoSueldo && (
        <DialogoSueldo repartidor={editandoSueldo} onGuardado={cerrarYAvisar(setEditandoSueldo)} onCerrar={() => setEditandoSueldo(null)} />
      )}
      {pagando && (
        <DialogoPagoRepartidor repartidor={pagando} onRegistrado={cerrarYAvisar(setPagando)} onCerrar={() => setPagando(null)} />
      )}
      {anulando && (
        <DialogoAnularPagoRepartidor pago={anulando} onAnulado={cerrarYAvisar(setAnulando)} onCerrar={() => setAnulando(null)} />
      )}
      {aviso && (
        <Alerta tipo={aviso.tipo} className="aviso-flotante">
          {aviso.texto}
        </Alerta>
      )}
    </>
  );
}
