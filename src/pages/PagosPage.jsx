import SubnavCobros from '../components/cobros/SubnavCobros.jsx';

// El título de la pestaña lo pone PanelLayout. Módulo 6 (RNF-03). P2 deja la ruta y la navegación; la lista con filtros y paginación llega en P5.
export default function PagosPage() {
  return (
    <>
      <SubnavCobros />
      <div className="pagina__encabezado">
        <p>Registro de todos los cobros: contado al entregar y abonos a crédito, incluidos los anulados.</p>
      </div>
    </>
  );
}
