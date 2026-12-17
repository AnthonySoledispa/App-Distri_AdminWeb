import { NavLink } from 'react-router';

/** Subnavegación de la sección Cobros (pestañas como enlaces), igual que la de Tiendas. */
export default function SubnavCobros() {
  return (
    <nav className="subnav" aria-label="Secciones de cobros">
      <NavLink to="/cobros" end>
        Cuentas por cobrar
      </NavLink>
      <NavLink to="/cobros/pagos">Pagos</NavLink>
      <NavLink to="/cobros/repartidores">Pago a repartidores</NavLink>
    </nav>
  );
}
