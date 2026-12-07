import { useState } from 'react';
import { anularPago } from '../../services/api/cobros.js';
import { clasificarError } from '../../utils/erroresFormulario.js';
import { formatearDia, formatearMoneda } from '../../utils/formato.js';
import { mensajeError } from '../../utils/mensajesError.js';
import { validarMotivoAnulacion } from '../../utils/cobros.js';
import { MOTIVO_MAX } from '../../utils/pedidos.js';
import Modal from '../ui/Modal.jsx';
import Boton from '../ui/Boton.jsx';
import CampoArea from '../ui/CampoArea.jsx';
import Alerta from '../ui/Alerta.jsx';

// 409 o 404: el pago ya no se puede anular (otro admin se adelantó o no existe). Se avisa y la página recarga.
const CODIGOS_RECARGA = ['PAGO_YA_ANULADO', 'PAGO_NO_ANULABLE', 'PAGO_NO_ENCONTRADO'];

/**
 * D5, RNF-03: anulación lógica de un abono, con motivo obligatorio (3 a 255).
 * - pago: fila de TablaPagos ({ id, numero, monto, fecha_pago, pedido_numero, cliente_nombre? }).
 * - onAnulado(mensaje): éxito; la página cierra, avisa y recarga.
 * - onCambio(): el pago cambió en el servidor; la página recarga y el diálogo queda abierto con la alerta.
 */
export default function DialogoAnularPago({ pago, onAnulado, onCerrar, onCambio }) {
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [errorGeneral, setErrorGeneral] = useState('');
  const [desactualizado, setDesactualizado] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    if (enviando || desactualizado) return;
    setErrorGeneral('');
    const local = validarMotivoAnulacion(motivo);
    setError(local);
    if (local) {
      e.currentTarget.querySelector('[name="motivo"]')?.focus();
      return;
    }
    setEnviando(true);
    try {
      const r = await anularPago(pago.id, motivo.trim());
      onAnulado(`Pago ${pago.numero} anulado. Saldo de la tienda: ${formatearMoneda(r.tienda.saldo_pendiente)}.`);
    } catch (err) {
      setEnviando(false);
      if (CODIGOS_RECARGA.includes(err.codigo)) {
        setDesactualizado(true);
        setErrorGeneral(mensajeError(err));
        onCambio?.();
        return;
      }
      const { porCampo, general } = clasificarError(err, ['motivo']);
      setError(porCampo.motivo ?? '');
      setErrorGeneral(general);
    }
  }

  return (
    <Modal titulo="Anular pago" onCerrar={onCerrar} bloqueado={enviando}>
      <form onSubmit={enviar} noValidate>
        <div className="modal__cuerpo">
          {errorGeneral && <Alerta tipo="error">{errorGeneral}</Alerta>}
          <p className="dialogo-anular__texto">
            Se anulará el abono <strong>{pago.numero}</strong> de <strong>{formatearMoneda(pago.monto)}</strong> del{' '}
            {formatearDia(pago.fecha_pago)} (pedido {pago.pedido_numero}
            {pago.cliente_nombre ? `, ${pago.cliente_nombre}` : ''}). El saldo del pedido vuelve a subir y el pago queda en la
            lista como «Anulado».
          </p>
          <CampoArea
            etiqueta="Motivo de la anulación"
            name="motivo"
            value={motivo}
            onChange={(e) => {
              setMotivo(e.target.value);
              if (error) setError('');
            }}
            error={error}
            maxLength={MOTIVO_MAX}
            disabled={desactualizado}
            data-foco-inicial
          />
        </div>
        <div className="modal__pie">
          <Boton variante="secundario" onClick={onCerrar} disabled={enviando}>
            {desactualizado ? 'Cerrar' : 'Cancelar'}
          </Boton>
          {!desactualizado && (
            <Boton type="submit" variante="peligro" cargando={enviando} textoCargando="Anulando…">
              Anular pago
            </Boton>
          )}
        </div>
      </form>
    </Modal>
  );
}
