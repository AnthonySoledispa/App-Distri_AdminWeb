import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { despacharPedido } from '../../services/api/pedidos.js';
import { listarRutas } from '../../services/api/rutas.js';
import { listarAsignaciones } from '../../services/api/asignaciones.js';
import { hoyLocal, sumarDias } from '../../utils/despachos.js';
import { formatearCantidad } from '../../utils/formato.js';
import { mensajeError } from '../../utils/mensajesError.js';
import Modal from '../ui/Modal.jsx';
import Boton from '../ui/Boton.jsx';
import Alerta from '../ui/Alerta.jsx';
import Cargando from '../ui/Cargando.jsx';
import CampoSelect from '../ui/CampoSelect.jsx';
import CampoTexto from '../ui/CampoTexto.jsx';

/**
 * Modal "Despachar pedido". Decisión: `ruta_id` solo se envía si la tienda no tiene ruta o si el usuario
 * eligió una distinta de la de la tienda; en otro caso el backend usa la ruta de la tienda.
 * Props: pedido, onDespachado(pedidoActualizado), onRecargar(mensaje) (pedido ya no despachable), onNoExiste, onCerrar.
 */
export default function DialogoDespacho({ pedido, onDespachado, onRecargar, onNoExiste, onCerrar }) {
  const hoy = hoyLocal();
  const maximo = sumarDias(hoy, 30);
  const rutaTienda = pedido.ruta_tienda?.id ?? null;

  const [rutas, setRutas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [errorListas, setErrorListas] = useState('');
  const [rutaId, setRutaId] = useState(rutaTienda ? String(rutaTienda) : '');
  const [fecha, setFecha] = useState(hoy);
  const [errores, setErrores] = useState({});
  const [errorGeneral, setErrorGeneral] = useState('');
  const [faltantes, setFaltantes] = useState([]);
  const [enviando, setEnviando] = useState(false);
  const formRef = useRef(null);
  // Asignación de la ruta y fecha elegidas.
  const [consulta, setConsulta] = useState({ estado: 'inactiva', asignacion: null });

  useEffect(() => {
    const control = new AbortController();
    listarRutas({ estado: 'activo' }, { signal: control.signal })
      .then((datos) => {
        setRutas(Array.isArray(datos) ? datos : []);
        setCargando(false);
      })
      .catch((e) => {
        if (e?.name === 'AbortError') return;
        setErrorListas(mensajeError(e));
        setCargando(false);
      });
    return () => control.abort();
  }, []);

  useEffect(() => {
    if (!cargando) formRef.current?.querySelector('[data-foco-inicial]')?.focus();
  }, [cargando]);

  // Error de ruta: el foco va al campo cuando deja de estar deshabilitado (no lo está mientras se envía).
  useEffect(() => {
    if (errores.ruta_id && !enviando) document.getElementById('despacho-ruta')?.focus();
  }, [errores.ruta_id, enviando]);

  const fechaValida = /^\d{4}-\d{2}-\d{2}$/.test(fecha) && fecha >= hoy && fecha <= maximo;

  useEffect(() => {
    if (!rutaId || !fechaValida) {
      setConsulta({ estado: 'inactiva', asignacion: null });
      return undefined;
    }
    const control = new AbortController();
    setConsulta({ estado: 'cargando', asignacion: null });
    listarAsignaciones({ fecha, ruta_id: rutaId }, { signal: control.signal })
      .then((datos) => {
        const lista = Array.isArray(datos) ? datos : [];
        setConsulta({ estado: 'ok', asignacion: lista.find((a) => String(a.ruta_id) === rutaId) ?? null });
      })
      .catch((e) => {
        if (e?.name === 'AbortError') return;
        setConsulta({ estado: 'error', asignacion: null });
      });
    return () => control.abort();
  }, [rutaId, fecha, fechaValida]);

  const opcionesRuta = useMemo(() => rutas.map((r) => ({ valor: String(r.id), etiqueta: r.nombre })), [rutas]);
  // Si la ruta de la tienda está inactiva no aparece en la lista y hay que elegir otra.
  const rutaTiendaInactiva = rutaTienda && !cargando && !rutas.some((r) => r.id === rutaTienda);
  const rutaEfectiva = opcionesRuta.some((o) => o.valor === rutaId) ? rutaId : '';

  function limpiarError(campo) {
    if (errores[campo]) setErrores((e) => ({ ...e, [campo]: undefined }));
    setErrorGeneral('');
    setFaltantes([]);
  }

  async function enviar(e) {
    e.preventDefault();
    if (enviando) return;
    setErrorGeneral('');
    setFaltantes([]);
    const locales = {};
    if (!rutaEfectiva) locales.ruta_id = 'Elija una ruta.';
    if (!fecha) locales.fecha = 'Indique la fecha de entrega.';
    else if (!fechaValida) locales.fecha = 'La fecha debe estar entre hoy y los próximos 30 días.';
    setErrores(locales);
    if (locales.ruta_id || locales.fecha) {
      document.getElementById(locales.ruta_id ? 'despacho-ruta' : 'despacho-fecha')?.focus();
      return;
    }
    const cuerpo = { fecha_entrega: fecha };
    if (!rutaTienda || Number(rutaEfectiva) !== rutaTienda) cuerpo.ruta_id = Number(rutaEfectiva);

    setEnviando(true);
    try {
      const actualizado = await despacharPedido(pedido.id, cuerpo);
      onDespachado(actualizado);
    } catch (err) {
      setEnviando(false);
      if (err.codigo === 'PEDIDO_NO_DESPACHABLE') {
        onRecargar(mensajeError(err));
      } else if (err.codigo === 'PEDIDO_NO_ENCONTRADO') {
        onNoExiste();
      } else if (err.codigo === 'STOCK_INSUFICIENTE') {
        setErrorGeneral(mensajeError(err));
        setFaltantes(Array.isArray(err.detalles?.lineas) ? err.detalles.lineas : []);
      } else if (err.codigo === 'VALIDACION' && err.errores?.some((x) => x.campo === 'ruta_id')) {
        setErrores({ ruta_id: err.errores.find((x) => x.campo === 'ruta_id').mensaje });
      } else {
        setErrorGeneral(mensajeError(err));
      }
    }
  }

  const a = consulta.asignacion;
  let ayudaRuta;
  if (!rutaTienda) ayudaRuta = 'La tienda no tiene ruta asignada: elija una.';
  else if (rutaTiendaInactiva) ayudaRuta = 'La ruta de la tienda está inactiva: elija otra.';

  return (
    <Modal titulo={`Despachar pedido ${pedido.numero}`} onCerrar={onCerrar} bloqueado={enviando}>
      <form ref={formRef} onSubmit={enviar} noValidate>
        <div className="modal__cuerpo">
          {errorListas && <Alerta tipo="error">{errorListas}</Alerta>}
          {errorGeneral && <Alerta tipo="error">{errorGeneral}</Alerta>}
          {faltantes.length > 0 && (
            <ul className="despacho-faltantes" aria-label="Productos sin stock suficiente">
              {faltantes.map((f) => (
                <li key={f.producto_id}>
                  <strong>{f.producto_nombre}</strong>: solicitado {formatearCantidad(f.solicitado, f.unidad_abreviatura ?? '')}.
                  Disponible: {formatearCantidad(f.disponible, f.unidad_abreviatura ?? '')}.
                </li>
              ))}
            </ul>
          )}
          {cargando ? (
            <Cargando texto="Cargando rutas…" />
          ) : (
            <>
              <CampoSelect
                id="despacho-ruta"
                etiqueta="Ruta"
                name="ruta_id"
                opciones={[{ valor: '', etiqueta: 'Seleccione una ruta' }, ...opcionesRuta]}
                value={rutaEfectiva}
                disabled={enviando}
                onChange={(ev) => {
                  setRutaId(ev.target.value);
                  limpiarError('ruta_id');
                }}
                error={errores.ruta_id}
                ayuda={ayudaRuta}
                data-foco-inicial
              />
              <CampoTexto
                id="despacho-fecha"
                etiqueta="Fecha de entrega"
                name="fecha_entrega"
                type="date"
                min={hoy}
                max={maximo}
                value={fecha}
                disabled={enviando}
                onChange={(ev) => {
                  setFecha(ev.target.value);
                  limpiarError('fecha');
                }}
                error={errores.fecha}
              />
              <div className="despacho-repartidor" aria-live="polite">
                {rutaEfectiva && consulta.estado === 'cargando' && <Cargando texto="Buscando repartidor…" />}
                {rutaEfectiva && consulta.estado === 'error' && (
                  <p className="asignacion-nota">
                    No se pudo consultar el repartidor de esta ruta; el servidor lo validará al despachar.
                  </p>
                )}
                {rutaEfectiva && consulta.estado === 'ok' && a && (
                  <>
                    <p>
                      Repartidor: <strong>{a.repartidor_nombre}</strong>
                    </p>
                    {a.repartidor_estado && a.repartidor_estado !== 'activo' && (
                      <Alerta tipo="aviso">
                        El repartidor asignado está inactivo. <Link to={`/rutas?fecha=${fecha}`}>Cambiar en Rutas del día</Link>
                      </Alerta>
                    )}
                  </>
                )}
                {rutaEfectiva && consulta.estado === 'ok' && !a && (
                  <Alerta tipo="aviso">
                    Esta ruta no tiene repartidor asignado para esa fecha.{' '}
                    <Link to={`/rutas?fecha=${fecha}`}>Asignar en Rutas del día</Link>
                  </Alerta>
                )}
              </div>
            </>
          )}
          <h3 className="despacho-resumen__titulo">Stock a descontar</h3>
          <ul className="despacho-resumen" aria-label="Productos del pedido">
            {pedido.lineas.map((l) => (
              <li key={l.id ?? l.producto_id}>
                <span>{l.producto_nombre}</span>
                <span>{formatearCantidad(l.cantidad, l.unidad_abreviatura ?? '')}</span>
              </li>
            ))}
          </ul>
          <p className="asignacion-nota">Al despachar se descuenta este stock del inventario.</p>
        </div>
        <div className="modal__pie">
          <Boton variante="secundario" onClick={onCerrar} disabled={enviando}>
            Cancelar
          </Boton>
          <Boton type="submit" cargando={enviando} textoCargando="Despachando…" disabled={cargando}>
            Despachar
          </Boton>
        </div>
      </form>
    </Modal>
  );
}
