import { useEffect, useRef, useState } from 'react';
import { AGRUPACIONES, CRITERIOS, ESTADOS_STOCK, LIMITES, atajoActivo, atajosFecha } from '../../utils/reportes.js';
import CampoTexto from '../ui/CampoTexto.jsx';
import CampoSelect from '../ui/CampoSelect.jsx';
import CampoCasilla from '../ui/CampoCasilla.jsx';
import Boton from '../ui/Boton.jsx';

const RETARDO_MS = 300;
const TODAS = { valor: '', etiqueta: 'Todas' };
const nombres = (lista) => lista.map((x) => ({ valor: String(x.id), etiqueta: x.estado && x.estado !== 'activo' ? `${x.nombre} (inactivo)` : x.nombre }));

/** Rango de fechas con atajos (zona de Ecuador) y los dos campos manuales. */
function Fechas({ desde, hasta, hoy, errores, onCambiar }) {
  const activo = atajoActivo(desde, hasta, hoy);
  return (
    <>
      <fieldset className="filtros__atajos">
        <legend className="campo__etiqueta">Período</legend>
        <div className="filtros__atajos-lista">
          {atajosFecha(hoy).map((a) => (
            <Boton
              key={a.clave}
              variante="secundario"
              pequeno
              aria-pressed={activo === a.clave}
              className={activo === a.clave ? 'boton--activo' : ''}
              onClick={() => onCambiar({ desde: a.desde, hasta: a.hasta })}
            >
              {a.etiqueta}
            </Boton>
          ))}
        </div>
      </fieldset>
      <CampoTexto
        className="filtros__select"
        etiqueta="Desde"
        name="desde"
        type="date"
        value={desde}
        max={hasta || hoy}
        onChange={(e) => onCambiar({ desde: e.target.value })}
        error={errores.desde}
      />
      <CampoTexto
        className="filtros__select"
        etiqueta="Hasta"
        name="hasta"
        type="date"
        value={hasta}
        min={desde || undefined}
        max={hoy}
        onChange={(e) => onCambiar({ hasta: e.target.value })}
        error={errores.hasta}
      />
    </>
  );
}

/** Buscar con retardo de 300 ms, como en Tiendas y Cuentas por cobrar. */
function Buscar({ etiqueta, valor, error, onCambiar }) {
  const [texto, setTexto] = useState(valor);
  const ultimo = useRef(valor);
  const temporizador = useRef(null);

  useEffect(() => {
    if (valor !== ultimo.current) {
      ultimo.current = valor;
      setTexto(valor);
    }
  }, [valor]);

  useEffect(() => {
    const limpio = texto.trim();
    if (limpio === ultimo.current) return undefined;
    temporizador.current = setTimeout(() => {
      ultimo.current = limpio;
      onCambiar({ buscar: limpio });
    }, RETARDO_MS);
    return () => clearTimeout(temporizador.current);
  }, [texto, onCambiar]);

  return (
    <CampoTexto
      className="filtros__buscar"
      etiqueta={etiqueta}
      type="search"
      name="buscar"
      maxLength={100}
      value={texto}
      onChange={(e) => setTexto(e.target.value)}
      error={error}
      autoComplete="off"
    />
  );
}

/**
 * Filtros del reporte activo, controlados por la URL. `valores` ya trae los efectivos (fechas por defecto);
 * `errores` son los del backend por campo y el del rango local.
 */
export default function FiltrosReporte({ tipo, valores, hoy, errores, listas, onCambiar, onLimpiar, hayFiltros }) {
  const { rutas, tiendas, categorias } = listas;
  const rutaSelect = (
    <CampoSelect
      className="filtros__select"
      etiqueta="Ruta"
      name="ruta_id"
      opciones={[TODAS, ...nombres(rutas)]}
      value={valores.ruta_id}
      onChange={(e) => onCambiar({ ruta_id: e.target.value })}
      error={errores.ruta_id}
    />
  );
  const categoriaSelect = (
    <CampoSelect
      className="filtros__select"
      etiqueta="Categoría"
      name="categoria_id"
      opciones={[TODAS, ...nombres(categorias)]}
      value={valores.categoria_id}
      onChange={(e) => onCambiar({ categoria_id: e.target.value })}
      error={errores.categoria_id}
    />
  );

  return (
    <form className="filtros filtros--reporte" role="search" aria-label="Filtros del reporte" onSubmit={(e) => e.preventDefault()}>
      {tipo === 'ventas' && (
        <CampoSelect
          className="filtros__select"
          etiqueta="Agrupar"
          name="agrupar"
          opciones={AGRUPACIONES}
          value={valores.agrupar || 'tienda'}
          // La categoría solo existe al agrupar por producto: al cambiar de agrupación se quita.
          onChange={(e) => onCambiar({ agrupar: e.target.value, categoria_id: e.target.value === 'producto' ? valores.categoria_id : '' })}
          error={errores.agrupar}
        />
      )}
      {(tipo === 'ventas' || tipo === 'mas-vendidos') && (
        <Fechas desde={valores.desde} hasta={valores.hasta} hoy={hoy} errores={errores} onCambiar={onCambiar} />
      )}
      {tipo === 'ventas' && rutaSelect}
      {tipo === 'ventas' && (
        <CampoSelect
          className="filtros__select"
          etiqueta="Tienda"
          name="cliente_id"
          opciones={[TODAS, ...nombres(tiendas)]}
          value={valores.cliente_id}
          onChange={(e) => onCambiar({ cliente_id: e.target.value })}
          error={errores.cliente_id}
        />
      )}
      {tipo === 'ventas' && valores.agrupar === 'producto' && categoriaSelect}
      {tipo === 'mas-vendidos' && (
        <>
          <CampoSelect
            className="filtros__select"
            etiqueta="Cantidad de productos"
            name="limite"
            opciones={LIMITES.map((n) => ({ valor: String(n), etiqueta: `Los ${n} primeros` }))}
            value={valores.limite || '10'}
            onChange={(e) => onCambiar({ limite: e.target.value })}
            error={errores.limite}
          />
          <CampoSelect
            className="filtros__select"
            etiqueta="Ordenar por"
            name="criterio"
            opciones={CRITERIOS}
            value={valores.criterio || 'monto'}
            onChange={(e) => onCambiar({ criterio: e.target.value })}
            error={errores.criterio}
          />
        </>
      )}
      {tipo === 'stock' && (
        <>
          <Buscar etiqueta="Buscar producto" valor={valores.buscar} error={errores.buscar} onCambiar={onCambiar} />
          {categoriaSelect}
          <CampoSelect
            className="filtros__select"
            etiqueta="Estado del producto"
            name="estado"
            opciones={ESTADOS_STOCK}
            value={valores.estado || 'activo'}
            onChange={(e) => onCambiar({ estado: e.target.value })}
            error={errores.estado}
          />
          <div className="filtros__casilla">
            <CampoCasilla
              etiqueta="Solo stock bajo"
              name="solo_bajo"
              checked={valores.solo_bajo === 'true'}
              onChange={(e) => onCambiar({ solo_bajo: e.target.checked ? 'true' : '' })}
            />
          </div>
        </>
      )}
      {tipo === 'cuentas' && (
        <>
          <Buscar etiqueta="Buscar tienda" valor={valores.buscar} error={errores.buscar} onCambiar={onCambiar} />
          {rutaSelect}
        </>
      )}
      <Boton variante="secundario" onClick={onLimpiar} disabled={!hayFiltros}>
        Limpiar filtros
      </Boton>
    </form>
  );
}
