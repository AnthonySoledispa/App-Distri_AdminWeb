import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { listarClientes } from '../services/api/clientes.js';
import { listarProductos } from '../services/api/productos.js';
import { mensajeError } from '../utils/mensajesError.js';
import Alerta from '../components/ui/Alerta.jsx';
import Boton from '../components/ui/Boton.jsx';
import Cargando from '../components/ui/Cargando.jsx';
import FormularioPedido from '../components/pedidos/FormularioPedido.jsx';

export default function NuevoPedidoPage() {
  const [params] = useSearchParams();
  const clienteParam = params.get('cliente_id') ?? '';
  const [datos, setDatos] = useState(null); // { tiendas, productos } solo activos
  const [error, setError] = useState('');
  const [avisoTienda, setAvisoTienda] = useState('');
  const primera = useRef(true);

  const cargar = useCallback(
    async (senal) => {
      try {
        const [clientes, productos] = await Promise.all([
          listarClientes({}, { signal: senal }),
          listarProductos({}, { signal: senal }),
        ]);
        const tiendas = (Array.isArray(clientes) ? clientes : []).filter((t) => t.estado === 'activo');
        const activos = (Array.isArray(productos) ? productos : []).filter((p) => p.estado === 'activo');
        if (primera.current && clienteParam && !tiendas.some((t) => String(t.id) === clienteParam)) {
          setAvisoTienda('La tienda indicada no existe o está inactiva. Seleccione otra tienda.');
        }
        primera.current = false;
        setError('');
        setDatos({ tiendas, productos: activos });
      } catch (e) {
        if (e?.name === 'AbortError') return;
        setError(mensajeError(e));
      }
    },
    [clienteParam],
  );

  useEffect(() => {
    const control = new AbortController();
    cargar(control.signal);
    return () => control.abort();
  }, [cargar]);

  const reintentar = () => {
    setError('');
    cargar();
  };

  const clienteInicial =
    datos && datos.tiendas.some((t) => String(t.id) === clienteParam) ? clienteParam : '';

  return (
    <>
      <div className="pagina__encabezado">
        <p>Registre un pedido de una tienda. El total, el stock y el crédito los valida el sistema al crear el pedido.</p>
        <div className="pagina__acciones">
          <Link to="/pedidos" className="boton boton--secundario">
            Volver a pedidos
          </Link>
        </div>
      </div>
      {avisoTienda && <Alerta tipo="aviso">{avisoTienda}</Alerta>}
      {datos ? (
        <>
          {datos.tiendas.length === 0 && <Alerta tipo="aviso">No hay tiendas activas. Cree o active una tienda para registrar pedidos.</Alerta>}
          {datos.productos.length === 0 && <Alerta tipo="aviso">No hay productos activos para agregar al pedido.</Alerta>}
          <FormularioPedido
            tiendas={datos.tiendas}
            productos={datos.productos}
            clienteInicial={clienteInicial}
            onRecargar={() => cargar()}
          />
        </>
      ) : error ? (
        <div className="tabla-caja estado-error">
          <Alerta tipo="error">{error}</Alerta>
          <Boton variante="secundario" onClick={reintentar}>
            Reintentar
          </Boton>
        </div>
      ) : (
        <Cargando texto="Cargando tiendas y productos…" />
      )}
    </>
  );
}
