import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useAuth } from '../context/useAuth.js';
import { consumirFlash, leerFlash } from '../services/almacenSesion.js';
import { mensajeLogin } from '../utils/mensajesError.js';
import { validarCorreo } from '../utils/validacionesUsuario.js';
import logo from '../assets/logo-distrigo.png';
import Boton from '../components/ui/Boton.jsx';
import CampoTexto from '../components/ui/CampoTexto.jsx';
import Alerta from '../components/ui/Alerta.jsx';
import RutaReparto from '../components/ui/RutaReparto.jsx';

/** Ojo para mostrar la contraseña; tachado cuando ya se ve, para ofrecer ocultarla. */
function IconoOjo({ tachado }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      {tachado && <path d="M4 4l16 16" />}
    </svg>
  );
}

/** Sobre: ícono del campo de correo. */
function IconoCorreo() {
  return (
    <svg viewBox="0 0 24 24" focusable="false">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3.5 6.5l8.5 6.5 8.5-6.5" />
    </svg>
  );
}

/** Candado: ícono del campo de contraseña. */
function IconoCandado() {
  return (
    <svg viewBox="0 0 24 24" focusable="false">
      <rect x="5" y="10.5" width="14" height="10" rx="2" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
      <path d="M12 14.5v2.5" />
    </svg>
  );
}

export default function LoginPage() {
  const { iniciarSesion } = useAuth();
  const navigate = useNavigate();
  const ubicacion = useLocation();

  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [verContrasena, setVerContrasena] = useState(false);
  const [errores, setErrores] = useState({});
  const [errorGeneral, setErrorGeneral] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [flash] = useState(() => leerFlash());
  const [verFlash, setVerFlash] = useState(true);
  const refContrasena = useRef(null);
  const refCorreo = useRef(null);

  useEffect(() => {
    document.title = 'Iniciar sesión | DistriGO';
    if (flash) consumirFlash();
  }, [flash]);

  async function alEnviar(e) {
    e.preventDefault();
    if (enviando) return;

    const nuevos = {};
    if (correo.trim() === '') nuevos.correo = 'El correo es obligatorio.';
    else {
      const msg = validarCorreo(correo);
      if (msg) nuevos.correo = msg;
    }
    if (contrasena === '') nuevos.contrasena = 'La contraseña es obligatoria.';
    setErrores(nuevos);
    setErrorGeneral('');
    setVerFlash(false);
    if (nuevos.correo) return refCorreo.current?.focus();
    if (nuevos.contrasena) return refContrasena.current?.focus();

    setEnviando(true);
    try {
      await iniciarSesion(correo.trim(), contrasena);
      navigate(ubicacion.state?.desde || '/', { replace: true });
    } catch (err) {
      setErrorGeneral(mensajeLogin(err));
      setContrasena('');
      setVerContrasena(false);
      setEnviando(false);
      refContrasena.current?.focus();
    }
  }

  return (
    <main className="login">
      <section className="login__escena" aria-label="Presentación de DistriGO">
        <span className="login__destello" aria-hidden="true" />
        <p className="login__nombre">
          <span className="login__isotipo" aria-hidden="true">
            {/* Celular con lista, toldo de tienda, camión y trazo de velocidad (como el logo). */}
            <svg viewBox="0 0 48 40" focusable="false">
              {/* Celular */}
              <rect x="4" y="6" width="13" height="23" rx="2.5" transform="rotate(-10 10.5 17.5)" />
              <path d="M8 13.5 h5 M8.5 17.5 h5 M9 21.5 h3.5" transform="rotate(-10 10.5 17.5)" />
              {/* Toldo de tienda */}
              <path d="M17 13 Q 27 2 37 13 Z" />
              <path d="M22 13 Q 24.5 7 27 5 M32 13 Q 29.5 7 27 5" />
              <path d="M17 13 q 2.5 3 5 0 q 2.5 3 5 0 q 2.5 3 5 0 q 2.5 3 5 0" />
              {/* Camión */}
              <path d="M19 19 H33 V29 H19 Z" />
              <path d="M33 22 H39 L43 26 V29 H33" />
              <path d="M35 23.5 H38.5 L40.5 26 H35 Z" />
              <circle cx="24" cy="30.5" r="2.3" />
              <circle cx="38" cy="30.5" r="2.3" />
              {/* Trazo de velocidad */}
              <path d="M3 35 Q 24 31 46 35" />
            </svg>
          </span>
          Distri<span className="login__nombre-go">GO</span>
        </p>
        <div className="login__mensaje">
          <p className="login__lema">
            Gestiona, ordena, <span className="login__lema-resalte">distribuye.</span>
          </p>
          <p className="login__texto">
            Inventario, pedidos, rutas y cobros de su distribuidora en un solo lugar, desde la bodega hasta la
            última tienda.
          </p>
        </div>
        <RutaReparto className="login__ruta" />
      </section>

      <div className="login__lado">
        <div className="login__tarjeta">
          <div className="login__marca">
            <img src={logo} alt="Logotipo de DistriGO" width="132" height="132" />
            <h1>Panel de administración</h1>
            <p>Ingrese con su cuenta de administrador.</p>
          </div>

          {flash && verFlash && !errorGeneral && <Alerta tipo="info">{flash}</Alerta>}
          {errorGeneral && <Alerta tipo="error">{errorGeneral}</Alerta>}

          <form onSubmit={alEnviar} noValidate>
            <CampoTexto
              ref={refCorreo}
              etiqueta="Correo electrónico"
              icono={<IconoCorreo />}
              placeholder="ejemplo@distrigo.test"
              type="email"
              name="correo"
              autoComplete="username"
              value={correo}
              onChange={(e) => {
                setCorreo(e.target.value);
                if (errores.correo) setErrores((prev) => ({ ...prev, correo: undefined }));
              }}
              error={errores.correo}
              readOnly={enviando}
              maxLength={150}
            />
            <CampoTexto
              ref={refContrasena}
              etiqueta="Contraseña"
              icono={<IconoCandado />}
              placeholder="Mínimo 8 caracteres"
              type={verContrasena ? 'text' : 'password'}
              name="contrasena"
              autoComplete="current-password"
              value={contrasena}
              onChange={(e) => {
                setContrasena(e.target.value);
                if (errores.contrasena) setErrores((prev) => ({ ...prev, contrasena: undefined }));
              }}
              error={errores.contrasena}
              readOnly={enviando}
              className="campo--ojo"
              accion={
                <button
                  type="button"
                  className="campo__ojo"
                  onClick={() => setVerContrasena((v) => !v)}
                  aria-pressed={verContrasena}
                  aria-label={verContrasena ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  title={verContrasena ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  disabled={enviando}
                >
                  <IconoOjo tachado={verContrasena} />
                </button>
              }
            />
            <Boton type="submit" className="login__enviar" cargando={enviando} textoCargando="Ingresando…">
              Ingresar
            </Boton>
          </form>
        </div>
        <p className="login__pie">Acceso solo para administradores. Los repartidores usan la app móvil.</p>
      </div>
    </main>
  );
}
