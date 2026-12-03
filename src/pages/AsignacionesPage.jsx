import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { eliminarAsignacion, listarAsignaciones } from '../services/api/asignaciones.js';
import { diaSemana, hoyLocal, mananaLocal } from '../utils/despachos.js';
import { formatearDia } from '../utils/formato.js';
import { enfocarEncabezado, focoPerdido } from '../utils/foco.js';
import { mensajeError } from '../utils/mensajesError.js';
import { useAviso } from '../hooks/useAviso.js';
import { useParametrosUrl } from '../hooks/useParametrosUrl.js';
import Boton from '../components/ui/Boton.jsx';
import Alerta from '../components/ui/Alerta.jsx';
import Cargando from '../components/ui/Cargando.jsx';
import CampoTexto from '../components/ui/CampoTexto.jsx';
import DialogoConfirmacion from '../components/ui/DialogoConfirmacion.jsx';
import TablaAsignaciones from '../components/despachos/TablaAsignaciones.jsx';
import FormularioAsignacion from '../components/despachos/FormularioAsignacion.jsx';
import DialogoCambiarRepartidor from '../components/despachos/DialogoCambiarRepartidor.jsx';

const CLAVES = ['fecha'];

export default function AsignacionesPage() {
  const { valores, cambiar } = useParametrosUrl(CLAVES);
  const { aviso, mostrarAviso } = useAviso();
  const hoy = hoyLocal();
  const fecha = diaSemana(valores.fecha) ? valores.fecha : hoy;

  const [asignaciones, setAsignaciones] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [recarga, setRecarga] = useState(0);

  const [formulario, setFormulario] = useState(false);
  const [cambio, setCambio] = useState(null); // asignación
  const [quitando, setQuitando] = useState(null); // asignación
  const [enviando, setEnviando] = useState(false);
  const [errorQuitar, setErrorQuitar] = useState('');
  const foco = useRef(false); // tras quitar una fila, si el foco se perdió va al encabezado

  useEffect(() => {
    document.title = 'Rutas del día | DistriGO';
  }, []);

  // Tras quitar una fila (y recargar la lista) el botón que abrió el diálogo ya no existe: el foco va al encabezado.
  useEffect(() => {
    if (foco.current && !cargando) {
      foco.current = false;
      if (focoPerdido()) enfocarEncabezado();
    }
  }, [asignaciones, cargando]);

  const recargar = useCallback(() => setRecarga((n) => n + 1), []);

  useEffect(() => {
    const control = new AbortController();
    setCargando(true);
    setError('');
    listarAsignaciones({ fecha }, { signal: control.signal })
      .then((datos) => {
        setAsignaciones(Array.isArray(datos) ? datos : []);
        setCargando(false);
      })
      .catch((e) => {
        if (e?.name === 'AbortError') return;
        setError(mensajeError(e));
        setCargando(false);
      });
    return () => control.abort();
  }, [fecha, recarga]);

  function alExito(mensaje) {
    setFormulario(false);
    setCambio(null);
    mostrarAviso(mensaje);
    recargar();
  }

  function alNoExistir(texto) {
    setCambio(null);
    setQuitando(null);
    mostrarAviso(texto, 'error');
    recargar();
  }

  function pedirQuitar(a) {
    setErrorQuitar('');
    setQuitando(a);
  }

  async function confirmarQuitar() {
    if (enviando) return;
    setEnviando(true);
    setErrorQuitar('');
    try {
      await eliminarAsignacion(quitando.id);
      setQuitando(null);
      mostrarAviso('Asignación quitada.');
      foco.current = true;
      recargar();
    } catch (e) {
      if (e.codigo === 'ASIGNACION_NO_ENCONTRADA' || e.estado === 404) alNoExistir(mensajeError(e));
      else setErrorQuitar(mensajeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <div className="pagina__encabezado">
        <p>
          Organice las rutas de reparto de cada día y asígnelas a los repartidores. Las rutas y sus días de visita se
          definen en <Link to="/tiendas/rutas">Administrar rutas</Link>.
        </p>
        <div className="pagina__acciones">
          <Link to="/tiendas/rutas" className="boton boton--secundario">
            Administrar rutas
          </Link>
          <Boton onClick={() => setFormulario(true)}>Asignar repartidor</Boton>
        </div>
      </div>

      <div className="filtros-dia" role="group" aria-label="Fecha de las rutas">
        <CampoTexto
          etiqueta="Fecha"
          name="fecha"
          type="date"
          value={fecha}
          onChange={(e) => e.target.value && cambiar({ fecha: e.target.value })}
        />
        <div className="filtros-dia__atajos">
          <Boton variante="secundario" onClick={() => cambiar({ fecha: hoy })} aria-pressed={fecha === hoy}>
            Hoy
          </Boton>
          <Boton variante="secundario" onClick={() => cambiar({ fecha: mananaLocal() })} aria-pressed={fecha === mananaLocal()}>
            Mañana
          </Boton>
        </div>
      </div>

      {error ? (
        <div className="tabla-caja estado-error">
          <Alerta tipo="error">{error}</Alerta>
          <Boton variante="secundario" onClick={recargar}>
            Reintentar
          </Boton>
        </div>
      ) : asignaciones === null ? (
        <div className="tabla-caja">
          <Cargando texto="Cargando rutas del día…" />
        </div>
      ) : (
        <div className="tabla-caja">
          <TablaAsignaciones
            asignaciones={asignaciones}
            ocupado={cargando}
            fecha={fecha}
            onCambiar={setCambio}
            onQuitar={pedirQuitar}
          />
        </div>
      )}

      {aviso && (
        <Alerta tipo={aviso.tipo} className="aviso-flotante">
          {aviso.texto}
        </Alerta>
      )}

      {formulario && (
        <FormularioAsignacion fechaInicial={fecha} onGuardado={alExito} onCerrar={() => setFormulario(false)} />
      )}

      {cambio && (
        <DialogoCambiarRepartidor
          asignacion={cambio}
          onCambiado={alExito}
          onCerrar={() => setCambio(null)}
          onNoExiste={alNoExistir}
        />
      )}

      {quitando && (
        <DialogoConfirmacion
          titulo="Quitar asignación"
          mensaje={`¿Quitar a ${quitando.repartidor_nombre} de la ruta ${quitando.ruta_nombre} del ${formatearDia(quitando.fecha)}?`}
          textoConfirmar="Quitar"
          textoCancelar="Volver"
          peligro
          enviando={enviando}
          error={errorQuitar}
          onConfirmar={confirmarQuitar}
          onCancelar={() => setQuitando(null)}
        />
      )}
    </>
  );
}
