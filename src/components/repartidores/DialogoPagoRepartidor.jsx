import { useEffect, useState } from 'react';
import { registrarPagoRepartidor, sugeridoPago } from '../../services/api/pagosRepartidor.js';
import { clasificarError } from '../../utils/erroresFormulario.js';
import { filtrarMonto, METODOS_PAGO } from '../../utils/cobros.js';
import { formatearMoneda, hoyLocalISO } from '../../utils/formato.js';
import { erroresPeriodo, periodoSugerido, textoSueldo, validarPago } from '../../utils/pagosRepartidor.js';
import Modal from '../ui/Modal.jsx';
import Boton from '../ui/Boton.jsx';
import CampoSelect from '../ui/CampoSelect.jsx';
import CampoTexto from '../ui/CampoTexto.jsx';
import CampoArea from '../ui/CampoArea.jsx';
import Alerta from '../ui/Alerta.jsx';

const CAMPOS = ['periodo_desde', 'periodo_hasta', 'monto', 'metodo', 'fecha_pago', 'observacion'];
const METODOS = Object.entries(METODOS_PAGO).map(([valor, etiqueta]) => ({ valor, etiqueta }));
const aTexto = (n) => (n ? String(n).replace('.', ',') : '');

/** Módulo 8: registrar un pago al repartidor. El monto se precarga con lo que corresponde al periodo (editable). */
export default function DialogoPagoRepartidor({ repartidor, onRegistrado, onCerrar }) {
  const hoy = hoyLocalISO();
  const inicial = periodoSugerido(repartidor.pendiente, repartidor.sueldo_tipo, hoy);
  const [valores, setValores] = useState({
    periodo_desde: inicial.desde, periodo_hasta: inicial.hasta, monto: '', metodo: 'efectivo', fecha_pago: hoy, observacion: '',
  });
  const [calculo, setCalculo] = useState(null);
  const [errores, setErrores] = useState({});
  const [errorGeneral, setErrorGeneral] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [montoTocado, setMontoTocado] = useState(false);

  // Cada vez que cambia el periodo (y es válido) se pide al backend lo que corresponde pagar.
  const { periodo_desde: desde, periodo_hasta: hasta } = valores;
  useEffect(() => {
    if (Object.keys(erroresPeriodo(desde, hasta, hoy, repartidor.sueldo_tipo)).length) { setCalculo(null); return undefined; }
    const control = new AbortController();
    sugeridoPago({ repartidor_id: repartidor.id, periodo_desde: desde, periodo_hasta: hasta }, { signal: control.signal })
      .then((r) => {
        setCalculo(r);
        if (!montoTocado) setValores((v) => ({ ...v, monto: aTexto(r.monto_sugerido) }));
      })
      .catch((e) => { if (e?.name !== 'AbortError') setCalculo(null); });
    return () => control.abort();
  }, [desde, hasta, hoy, repartidor.id, repartidor.sueldo_tipo, montoTocado]);

  const cambia = (campo) => (e) => {
    const valor = campo === 'monto' ? filtrarMonto(e.target.value, valores.monto).valor : e.target.value;
    if (campo === 'monto') setMontoTocado(true);
    setValores((v) => ({ ...v, [campo]: valor }));
    setErrores((er) => ({ ...er, [campo]: undefined }));
  };

  async function enviar(e) {
    e.preventDefault();
    if (enviando) return;
    setErrorGeneral('');
    const { errores: locales, datos } = validarPago(valores, { hoy, tipo: repartidor.sueldo_tipo });
    setErrores(locales);
    if (!datos) {
      e.currentTarget.querySelector(`[name="${CAMPOS.find((c) => locales[c])}"]`)?.focus();
      return;
    }
    setEnviando(true);
    try {
      const p = await registrarPagoRepartidor({ repartidor_id: repartidor.id, ...datos });
      onRegistrado(`Pago ${p.numero} de ${formatearMoneda(p.monto)} registrado para ${repartidor.nombre}.`);
    } catch (err) {
      setEnviando(false);
      const { porCampo, general } = clasificarError(err, CAMPOS);
      setErrores(porCampo);
      setErrorGeneral(general);
    }
  }

  return (
    <Modal titulo={`Pagar a ${repartidor.nombre}`} onCerrar={onCerrar} bloqueado={enviando}>
      <form onSubmit={enviar} noValidate>
        <div className="modal__cuerpo">
          {errorGeneral && <Alerta tipo="error">{errorGeneral}</Alerta>}
          <p>Sueldo: <strong>{textoSueldo(repartidor.sueldo_tipo, repartidor.sueldo_monto, formatearMoneda)}</strong></p>
          <div className="formulario__fila">
            <CampoTexto etiqueta="Periodo desde" type="date" name="periodo_desde" value={valores.periodo_desde} max={hoy}
              onChange={cambia('periodo_desde')} error={errores.periodo_desde} data-foco-inicial />
            <CampoTexto etiqueta="Periodo hasta" type="date" name="periodo_hasta" value={valores.periodo_hasta} max={hoy}
              onChange={cambia('periodo_hasta')} error={errores.periodo_hasta} />
          </div>
          {calculo && (
            <Alerta tipo={calculo.cruce ? 'error' : 'info'}>
              {calculo.cruce
                ? `Ese periodo se cruza con el pago ${calculo.cruce.numero}. Elija otras fechas.`
                : `${calculo.dias_trabajados} día(s) con ruta en el periodo, ${calculo.dias_sin_pagar} sin pagar. Corresponde: ${formatearMoneda(calculo.monto_sugerido)}.`}
            </Alerta>
          )}
          <CampoTexto etiqueta="Monto a pagar (USD)" name="monto" inputMode="decimal" value={valores.monto} onChange={cambia('monto')}
            error={errores.monto} autoComplete="off" ayuda="Puede cambiarlo (por ejemplo, un bono o un descuento)." />
          <div className="formulario__fila">
            <CampoSelect etiqueta="Método" name="metodo" opciones={METODOS} value={valores.metodo} onChange={cambia('metodo')} error={errores.metodo} />
            <CampoTexto etiqueta="Fecha del pago" type="date" name="fecha_pago" value={valores.fecha_pago} max={hoy}
              onChange={cambia('fecha_pago')} error={errores.fecha_pago} />
          </div>
          <CampoArea etiqueta="Observación (opcional)" name="observacion" value={valores.observacion} onChange={cambia('observacion')}
            error={errores.observacion} maxLength={255} />
        </div>
        <div className="modal__pie">
          <Boton variante="secundario" onClick={onCerrar} disabled={enviando}>Cancelar</Boton>
          <Boton type="submit" cargando={enviando} textoCargando="Registrando…" disabled={Boolean(calculo?.cruce)}>Registrar pago</Boton>
        </div>
      </form>
    </Modal>
  );
}
