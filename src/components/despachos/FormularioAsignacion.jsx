import { useEffect, useRef, useState } from 'react';
import { crearAsignacion } from '../../services/api/asignaciones.js';
import { useListasAsignacion } from '../../hooks/useListasAsignacion.js';
import { avisoDiaVisita, hoyLocal, sumarDias } from '../../utils/despachos.js';
import { clasificarError } from '../../utils/erroresFormulario.js';
import Modal from '../ui/Modal.jsx';
import Boton from '../ui/Boton.jsx';
import Alerta from '../ui/Alerta.jsx';
import Cargando from '../ui/Cargando.jsx';
import CampoSelect from '../ui/CampoSelect.jsx';
import CampoTexto from '../ui/CampoTexto.jsx';

const CAMPOS = ['ruta_id', 'repartidor_id', 'fecha'];
const POR_CODIGO = {
  ASIGNACION_DUPLICADA: 'ruta_id',
  RUTA_INACTIVA: 'ruta_id',
  RUTA_NO_ENCONTRADA: 'ruta_id',
  REPARTIDOR_INACTIVO: 'repartidor_id',
  USUARIO_NO_REPARTIDOR: 'repartidor_id',
  REPARTIDOR_NO_ENCONTRADO: 'repartidor_id',
};

/** Modal "Asignar repartidor": ruta activa + repartidor activo + fecha (hoy a hoy+30). */
export default function FormularioAsignacion({ fechaInicial, onGuardado, onCerrar }) {
  const hoy = hoyLocal();
  const { repartidores, rutas, cargando, error: errorListas } = useListasAsignacion({ conRutas: true });
  const [valores, setValores] = useState({ ruta_id: '', repartidor_id: '', fecha: fechaInicial < hoy ? hoy : fechaInicial });
  const [errores, setErrores] = useState({});
  const [errorGeneral, setErrorGeneral] = useState('');
  const [enviando, setEnviando] = useState(false);
  const formRef = useRef(null);

  // Los campos aparecen cuando terminan de cargar las listas: entonces el primero recibe el foco.
  useEffect(() => {
    if (!cargando) formRef.current?.querySelector('[data-foco-inicial]')?.focus();
  }, [cargando]);

  const cambia = (campo) => (e) => {
    setValores((v) => ({ ...v, [campo]: e.target.value }));
    if (errores[campo]) setErrores((er) => ({ ...er, [campo]: undefined }));
  };

  function enfocar(mapa) {
    const campo = CAMPOS.find((c) => mapa[c]);
    if (campo) formRef.current?.querySelector(`[name="${campo}"]`)?.focus();
  }

  const ruta = rutas.find((r) => String(r.id) === valores.ruta_id);
  const aviso = ruta ? avisoDiaVisita(valores.fecha, ruta.dias_visita) : '';

  async function enviar(e) {
    e.preventDefault();
    if (enviando) return;
    setErrorGeneral('');
    const locales = {};
    if (!valores.ruta_id) locales.ruta_id = 'Elija una ruta.';
    if (!valores.repartidor_id) locales.repartidor_id = 'Elija un repartidor.';
    if (!valores.fecha) locales.fecha = 'Indique la fecha.';
    else if (valores.fecha < hoy || valores.fecha > sumarDias(hoy, 30)) {
      locales.fecha = 'La fecha debe estar entre hoy y los próximos 30 días.';
    }
    setErrores(locales);
    if (Object.keys(locales).length) {
      enfocar(locales);
      return;
    }

    setEnviando(true);
    try {
      await crearAsignacion({
        ruta_id: Number(valores.ruta_id),
        repartidor_id: Number(valores.repartidor_id),
        fecha: valores.fecha,
      });
      onGuardado('Repartidor asignado.');
    } catch (err) {
      setEnviando(false);
      const { porCampo, general } = clasificarError(err, CAMPOS, POR_CODIGO);
      setErrores(porCampo);
      setErrorGeneral(general);
      enfocar(porCampo);
    }
  }

  return (
    <Modal titulo="Asignar repartidor" onCerrar={onCerrar} bloqueado={enviando}>
      <form ref={formRef} onSubmit={enviar} noValidate>
        <div className="modal__cuerpo">
          {errorListas && <Alerta tipo="error">{errorListas}</Alerta>}
          {errorGeneral && <Alerta tipo="error">{errorGeneral}</Alerta>}
          {cargando ? (
            <Cargando texto="Cargando rutas y repartidores…" />
          ) : (
            <>
              <CampoSelect
                etiqueta="Ruta"
                name="ruta_id"
                opciones={[
                  { valor: '', etiqueta: rutas.length ? 'Seleccione una ruta' : 'No hay rutas activas' },
                  ...rutas.map((r) => ({ valor: String(r.id), etiqueta: r.nombre })),
                ]}
                value={valores.ruta_id}
                onChange={cambia('ruta_id')}
                error={errores.ruta_id}
                data-foco-inicial
              />
              <CampoSelect
                etiqueta="Repartidor"
                name="repartidor_id"
                opciones={[
                  { valor: '', etiqueta: repartidores.length ? 'Seleccione un repartidor' : 'No hay repartidores activos' },
                  ...repartidores.map((u) => ({ valor: String(u.id), etiqueta: u.nombre })),
                ]}
                value={valores.repartidor_id}
                onChange={cambia('repartidor_id')}
                error={errores.repartidor_id}
              />
              <CampoTexto
                etiqueta="Fecha"
                name="fecha"
                type="date"
                min={hoy}
                max={sumarDias(hoy, 30)}
                value={valores.fecha}
                onChange={cambia('fecha')}
                error={errores.fecha}
              />
              {aviso && (
                <Alerta tipo="aviso" className="asignacion-aviso-dia">
                  {aviso} Puede asignarla de todos modos.
                </Alerta>
              )}
            </>
          )}
        </div>
        <div className="modal__pie">
          <Boton variante="secundario" onClick={onCerrar} disabled={enviando}>
            Cancelar
          </Boton>
          <Boton type="submit" cargando={enviando} textoCargando="Asignando…" disabled={cargando}>
            Asignar repartidor
          </Boton>
        </div>
      </form>
    </Modal>
  );
}
