import { describe, expect, it } from 'vitest';
import { erroresDeLineas } from '../../src/utils/pedidos.js';
import { CODIGOS_CLIENTES, CODIGOS_DESPACHOS, CODIGOS_INVENTARIO, CODIGOS_PEDIDOS, MENSAJES, mensajeError, mensajeLogin, mensajeSesionInvalida } from '../../src/utils/mensajesError.js';

describe('mensajes de login (U08)', () => {
  it('cada código tiene su texto', () => {
    expect(mensajeLogin({ estado: 401, codigo: 'CREDENCIALES_INVALIDAS' })).toBe('Correo o contraseña incorrectos.');
    expect(mensajeLogin({ estado: 403, codigo: 'USUARIO_INACTIVO' })).toBe('Usuario desactivado. Contacte al administrador.');
    expect(mensajeLogin({ estado: 403, codigo: 'CLIENTE_NO_PERMITIDO' })).toBe(MENSAJES.CLIENTE_NO_PERMITIDO);
    expect(mensajeLogin({ codigo: 'RED', estado: 0 })).toBe(MENSAJES.CONEXION);
    expect(mensajeLogin({ codigo: 'TIEMPO_AGOTADO', estado: 0 })).toBe(MENSAJES.CONEXION);
    expect(mensajeLogin({ estado: 503, codigo: 'BD_NO_DISPONIBLE' })).toBe(MENSAJES.SERVICIO_NO_DISPONIBLE);
    expect(mensajeLogin({ estado: 500, codigo: 'ERROR_INTERNO' })).toBe(MENSAJES.SERVICIO_NO_DISPONIBLE);
  });

  it('el 429 usa el mensaje del backend o, si falta, el texto propio', () => {
    expect(mensajeLogin({ estado: 429, codigo: 'DEMASIADOS_INTENTOS', mensaje: 'Intente en 15 minutos.' })).toBe(
      'Intente en 15 minutos.',
    );
    expect(mensajeLogin({ estado: 429, codigo: 'DEMASIADOS_INTENTOS' })).toBe(MENSAJES.DEMASIADOS_INTENTOS);
  });

  it('un código desconocido da el texto genérico', () => {
    expect(mensajeLogin({ estado: 418, codigo: 'RARO' })).toBe(MENSAJES.GENERICO);
    expect(mensajeError({ estado: 418, codigo: 'RARO' })).toBe(MENSAJES.GENERICO);
    expect(mensajeLogin(null)).toBe(MENSAJES.GENERICO);
  });
});

describe('mensajes dentro del panel', () => {
  it('traduce los códigos conocidos', () => {
    expect(mensajeError({ codigo: 'ACCESO_DENEGADO' })).toBe('No tiene permisos para realizar esta acción.');
    expect(mensajeError({ codigo: 'CORREO_DUPLICADO' })).toBe('Ya existe un usuario con ese correo.');
    expect(mensajeError({ codigo: 'USUARIO_NO_ENCONTRADO' })).toBe('El usuario ya no existe.');
    expect(mensajeError({ codigo: 'OPERACION_NO_PERMITIDA', mensaje: 'No puede desactivarse.' })).toBe(
      'No puede desactivarse.',
    );
    expect(mensajeError({ codigo: 'RED', estado: 0 })).toBe(MENSAJES.CONEXION);
  });
});

describe('mensaje al perder la sesión', () => {
  const minuto = 60_000;
  it('SESION_EXPIRADA tras superar la inactividad habla de inactividad', () => {
    const ahora = 100 * minuto;
    expect(
      mensajeSesionInvalida('SESION_EXPIRADA', { ultimaActividad: ahora - 31 * minuto, inactividadMinutos: 30, ahora }),
    ).toBe(MENSAJES.INACTIVIDAD);
  });

  it('SESION_EXPIRADA sin inactividad cumplida y otros códigos dan el mensaje de sesión cerrada', () => {
    const ahora = 100 * minuto;
    expect(
      mensajeSesionInvalida('SESION_EXPIRADA', { ultimaActividad: ahora - 2 * minuto, inactividadMinutos: 30, ahora }),
    ).toBe(MENSAJES.SESION_CERRADA);
    expect(mensajeSesionInvalida('SESION_CERRADA')).toBe(MENSAJES.SESION_CERRADA);
    expect(mensajeSesionInvalida('TOKEN_INVALIDO')).toBe(MENSAJES.SESION_CERRADA);
  });
});

describe('U15 mensajes del Módulo 2', () => {
  it('cada código nuevo tiene texto en español', () => {
    expect(CODIGOS_INVENTARIO.length).toBe(21);
    for (const codigo of CODIGOS_INVENTARIO) {
      const texto = mensajeError({ estado: 409, codigo });
      expect(texto, codigo).toBe(MENSAJES[codigo]);
      expect(texto, codigo).not.toBe(MENSAJES.GENERICO);
    }
    expect(mensajeError({ estado: 409, codigo: 'SKU_DUPLICADO' })).toBe('Ya existe un producto con ese SKU.');
  });

  it('STOCK_INSUFICIENTE incluye el disponible de detalles', () => {
    const e = { estado: 409, codigo: 'STOCK_INSUFICIENTE', mensaje: 'Stock insuficiente. Disponible: 4 caja.', detalles: { disponible: 4 } };
    expect(mensajeError(e)).toContain('Disponible: 4');
    expect(mensajeError({ ...e, detalles: null })).toBe('Stock insuficiente. Disponible: 4 caja.');
    expect(mensajeError({ estado: 409, codigo: 'STOCK_INSUFICIENTE' })).toBe(MENSAJES.STOCK_INSUFICIENTE);
  });

  it('M1: STOCK_INSUFICIENTE de un pedido muestra coma decimal y la unidad de la línea', () => {
    const e = {
      estado: 409,
      codigo: 'STOCK_INSUFICIENTE',
      detalles: { producto_id: 7, disponible: 2.5, lineas: [{ producto_id: 7, disponible: 2.5, unidad_abreviatura: 'kg' }] },
    };
    expect(mensajeError(e)).toBe('Stock insuficiente. Disponible: 2,5 kg.');
  });

  it('un código desconocido da el texto genérico', () => {
    expect(mensajeError({ estado: 409, codigo: 'NO_EXISTE_ESTE' })).toBe(MENSAJES.GENERICO);
  });
});

describe('U15 mensajes del Módulo 3', () => {
  it('cada código de clientes y rutas tiene texto en español', () => {
    expect(CODIGOS_CLIENTES.length).toBe(8);
    for (const codigo of CODIGOS_CLIENTES) {
      const texto = mensajeError({ estado: 409, codigo });
      expect(texto, codigo).toBe(MENSAJES[codigo]);
      expect(texto, codigo).not.toBe(MENSAJES.GENERICO);
    }
    expect(mensajeError({ estado: 404, codigo: 'CLIENTE_NO_ENCONTRADO' })).toBe('La tienda no existe.');
    expect(mensajeError({ estado: 409, codigo: 'RUTA_EN_USO' })).toContain('tiendas activas');
  });
});

describe('U15 mensajes del Módulo 4', () => {
  it('cada código de pedidos tiene texto en español', () => {
    expect(CODIGOS_PEDIDOS.length).toBe(3);
    for (const codigo of CODIGOS_PEDIDOS) {
      const texto = mensajeError({ estado: 409, codigo });
      expect(texto, codigo).toBe(MENSAJES[codigo]);
      expect(texto, codigo).not.toBe(MENSAJES.GENERICO);
    }
    expect(mensajeError({ estado: 404, codigo: 'PEDIDO_NO_ENCONTRADO' })).toBe('El pedido no existe.');
    expect(mensajeError({ estado: 409, codigo: 'PEDIDO_NO_CANCELABLE' })).toBe('Solo un pedido pendiente puede cancelarse.');
  });

  it('CREDITO_INSUFICIENTE muestra disponible y total con los detalles del backend', () => {
    const e = { estado: 409, codigo: 'CREDITO_INSUFICIENTE', detalles: { credito_disponible: 50, monto: 75.5 } };
    expect(mensajeError(e)).toBe('Crédito disponible: $50,00; total del pedido: $75,50.');
    expect(mensajeError({ estado: 409, codigo: 'CREDITO_INSUFICIENTE' })).toBe(MENSAJES.CREDITO_INSUFICIENTE);
  });

  it('PRODUCTO_INACTIVO usa el mensaje del pedido y conserva el texto de inventario', () => {
    const delPedido = {
      estado: 409,
      codigo: 'PRODUCTO_INACTIVO',
      mensaje: 'El producto Arroz está inactivo y no puede pedirse.',
      detalles: { producto_id: 4 },
    };
    expect(mensajeError(delPedido)).toBe('El producto Arroz está inactivo y no puede pedirse.');
    expect(mensajeError({ estado: 409, codigo: 'PRODUCTO_INACTIVO', mensaje: 'El producto esta inactivo: x' })).toBe(
      MENSAJES.PRODUCTO_INACTIVO,
    );
  });
});

describe('U29 mensajes del Módulo 5', () => {
  it('cada código de despachos tiene texto en español', () => {
    expect(CODIGOS_DESPACHOS.length).toBe(11);
    for (const codigo of CODIGOS_DESPACHOS) {
      const texto = mensajeError({ estado: 409, codigo });
      expect(texto, codigo).toBe(MENSAJES[codigo]);
      expect(texto, codigo).not.toBe(MENSAJES.GENERICO);
    }
    expect(mensajeError({ estado: 409, codigo: 'RUTA_SIN_REPARTIDOR' })).toBe('Esta ruta no tiene repartidor asignado para esa fecha.');
    expect(mensajeError({ estado: 409, codigo: 'PEDIDO_NO_DESPACHABLE' })).toBe('Solo un pedido pendiente puede despacharse.');
    expect(mensajeError({ estado: 409, codigo: 'NOTA_NO_DISPONIBLE' })).toBe(
      'La nota de entrega solo existe para pedidos despachados o entregados.',
    );
    expect(mensajeError({ estado: 409, codigo: 'ASIGNACION_DUPLICADA' })).toBe('Esa ruta ya tiene un repartidor asignado en esa fecha.');
    expect(mensajeError({ estado: 409, codigo: 'ASIGNACION_PASADA' })).toContain('día pasado');
  });

  it('CLIENTE_INACTIVO sigue con su texto', () => {
    expect(mensajeError({ estado: 409, codigo: 'CLIENTE_INACTIVO' })).toBe('La tienda está inactiva.');
  });

  it('STOCK_INSUFICIENTE del despacho muestra el disponible con la unidad', () => {
    const e = {
      estado: 409,
      codigo: 'STOCK_INSUFICIENTE',
      mensaje: 'Stock insuficiente. Disponible: 2.5 kg.',
      detalles: { producto_id: 7, disponible: 2.5, lineas: [{ producto_id: 7, disponible: 2.5, unidad_abreviatura: 'kg' }] },
    };
    expect(mensajeError(e)).toBe('Stock insuficiente. Disponible: 2,5 kg.');
    expect(erroresDeLineas(e, [{ producto_id: 3 }, { producto_id: 7 }])).toEqual({ 'lineas[1].cantidad': 'Disponible: 2,5 kg.' });
  });
});
