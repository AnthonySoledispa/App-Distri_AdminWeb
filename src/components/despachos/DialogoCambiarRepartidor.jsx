import { useEffect, useRef, useState } from 'react';
import { cambiarRepartidor } from '../../services/api/asignaciones.js';
import { useListasAsignacion } from '../../hooks/useListasAsignacion.js';
import { hoyLocal } from '../../utils/despachos.js';
import { formatearDia } from '../../utils/formato.js';
import { MENSAJES, mensajeError } from '../../utils/mensajesError.js';
import Modal from '../ui/Modal.jsx';
import Boton from '../ui/Boton.jsx';
import Alerta from '../ui/Alerta.jsx';
import Cargando from '../ui/Cargando.jsx';
import CampoSelect from '../ui/CampoSelect.jsx';

/** Modal "Cambiar repartidor": solo repartidores activos distintos del actual. */
export default function DialogoCambiarRepartidor({ asignacion, onCambiado, onCerrar, onNoExiste }) {
  const { repartidores, cargando, error: errorListas } = useListasAsignacion();
  const [repartidorId, setRepartidorId] = useState('');
  const [errorCampo, setErrorCampo] = useState('');
  const [errorGeneral, setErrorGeneral] = useState('');
  const [enviando, setEnviando] = useState(false);
  const formRef = useRef(null);

  useEffect(() => {
    if (!cargando) formRef.current?.querySelector('[data-foco-inicial]')?.focus();
  }, [cargando]);

  const enfocarCampo = () => setTimeout(() => formRef.current?.querySelector('[name="repartidor_id"]')?.focus(), 0);

  const opciones = repartidores.filter((u) => u.id !== asignacion.repartidor_id);
  const pasada = asignacion.fecha < hoyLocal();

  async function enviar(e) {
    e.preventDefault();
    if (enviando) return;
    setErrorGeneral('');
    if (!repartidorId) {
      setErrorCampo('Elija un repartidor.');
      enfocarCampo();
      return;
    }
    setErrorCampo('');
    setEnviando(true);
    try {
      await cambiarRepartidor(asignacion.id, Number(repartidorId));
      onCambiado('Repartidor cambiado.');
    } catch (err) {
      setEnviando(false);
      if (err.codigo === 'ASIGNACION_NO_ENCONTRADA') {
        onNoExiste(MENSAJES.ASIGNACION_NO_ENCONTRADA);
      } else if (err.codigo === 'VALIDACION' && err.errores?.some((x) => x.campo === 'repartidor_id')) {
        setErrorCampo(err.errores.find((x) => x.campo === 'repartidor_id').mensaje);
        enfocarCampo();
      } else {
        setErrorGeneral(mensajeError(err));
      }
    }
  }

  return (
    <Modal titulo="Cambiar repartidor" onCerrar={onCerrar} bloqueado={enviando}>
      <form ref={formRef} onSubmit={enviar} noValidate>
        <div className="modal__cuerpo">
          {errorListas && <Alerta tipo="error">{errorListas}</Alerta>}
          {errorGeneral && <Alerta tipo="error">{errorGeneral}</Alerta>}
          <p>
            Ruta <strong>{asignacion.ruta_nombre}</strong>, {formatearDia(asignacion.fecha)}. Repartidor actual:{' '}
            {asignacion.repartidor_nombre}.
          </p>
          {pasada && <p className="asignacion-nota">Solo se puede reasignar si tiene entregas pendientes.</p>}
          {cargando ? (
            <Cargando texto="Cargando repartidores…" />
          ) : (
            <CampoSelect
              etiqueta="Nuevo repartidor"
              name="repartidor_id"
              opciones={[
                { valor: '', etiqueta: opciones.length ? 'Seleccione un repartidor' : 'No hay otros repartidores activos' },
                ...opciones.map((u) => ({ valor: String(u.id), etiqueta: u.nombre })),
              ]}
              value={repartidorId}
              onChange={(e) => {
                setRepartidorId(e.target.value);
                setErrorCampo('');
              }}
              error={errorCampo}
              data-foco-inicial
            />
          )}
        </div>
        <div className="modal__pie">
          <Boton variante="secundario" onClick={onCerrar} disabled={enviando}>
            Cancelar
          </Boton>
          <Boton type="submit" cargando={enviando} textoCargando="Guardando…" disabled={cargando}>
            Cambiar repartidor
          </Boton>
        </div>
      </form>
    </Modal>
  );
}
