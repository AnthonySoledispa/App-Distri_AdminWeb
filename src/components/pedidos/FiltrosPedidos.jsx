import { ESTADOS_PEDIDO, TIPOS_PAGO } from '../../utils/pedidos.js';
import CampoTexto from '../ui/CampoTexto.jsx';
import CampoSelect from '../ui/CampoSelect.jsx';
import Boton from '../ui/Boton.jsx';

const TODOS = { valor: '', etiqueta: 'Todos' };
const aOpciones = (mapa) => Object.entries(mapa).map(([valor, etiqueta]) => ({ valor, etiqueta }));

/** Filtros de pedidos controlados por la URL. `errorRango` es el aviso de desde > hasta. */
export default function FiltrosPedidos({ filtros, tiendas, errorRango, onCambiar, onLimpiar }) {
  const hayFiltros = Boolean(filtros.estado || filtros.cliente_id || filtros.tipo_pago || filtros.desde || filtros.hasta);
  return (
    <form className="filtros" role="search" aria-label="Filtros de pedidos" onSubmit={(e) => e.preventDefault()}>
      <CampoSelect
        className="filtros__select"
        etiqueta="Estado"
        name="estado"
        opciones={[TODOS, ...aOpciones(ESTADOS_PEDIDO)]}
        value={filtros.estado}
        onChange={(e) => onCambiar({ estado: e.target.value, pagina: '' })}
      />
      <CampoSelect
        className="filtros__select"
        etiqueta="Tienda"
        name="cliente_id"
        opciones={[
          { valor: '', etiqueta: 'Todas' },
          ...tiendas.map((t) => ({ valor: String(t.id), etiqueta: t.estado === 'activo' ? t.nombre : `${t.nombre} (inactiva)` })),
        ]}
        value={filtros.cliente_id}
        onChange={(e) => onCambiar({ cliente_id: e.target.value, pagina: '' })}
      />
      <CampoSelect
        className="filtros__select"
        etiqueta="Tipo de pago"
        name="tipo_pago"
        opciones={[TODOS, ...aOpciones(TIPOS_PAGO)]}
        value={filtros.tipo_pago}
        onChange={(e) => onCambiar({ tipo_pago: e.target.value, pagina: '' })}
      />
      <CampoTexto
        className="filtros__select"
        etiqueta="Desde"
        name="desde"
        type="date"
        value={filtros.desde}
        onChange={(e) => onCambiar({ desde: e.target.value, pagina: '' })}
        error={errorRango}
      />
      <CampoTexto
        className="filtros__select"
        etiqueta="Hasta"
        name="hasta"
        type="date"
        value={filtros.hasta}
        onChange={(e) => onCambiar({ hasta: e.target.value, pagina: '' })}
      />
      <Boton variante="secundario" onClick={onLimpiar} disabled={!hayFiltros}>
        Limpiar filtros
      </Boton>
    </form>
  );
}
