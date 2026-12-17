import { useState } from 'react';
import { cambiarSueldo } from '../../services/api/pagosRepartidor.js';
import { clasificarError } from '../../utils/erroresFormulario.js';
import { filtrarMonto } from '../../utils/cobros.js';
import { TIPOS_SUELDO, validarSueldo } from '../../utils/pagosRepartidor.js';
import Modal from '../ui/Modal.jsx';
import Boton from '../ui/Boton.jsx';
import CampoSelect from '../ui/CampoSelect.jsx';
import CampoTexto from '../ui/CampoTexto.jsx';
import Alerta from '../ui/Alerta.jsx';

const OPCIONES = [{ valor: '', etiqueta: 'Sin sueldo' }, ...Object.entries(TIPOS_SUELDO).map(([valor, etiqueta]) => ({ valor, etiqueta }))];

/** Módulo 8: sueldo fijo del repartidor (diario o semanal). "Sin sueldo" lo quita. */
export default function DialogoSueldo({ repartidor, onGuardado, onCerrar }) {
  const [tipo, setTipo] = useState(repartidor.sueldo_tipo ?? '');
  const [monto, setMonto] = useState(repartidor.sueldo_monto ? String(repartidor.sueldo_monto).replace('.', ',') : '');
  const [errores, setErrores] = useState({});
  const [errorGeneral, setErrorGeneral] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    if (enviando) return;
    setErrorGeneral('');
    const { errores: locales, datos } = validarSueldo({ tipo, monto });
    setErrores(locales);
    if (!datos) return;
    setEnviando(true);
    try {
      await cambiarSueldo(repartidor.id, datos);
      onGuardado(`Sueldo de ${repartidor.nombre} guardado.`);
    } catch (err) {
      setEnviando(false);
      const { porCampo, general } = clasificarError(err, ['sueldo_tipo', 'sueldo_monto']);
      setErrores({ tipo: porCampo.sueldo_tipo, monto: porCampo.sueldo_monto });
      setErrorGeneral(general);
    }
  }

  return (
    <Modal titulo={`Sueldo de ${repartidor.nombre}`} onCerrar={onCerrar} bloqueado={enviando}>
      <form onSubmit={enviar} noValidate>
        <div className="modal__cuerpo">
          {errorGeneral && <Alerta tipo="error">{errorGeneral}</Alerta>}
          <CampoSelect etiqueta="Tipo de sueldo" name="tipo" opciones={OPCIONES} value={tipo} error={errores.tipo}
            onChange={(ev) => { setTipo(ev.target.value); setErrores({}); }} data-foco-inicial />
          {tipo && (
            <CampoTexto etiqueta={tipo === 'semanal' ? 'Monto por semana (USD)' : 'Monto por día (USD)'} name="monto" inputMode="decimal"
              value={monto} error={errores.monto} autoComplete="off"
              ayuda={tipo === 'semanal' ? 'Se paga por cada semana (lunes a domingo) con al menos un día de ruta.' : 'Se paga por cada día con ruta asignada.'}
              onChange={(ev) => { setMonto(filtrarMonto(ev.target.value, monto).valor); setErrores((x) => ({ ...x, monto: undefined })); }} />
          )}
        </div>
        <div className="modal__pie">
          <Boton variante="secundario" onClick={onCerrar} disabled={enviando}>Cancelar</Boton>
          <Boton type="submit" cargando={enviando} textoCargando="Guardando…">Guardar sueldo</Boton>
        </div>
      </form>
    </Modal>
  );
}
