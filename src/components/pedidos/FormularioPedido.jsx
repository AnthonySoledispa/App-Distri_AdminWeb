import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { crearPedido } from '../../services/api/pedidos.js';
import { clasificarError } from '../../utils/erroresFormulario.js';
import { mensajeError } from '../../utils/mensajesError.js';
import { avisosPedido, erroresDeLineas, subtotalLinea, TIPOS_PAGO, validarPedido } from '../../utils/pedidos.js';
import { aNumero, parsearCantidad } from '../../utils/validacionesInventario.js';
import CampoSelect from '../ui/CampoSelect.jsx';
import CampoArea from '../ui/CampoArea.jsx';
import Boton from '../ui/Boton.jsx';
import Alerta from '../ui/Alerta.jsx';
import DialogoConfirmacion from '../ui/DialogoConfirmacion.jsx';
import ResumenCredito from '../clientes/ResumenCredito.jsx';
import LineasPedido from './LineasPedido.jsx';
import ResumenPedido from './ResumenPedido.jsx';

const OBSERVACION_MAX = 255;
const POR_CODIGO = { CLIENTE_NO_ENCONTRADO: 'cliente_id' };
const CODIGOS_RECARGA = ['CLIENTE_INACTIVO', 'PRODUCTO_INACTIVO', 'CLIENTE_NO_ENCONTRADO', 'PRODUCTO_NO_ENCONTRADO'];

let contador = 0;
const nuevaLinea = () => ({ clave: `l${++contador}`, producto_id: '', cantidad: '' });

/**
 * Formulario de nuevo pedido (RF-25 a RF-28). Stock y crédito solo se avisan: decide el backend.
 * - tiendas / productos: ya filtrados a los ACTIVOS por la página.
 * - onRecargar(): vuelve a pedir las listas (tienda o producto inactivo, stock cambiado).
 */
export default function FormularioPedido({ tiendas, productos, clienteInicial = '', onRecargar }) {
  const navigate = useNavigate();
  const [clienteId, setClienteId] = useState(clienteInicial);
  const [tipoPago, setTipoPago] = useState('contado');
  const [lineas, setLineas] = useState(() => [nuevaLinea()]);
  const [observacion, setObservacion] = useState('');
  const [errores, setErrores] = useState({});
  const [errorGeneral, setErrorGeneral] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [confirmarSalida, setConfirmarSalida] = useState(false);
  const enviandoRef = useRef(false);
  const formRef = useRef(null);
  const alertaRef = useRef(null);
  // Destino del foco tras un error: { campo } o { alerta: true }; `n` fuerza el efecto aunque se repita.
  const [foco, setFoco] = useState(null);

  // El botón "Crear pedido" está abajo y la alerta arriba: tras un error se lleva la vista y el foco
  // al mensaje (o a la primera línea con error) para que se vea y lo lea el lector de pantalla.
  useEffect(() => {
    if (!foco) return;
    const reducido = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const comportamiento = reducido ? 'auto' : 'smooth';
    if (foco.alerta) {
      const alerta = alertaRef.current;
      alerta?.scrollIntoView({ behavior: comportamiento, block: 'center' });
      alerta?.focus({ preventScroll: true });
      return;
    }
    const form = formRef.current;
    const el = form?.querySelector(`[name="${foco.campo}"]`) ?? form?.querySelector('[name="lineas[0].producto_id"]');
    if (!el) return;
    (el.closest('.linea-pedido') ?? el).scrollIntoView({ behavior: comportamiento, block: 'center' });
    el.focus({ preventScroll: true });
  }, [foco]);

  const productosPorId = useMemo(() => new Map(productos.map((p) => [Number(p.id), p])), [productos]);
  const tienda = tiendas.find((t) => String(t.id) === String(clienteId)) ?? null;

  // Tras recargar las listas, se limpia lo que ya no está disponible.
  useEffect(() => {
    if (clienteId && !tiendas.some((t) => String(t.id) === String(clienteId))) setClienteId('');
    setLineas((ls) =>
      ls.map((l) => (l.producto_id !== '' && !productosPorId.has(Number(l.producto_id)) ? { ...l, producto_id: '' } : l)),
    );
  }, [tiendas, productosPorId]); // eslint-disable-line react-hooks/exhaustive-deps

  const subtotales = lineas.map((l) => {
    const p = productosPorId.get(Number(l.producto_id));
    if (!p) return null;
    const r = parsearCantidad(String(l.cantidad), { decimales: Boolean(p.permite_decimales) });
    return r.error ? null : subtotalLinea(r.valor, p.precio_venta);
  });
  const avisos = avisosPedido({ lineas, tipo_pago: tipoPago }, productosPorId, tienda);
  const hayProductos = lineas.some((l) => l.producto_id !== '');

  function limpiarError(...campos) {
    setErrores((er) => {
      if (!campos.some((c) => er[c])) return er;
      const copia = { ...er };
      for (const c of campos) delete copia[c];
      return copia;
    });
  }

  function cambiarLinea(clave, campo, valor) {
    const i = lineas.findIndex((l) => l.clave === clave);
    setLineas((ls) => ls.map((l) => (l.clave === clave ? { ...l, [campo]: valor } : l)));
    limpiarError(`lineas[${i}].${campo}`, 'lineas');
    if (campo === 'producto_id') limpiarError(`lineas[${i}].cantidad`);
  }

  function quitarLinea(clave) {
    // Los errores van por índice: al quitar una línea se limpian los de las líneas.
    setErrores((er) => Object.fromEntries(Object.entries(er).filter(([k]) => !k.startsWith('lineas'))));
    setLineas((ls) => {
      const resto = ls.filter((l) => l.clave !== clave);
      return resto.length ? resto : [nuevaLinea()];
    });
  }

  /** Lleva la vista al primer campo con error de `mapa`; sin campo y con `hayGeneral`, a la alerta. */
  function enfocar(mapa, hayGeneral = false) {
    const orden = ['cliente_id', 'tipo_pago', 'lineas', ...lineas.flatMap((_, i) => [`lineas[${i}].producto_id`, `lineas[${i}].cantidad`]), 'observacion'];
    const campo = orden.find((c) => mapa[c]);
    if (campo) setFoco({ campo, n: Date.now() });
    else if (hayGeneral) setFoco({ alerta: true, n: Date.now() });
  }

  async function enviar(e) {
    e.preventDefault();
    if (enviandoRef.current) return;
    setErrorGeneral('');
    const { errores: locales } = validarPedido({ cliente_id: clienteId, tipo_pago: tipoPago, lineas }, productosPorId);
    if (observacion.trim().length > OBSERVACION_MAX) locales.observacion = `La observación no puede superar ${OBSERVACION_MAX} caracteres.`;
    setErrores(locales);
    if (Object.keys(locales).length) return enfocar(locales);

    const cuerpo = {
      cliente_id: Number(clienteId),
      tipo_pago: tipoPago,
      lineas: lineas.map((l) => ({ producto_id: Number(l.producto_id), cantidad: aNumero(String(l.cantidad)) })),
    };
    if (observacion.trim()) cuerpo.observacion = observacion.trim();

    enviandoRef.current = true;
    setEnviando(true);
    try {
      const pedido = await crearPedido(cuerpo);
      const destino = pedido?.id ? `/pedidos/${pedido.id}` : '/pedidos';
      navigate(destino, { state: { aviso: `Pedido ${pedido?.numero ?? ''} creado.`.replace('  ', ' ') } });
    } catch (err) {
      enviandoRef.current = false;
      setEnviando(false);
      if (err.codigo === 'STOCK_INSUFICIENTE') {
        const porLinea = erroresDeLineas(err, lineas);
        setErrores(porLinea);
        setErrorGeneral(mensajeError(err));
        onRecargar?.();
        // Stock: la vista va a la primera línea con error (su "Disponible: N" se lee con el campo).
        enfocar(porLinea, true);
        return undefined;
      }
      const campos = [
        'cliente_id',
        'tipo_pago',
        'lineas',
        'observacion',
        ...lineas.flatMap((_, i) => [`lineas[${i}].producto_id`, `lineas[${i}].cantidad`]),
      ];
      const { porCampo, general } = clasificarError(err, campos, POR_CODIGO);
      setErrores(porCampo);
      setErrorGeneral(general);
      if (CODIGOS_RECARGA.includes(err.codigo)) onRecargar?.();
      // Crédito, sesión vencida, servidor caído…: el mensaje general manda; si no hay, el campo.
      if (general) setFoco({ alerta: true, n: Date.now() });
      else enfocar(porCampo);
    }
    return undefined;
  }

  function cancelar() {
    if (hayProductos) setConfirmarSalida(true);
    else navigate('/pedidos');
  }

  const errorTipoPago = errores.tipo_pago;
  const soloContado = tienda && Number(tienda.limite_credito) === 0;

  return (
    <form ref={formRef} onSubmit={enviar} noValidate aria-label="Nuevo pedido" className="pedido-nuevo">
      <div className="pedido-nuevo__principal">
        {errorGeneral && (
          <Alerta tipo="error" ref={alertaRef} tabIndex={-1} className="pedido-nuevo__alerta">
            {errorGeneral}
          </Alerta>
        )}
        <div className="tarjeta-pedido">
          <CampoSelect
            etiqueta="Tienda"
            name="cliente_id"
            value={String(clienteId)}
            onChange={(e) => {
              setClienteId(e.target.value);
              limpiarError('cliente_id');
            }}
            error={errores.cliente_id}
            disabled={enviando}
            opciones={[
              { valor: '', etiqueta: 'Seleccione una tienda…' },
              ...tiendas.map((t) => ({ valor: String(t.id), etiqueta: t.nombre })),
            ]}
          />
          <fieldset className="grupo-radios" aria-describedby={errorTipoPago ? 'error-tipo-pago' : soloContado ? 'ayuda-tipo-pago' : undefined}>
            <legend>Tipo de pago</legend>
            <div className="grupo-radios__opciones">
              {Object.entries(TIPOS_PAGO).map(([valor, etiqueta]) => (
                <label key={valor} className="grupo-radios__opcion">
                  <input
                    type="radio"
                    name="tipo_pago"
                    value={valor}
                    checked={tipoPago === valor}
                    disabled={enviando}
                    onChange={() => {
                      setTipoPago(valor);
                      limpiarError('tipo_pago');
                    }}
                  />
                  {etiqueta}
                </label>
              ))}
            </div>
            {soloContado && tipoPago === 'credito' && (
              <span id="ayuda-tipo-pago" className="campo__ayuda">
                Esta tienda no tiene crédito autorizado: el sistema rechazará un pedido a crédito.
              </span>
            )}
            {errorTipoPago && (
              <span id="error-tipo-pago" className="campo__error">
                {errorTipoPago}
              </span>
            )}
          </fieldset>
        </div>

        <div className="tarjeta-pedido">
          <LineasPedido
            lineas={lineas}
            productos={productos}
            subtotales={subtotales}
            errores={errores}
            error={errores.lineas}
            deshabilitado={enviando}
            onCambiar={cambiarLinea}
            onQuitar={quitarLinea}
            onAgregar={() => setLineas((ls) => [...ls, nuevaLinea()])}
          />
        </div>

        <div className="tarjeta-pedido">
          <CampoArea
            etiqueta="Observación (opcional)"
            name="observacion"
            value={observacion}
            onChange={(e) => {
              setObservacion(e.target.value);
              limpiarError('observacion');
            }}
            error={errores.observacion}
            maxLength={OBSERVACION_MAX}
            disabled={enviando}
          />
        </div>

        <div className="pedido-nuevo__pie">
          <Boton type="submit" cargando={enviando} textoCargando="Creando pedido…">
            Crear pedido
          </Boton>
          <Boton variante="secundario" onClick={cancelar} disabled={enviando}>
            Cancelar
          </Boton>
        </div>
      </div>

      <aside className="pedido-nuevo__lateral" aria-label="Resumen del pedido">
        {tienda && <ResumenCredito tienda={tienda} />}
        <ResumenPedido subtotales={subtotales} avisos={avisos} />
      </aside>

      {confirmarSalida && (
        <DialogoConfirmacion
          titulo="Descartar pedido"
          mensaje="Hay productos agregados que se perderán. ¿Desea salir sin crear el pedido?"
          textoConfirmar="Descartar y salir"
          peligro
          onConfirmar={() => navigate('/pedidos')}
          onCancelar={() => setConfirmarSalida(false)}
        />
      )}
    </form>
  );
}
