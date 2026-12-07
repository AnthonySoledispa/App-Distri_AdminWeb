import { useId, useRef } from 'react';
import Boton from './Boton.jsx';

/**
 * Campo de archivo con la misma estructura que CampoTexto (etiqueta, ayuda y error enlazados por aria-describedby).
 * - archivo: File elegido (o null); se muestra su nombre y tamaño con un botón "Quitar".
 * - onElegir(File | null): al elegir; el input se vacía para poder volver a elegir el mismo archivo.
 * - describir(File) -> texto corto del archivo elegido (p. ej. "foto.jpg · 793 KB").
 */
export default function CampoArchivo({ etiqueta, name, accept, archivo, onElegir, onQuitar, describir, error, ayuda, disabled }) {
  const generado = useId();
  const id = `campo-${generado}`;
  const idError = `${id}-error`;
  const idAyuda = `${id}-ayuda`;
  const entrada = useRef(null);
  const descritoPor = [error ? idError : null, ayuda ? idAyuda : null].filter(Boolean).join(' ') || undefined;

  function cambiar(e) {
    const elegido = e.target.files?.[0] ?? null;
    e.target.value = '';
    onElegir(elegido);
  }

  return (
    <div className="campo campo-archivo">
      <label htmlFor={id} className="campo__etiqueta">
        {etiqueta}
      </label>
      <div className="campo__control">
        <input
          ref={entrada}
          id={id}
          name={name}
          type="file"
          accept={accept}
          className="entrada campo-archivo__entrada"
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={descritoPor}
          onChange={cambiar}
          disabled={disabled}
        />
      </div>
      {archivo && (
        <div className="campo-archivo__elegido">
          <span>{describir ? describir(archivo) : archivo.name}</span>
          <Boton
            variante="enlace"
            pequeno
            onClick={() => {
              onQuitar();
              entrada.current?.focus();
            }}
            disabled={disabled}
            aria-label={`Quitar el archivo ${archivo.name}`}
          >
            Quitar
          </Boton>
        </div>
      )}
      {ayuda && (
        <span id={idAyuda} className="campo__ayuda">
          {ayuda}
        </span>
      )}
      {error && (
        <span id={idError} className="campo__error">
          {error}
        </span>
      )}
    </div>
  );
}
