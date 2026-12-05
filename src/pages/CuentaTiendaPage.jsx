import SubnavCobros from '../components/cobros/SubnavCobros.jsx';

// El título de la pestaña lo pone PanelLayout. Módulo 6 (RF-41, RF-43). P2 deja la ruta; los pedidos con saldo, los pagos y el abono llegan en P4.
export default function CuentaTiendaPage() {
  return (
    <>
      <SubnavCobros />
      <div className="pagina__encabezado">
        <p>Pedidos con saldo y pagos de la tienda.</p>
      </div>
    </>
  );
}
