/**
 * Ilustración de una ruta de reparto: la bodega y tres tiendas unidas por una
 * línea luminosa, con rutas secundarias, camiones y tarjetas flotantes.
 * Es decorativa (aria-hidden): el texto equivalente va fuera, en la página.
 */
const BODEGA = { x: 60, y: 280 };
const TIENDAS = [
  { x: 215, y: 175, etiqueta: 'Tienda 1', abajo: true },
  { x: 390, y: 235, etiqueta: 'Tienda 2', abajo: true },
  { x: 520, y: 95, etiqueta: 'Tienda 3', abajo: false },
];

const TRAZO = 'M60 280 C 130 280, 140 175, 215 175 S 320 250, 390 235 S 470 100, 520 95';

// Rutas secundarias, tenues, para dar la idea de una red de reparto.
const SECUNDARIAS = [
  'M215 175 C 260 125, 320 128, 360 150 S 425 188, 470 176',
  'M150 248 C 215 262, 255 300, 330 298 S 420 272, 455 296',
  'M60 280 C 88 236, 118 214, 152 206',
  'M390 235 C 420 262, 470 266, 500 252',
  'M270 128 L 300 96 L 345 82',
];
const PUNTOS = [
  [360, 150], [470, 176], [152, 206], [330, 298], [455, 296], [500, 252], [345, 82], [300, 96],
];

// Haz de luz que sube desde un punto (como un foco).
function Haz({ x, y, alto = 80, ancho = 22 }) {
  return (
    <polygon
      className="ruta__haz"
      points={`${x - 6},${y} ${x + 6},${y} ${x + ancho},${y - alto} ${x - ancho},${y - alto}`}
    />
  );
}

function Camion({ x, y, giro = 0, escala = 1 }) {
  return (
    <g className="ruta__camion" transform={`translate(${x} ${y}) rotate(${giro}) scale(${escala})`}>
      <rect x="0" y="0" width="24" height="16" rx="2" className="ruta__camion-caja" />
      <path d="M24 5 H32 L37 10.5 V16 H24 Z" className="ruta__camion-cabina" />
      <path d="M26 7 H31 L34 10.5 H26 Z" className="ruta__camion-vidrio" />
      <circle cx="7" cy="17" r="3" className="ruta__camion-rueda" />
      <circle cx="30" cy="17" r="3" className="ruta__camion-rueda" />
    </g>
  );
}

// Ícono de tienda (toldo, fachada y puerta) en una caja de 14 x 14.
function IconoTienda({ x, y }) {
  return (
    <g className="ruta__tienda" transform={`translate(${x} ${y})`}>
      <path d="M1 5 L2.5 1 H11.5 L13 5 Z" />
      <path d="M2 5 V13 H12 V5" />
      <path d="M5.5 13 V9 H8.5 V13" />
    </g>
  );
}

// Cajita con el nombre de la parada.
function Etiqueta({ x, y, texto, tienda = true }) {
  const ancho = tienda ? 84 : 64;
  return (
    <g className="ruta__parada" transform={`translate(${x} ${y})`}>
      <rect x={-ancho / 2} y="-13" width={ancho} height="26" rx="6" className="ruta__caja" />
      {tienda && <IconoTienda x={-ancho / 2 + 10} y={-7} />}
      <text className="ruta__etiqueta" x={tienda ? 9 : 0} y="4.5" textAnchor="middle">
        {texto}
      </text>
    </g>
  );
}

export default function RutaReparto({ className = '' }) {
  return (
    <svg
      className={`ruta ${className}`.trim()}
      viewBox="0 0 600 330"
      role="presentation"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <filter id="rr-brillo" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="4" result="difuso" />
          <feMerge>
            <feMergeNode in="difuso" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id="rr-halo" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
        <linearGradient id="rr-linea" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#4fc3ff" />
          <stop offset="1" stopColor="#2a7dff" />
        </linearGradient>
        <linearGradient id="rr-haz" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#4fc3ff" stopOpacity="0.45" />
          <stop offset="1" stopColor="#4fc3ff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Red secundaria */}
      {SECUNDARIAS.map((d) => (
        <path key={d} d={d} className="ruta__secundaria" />
      ))}
      {PUNTOS.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="2.5" className="ruta__nodo" />
      ))}

      {/* Haces de luz */}
      <Haz x={BODEGA.x} y={BODEGA.y - 18} alto={70} />
      <Haz x={TIENDAS[0].x} y={TIENDAS[0].y - 14} alto={78} />
      <Haz x={TIENDAS[1].x} y={TIENDAS[1].y - 14} alto={70} />
      <Haz x={155} y={112} alto={60} ancho={16} />

      {/* Tarjetas flotantes */}
      <g className="ruta__tarjeta">
        <rect x="118" y="80" width="76" height="30" rx="7" />
        <circle cx="134" cy="95" r="7" className="ruta__dona-fondo" />
        <circle cx="134" cy="95" r="7" className="ruta__dona" pathLength="100" />
        <rect x="147" y="89" width="38" height="4" rx="2" className="ruta__barra" />
        <rect x="147" y="97" width="26" height="4" rx="2" className="ruta__barra ruta__barra--tenue" />
      </g>
      <g className="ruta__tarjeta">
        <rect x="430" y="160" width="78" height="30" rx="7" />
        <polyline points="440,181 448,174 455,178 466,168" className="ruta__tendencia" />
        <path d="M462 167 H467 V172" className="ruta__tendencia" />
        <rect x="474" y="169" width="26" height="4" rx="2" className="ruta__barra" />
        <rect x="474" y="177" width="18" height="4" rx="2" className="ruta__barra ruta__barra--tenue" />
      </g>
      <g className="ruta__tarjeta">
        <rect x="532" y="214" width="38" height="44" rx="7" />
        <rect x="541" y="236" width="5" height="14" rx="1.5" className="ruta__barra" />
        <rect x="549" y="228" width="5" height="22" rx="1.5" className="ruta__barra" />
        <rect x="557" y="240" width="5" height="10" rx="1.5" className="ruta__barra ruta__barra--tenue" />
      </g>

      {/* Camiones */}
      <Camion x={262} y={118} giro={-18} />
      <Camion x={292} y={276} giro={-6} escala={1.05} />

      {/* Ruta principal: halo, línea y un punto de luz que la recorre */}
      <path className="ruta__halo" d={TRAZO} />
      <path className="ruta__linea" d={TRAZO} pathLength="1" />
      <circle r="4" className="ruta__viajero">
        <animateMotion dur="6s" repeatCount="indefinite" path={TRAZO} />
      </circle>

      {/* Bodega */}
      <g className="ruta__parada" style={{ '--i': 0 }} transform={`translate(${BODEGA.x} ${BODEGA.y})`}>
        <polygon points="0,-21 18.2,-10.5 18.2,10.5 0,21 -18.2,10.5 -18.2,-10.5" className="ruta__bodega-halo" />
        <polygon points="0,-19 16.5,-9.5 16.5,9.5 0,19 -16.5,9.5 -16.5,-9.5" className="ruta__bodega" />
        <path d="M-7 6 V-1.5 L0 -7 L7 -1.5 V6 Z M-2.5 6 V1 H2.5 V6" className="ruta__icono" />
      </g>
      <Etiqueta x={BODEGA.x} y={BODEGA.y + 36} texto="Bodega" tienda={false} />

      {/* Tiendas */}
      {TIENDAS.map((t, i) => (
        <g key={t.etiqueta}>
          <g className="ruta__parada" style={{ '--i': i + 1 }} transform={`translate(${t.x} ${t.y})`}>
            <circle r="17" className="ruta__aro" />
            <circle r="12" className="ruta__punto" />
            <text className="ruta__numero" textAnchor="middle" dy="4.5">
              {i + 1}
            </text>
          </g>
          <g style={{ '--i': i + 1 }} className="ruta__parada">
            <Etiqueta x={t.x} y={t.abajo ? t.y + 34 : t.y - 32} texto={t.etiqueta} />
          </g>
        </g>
      ))}
    </svg>
  );
}
