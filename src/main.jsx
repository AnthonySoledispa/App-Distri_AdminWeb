import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles/variables.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/componentes.css';
import './styles/login.css';
import './styles/inventario.css';
import './styles/clientes.css';
import './styles/pedidos.css';
import './styles/despachos.css';
import './styles/cobros.css';
import './styles/reportes.css';
import './styles/mapa.css';

createRoot(document.getElementById('root')).render(<App />);
