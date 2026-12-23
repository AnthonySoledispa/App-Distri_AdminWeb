import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { obtenerAsignacion } from '../services/api/asignaciones.js';
import { formatearFechaHoraLocal, textoDias } from '../utils/despachos.js';
import { formatearDia, formatearMoneda } from '../utils/formato.js';
import { mensajeError } from '../utils/mensajesError.js';
import { ESTADOS_PEDIDO, TIPOS_PAGO } from '../utils/pedidos.js';
import { useAviso } from '../hooks/useAviso.js';
import Boton from '../components/ui/Boton.jsx';
import Alerta from '../components/ui/Alerta.jsx';
import Cargando from '../components/ui/Cargando.jsx';
import Insignia from '../components/ui/Insignia.jsx';
import DialogoCambiarRepartidor from '../components/despachos/DialogoCambiarRepartidor.jsx';
import MapaParadas from '../components/mapa/MapaParadas.jsx';
import { tieneUbicacion } from '../utils/ubicacion.js';
import ConIcono from '../components/ui/ConIcono.jsx';

export default function AsignacionDetallePage() {
  const { id } = useParams();
  const idValido = /^[1-9]\d{0,9}$/.test(id);
  const { aviso, mostrarAviso } = useAviso();

  const [asignacion, setAsignacion] = useState(null);
  const [noExiste, setNoExiste] = useState(!idValido);
  const [error, setError] = useState('');
  const [recarga, setRecarga] = useState(0);
  const [cambiando, setCambiando] = useState(false);

  const recargar = useCallback(() => setRecarga((n) => n + 1), []);

  useEffect(() => {
    document.title = 'Asignación | DistriGO';
  }, []);

  // Al cambiar de id sin desmontar no se muestra la asignación anterior ni su error.
  useEffect(() => {
    setAsignacion(null);
    setError('');
    setCambiando(false);
    setNoExiste(!idValido);
  }, [id, idValido]);

  useEffect(() => {
    if (!idValido) return undefined;
    const control = new AbortController();
    setError('');
    obtenerAsignacion(id, { signal: control.signal })
      .then((a) => {
        setAsignacion(a);
        setNoExiste(false);
      })
      .catch((e) => {
        if (e?.name === 'AbortError') return;
        if (e.codigo === 'ASIGNACION_NO_ENCONTRADA' || e.estado === 404) setNoExiste(true);
        else setError(mensajeError(e));
      });
    return () => control.abort();
  }, [id, idValido, recarga]);

  if (noExiste) {
    return (
      <div className="tabla-caja estado-error">
        <Alerta tipo="error">La asignación no existe.</Alerta>
        <Link to="/rutas" className="boton boton--secundario">
          Volver a Rutas del día
        </Link>
      </div>
    );
  }

  if (error && !asignacion) {
    return (
      <div className="tabla-caja estado-error">
        <Alerta tipo="error">{error}</Alerta>
        <Boton variante="secundario" onClick={recargar}>
          Reintentar
        </Boton>
      </div>
    );
  }

  if (!asignacion) {
    return (
      <div className="tabla-caja">
        <Cargando texto="Cargando asignación…" />
      </div>
    );
  }

  const a = asignacion;
  const pedidos = Array.isArray(a.pedidos) ? a.pedidos : [];
  // Módulo 8: una parada por pedido, numerada en el orden de la hoja de ruta.
  const paradas = pedidos
    .map((p, i) => ({ ...p, orden: i + 1 }))
    .filter(tieneUbicacion)
    .map((p) => ({
      clave: p.id, numero: p.orden, titulo: p.cliente_nombre, detalle: p.direccion, total: p.total,
      latitud: p.latitud, longitud: p.longitud, entregado: p.estado === 'entregado',
    }));
  const sinUbicacion = pedidos.map((p, i) => ({ ...p, orden: i + 1 })).filter((p) => !tieneUbicacion(p));

  return (
    <>
      <div className="ficha-producto__cabecera">
        <div className="ficha-producto__titulo">
          <h2>{a.ruta_nombre}</h2>
          <span>{formatearDia(a.fecha)}</span>
        </div>
        <div className="pagina__acciones">
          <Link to={`/rutas?fecha=${a.fecha}`} className="boton boton--secundario">
            Volver a Rutas del día
          </Link>
          <Boton onClick={() => setCambiando(true)}>Cambiar repartidor</Boton>
        </div>
      </div>

      {error && (
        <Alerta tipo="error" className="hoja-ruta__aviso">
          {error}
        </Alerta>
      )}

      <section className="ficha-producto" aria-label="Datos de la asignación">
        <dl className="ficha-producto__datos">
          <div>
            <dt>Ruta</dt>
            <dd>{a.ruta_nombre}</dd>
          </div>
          <div>
            <dt>Días de visita</dt>
            <dd>{textoDias(a.dias_visita)}</dd>
          </div>
          <div>
            <dt>Repartidor asignado</dt>
            <dd>
              {a.repartidor_nombre}{' '}
              {a.repartidor_estado !== 'activo' && <Insignia variante="inactivo">Inactivo</Insignia>}
            </dd>
          </div>
          <div>
            <dt>Fecha</dt>
            <dd>{formatearDia(a.fecha)}</dd>
          </div>
          <div>
            <dt>Pedidos</dt>
            <dd>
              {a.pedidos_despachados} despachados / {a.pedidos_entregados} entregados de {a.total_pedidos}
            </dd>
          </div>
        </dl>
      </section>

      <section className="seccion" aria-labelledby="titulo-hoja-ruta">
        <div className="seccion__titulo">
          <h3 id="titulo-hoja-ruta">Hoja de ruta</h3>
        </div>
        <div className="tabla-caja">
          {pedidos.length === 0 ? (
            <p className="estado-vacio">Esta asignación aún no tiene pedidos despachados.</p>
          ) : (
            <div className="tabla-scroll">
              <table className="tabla">
                <caption className="solo-lectores">Pedidos de la asignación</caption>
                <thead>
                  <tr>
                    <th scope="col">N.º</th>
                    <th scope="col">Pedido</th>
                    <th scope="col">Tienda</th>
                    <th scope="col">Dirección</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Pago</th>
                    <th scope="col" className="tabla__num">
                      Total
                    </th>
                    <th scope="col">Entrega</th>
                  </tr>
                </thead>
                <tbody>
                  {pedidos.map((p, i) => (
                    <tr key={p.id}>
                      <td>{i + 1}</td>
                      <td>
                        <Link to={`/pedidos/${p.id}`} className="tabla__enlace">
                          {p.numero}
                        </Link>
                      </td>
                      <td>{p.cliente_nombre}</td>
                      <td>{p.direccion ? <ConIcono icono="ubicacion">{p.direccion}</ConIcono> : '—'}</td>
                      <td>
                        <Insignia variante={`pedido-${p.estado}`}>{ESTADOS_PEDIDO[p.estado] ?? p.estado}</Insignia>
                      </td>
                      <td>{TIPOS_PAGO[p.tipo_pago] ?? p.tipo_pago}</td>
                      <td className="tabla__num">{formatearMoneda(p.total)}</td>
                      <td>
                        {p.entregado_en
                          ? `Entregado por ${p.entregado_por_nombre || 'repartidor no registrado'}, ${formatearFechaHoraLocal(p.entregado_en)}`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {pedidos.length > 0 && (
        <section className="seccion" aria-labelledby="titulo-mapa-ruta">
          <div className="seccion__titulo">
            <h3 id="titulo-mapa-ruta">Mapa de la ruta</h3>
          </div>
          <div className="tabla-caja">
            {paradas.length > 0 ? (
              <MapaParadas paradas={paradas} etiqueta="Mapa de las tiendas de la ruta" />
            ) : (
              <p className="estado-vacio">Ninguna tienda de esta ruta tiene ubicación. Márquela en Tiendas → Editar.</p>
            )}
            {paradas.length > 0 && sinUbicacion.length > 0 && (
              <div className="mapa-sin-ubicacion">
                Sin ubicación en el mapa:
                <ul>
                  {sinUbicacion.map((p) => (
                    <li key={p.id}>{p.orden}. {p.cliente_nombre} ({p.direccion || 'sin dirección'})</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {aviso && (
        <Alerta tipo={aviso.tipo} className="aviso-flotante">
          {aviso.texto}
        </Alerta>
      )}

      {cambiando && (
        <DialogoCambiarRepartidor
          asignacion={a}
          onCambiado={(m) => {
            setCambiando(false);
            mostrarAviso(m);
            recargar();
          }}
          onCerrar={() => setCambiando(false)}
          onNoExiste={() => {
            setCambiando(false);
            setNoExiste(true);
          }}
        />
      )}
    </>
  );
}
