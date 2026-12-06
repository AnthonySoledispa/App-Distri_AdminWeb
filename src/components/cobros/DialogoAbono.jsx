import { useRef, useState } from 'react';
import { registrarPago } from '../../services/api/cobros.js';
import { clasificarError } from '../../utils/erroresFormulario.js';
import { formatearDia, formatearMoneda, hoyLocalISO } from '../../utils/formato.js';
import { mensajeError } from '../../utils/mensajesError.js';
import {
  METODOS_PAGO,
  OBSERVACION_MAX,
  aCentavos,
  diaEntrega,
  filtrarComprobante,
  filtrarMonto,
  validarAbono,
} from '../../utils/cobros.js';
import Modal from '../ui/Modal.jsx';
import Boton from '../ui/Boton.jsx';
import CampoTexto from '../ui/CampoTexto.jsx';
import CampoSelect from '../ui/CampoSelect.jsx';
import CampoArea from '../ui/CampoArea.jsx';
import Alerta from '../ui/Alerta.jsx';

const CAMPOS = ['monto', 'fecha_pago', 'metodo', 'comprobante', 'observacion'];
const OPCIONES_METODO = Object.entries(METODOS_PAGO).map(([valor, etiqueta]) => ({ valor, etiqueta }));
// Errores del backend que dejan el diálogo desactualizado: se avisa y la página se recarga detrás.
const CODIGOS_RECARGA = ['PEDIDO_NO_ABONABLE', 'PEDIDO_NO_ENCONTRADO'];

/** Monto como texto del campo, con coma: 60 -> "60,00". */
const textoMonto = (valor) => (aCentavos(valor) / 100).toFixed(2).replace('.', ',');

/**
 * RF-40, RF-41, RF-42: abono del administrador a un pedido a crédito entregado.
 * - pedido: fila de "Pedidos con saldo" ({ pedido_id, numero, total, pagado, saldo, entregado_en, fecha_pedido }).
 * - tienda: nombre de la tienda (cabecera).
 * - onRegistrado(mensaje): éxito; la página cierra el diálogo, muestra el aviso y recarga.
 * - onCambio(): el backend dijo que los datos cambiaron (saldo u otro estado); la página recarga sin cerrar el diálogo.
 * El monto solo admite números (filtrarMonto en onChange y onPaste) y no se puede cerrar ni enviar dos veces mientras se envía.
 */
export default function DialogoAbono({ pedido, tienda, onRegistrado, onCerrar, onCambio }) {
  const hoy = hoyLocalISO();
  const minima = diaEntrega(pedido);
  const [saldo, setSaldo] = useState(Number(pedido.saldo));
  const [valores, setValores] = useState({ monto: '', fecha_pago: hoy, metodo: 'efectivo', comprobante: '', observacion: '' });
  const [errores, setErrores] = useState({});
  const [avisoMonto, setAvisoMonto] = useState('');
  const [errorGeneral, setErrorGeneral] = useState('');
  const [enviando, setEnviando] = useState(false);
  const formRef = useRef(null);
  const pagado = Number(pedido.total) - saldo;
  const transferencia = valores.metodo === 'transferencia';

  const limpiarError = (campo) => {
    if (errores[campo]) setErrores((er) => ({ ...er, [campo]: undefined }));
  };

  function ponerMonto(texto) {
    const { valor, aviso } = filtrarMonto(texto, valores.monto);
    setValores((v) => ({ ...v, monto: valor }));
    setAvisoMonto(aviso);
    limpiarError('monto');
  }

  // Al pegar se arma el texto final (lo seleccionado se reemplaza) y pasa por el mismo filtro.
  function pegarMonto(e) {
    e.preventDefault();
    const el = e.currentTarget;
    const pegado = e.clipboardData.getData('text');
    const inicio = el.selectionStart ?? el.value.length;
    const fin = el.selectionEnd ?? el.value.length;
    ponerMonto(el.value.slice(0, inicio) + pegado + el.value.slice(fin));
  }

  const cambia = (campo, filtro = (x) => x) => (e) => {
    const valor = filtro(e.target.value);
    setValores((v) => ({ ...v, [campo]: valor }));
    limpiarError(campo);
  };

  function cambiarMetodo(e) {
    const metodo = e.target.value;
    // Con efectivo no se envía comprobante.
    setValores((v) => ({ ...v, metodo, comprobante: metodo === 'transferencia' ? v.comprobante : '' }));
    setErrores((er) => ({ ...er, metodo: undefined, comprobante: undefined }));
  }

  function saldoCompleto() {
    setValores((v) => ({ ...v, monto: textoMonto(saldo) }));
    setAvisoMonto('');
    limpiarError('monto');
  }

  function enfocar(mapa) {
    const campo = CAMPOS.find((c) => mapa[c]);
    if (campo) formRef.current?.querySelector(`[name="${campo}"]`)?.focus();
  }

  async function enviar(e) {
    e.preventDefault();
    if (enviando) return undefined;
    setErrorGeneral('');
    const { errores: locales, datos } = validarAbono(valores, { saldo, fechaMinima: minima, hoy });
    setErrores(locales);
    if (!datos) return enfocar(locales);

    setEnviando(true);
    try {
      const r = await registrarPago({ pedido_id: pedido.pedido_id, ...datos });
      onRegistrado(`Abono ${r.pago.numero} registrado. Saldo de la tienda: ${formatearMoneda(r.tienda.saldo_pendiente)}.`);
    } catch (err) {
      setEnviando(false);
      if (err.codigo === 'ABONO_EXCEDE_SALDO') {
        // Otro cobro se adelantó: se muestra el saldo actual que manda el backend.
        const actual = err.detalles?.saldo_pedido;
        if (actual !== undefined && actual !== null) setSaldo(Number(actual));
        const texto = mensajeError(err);
        setErrores({ monto: texto });
        enfocar({ monto: texto });
        onCambio?.();
        return undefined;
      }
      if (CODIGOS_RECARGA.includes(err.codigo)) {
        setErrorGeneral(mensajeError(err));
        onCambio?.();
        return undefined;
      }
      const { porCampo, general } = clasificarError(err, CAMPOS);
      setErrores(porCampo);
      setErrorGeneral(general);
      enfocar(porCampo);
    }
    return undefined;
  }

  return (
    <Modal titulo="Registrar abono" onCerrar={onCerrar} bloqueado={enviando}>
      <form ref={formRef} onSubmit={enviar} noValidate>
        <div className="modal__cuerpo">
          {errorGeneral && <Alerta tipo="error">{errorGeneral}</Alerta>}
          <dl className="dialogo-abono__resumen">
            <div>
              <dt>Pedido</dt>
              <dd>{pedido.numero}</dd>
            </div>
            <div>
              <dt>Tienda</dt>
              <dd>{tienda}</dd>
            </div>
            <div>
              <dt>Total</dt>
              <dd>{formatearMoneda(pedido.total)}</dd>
            </div>
            <div>
              <dt>Pagado</dt>
              <dd>{formatearMoneda(pagado)}</dd>
            </div>
            <div className="dialogo-abono__saldo">
              <dt>Saldo</dt>
              <dd aria-live="polite">{formatearMoneda(saldo)}</dd>
            </div>
          </dl>
          <CampoTexto
            etiqueta="Monto ($)"
            name="monto"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            value={valores.monto}
            onChange={(e) => ponerMonto(e.target.value)}
            onPaste={pegarMonto}
            error={errores.monto}
            ayuda={avisoMonto || 'Solo números, con coma o punto y hasta 2 decimales.'}
            data-foco-inicial
            accion={
              <Boton variante="secundario" pequeno className="dialogo-abono__saldo-completo" onClick={saldoCompleto} disabled={enviando || aCentavos(saldo) <= 0}>
                Saldo completo
              </Boton>
            }
          />
          <CampoTexto
            etiqueta="Fecha del pago"
            name="fecha_pago"
            type="date"
            min={minima || undefined}
            max={hoy}
            value={valores.fecha_pago}
            onChange={cambia('fecha_pago')}
            error={errores.fecha_pago}
            ayuda={minima ? `Desde la entrega (${formatearDia(minima)}) hasta hoy.` : undefined}
          />
          <CampoSelect
            etiqueta="Método de pago"
            name="metodo"
            opciones={OPCIONES_METODO}
            value={valores.metodo}
            onChange={cambiarMetodo}
            error={errores.metodo}
          />
          {transferencia && (
            <CampoTexto
              etiqueta="Número de comprobante"
              name="comprobante"
              autoComplete="off"
              maxLength={60}
              value={valores.comprobante}
              onChange={cambia('comprobante', filtrarComprobante)}
              error={errores.comprobante}
              ayuda="Obligatorio con transferencia. Letras, números, espacios y - _ / . #"
            />
          )}
          <CampoArea
            etiqueta="Observación (opcional)"
            name="observacion"
            value={valores.observacion}
            onChange={cambia('observacion')}
            error={errores.observacion}
            maxLength={OBSERVACION_MAX}
          />
        </div>
        <div className="modal__pie">
          <Boton variante="secundario" onClick={onCerrar} disabled={enviando}>
            Cancelar
          </Boton>
          <Boton type="submit" cargando={enviando} textoCargando="Registrando…" disabled={aCentavos(saldo) <= 0}>
            Registrar abono
          </Boton>
        </div>
      </form>
    </Modal>
  );
}
