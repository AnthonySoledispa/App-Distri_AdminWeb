import { useState } from 'react';
import { verComprobante } from '../../services/api/comprobantes.js';
import { mensajeError } from '../../utils/mensajesError.js';
import Boton from '../ui/Boton.jsx';

/**
 * Plan R2: "Ver comprobante" de un pago con archivo (pago.tiene_archivo). Pide al backend una URL de lectura de
 * 5 minutos y la abre en una pestaña nueva. La pestaña se abre en el mismo clic (antes de esperar al backend) para que
 * el navegador no la bloquee como ventana emergente; si falla, se cierra y el error se muestra junto al botón.
 * abrir(): inyectable en pruebas; por defecto window.open.
 */
export default function BotonVerComprobante({ pago, abrir = () => window.open('', '_blank') }) {
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  async function ver() {
    if (cargando) return;
    setError('');
    const pestana = abrir();
    if (pestana) pestana.opener = null; // la página abierta no puede tocar el panel
    setCargando(true);
    try {
      const { url_lectura: url } = await verComprobante(pago.id);
      if (pestana && !pestana.closed) pestana.location.replace(url);
      else window.location.assign(url); // si la pestaña fue bloqueada, se abre aquí mismo
    } catch (err) {
      pestana?.close();
      setError(mensajeError(err));
    } finally {
      setCargando(false);
    }
  }

  return (
    <span className="ver-comprobante">
      <Boton
        variante="enlace"
        pequeno
        onClick={ver}
        cargando={cargando}
        textoCargando="Abriendo…"
        aria-label={`Ver el comprobante del pago ${pago.numero}`}
      >
        Ver comprobante
      </Boton>
      {error && (
        <span className="campo__error" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
