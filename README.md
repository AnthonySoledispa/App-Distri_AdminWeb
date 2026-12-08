# DistriGO – Panel web de administración (AdminWeb)

Panel web del **administrador** de DistriGO. Módulo 1 (Autenticación y usuarios, RF-01 a RF-08): inicio de sesión, cierre de sesión, control de inactividad y gestión de usuarios (listar, filtrar, crear, editar, activar y desactivar). Módulo 2 (Productos e inventario, RF-09 a RF-19): productos, categorías, unidades, entradas, ajustes, lotes y caducidad, movimientos y alertas. Módulo 3 (Clientes, RF-20 a RF-24): tiendas, rutas de reparto, crédito y historial de compras. Módulo 4 (Pedidos, RF-25 a RF-31): alta, lista, ficha y cancelación. Módulo 5 (Despachos y rutas, RF-32 a RF-38): días de visita, asignación de repartidores, despacho y nota de entrega en PDF. Módulo 6 (Ventas y cobros, RF-39 a RF-43): cuentas por cobrar, cuenta de cada tienda, lista de pagos, abonos a crédito y anulación de abonos. Módulo 7 (Reportes, RF-45 a RF-50): panel de inicio, reportes de ventas, más vendidos, stock y cuentas por cobrar con PDF, y plazo de pago por tienda.

Stack: React 19 + Vite 8 (JavaScript) y react-router 7. Diseño propio con CSS y variables, sin frameworks de UI. Toda la lógica y los permisos viven en el backend; este panel solo consume su API REST.

## Requisitos

- Node.js 22.12 o superior (probado con 22.15) y npm.
- Backend `App_DistriGo_Backen` en marcha en `http://localhost:3000` (con MySQL y al menos un administrador creado). Para Productos e inventario, el backend debe tener ejecutado el script `02_schema_modulo2.sql` (tablas de productos, lotes y movimientos); para Tiendas, el script del Módulo 3 (tablas `rutas` y `clientes`) y el backend en la rama del Módulo 3.
- Para las pruebas e2e: Google Chrome y Microsoft Edge instalados (no se descargan navegadores).

## Instalación

```bash
npm install
cp .env.example .env     # en PowerShell: Copy-Item .env.example .env
```

Variables de `.env` (el archivo no se versiona):

| Variable | Descripción | Valor por defecto |
|---|---|---|
| `VITE_API_URL` | URL base de la API, sin barra final | `http://localhost:3000/api` |

> Las variables `VITE_*` quedan dentro del código publicado. Nunca coloque claves ni contraseñas en este archivo.

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo en http://localhost:5173 |
| `npm run build` | Genera la versión de producción en `dist/` |
| `npm run preview` | Sirve `dist/` en http://localhost:5173 |
| `npm test` | Pruebas unitarias (vitest) |
| `npm run test:e2e` | Pruebas e2e (Playwright, Chrome y Edge) en entorno aislado (backend :3100 y panel :5174) |

El puerto **5173 es obligatorio** (`strictPort`): el backend solo admite CORS desde `http://localhost:5173`. Si está ocupado, libérelo en lugar de cambiar de puerto.

## Pruebas

- **Unitarias** (`tests/unit`): cliente HTTP, validaciones (usuarios, inventario y clientes), formato, alertas, mensajes de error y archivo del comprobante (`comprobantes.test.js`, U37) y reportes (`reportes.test.js`, U38). Corren en entorno `node`.
- **E2E** (`tests/e2e`): Playwright levanta su propio entorno aislado: una instancia del backend (`node src/server.js` en `../App_DistriGo_Backen`, puerto 3100, `LOGIN_MAX_INTENTOS=1000`, CORS para `http://localhost:5174`; el resto sale del `.env` del backend, que debe tener MySQL disponible) y Vite en el puerto 5174 apuntando a `http://localhost:3100/api`. No usa ni afecta al backend de :3000 ni al `npm run dev` de :5173, pero los puertos 3100 y 5174 deben estar libres. La URL de la API para las ayudas de prueba se puede cambiar con `E2E_API_URL` (por defecto `http://localhost:3100/api`).
  - Las credenciales se leen de variables de entorno `E2E_ADMIN_CORREO`, `E2E_ADMIN_CONTRASENA`, `E2E_ADMIN_NOMBRE` y `E2E_REPARTIDOR_*`. Si faltan, se leen `TEST_ADMIN_*` y `TEST_REPARTIDOR_*` del `.env` del backend (`../App_DistriGo_Backen/.env`). Nunca se imprimen.
  - Como el backend de pruebas es propio y con el límite de logins elevado, repetir la suite no produce 429.
  - Las pruebas del Módulo 2 crean por la API sus propias unidades, categorías y productos (nombres con la marca `E2E`) y se borran al terminar la suite (`globalTeardown` ejecuta `node scripts/limpiar-datos-e2e.js` en el backend; si el script no existe, solo avisa); los lotes vencidos se simulan con `page.route` porque la API no admite registrar mercadería ya vencida. Se fija la zona horaria `America/Guayaquil` para que las fechas sean estables.
  - Las pruebas del Módulo 3 crean por la API rutas y tiendas con nombre `E2E ...`; el mismo `globalTeardown` las borra. El crédito excedido, el saldo pendiente, el historial paginado y los errores 503 se simulan con `page.route` porque hasta el Módulo 4 no existían pedidos ni pagos (en ese módulo el saldo era siempre 0 y el historial estaba vacío).
  - Las pruebas del Módulo 4 (`tests/e2e/pedidos.spec.js`, ayudas en `tests/e2e/datosPedidos.js`) crean por la API tiendas, productos y pedidos `E2E ...`; el mismo `globalTeardown` los borra. Los estados que la API no permite provocar (pedido despachado, 409 al cancelar, 503, listas largas) se simulan con `page.route`.
  - Las pruebas del Módulo 5 (`tests/e2e/despachos.spec.js` y `rutas.spec.js`, ayudas en `tests/e2e/datosDespachos.js`) crean por la API rutas, asignaciones, tiendas, productos y pedidos `E2E ...`, y un segundo repartidor fijo, **"E2E Repartidor Dos"** (`e2e.repartidor.dos@prueba.local`), que `segundoRepartidor()` crea (o reactiva) al empezar. Su contraseña se genera al azar (`randomBytes`) en cada creación y nunca está en el código. Al final, el `globalTeardown` lo borra junto con los demás usuarios de prueba si ya no tiene historial; si le queda alguno, lo deja **desactivado**. Los 409, 403 y 503 que no se pueden provocar de forma estable se simulan con `page.route`.
  - Las pruebas del Módulo 6 (`tests/e2e/cobros.spec.js`, ayudas en `tests/e2e/datosCobros.js`) crean por la API una ruta con el repartidor de prueba asignado hoy, una tienda, un producto y pedidos `E2E ...`, los despachan y el **repartidor de prueba confirma la entrega con su propio token** (login `movil`), como en la app. Un pedido **al contado** se confirma enviando su cobro por el total exacto, leído del pedido (el backend lo exige siempre). El `globalTeardown` borra primero los pagos de esos pedidos y luego lo demás. La lista larga de pagos y el 503 se simulan con `page.route`.
  - Las pruebas del archivo del comprobante (plan R2, `tests/e2e/comprobantes.spec.js`, W133 a W135) usan un **R2 simulado** (`tests/e2e/r2Simulado.js`, puerto **3199**, también debe estar libre) que Playwright levanta como un servidor más; el backend de pruebas recibe variables `R2_*` de prueba que apuntan a él (no son claves reales y pisan las del `.env`). El navegador sube de verdad con la URL firmada, el backend verifica el contenido real y "Ver comprobante" abre el archivo. Los fallos de subida se simulan con `page.route`. Sin internet ni cuenta de Cloudflare.
  - **Usuarios de prueba:** al terminar, el `globalTeardown` (script `limpiar-datos-e2e.js` del backend) borra los usuarios `e2e.%@prueba.local` que **no tengan historial** en ninguna tabla (ni pedidos, pagos o movimientos, ni haber creado una tienda o entregado un pedido: varias FK son `SET NULL` y borrarlos vaciaría ese dato). Las sesiones se borran en cascada. Las cuentas `TEST_ADMIN_*` / `TEST_REPARTIDOR_*` nunca se borran. Para ver qué borraría sin cambiar nada: `npm run limpiar:e2e -- --simular` en el backend.
  - **W15 es sensible al tiempo** (`tests/e2e/sesion.spec.js`): espera el cierre de sesión por inactividad y, con la máquina
    cargada, puede fallar (visto en msedge, 07/12/2026). Si falla sola, repítala con `npx playwright test --last-failed` antes de
    investigar.
  - Para correr un solo navegador: `npx playwright test --project=chrome` o `--project=msedge`; para un solo archivo, `npx playwright test --project=chrome tests/e2e/pedidos.spec.js`.
- **Cómo correrlas:** `npm test` (vitest, unitarias) y `npm run test:e2e` o `npx playwright test --project=chrome` (E2E; no requieren tener levantados el backend :3000 ni el panel :5173).
  - **Para la suite completa de E2E, deje encendida solo MariaDB (XAMPP)** y cierre el backend normal (:3000), el panel normal (`npm run dev`, :5173) y la app web del repartidor (:5175) si estaban abiertos. Playwright levanta sus propios servidores en :3100 y :5174; con los normales también encendidos, el equipo va más cargado y aparecieron `page.goto` que superaban los 30 s en pruebas distintas en cada corrida (con solo MariaDB encendida no pasó). No se suben los tiempos de espera: se libera el equipo.
  - Al terminar, vuelva a levantar el backend y el panel normales si los necesita.

## Productos e inventario (Módulo 2)

Sección **Productos** de la barra lateral, con subnavegación: Productos · Movimientos · Alertas · Categorías y unidades.

- **Productos:** lista con filtros en la URL (buscar por nombre o SKU, categoría, estado, solo stock bajo), alta, edición, activar/desactivar y eliminar (solo si no tiene movimientos, RB-05). El stock mostrado es el **vendible**; el stock vencido se señala aparte.
- **Entrada de mercadería:** ventana modal desde la lista, la ficha y las alertas. Pide lote y caducidad si la categoría los controla. No se admiten entradas a productos inactivos.
- **Ajustes:** disminuir (daño, pérdida, merma, caducidad, corrección, otro) o aumentar (solo corrección y otro), con observación obligatoria en corrección y otro.
- **Ficha del producto:** datos, stock vendible, lotes con su estado (vigente, por vencer, vencido) e historial paginado de movimientos.
- **Alertas:** stock bajo, lotes por vencer (días editables con `?dias=`, 15 por defecto, sin guardarse) y lotes vencidos con la acción "Dar de baja". La barra lateral muestra el total de alertas junto a "Productos".
- **Categorías y unidades:** altas, ediciones y estado. La casilla "Controlar lotes y fecha de caducidad" es por categoría. Las unidades definen si admiten decimales (Litro) o solo enteros (Unidad, Caja, Paquete).
- Moneda en dólares (USD). Las fechas de negocio ('AAAA-MM-DD') se muestran sin conversión de zona horaria.
- Las reglas (stock, permisos, lotes) las aplica el backend; el panel solo valida para dar mejores mensajes.

## Tiendas y rutas (Módulo 3)

Sección **Tiendas** de la barra lateral, con subnavegación: Tiendas · Rutas (`/tiendas`, `/tiendas/rutas`). La sección "Rutas" de la barra (`/rutas`) es la de Rutas del día (ver Módulo 5); el CRUD de rutas está en `/tiendas/rutas`.

- **Tiendas:** lista con filtros en la URL (buscar por nombre, contacto, teléfono o ruta; ruta, incluida "Sin ruta"; estado), alta, edición y activar/desactivar. No hay botón Eliminar. La edición envía solo lo que cambió.
- **Teléfono:** celular `09XXXXXXXX` o fijo `0[2-7]XXXXXXX` de Ecuador; acepta espacios, guiones y +593. Se guarda normalizado y se muestra como `099 123 4567` o `02 234 5678`.
- **Crédito:** límite, saldo pendiente y crédito disponible en la lista y en la ficha (`0` = solo contado). Si el saldo supera el límite se muestra "Crédito excedido"; bajar el límite por debajo del saldo pide confirmación. El control del crédito en los pedidos (RB-02) lo hace el backend.
- **Rutas:** altas, ediciones y estado. Una ruta con tiendas activas no se desactiva. El enlace de la columna Tiendas abre la lista filtrada por esa ruta. Los días de visita se editan aquí (Módulo 5); los repartidores se asignan en `/rutas`.
- **Ficha de la tienda (`/tiendas/:id`):** datos, resumen de crédito e historial de compras paginado (20 por página, filtros Desde y Hasta) con enlace a cada pedido, y el botón "Nuevo pedido" (ver Módulo 4).

## Pedidos (Módulo 4)

Sección **Pedidos** de la barra lateral (solo administrador; el repartidor no puede entrar al panel y su token recibe 403 en la API).

- **Lista (`/pedidos`):** tabla con número, fecha, tienda, pago, estado, total y creado por. Filtros en la URL (estado, tienda —incluye las inactivas—, tipo de pago, desde y hasta; "Desde" posterior a "Hasta" avisa y no consulta) y paginación de 20. Botón "Nuevo pedido".
- **Nuevo pedido (`/pedidos/nuevo`):** página completa con tienda, tipo de pago (contado o crédito), observación y líneas de producto (cantidad entera o decimal según la unidad). El total lo calcula el sistema; el panel solo muestra subtotales orientativos. La validación local evita enviar líneas vacías.
- **Stock y crédito:** el panel solo muestra avisos; decide el backend. Con stock insuficiente cada línea afectada muestra "Disponible: N"; con crédito insuficiente aparece una alerta con el crédito disponible y el monto. El error del envío se desplaza a la vista y recibe el foco.
- **Ficha (`/pedidos/:id`):** datos, líneas, total e historial de estados. "Cancelar pedido" exige motivo y solo está disponible mientras el pedido esté pendiente (un pedido despachado no se cancela; si el backend responde 409 se avisa y se recarga la ficha).
- **Desde la tienda:** la ficha de la tienda tiene "Nuevo pedido" (abre `/pedidos/nuevo?cliente_id=ID` con la tienda preseleccionada; en una tienda inactiva está deshabilitado y explica por qué), y el historial de compras enlaza a cada pedido. El saldo pendiente y el crédito disponible se actualizan con los pedidos a crédito.
- **Stock comprometido:** la ficha del producto muestra "Comprometido en pedidos" y "Disponible para pedidos" junto al stock vendible.

### Pruebas E2E de pedidos (`tests/e2e/pedidos.spec.js`)

| # | Qué comprueba | Liga |
|---|---|---|
| W83 | `/pedidos` sin sesión lleva al login y vuelve | RF-05 |
| W84 | Menú, títulos, columnas y "Nuevo pedido" | - |
| W85 | Pedido de contado con 2 líneas: subtotales y total, navega a la ficha | RF-25, RF-28 |
| W86 / W86b | Validación local sin POST / "Agregar producto" explicado y líneas vacías no se envían | RF-25 |
| W87 / W87b | Stock insuficiente: "Disponible: N" en la línea / la vista va a la primera línea con error | CA-03, TP-03 |
| W88 / W88b | Crédito sobre el límite: alerta sin crear pedido / la alerta queda a la vista y enfocada | CA-04, TP-04 |
| W89 / W89b | Crédito válido: saldo e historial en la tienda (`pedidos.spec.js`) / stock comprometido en el producto (`productos.spec.js`) | RF-23, RF-24, RF-26 |
| W90 | Cancelar sin motivo da error sin PATCH; con motivo el historial queda con 2 entradas | RB-06, RF-30, D9 |
| W91 / W91b | Despachado simulado sin Cancelar / 409 simulado cierra el diálogo y recarga | RB-06 |
| W92 / W92b | Filtros en URL y paginación / filtros iniciales y vacíos | RF-31 |
| W93 / W93b | `?cliente_id=` preselecciona (inactiva avisa) / "Nuevo pedido" desde la tienda | - |
| W94 | Pedido inexistente o id inválido | - |
| W95 | Repartidor: el panel no lo deja entrar y la API responde 403 `ACCESO_DENEGADO` en GET y POST `/pedidos` | CA-02, TP-02 |
| W96 / W96b | 503 simulado: Reintentar recupera la lista / el error del envío queda a la vista | RNF-05 |

### Pruebas manuales pendientes (Módulo 4)

Lista de comprobación para hacer a mano antes de cerrar el módulo:

- [ ] **M22** Teclado: crear un pedido solo con teclado (Tab, Enter, flechas en los selectores; agregar y quitar líneas).
- [ ] **M23** Lighthouse (accesibilidad y buenas prácticas) >= 90 en `/pedidos`, `/pedidos/nuevo` y `/pedidos/:id`.
- [ ] **M24** Anchos 768, 1024 y 1366 px: sin desbordes en la lista, el formulario y la ficha.
- [ ] **M25** Chrome, Edge y Firefox: crear, filtrar y cancelar un pedido.
- [ ] **M26** La lista y la ficha cargan en menos de 3 s.
- [ ] **M27** Consola del navegador sin errores ni avisos durante todo el flujo.

## Rutas y despachos (Módulo 5)

La sección **Rutas** de la barra lateral lleva a `/rutas`; el CRUD de rutas sigue en `/tiendas/rutas`. Solo administrador.

- **Rutas del día (`/rutas`):** elige una fecha (hoy por defecto, en la URL como `?fecha=`) y lista las **asignaciones del día** (las rutas que tienen repartidor para esa fecha, no todas las rutas activas) con su repartidor y el número de pedidos. Los filtros de fecha (campo, Hoy y Mañana) quedaron integrados en `AsignacionesPage` (no hay un componente `FiltrosAsignaciones` aparte). Permite **asignar** un repartidor a una ruta para esa fecha, **cambiarlo** o **quitarlo**. Una ruta solo tiene una asignación por fecha (la duplicada muestra el mensaje del backend); un mismo repartidor puede llevar varias rutas el mismo día. Si la ruta tiene días de visita y la fecha no coincide, aparece un aviso naranja que **no bloquea**. Quitar una asignación con pedidos despachados responde 409 y se explica.
- **Hoja de ruta (`/rutas/asignaciones/:id`):** datos de la asignación (ruta, "Repartidor asignado", fecha) y los pedidos que lleva, con enlace a cada pedido. Cada fila entregada muestra "Entregado por <repartidor>, dd/mm/aaaa HH:MM" (quien entregó, aunque la ruta se haya reasignado después; D3). En la ficha del pedido la sección Despacho rotula "Entregado por" si el pedido está entregado y "Repartidor" en otro caso.
- **Días de visita (`/tiendas/rutas`):** al crear o editar una ruta se marcan los días de la semana (opcional). La tabla los muestra; la edición envía solo lo que cambió. Una ruta con asignaciones de hoy en adelante no se desactiva (409 `RUTA_CON_ASIGNACIONES`).
- **Despacho (`/pedidos/:id`):** si el pedido está pendiente, "Despachar" abre un diálogo con ruta (la de la tienda por defecto), fecha (hoy), el repartidor asignado y el resumen de líneas. Sin repartidor para esa ruta y fecha, avisa y enlaza a `/rutas?fecha=`. Si tiene éxito: "Pedido despachado. Nota NE-xxxxxx generada."; con stock insuficiente muestra "Disponible: N" por línea y no cambia nada. El stock lo descuenta el backend.
- **Nota de entrega:** "Nota de entrega (PDF)" en la ficha del pedido despachado descarga `NE-xxxxxx.pdf`. El historial de estados muestra la nota del despacho.
- **Hora de Ecuador:** las fechas de negocio ('AAAA-MM-DD'), como la fecha de la asignación y "hoy" del selector y del diálogo, se calculan y muestran en `America/Guayaquil`, sin desfase por la zona del navegador. Lo mismo vale para las fechas con hora de todo el panel (historial de estados, compras, movimientos, último acceso): `formatearFecha` y `hoyLocalISO` (`src/utils/formato.js`) usan `America/Guayaquil`. `sumarDias` está en `src/utils/despachos.js`.

### Pruebas E2E del Módulo 5

| # | Qué comprueba | Archivo |
|---|---|---|
| W97 | `/rutas` sin sesión lleva al login y vuelve | `despachos.spec.js` |
| W98 | Ruta con días de visita: la tabla los muestra, se editan y se conservan | `rutas.spec.js` |
| W99 | Asignar un repartidor; la duplicada muestra el mensaje | `despachos.spec.js` |
| W100 | Aviso de día no coincidente sin bloquear | `despachos.spec.js` |
| W101 | Despachar baja el stock exactamente, queda Despachado y el historial lo registra (CA-05, TP-05) | `despachos.spec.js` |
| W102 | Sin repartidor asignado: mensaje y enlace; el backend responde 409 | `despachos.spec.js` |
| W103 | STOCK_INSUFICIENTE al despachar: "Disponible: N" por línea | `despachos.spec.js` |
| W104 | Descarga de la nota `NE-xxxxxx.pdf` (RF-38) y NOTA_NO_DISPONIBLE | `despachos.spec.js` |
| W105 | Cambiar el repartidor y quitar con pedidos (409) o sin ellos | `despachos.spec.js` |
| W106 | Ficha de la asignación con sus pedidos | `despachos.spec.js` |
| W107 | Desactivar una ruta con asignación futura da 409 | `rutas.spec.js` |
| W108 | Token de repartidor en `/asignaciones` da 403 (CA-02) | `despachos.spec.js` |
| W109 | 503 en `/rutas`: Reintentar recupera | `despachos.spec.js` |
| W110 | De un pedido inexistente a uno válido sin recargar | `despachos.spec.js` |
| W111 | D3: R1 entrega, la ruta pasa a R2; ficha ("Entregado por"/"Repartidor"), hoja de ruta y nota PDF (el texto se descomprime con `zlib`) | `despachos.spec.js` |
| W112 | D5: despachar a una tienda inactiva muestra CLIENTE_INACTIVO y el pedido sigue pendiente | `despachos.spec.js` |
| W113 | D13: repartidor de la asignación inactivo: aviso y 409 REPARTIDOR_INACTIVO (se reactiva al final) | `despachos.spec.js` |
| W114 | 401 SESION_EXPIRADA en la descarga del PDF lleva al login | `despachos.spec.js` |
| W115 | Con el navegador en `Asia/Tokyo`: Hoy/Mañana, historial y "Despachado el" en hora de Ecuador | `despachos.spec.js` |
| W116 | Foco inicial en los diálogos, Escape devuelve el foco y, si el botón desaparece, va al encabezado | `despachos.spec.js` |
| W117 | Errores de campo del servidor llevan el foco al campo (cambiar repartidor y ruta del despacho) | `despachos.spec.js` |
| W118 | Estilo de Hoy/Mañana seleccionado y el formulario abre con hoy si el filtro es una fecha pasada | `despachos.spec.js` |

W111 se actualizó en el Módulo 6: la entrega al contado se confirma con `cobro: { monto: <total del pedido>, metodo: 'efectivo' }`.

### Pruebas manuales pendientes (Módulo 5)

Para hacer a mano por el usuario:

- [ ] **M28** Teclado en los diálogos de asignar y despachar: Tab, Shift+Tab, Enter y Esc; el foco queda dentro y vuelve al botón que lo abrió.
- [ ] **M29** Chrome, Edge y Firefox: asignar un repartidor, despachar un pedido y descargar la nota.
- [ ] **M30** Abrir el PDF descargado en el visor: tildes y eñes correctas y total igual al del pedido.
- [ ] **M31** `/rutas`, la hoja de ruta y la ficha del pedido cargan en menos de 3 s.

## Ventas y cobros (Módulo 6)

La sección **Cobros** de la barra lateral lleva a `/cobros`, con subnavegación: Cuentas por cobrar · Pagos. Solo administrador.

- **Cuentas por cobrar (`/cobros`, RF-43):** tarjetas con el total por cobrar, lo exigible y las tiendas con saldo. Filtros en la URL: buscar, ruta, estado de la tienda, orden y "Incluir tiendas sin saldo". La tabla muestra saldo pendiente, exigible (ya entregado), por entregar, crédito disponible ("Crédito excedido"), antigüedad y último pago.
- **Cuenta de la tienda (`/cobros/tiendas/:id`, RF-41):** desglose de la deuda, crédito, pedidos con saldo y los 10 pagos más recientes ("Ver todos los pagos" abre la lista filtrada por la tienda). Un pedido a crédito solo admite abonos **entregado** (D3); los pendientes o despachados llevan la nota "Se podrá abonar al entregarse". Tienda inexistente: "Tienda no encontrada." con "Volver a cobros".
- **Pagos (`/cobros/pagos`, RNF-03):** todos los cobros, contado y abonos, también los anulados (tachados, con el motivo). Al entrar sin filtros se fijan los **últimos 30 días**; filtros de tienda, cobrado por, tipo, método y estado; paginación de 20 y "Total cobrado (válido)". Un rango con "Desde" posterior a "Hasta" o de más de 366 días se avisa sin consultar.
- **Registrar abono (RF-40 a RF-42):** desde la cuenta de la tienda o la sección **Cobro** de la ficha del pedido. El monto solo admite números (coma o punto, 2 decimales, 13 caracteres) al escribir y al pegar; con más de un separador ("1.234,50") el campo no cambia y avisa. "Saldo completo" llena el saldo. Fecha entre el día de la entrega (hora de Ecuador) y hoy. Con Transferencia el comprobante es obligatorio. Un abono mayor que el saldo lo bloquea el panel; si otro cobro se adelanta, el 409 muestra el **saldo actual** y la página se recarga. Mientras se envía, el diálogo no se cierra ni se envía dos veces.
- **Archivo del comprobante (plan R2):** con Transferencia, el diálogo de abono permite adjuntar (opcional) la foto o el PDF del comprobante: JPG, PNG o PDF de hasta 5 MB. Al elegirlo se revisan tipo, tamaño y los primeros bytes (un archivo que no sirve se ve con "Quitar" y bloquea el registro hasta quitarlo o elegir otro). Al registrar, el panel pide al backend una URL firmada, sube el archivo **directo a R2** ("Subiendo comprobante…") y envía su llave con el abono; el backend verifica el contenido real. Si la subida falla, el archivo se conserva para reintentar; si el backend lo rechaza, el campo queda vacío. En las tablas de pagos (Pagos, cuenta de la tienda y ficha del pedido), los pagos con archivo muestran **"Ver comprobante"**, que abre el archivo en una pestaña nueva con un enlace que vence a los 5 minutos. Requiere el almacenamiento configurado en el backend: Cloudflare R2 o, en desarrollo, **SeaweedFS** en la PC (vea "Almacenamiento local sin Cloudflare" en el README del backend). Sin él, el abono con archivo avisa y se puede registrar sin archivo.
- **Anular un abono (D5):** motivo obligatorio (3 a 255). Los cobros **al contado no se anulan** (no muestran "Anular"). Un 409 (ya anulado) deja solo "Cerrar" y recarga.
- **Ficha del pedido:** sección **Cobro** con total, pagado, saldo (crédito) y todos sus pagos; al contado entregado muestra "Cobrado al contado el dd/mm/aaaa por {repartidor}". **Ficha de la tienda:** botón "Ver cuenta por cobrar".
- Toda regla de dinero se compara en centavos. El backend valida de nuevo y decide.

### Pruebas E2E del Módulo 6 (`tests/e2e/cobros.spec.js`)

| # | Qué comprueba | Liga |
|---|---|---|
| W119 | `/cobros` sin sesión lleva al login y vuelve | RF-05 |
| W120 | Cuentas por cobrar: la tienda E2E aparece con su saldo; el filtro de ruta funciona | RF-43 |
| W121 | Abono de 40 sobre 100: el saldo baja a 60 en la cuenta, la ficha de la tienda y el pedido | CA-07, RF-41 |
| W122 | Abono mayor que el saldo: lo bloquea el cliente; con el cliente forzado, el backend responde 409 `ABONO_EXCEDE_SALDO` y se muestra el saldo real | TP-06, RF-42 |
| W123 | Pedido a crédito despachado: sin botón de abono | D3 |
| W124 | Anular un abono con motivo: el saldo vuelve a subir y aparece "Anulado" en Pagos | D5, RNF-03 |
| W125 | Pago al contado de una entrega confirmada: sin "Anular" | D5 |
| W126 | Pagos: últimos 30 días, filtros, paginación y total válido (simulado) | RNF-03 |
| W126b | Con el reloj del navegador a las 20:00 de Ecuador (01:00 UTC del día siguiente), "hoy" del rango por defecto es el día de Ecuador; escribir una fecha no se revierte | RNF-03 |
| W126c | Las fechas escritas en Pagos se quedan en la URL, en los campos y en la consulta (no vuelven a los últimos 30 días), también al recargar | RNF-03 |
| W127 | Token de repartidor en `/pagos` y `/cuentas-por-cobrar` da 403 | CA-02 |
| W128 | 503 en `/cobros` y `/cobros/pagos`: Reintentar | RNF-05 |
| W129 | Del pedido al abono desde la sección Cobro (saldo completo) | RF-40 |
| W130 | "4a0,5x9" deja "40,59"; pegar "1.234,50" no cambia el campo y avisa; Transferencia sin comprobante: error sin petición | validaciones |
| W131 | Confirmar un pedido al contado **sin cobro** da 400 con el total y el pedido sigue despachado, sin pagos | D2 |
| W132 | Abono con fecha anterior a la entrega (backend real): 400 en `fecha_pago` con la fecha de la entrega; sin pagos y saldo igual | RF-41 |

### Pruebas manuales pendientes (Módulo 6)

Para hacer a mano por el usuario:

- [ ] **M32** Teclado y foco en los diálogos de abono y anulación: Tab, Shift+Tab, Enter y Esc.
- [ ] **M33** Chrome, Edge y Firefox: registrar un abono y anularlo.
- [ ] **M34** `/cobros`, la cuenta de una tienda y `/cobros/pagos` cargan en menos de 3 s.
- [ ] **M35** Montos con muchos decimales o pegados con coma de miles.

## Reportes (Módulo 7)

Requiere el backend del Módulo 7 y su script `database/08_plazo_credito.sql` (plazo de pago por tienda). Solo el administrador ve
reportes; el repartidor recibe 403 en la API.

- **Inicio** (`/`): cuatro tarjetas con `GET /api/reportes/inicio`: ventas de hoy (total y número de entregas), pedidos pendientes
  (y los que van en camino), stock bajo (los 5 más críticos) y total por cobrar (con lo exigible y lo vencido). Cada tarjeta lleva
  a su detalle; el botón "Actualizar" vuelve a pedir el resumen y debajo quedan los accesos rápidos a los módulos.
- **Reportes** (`/reportes`, en la barra lateral): pestañas **Ventas** (por tienda, producto o ruta), **Más vendidos**, **Stock actual**
  y **Cuentas por cobrar**, con roles ARIA (`tablist`/`tab`/`tabpanel`) y flechas, Inicio y Fin del teclado.
- **Filtros en la URL** (se pueden compartir y sobreviven a F5): `tipo`, `agrupar`, `desde`, `hasta`, `ruta_id`, `cliente_id`,
  `categoria_id`, `limite`, `criterio`, `estado`, `solo_bajo`, `buscar`. Sin fechas rige el mes actual hasta hoy. Atajos Hoy, Esta
  semana (de lunes a hoy), Este mes y Mes anterior, siempre con el día de Ecuador. El rango máximo es 366 días y no admite fechas
  futuras; los errores del backend salen junto a cada campo.
- **Totales** al pie de cada tabla, calculados por el backend en centavos (el panel no suma dinero con decimales).
- **Descargar PDF**: pide `/api/reportes/<reporte>/pdf` con el token y guarda el archivo con el nombre que manda el backend
  (`reporte-ventas-tienda-2026-12-01_2026-12-07.pdf`). El botón se bloquea mientras se genera y un fallo se avisa en pantalla.
- **Plazo de pago (D7-7 B):** campo "Plazo de pago (días)" al crear y editar una tienda (0 = sin plazo, máximo 90) y en su ficha de
  crédito. En Reportes > Cuentas por cobrar, en `/cobros` y en la cuenta de cada tienda aparece "Vence" y la etiqueta
  **Vencido hace N días**; el reporte trae además la antigüedad de la deuda exigible por tramos (sin plazo, al día, 1-15, 16-30 y más
  de 30 días) y el total vencido sale en el inicio. El vencimiento por pedido lo da `/api/reportes/cuentas-por-cobrar` (el
  `/api/cuentas-por-cobrar` del Módulo 6 no lo trae).

### Pruebas del Módulo 7

- `tests/unit/reportes.test.js` (Vitest, U38): atajos de fecha en zona de Ecuador (cambio de mes y de año), rango, armado de los
  filtros de cada pestaña, enlaces, totales en centavos, textos de vencimiento y plazo del formulario de tienda.
- `tests/e2e/reportes.spec.js` (Playwright, W136 a W148, CA-08): crea por la API una ruta con dos tiendas, entregas a crédito y al
  contado (totales conocidos: 3 pedidos, $30 contado, $150 crédito, $180) y comprueba el inicio, ventas por tienda/ruta/producto,
  más vendidos, stock, cuentas por cobrar, vencimientos, PDF (nombre, `%PDF` y contenido), permisos del repartidor, filtros, errores y
  el plazo de pago. Los vencidos se simulan con `page.route` porque la API no permite entregar en el pasado. Los datos `E2E` los borra
  el `globalTeardown`.
- **Manuales pendientes:** M36 comparar un reporte con pedidos contados a mano; M37 abrir el PDF e imprimirlo; M38 pantalla de
  1366x768 y zoom 200 %; M39 lector de pantalla en las tablas y las pestañas. (M32 a M35 son las del Módulo 6.)

## Avisos push al repartidor (plan Firebase)

Sin cambios en el panel: al **despachar** un pedido o al **asignar, cambiar o eliminar** una asignación en *Rutas del día*
(de hoy en adelante), el backend envía un aviso al teléfono del repartidor después de guardar. El panel responde igual
aunque el aviso falle o Firebase no esté configurado. Los avisos nunca llevan montos. La configuración está en el README del
backend ("Notificaciones push") y el comportamiento en el teléfono, en el README de la app.

## Estructura

```
src/
  assets/        logo reducido
  components/    layout/ (barra lateral, cabecera), ui/ (botones, campos, modal...), sesion/, usuarios/, inventario/, clientes/, pedidos/, despachos/, cobros/, reportes/
  context/       AuthContext (sesión, inactividad), AlertasInventarioContext (contador de alertas) y sus hooks
  hooks/         useAviso, useParametrosUrl
  pages/         Login, Inicio, Usuarios, Productos, Ficha de producto, Movimientos, Alertas, Categorías y unidades, Tiendas, Ficha de tienda, Rutas (CRUD), Rutas del día, Hoja de ruta, Pedidos, Nuevo pedido, Ficha de pedido, Cuentas por cobrar, Cuenta de la tienda, Pagos, Reportes, 404
  routes/        RutaProtegida, RutaPublica
  services/      api/ (cliente HTTP, auth, usuarios) y almacenSesion
  styles/        variables, base, layout, componentes, login, inventario, clientes
  utils/         mensajes de error, validaciones, formato
tests/           unit/ y e2e/
```

## Notas de diseño

- **Sesión:** el token JWT se guarda en `sessionStorage` (sobrevive a F5 y se borra al cerrar la pestaña). La contraseña nunca se guarda.
- **Inactividad:** el backend cierra la sesión tras 30 minutos sin peticiones. El panel avisa 60 segundos antes; ratón y teclado no renuevan la sesión, solo "Seguir conectado".
- **Pantalla mínima:** 768 px (tablet). Por debajo de 1024 px la barra lateral se abre con el botón "Menú".
- **Secciones:** las siete secciones de la barra lateral ya están activas (Reportes desde el Módulo 7).
- **Logo:** `src/assets/logo-distrigo.png` (320x320) y `public/favicon.png` (64x64) son reducciones del logo original de `Contexto/`.
- **Instalación de dependencias:** `vitest@5.1.0` falla en `npm install` desde cero por un error de resolución de peers de npm 11; el `package-lock.json` incluido evita el problema (use `npm ci` o `npm install` con el lock presente).
