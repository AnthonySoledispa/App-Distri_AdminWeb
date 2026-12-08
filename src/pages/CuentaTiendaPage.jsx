import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { obtenerCuenta } from '../services/api/cobros.js';
import { reporteCuentas } from '../services/api/reportes.js';
import { mapasVencimiento } from '../utils/reportes.js';
import { formatearMoneda } from '../utils/formato.js';
import { mensajeError } from '../utils/mensajesError.js';
import { etiquetaEstado } from '../utils/validacionesUsuario.js';
import { useAviso } from '../hooks/useAviso.js';
import Boton from '../components/ui/Boton.jsx';
import Alerta from '../components/ui/Alerta.jsx';
import Cargando from '../components/ui/Cargando.jsx';
import Insignia from '../components/ui/Insignia.jsx';
import SubnavCobros from '../components/cobros/SubnavCobros.jsx';
import ResumenCredito from '../components/clientes/ResumenCredito.jsx';
import TablaPedidosConSaldo from '../components/cobros/TablaPedidosConSaldo.jsx';
import TablaPagos from '../components/cobros/TablaPagos.jsx';
import DialogoAbono from '../components/cobros/DialogoAbono.jsx';
import DialogoAnularPago from '../components/cobros/DialogoAnularPago.jsx';

// Módulo 6, RF-41 y RF-43: cuenta de una tienda (crédito, desglose, pedidos con saldo y últimos pagos).
// El título de la pestaña lo pone PanelLayout. Desde aquí se registran abonos y se anulan (P6).

export default function CuentaTiendaPage() {
  const { id } = useParams();
  const idValido = /^[1-9]\d{0,9}$/.test(id);

  const [cuenta, setCuenta] = useState(null); // { tienda, resumen, pedidos, pagos_recientes }
  const [noExiste, setNoExiste] = useState(!idValido);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [recarga, setRecarga] = useState(0);
  const [vencimientos, setVencimientos] = useState(null); // Map pedido_id -> vencimiento (Módulo 7)
  const [abonando, setAbonando] = useState(null); // fila del pedido con el diálogo de abono abierto
  const [anulando, setAnulando] = useState(null); // pago con el diálogo de anulación abierto
  const { aviso, mostrarAviso } = useAviso();

  const recargar = useCallback(() => setRecarga((n) => n + 1), []);

  // Al cambiar de tienda se reinicia todo, también `noExiste` (lección W110 del M4/M5).
  useEffect(() => {
    setCuenta(null);
    setNoExiste(!idValido);
    setError('');
    setAbonando(null);
    setAnulando(null);
    setVencimientos(null);
  }, [id, idValido]);

  useEffect(() => {
    if (!idValido) return undefined;
    const control = new AbortController();
    setCargando(true);
    setError('');
    obtenerCuenta(id, { signal: control.signal })
      .then((c) => {
        setCuenta(c);
        setNoExiste(false);
        setCargando(false);
      })
      .catch((e) => {
        if (e?.name === 'AbortError') return;
        if (e.codigo === 'CLIENTE_NO_ENCONTRADO' || e.estado === 404) setNoExiste(true);
        else setError(mensajeError(e));
        setCargando(false);
      });
    return () => control.abort();
  }, [id, idValido, recarga]);

  // Vencimiento por pedido (D7-7 B): el reporte de cuentas filtrado por esta tienda (cliente_id), no por nombre.
  const tiendaCargada = Boolean(cuenta?.tienda);
  useEffect(() => {
    if (!tiendaCargada || !idValido) return undefined;
    const control = new AbortController();
    reporteCuentas({ cliente_id: id }, { signal: control.signal })
      .then((d) => {
        const mia = (d?.items ?? []).find((c) => String(c.cliente_id) === String(id));
        setVencimientos(mia ? mapasVencimiento({ items: [mia] }).porPedido : new Map());
      })
      .catch((e) => {
        if (e?.name !== 'AbortError') setVencimientos(null);
      });
    return () => control.abort();
  }, [tiendaCargada, idValido, id, recarga]);

  if (noExiste) {
    return (
      <>
        <SubnavCobros />
        <div className="tabla-caja estado-error">
          <Alerta tipo="error">Tienda no encontrada.</Alerta>
          <Link to="/cobros" className="boton boton--secundario">
            Volver a cobros
          </Link>
        </div>
      </>
    );
  }

  if (error && !cuenta) {
    return (
      <>
        <SubnavCobros />
        <div className="tabla-caja estado-error">
          <Alerta tipo="error">{error}</Alerta>
          <Boton variante="secundario" onClick={recargar}>
            Reintentar
          </Boton>
        </div>
      </>
    );
  }

  if (!cuenta) {
    return (
      <>
        <SubnavCobros />
        <div className="tabla-caja">
          <Cargando texto="Cargando cuenta de la tienda…" />
        </div>
      </>
    );
  }

  const { tienda: t, resumen, pedidos, pagos_recientes: pagos } = cuenta;
  const activo = t.estado === 'activo';

  return (
    <>
      <SubnavCobros />
      <div className="ficha-producto__cabecera">
        <div className="ficha-producto__titulo">
          <h2>{t.nombre}</h2>
          <Insignia variante={activo ? 'activo' : 'inactivo'}>{etiquetaEstado(t.estado)}</Insignia>
          {t.credito_excedido && <Insignia variante="credito-excedido">Crédito excedido</Insignia>}
        </div>
        <div className="pagina__acciones">
          <Link to="/cobros" className="boton boton--secundario">
            Volver a cobros
          </Link>
          <Link to={`/tiendas/${t.id}`} className="boton boton--secundario">
            Ver ficha de la tienda
          </Link>
        </div>
      </div>
      {error && <Alerta tipo="error">{error}</Alerta>}

      <div className="ficha-tienda" aria-busy={cargando || undefined}>
        <section className="ficha-producto ficha-tienda__datos" aria-labelledby="titulo-deuda">
          <h3 id="titulo-deuda">Deuda de la tienda</h3>
          <dl className="cuenta-tienda__desglose">
            <div>
              <dt>Exigible (ya entregado)</dt>
              <dd>{formatearMoneda(resumen.saldo_exigible)}</dd>
            </div>
            <div>
              <dt>Por entregar</dt>
              <dd>{formatearMoneda(resumen.saldo_por_entregar)}</dd>
            </div>
            <div>
              <dt>Pedidos con saldo</dt>
              <dd>{resumen.pedidos_con_saldo}</dd>
            </div>
          </dl>
        </section>
        <ResumenCredito tienda={t} />
      </div>

      <section className="seccion" aria-labelledby="titulo-pedidos-saldo">
        <div className="seccion__titulo">
          <h3 id="titulo-pedidos-saldo">Pedidos con saldo</h3>
        </div>
        <div className="tabla-caja">
          <TablaPedidosConSaldo pedidos={pedidos} ocupado={cargando} onAbonar={setAbonando} vencimientos={vencimientos} />
        </div>
      </section>

      <section className="seccion" aria-labelledby="titulo-pagos-recientes">
        <div className="seccion__titulo">
          <h3 id="titulo-pagos-recientes">Pagos recientes</h3>
          <Link to={`/cobros/pagos?cliente_id=${t.id}`} className="boton boton--enlace">
            Ver todos los pagos
          </Link>
        </div>
        <div className="tabla-caja">
          <TablaPagos
            pagos={pagos}
            ocupado={cargando}
            titulo="Pagos recientes de la tienda"
            vacioTexto="Esta tienda aún no tiene pagos registrados."
            onAnular={setAnulando}
          />
        </div>
      </section>

      {abonando && (
        <DialogoAbono
          pedido={abonando}
          tienda={t.nombre}
          onRegistrado={(m) => {
            setAbonando(null);
            mostrarAviso(m);
            recargar();
          }}
          onCambio={recargar}
          onCerrar={() => setAbonando(null)}
        />
      )}
      {anulando && (
        <DialogoAnularPago
          pago={anulando}
          onAnulado={(m) => {
            setAnulando(null);
            mostrarAviso(m);
            recargar();
          }}
          onCambio={recargar}
          onCerrar={() => setAnulando(null)}
        />
      )}
      {aviso && (
        <Alerta tipo={aviso.tipo} className="aviso-flotante">
          {aviso.texto}
        </Alerta>
      )}
    </>
  );
}
