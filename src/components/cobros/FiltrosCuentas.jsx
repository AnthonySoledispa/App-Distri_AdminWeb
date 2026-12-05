import { useEffect, useRef, useState } from 'react';
import { ESTADOS } from '../../utils/validacionesUsuario.js';
import CampoTexto from '../ui/CampoTexto.jsx';
import CampoSelect from '../ui/CampoSelect.jsx';
import CampoCasilla from '../ui/CampoCasilla.jsx';
import Boton from '../ui/Boton.jsx';

const RETARDO_MS = 300;
export const ORDENES_CUENTAS = [
  { valor: '', etiqueta: 'Mayor saldo' },
  { valor: 'antiguedad', etiqueta: 'Más antigua' },
  { valor: 'nombre', etiqueta: 'Nombre' },
];

/** Filtros de cuentas por cobrar controlados por la URL (buscar con debounce de 300 ms, igual que en Tiendas). */
export default function FiltrosCuentas({ filtros, rutas, onCambiar, onLimpiar }) {
  const [texto, setTexto] = useState(filtros.buscar);
  const ultimoEnviado = useRef(filtros.buscar);
  const temporizador = useRef(null);

  useEffect(() => {
    if (filtros.buscar !== ultimoEnviado.current) {
      ultimoEnviado.current = filtros.buscar;
      setTexto(filtros.buscar);
    }
  }, [filtros.buscar]);

  useEffect(() => {
    const limpio = texto.trim();
    if (limpio === ultimoEnviado.current) return undefined;
    temporizador.current = setTimeout(() => {
      ultimoEnviado.current = limpio;
      onCambiar({ buscar: limpio });
    }, RETARDO_MS);
    return () => clearTimeout(temporizador.current);
  }, [texto, onCambiar]);

  function limpiar() {
    clearTimeout(temporizador.current);
    ultimoEnviado.current = '';
    setTexto('');
    onLimpiar();
  }

  const hayFiltros = Boolean(filtros.buscar || filtros.ruta_id || filtros.estado || filtros.incluir_sin_saldo || filtros.orden || texto);

  return (
    <form className="filtros" role="search" aria-label="Filtros de cuentas por cobrar" onSubmit={(e) => e.preventDefault()}>
      <CampoTexto
        className="filtros__buscar"
        etiqueta="Buscar tienda"
        type="search"
        name="buscar"
        maxLength={100}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        autoComplete="off"
      />
      <CampoSelect
        className="filtros__select"
        etiqueta="Ruta"
        name="ruta"
        opciones={[
          { valor: '', etiqueta: 'Todas' },
          ...rutas.map((r) => ({ valor: String(r.id), etiqueta: r.estado === 'activo' ? r.nombre : `${r.nombre} (inactiva)` })),
        ]}
        value={filtros.ruta_id}
        onChange={(e) => onCambiar({ ruta_id: e.target.value })}
      />
      <CampoSelect
        className="filtros__select"
        etiqueta="Estado de la tienda"
        name="estado"
        opciones={[{ valor: '', etiqueta: 'Todos' }, ...ESTADOS]}
        value={filtros.estado}
        onChange={(e) => onCambiar({ estado: e.target.value })}
      />
      <CampoSelect
        className="filtros__select"
        etiqueta="Ordenar por"
        name="orden"
        opciones={ORDENES_CUENTAS}
        value={filtros.orden}
        onChange={(e) => onCambiar({ orden: e.target.value })}
      />
      <div className="filtros__casilla">
        <CampoCasilla
          etiqueta="Incluir tiendas sin saldo"
          name="incluir_sin_saldo"
          checked={filtros.incluir_sin_saldo === 'true'}
          onChange={(e) => onCambiar({ incluir_sin_saldo: e.target.checked ? 'true' : '' })}
        />
      </div>
      <Boton variante="secundario" onClick={limpiar} disabled={!hayFiltros}>
        Limpiar filtros
      </Boton>
    </form>
  );
}
