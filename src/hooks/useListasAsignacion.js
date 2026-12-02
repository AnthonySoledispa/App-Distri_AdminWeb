import { useEffect, useState } from 'react';
import { listarRutas } from '../services/api/rutas.js';
import { listarUsuarios } from '../services/api/usuarios.js';
import { mensajeError } from '../utils/mensajesError.js';

/** Carga los repartidores activos (y, si `conRutas`, las rutas activas) para los formularios. */
export function useListasAsignacion({ conRutas = false } = {}) {
  const [repartidores, setRepartidores] = useState([]);
  const [rutas, setRutas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const control = new AbortController();
    const opciones = { signal: control.signal };
    Promise.all([
      listarUsuarios({ rol: 'repartidor', estado: 'activo' }, opciones),
      conRutas ? listarRutas({ estado: 'activo' }, opciones) : Promise.resolve([]),
    ])
      .then(([u, r]) => {
        setRepartidores(Array.isArray(u) ? u : []);
        setRutas(Array.isArray(r) ? r : []);
        setCargando(false);
      })
      .catch((e) => {
        if (e?.name === 'AbortError') return;
        setError(mensajeError(e));
        setCargando(false);
      });
    return () => control.abort();
  }, [conRutas]);

  return { repartidores, rutas, cargando, error };
}
