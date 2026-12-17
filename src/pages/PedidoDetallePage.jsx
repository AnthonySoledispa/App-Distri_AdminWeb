import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { cancelarPedido, descargarNotaEntrega, obtenerPedido } from '../services/api/pedidos.js';
import { formatearDia, formatearMoneda } from '../utils/formato.js';
import { formatearFechaHoraLocal, puedeDespachar } from '../utils/despachos.js';
import { mensajeError, MENSAJES } from '../utils/mensajesError.js';
import { ESTADOS_PEDIDO, MOTIVO_MAX, puedeCancelar, TIPOS_PAGO, validarMotivo } from '../utils/pedidos.js';
import { useAviso } from '../hooks/useAviso.js';
import Boton from '../components/ui/Boton.jsx';
import Alerta from '../components/ui/Alerta.jsx';
import Cargando from '../components/ui/Cargando.jsx';
import Insignia from '../components/ui/Insignia.jsx';
import CampoArea from '../components/ui/CampoArea.jsx';
import DialogoConfirmacion from '../components/ui/DialogoConfirmacion.jsx';
import TablaLineasPedido from '../components/pedidos/TablaLineasPedido.jsx';
import HistorialEstados from '../components/pedidos/HistorialEstados.jsx';
import DialogoDespacho from '../components/pedidos/DialogoDespacho.jsx';
import { useAlertasInventario } from '../context/useAlertasInventario.js';
import SeccionCobro from '../components/cobros/SeccionCobro.jsx';

const ID_MOTIVO = 'motivo-cancelacion';

export default function PedidoDetallePage() {
  const { id } = useParams();
  const idValido = /^[1-9]\d{0,9}$/.test(id);
  const location = useLocation();
  const navigate = useNavigate();
  const { aviso, mostrarAviso } = useAviso();

  const [pedido, setPedido] = useState(null);
  const [noExiste, setNoExiste] = useState(!idValido);
  const [error, setError] = useState('');
  const [recarga, setRecarga] = useState(0);
  const { recargarAlertas } = useAlertasInventario();

  const [dialogo, setDialogo] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [errorMotivo, setErrorMotivo] = useState('');
  const [errorDialogo, setErrorDialogo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [despachando, setDespachando] = useState(false);
  const [descargando, setDescargando] = useState(false);

  const recargar = useCallback(() => setRecarga((n) => n + 1), []);

  useEffect(() => {
    document.title = pedido?.numero ? `${pedido.numero} | DistriGO` : 'Pedido | DistriGO';
  }, [pedido?.numero]);

  // Aviso de creación enviado por el formulario: se muestra una vez y se quita del historial.
  const avisoInicial = location.state?.aviso;
  useEffect(() => {
    if (!avisoInicial) return;
    mostrarAviso(avisoInicial);
    navigate(location.pathname + location.search, { replace: true, state: null });
  }, [avisoInicial, location.pathname, location.search, mostrarAviso, navigate]);

  // Al pasar de un pedido a otro sin desmontar (atrás/adelante, URL editada) no se muestra el anterior
  // mientras carga el nuevo, y un error del nuevo no queda oculto detrás de los datos viejos.
  useEffect(() => {
    setPedido(null);
    setError('');
    setDialogo(false);
    setDespachando(false);
    // Al pasar de un id inexistente a uno válido sin desmontar, no debe quedar "El pedido no existe.".
    setNoExiste(!idValido);
  }, [id, idValido]);

  useEffect(() => {
    if (!idValido) {
      setNoExiste(true);
      return undefined;
    }
    const control = new AbortController();
    setError('');
    obtenerPedido(id, { signal: control.signal })
      .then((p) => {
        setPedido(p);
        setNoExiste(false);
      })
      .catch((e) => {
        if (e?.name === 'AbortError') return;
        if (e.codigo === 'PEDIDO_NO_ENCONTRADO' || e.estado === 404) setNoExiste(true);
        else setError(mensajeError(e));
      });
    return () => control.abort();
  }, [id, idValido, recarga]);

  function despachado(actualizado) {
    setPedido(actualizado);
    setDespachando(false);
    // El despacho descuenta stock: el contador de alertas se actualiza enseguida.
    recargarAlertas();
    const nota = actualizado.despacho?.nota_numero;
    mostrarAviso(nota ? `Pedido despachado. Nota ${nota} generada.` : 'Pedido despachado.');
  }

  function despachoYaNoAplica(mensaje) {
    setDespachando(false);
    mostrarAviso(mensaje, 'error');
    recargar();
  }

  async function bajarNota() {
    if (descargando) return;
    setDescargando(true);
    let url = null;
    try {
      // El nombre lo da el servidor (Content-Disposition); el número de la ficha solo es el respaldo.
      const respaldo = pedido?.despacho?.nota_numero ? `${pedido.despacho.nota_numero}.pdf` : undefined;
      const { blob, nombre } = await descargarNotaEntrega(id, respaldo);
      url = URL.createObjectURL(blob);
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = nombre;
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
    } catch (err) {
      mostrarAviso(mensajeError(err), 'error');
    } finally {
      if (url) setTimeout(() => URL.revokeObjectURL(url), 1000);
      setDescargando(false);
    }
  }

  function abrirDialogo() {
    setMotivo('');
    setErrorMotivo('');
    setErrorDialogo('');
    setDialogo(true);
  }

  function cerrarDialogo() {
    if (!enviando) setDialogo(false);
  }

  function enfocarMotivo() {
    setTimeout(() => document.getElementById(ID_MOTIVO)?.focus(), 0);
  }

  async function confirmarCancelacion() {
    if (enviando) return;
    const e = validarMotivo(motivo);
    if (e) {
      setErrorMotivo(e);
      enfocarMotivo();
      return;
    }
    setEnviando(true);
    setErrorDialogo('');
    setErrorMotivo('');
    try {
      const actualizado = await cancelarPedido(id, motivo.trim());
      setPedido(actualizado);
      setDialogo(false);
      mostrarAviso('Pedido cancelado.');
    } catch (err) {
      if (err.codigo === 'PEDIDO_NO_CANCELABLE') {
        setDialogo(false);
        mostrarAviso(mensajeError(err), 'error');
        recargar();
      } else if (err.codigo === 'PEDIDO_NO_ENCONTRADO' || err.estado === 404) {
        setDialogo(false);
        setNoExiste(true);
      } else if (err.codigo === 'VALIDACION') {
        const del = err.errores?.find((x) => x.campo === 'motivo');
        if (del) {
          setErrorMotivo(del.mensaje);
          enfocarMotivo();
        } else setErrorDialogo(mensajeError(err));
      } else {
        setErrorDialogo(mensajeError(err));
      }
    } finally {
      setEnviando(false);
    }
  }

  if (noExiste) {
    return (
      <div className="tabla-caja estado-error">
        <Alerta tipo="error">{MENSAJES.PEDIDO_NO_ENCONTRADO}</Alerta>
        <Link to="/pedidos" className="boton boton--secundario">
          Volver a pedidos
        </Link>
      </div>
    );
  }

  if (error && !pedido) {
    return (
      <div className="tabla-caja estado-error">
        <Alerta tipo="error">{error}</Alerta>
        <Boton variante="secundario" onClick={recargar}>
          Reintentar
        </Boton>
      </div>
    );
  }

  if (!pedido) {
    return (
      <div className="tabla-caja">
        <Cargando texto="Cargando pedido…" />
      </div>
    );
  }

  const p = pedido;

  return (
    <>
      <div className="ficha-producto__cabecera">
        <div className="ficha-producto__titulo">
          <h2>{p.numero}</h2>
          <Insignia variante={`pedido-${p.estado}`}>{ESTADOS_PEDIDO[p.estado] ?? p.estado}</Insignia>
        </div>
        <div className="pagina__acciones">
          <Link to="/pedidos" className="boton boton--secundario">
            Volver a pedidos
          </Link>
          {puedeDespachar(p) && <Boton onClick={() => setDespachando(true)}>Despachar</Boton>}
          {puedeCancelar(p) && (
            <Boton variante="peligro" onClick={abrirDialogo}>
              Cancelar pedido
            </Boton>
          )}
        </div>
      </div>

      <section className="ficha-producto" aria-label="Datos del pedido">
        <dl className="ficha-producto__datos">
          <div>
            <dt>Tienda</dt>
            <dd>
              <Link to={`/tiendas/${p.cliente_id}`} className="tabla__enlace">
                {p.cliente_nombre}
              </Link>
            </dd>
          </div>
          <div>
            <dt>Tipo de pago</dt>
            <dd>{TIPOS_PAGO[p.tipo_pago] ?? p.tipo_pago}</dd>
          </div>
          <div>
            <dt>Fecha del pedido</dt>
            <dd>{formatearDia(p.fecha_pedido)}</dd>
          </div>
          <div>
            <dt>Creado por</dt>
            <dd>{p.creado_por_nombre || '—'}</dd>
          </div>
          <div>
            <dt>Total</dt>
            <dd>{formatearMoneda(p.total)}</dd>
          </div>
          {p.observacion && (
            <div className="pedido-ficha__observacion">
              <dt>Observación</dt>
              <dd>{p.observacion}</dd>
            </div>
          )}
        </dl>
      </section>

      {p.despacho && (
        <section className="seccion" aria-labelledby="titulo-despacho">
          <div className="seccion__titulo">
            <h3 id="titulo-despacho">Despacho</h3>
          </div>
          <div className="ficha-producto">
            <dl className="ficha-producto__datos">
              <div>
                <dt>Ruta</dt>
                <dd>{p.despacho.ruta_nombre}</dd>
              </div>
              <div>
                <dt>{p.estado === 'entregado' ? 'Entregado por' : 'Repartidor'}</dt>
                <dd>{p.despacho.repartidor_nombre}</dd>
              </div>
              <div>
                <dt>Fecha de entrega</dt>
                <dd>{formatearDia(p.despacho.fecha_entrega)}</dd>
              </div>
              <div>
                <dt>Despachado el</dt>
                <dd>{formatearFechaHoraLocal(p.despacho.despachado_en)}</dd>
              </div>
              {p.despacho.entregado_en && (
                <div>
                  <dt>Entregado el</dt>
                  <dd>{formatearFechaHoraLocal(p.despacho.entregado_en)}</dd>
                </div>
              )}
              {p.despacho.nota_numero && (
                <div>
                  <dt>Nota de entrega</dt>
                  <dd>{p.despacho.nota_numero}</dd>
                </div>
              )}
            </dl>
            <div className="ficha-despacho__acciones">
              <Link to={`/rutas/asignaciones/${p.despacho.asignacion_id}`} className="boton boton--secundario">
                Ver hoja de ruta
              </Link>
              {(p.estado === 'despachado' || p.estado === 'entregado') && (
                <Boton variante="secundario" onClick={bajarNota} cargando={descargando} textoCargando="Descargando…">
                  Nota de entrega (PDF)
                </Boton>
              )}
            </div>
          </div>
        </section>
      )}

      <section className="seccion" aria-labelledby="titulo-lineas">
        <div className="seccion__titulo">
          <h3 id="titulo-lineas">Productos</h3>
        </div>
        <div className="tabla-caja">
          <TablaLineasPedido lineas={p.lineas} total={p.total} />
        </div>
      </section>

      <SeccionCobro pedido={p} onAviso={mostrarAviso} onRecargar={recargar} />

      <section className="seccion" aria-labelledby="titulo-historial">
        <div className="seccion__titulo">
          <h3 id="titulo-historial">Historial de estados</h3>
        </div>
        <HistorialEstados historial={p.historial} />
      </section>

      {aviso && (
        <Alerta tipo={aviso.tipo} className="aviso-flotante">
          {aviso.texto}
        </Alerta>
      )}

      {despachando && (
        <DialogoDespacho
          pedido={p}
          onDespachado={despachado}
          onRecargar={despachoYaNoAplica}
          onNoExiste={() => {
            setDespachando(false);
            setNoExiste(true);
          }}
          onCerrar={() => setDespachando(false)}
        />
      )}

      {dialogo && (
        <DialogoConfirmacion
          titulo="Cancelar pedido"
          mensaje={`¿Cancelar el pedido ${p.numero}? Se liberará el stock comprometido y el crédito reservado.`}
          textoConfirmar="Cancelar pedido"
          textoCancelar="Volver"
          peligro
          enviando={enviando}
          error={errorDialogo}
          onConfirmar={confirmarCancelacion}
          onCancelar={cerrarDialogo}
        >
          <CampoArea
            id={ID_MOTIVO}
            etiqueta="Motivo de la cancelación"
            value={motivo}
            maxLength={MOTIVO_MAX}
            error={errorMotivo}
            disabled={enviando}
            onChange={(e) => {
              setMotivo(e.target.value);
              if (errorMotivo) setErrorMotivo('');
            }}
          />
        </DialogoConfirmacion>
      )}
    </>
  );
}
