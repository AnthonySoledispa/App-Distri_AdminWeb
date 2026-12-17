import { useState } from 'react';
import { anularPagoRepartidor } from '../../services/api/pagosRepartidor.js';
import { clasificarError } from '../../utils/erroresFormulario.js';
import { formatearMoneda } from '../../utils/formato.js';
import { validarMotivoAnulacion } from '../../utils/cobros.js';
import Modal from '../ui/Modal.jsx';
import Boton from '../ui/Boton.jsx';
import CampoArea from '../ui/CampoArea.jsx';
import Alerta from '../ui/Alerta.jsx';

/** Módulo 8: anular un pago al repartidor con motivo (3 a 255). Lo pagado en ese periodo vuelve a quedar pendiente. */
export default function DialogoAnularPagoRepartidor({ pago, onAnulado, onCerrar }) {
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [errorGeneral, setErrorGeneral] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    if (enviando) return;
    const local = validarMotivoAnulacion(motivo);
    setError(local);
    if (local) return;
    setEnviando(true);
    try {
      await anularPagoRepartidor(pago.id, motivo.trim());
      onAnulado(`Pago ${pago.numero} anulado.`);
    } catch (err) {
      setEnviando(false);
      const { porCampo, general } = clasificarError(err, ['motivo']);
      setError(porCampo.motivo ?? '');
      setErrorGeneral(general);
    }
  }

  return (
    <Modal titulo="Anular pago al repartidor" onCerrar={onCerrar} bloqueado={enviando}>
      <form onSubmit={enviar} noValidate>
        <div className="modal__cuerpo">
          {errorGeneral && <Alerta tipo="error">{errorGeneral}</Alerta>}
          <p>
            Se anulará el pago <strong>{pago.numero}</strong> de <strong>{formatearMoneda(pago.monto)}</strong> a {pago.repartidor_nombre}.
            Ese periodo vuelve a quedar pendiente de pago.
          </p>
          <CampoArea etiqueta="Motivo de la anulación" name="motivo" value={motivo} error={error} maxLength={255} data-foco-inicial
            onChange={(ev) => { setMotivo(ev.target.value); if (error) setError(''); }} />
        </div>
        <div className="modal__pie">
          <Boton variante="secundario" onClick={onCerrar} disabled={enviando}>Cancelar</Boton>
          <Boton type="submit" variante="peligro" cargando={enviando} textoCargando="Anulando…">Anular pago</Boton>
        </div>
      </form>
    </Modal>
  );
}
