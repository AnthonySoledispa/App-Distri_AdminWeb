import { ESTADOS_PEDIDO } from '../../utils/pedidos.js';
import { formatearFecha } from '../../utils/formato.js';

const etiqueta = (e) => ESTADOS_PEDIDO[e] ?? e;

export function textoCambio(h) {
  if (h.estado_anterior === null || h.estado_anterior === undefined) return `Creado (${etiqueta(h.estado_nuevo)})`;
  return `De ${etiqueta(h.estado_anterior)} a ${etiqueta(h.estado_nuevo)}`;
}

export default function HistorialEstados({ historial = [] }) {
  return (
    <ol className="historial-estados" aria-label="Historial de estados">
      {historial.map((h) => (
        <li key={h.id} className="historial-estados__item">
          <p className="historial-estados__cambio">{textoCambio(h)}</p>
          <p className="historial-estados__meta">
            {formatearFecha(h.creado_en, '—')} · {h.usuario_nombre || 'Usuario desconocido'}
          </p>
          {h.motivo && (
            <p className="historial-estados__motivo">
              {h.estado_nuevo === 'cancelado' ? 'Motivo' : 'Nota'}: {h.motivo}
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}
