import SubnavCobros from '../components/cobros/SubnavCobros.jsx';

// El título de la pestaña lo pone PanelLayout. Módulo 6 (RF-43). P2 deja la ruta y la navegación; la tabla, los filtros y el resumen llegan en P3.
export default function CuentasPorCobrarPage() {
  return (
    <>
      <SubnavCobros />
      <div className="pagina__encabezado">
        <p>Saldo pendiente de cada tienda, separado en lo ya entregado (exigible) y lo que falta entregar.</p>
      </div>
    </>
  );
}
