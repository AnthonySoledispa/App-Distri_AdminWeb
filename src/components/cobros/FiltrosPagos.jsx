import { ESTADOS_PAGO, METODOS_PAGO, TIPOS_REGISTRO } from '../../utils/cobros.js';
import CampoTexto from '../ui/CampoTexto.jsx';
import CampoSelect from '../ui/CampoSelect.jsx';
import Boton from '../ui/Boton.jsx';

const TODOS = { valor: '', etiqueta: 'Todos' };
const opcionesDe = (mapa) => [TODOS, ...Object.entries(mapa).map(([valor, etiqueta]) => ({ valor, etiqueta }))];

/** Filtros de la lista de pagos, controlados por la URL. Cada cambio vuelve a la página 1. */
export default function FiltrosPagos({ filtros, tiendas, usuarios, errorRango, onCambiar, onLimpiar }) {
  const cambiar = (cambios) => onCambiar({ ...cambios, pagina: '' });
  return (
    <form className="filtros" role="search" aria-label="Filtros de pagos" onSubmit={(e) => e.preventDefault()}>
      <CampoTexto
        className="filtros__select"
        etiqueta="Desde"
        name="desde"
        type="date"
        value={filtros.desde}
        max={filtros.hasta || undefined}
        onChange={(e) => cambiar({ desde: e.target.value })}
        error={errorRango}
      />
      <CampoTexto
        className="filtros__select"
        etiqueta="Hasta"
        name="hasta"
        type="date"
        value={filtros.hasta}
        min={filtros.desde || undefined}
        onChange={(e) => cambiar({ hasta: e.target.value })}
      />
      <CampoSelect
        className="filtros__select"
        etiqueta="Tienda"
        name="cliente_id"
        opciones={[{ valor: '', etiqueta: 'Todas' }, ...tiendas.map((t) => ({ valor: String(t.id), etiqueta: t.nombre }))]}
        value={filtros.cliente_id}
        onChange={(e) => cambiar({ cliente_id: e.target.value })}
      />
      <CampoSelect
        className="filtros__select"
        etiqueta="Cobrado por"
        name="cobrado_por"
        opciones={[TODOS, ...usuarios.map((u) => ({ valor: String(u.id), etiqueta: u.nombre }))]}
        value={filtros.cobrado_por}
        onChange={(e) => cambiar({ cobrado_por: e.target.value })}
      />
      <CampoSelect className="filtros__select" etiqueta="Tipo" name="tipo" opciones={opcionesDe(TIPOS_REGISTRO)} value={filtros.tipo} onChange={(e) => cambiar({ tipo: e.target.value })} />
      <CampoSelect className="filtros__select" etiqueta="Método" name="metodo" opciones={opcionesDe(METODOS_PAGO)} value={filtros.metodo} onChange={(e) => cambiar({ metodo: e.target.value })} />
      <CampoSelect className="filtros__select" etiqueta="Estado" name="estado" opciones={opcionesDe(ESTADOS_PAGO)} value={filtros.estado} onChange={(e) => cambiar({ estado: e.target.value })} />
      <Boton variante="secundario" onClick={onLimpiar}>
        Limpiar filtros
      </Boton>
    </form>
  );
}
