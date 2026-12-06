// Limpieza final con el script del backend: borra los datos "E2E %" y, después, los usuarios de prueba
// (correo e2e.%@prueba.local) que no tengan historial. Las cuentas TEST_ADMIN / TEST_REPARTIDOR nunca se borran.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { API, admin } from './credenciales.js';
import { CORREO_SEGUNDO } from './datosDespachos.js';

// "E2E Repartidor Dos" lo borra el script si ya no tiene historial; si le queda alguno, aquí se deja desactivado.
// datosDespachos.segundoRepartidor() lo reactiva al empezar la siguiente ejecución.
async function desactivarSegundoRepartidor() {
  if (!admin.correo || !admin.contrasena) return;
  const cabeceras = { 'Content-Type': 'application/json' };
  const login = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: cabeceras,
    body: JSON.stringify({ correo: admin.correo, contrasena: admin.contrasena, cliente: 'web' }),
  });
  const token = (await login.json())?.data?.token;
  if (!token) return;
  const auth = { ...cabeceras, Authorization: `Bearer ${token}` };
  const lista = (await (await fetch(`${API}/usuarios`, { headers: auth })).json())?.data ?? [];
  const u = lista.find((x) => x.correo === CORREO_SEGUNDO);
  if (u && u.estado === 'activo') {
    await fetch(`${API}/usuarios/${u.id}/estado`, { method: 'PATCH', headers: auth, body: JSON.stringify({ estado: 'inactivo' }) });
  }
}

export default async function globalTeardown() {
  const cwd = resolve(process.cwd(), '../App_DistriGo_Backen');
  if (!existsSync(resolve(cwd, 'scripts/limpiar-datos-e2e.js'))) {
    console.warn('[teardown] No existe scripts/limpiar-datos-e2e.js en el backend: no se limpiaron los datos E2E.');
    return;
  }
  const r = spawnSync(process.execPath, ['scripts/limpiar-datos-e2e.js'], { cwd, encoding: 'utf8' });
  if (r.stdout) console.log(r.stdout.trim());
  if (r.stderr) console.warn(r.stderr.trim());
  if (r.status !== 0) console.warn(`[teardown] La limpieza terminó con código ${r.status}.`);
  try {
    await desactivarSegundoRepartidor();
  } catch {
    console.warn('[teardown] No se pudo desactivar a "E2E Repartidor Dos" (el servidor de pruebas ya no responde).');
  }
}
