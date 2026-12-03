import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

/**
 * Parámetros vigentes en la URL. `setSearchParams` de react-router calcula la función con los parámetros
 * del último render (no encola como setState): si dos cambios llegan antes de ese render, el segundo
 * pisaba al primero. Como la app usa BrowserRouter, la URL real ya refleja el cambio anterior.
 */
function paramsVigentes(respaldo) {
  return typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams(respaldo);
}

/** Filtros guardados en la URL: lee, cambia (con replace) y limpia las claves indicadas. */
export function useParametrosUrl(claves) {
  const [params, setParams] = useSearchParams();
  const valores = {};
  for (const k of claves) valores[k] = params.get(k) ?? '';

  const cambiar = useCallback(
    (cambios) => {
      setParams(
        (previos) => {
          const s = paramsVigentes(previos);
          for (const [k, v] of Object.entries(cambios)) {
            if (v) s.set(k, v);
            else s.delete(k);
          }
          return s;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const limpiar = useCallback(
    (lista) => {
      setParams(
        (previos) => {
          const s = paramsVigentes(previos);
          lista.forEach((k) => s.delete(k));
          return s;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  return { valores, cambiar, limpiar };
}
