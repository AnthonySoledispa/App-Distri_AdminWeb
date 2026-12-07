import { defineConfig } from '@playwright/test';
import { BUCKET_R2, PUERTO_R2 } from './tests/e2e/r2Simulado.js';

// Se usan los navegadores ya instalados (Chrome y Edge); no se descargan.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  globalTeardown: './tests/e2e/teardown.js',
  workers: 1,
  fullyParallel: false,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5174',
    locale: 'es-EC',
    timezoneId: 'America/Guayaquil', // fechas estables (zona del negocio)
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
  projects: [
    { name: 'chrome', use: { channel: 'chrome' } },
    { name: 'msedge', use: { channel: 'msedge' } },
  ],
  webServer: [
    {
      // Plan R2: R2 simulado (sin internet ni cuenta de Cloudflare) para el archivo del comprobante.
      command: 'node tests/e2e/r2Simulado.js',
      url: `http://127.0.0.1:${PUERTO_R2}/salud`,
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      // Backend propio de pruebas: no toca el que corre en :3000 ni su límite de logins.
      command: 'node src/server.js',
      cwd: '../App_DistriGo_Backen',
      url: 'http://127.0.0.1:3100/api/salud',
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        PUERTO: '3100',
        HOST: '127.0.0.1',
        LOGIN_MAX_INTENTOS: '1000',
        CORS_ORIGENES: 'http://localhost:5174',
        // Plan R2: apunta al R2 simulado. Valores de prueba (no son claves reales); pisan los del .env del backend.
        R2_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
        R2_ACCESS_KEY_ID: 'AKE2EPRUEBA',
        R2_SECRET_ACCESS_KEY: 'secreto-e2e-no-real',
        R2_BUCKET: BUCKET_R2,
        R2_ENDPOINT: `http://127.0.0.1:${PUERTO_R2}`,
      },
    },
    {
      command: 'npx vite --port 5174 --strictPort',
      url: 'http://localhost:5174',
      reuseExistingServer: false,
      timeout: 60_000,
      env: { VITE_API_URL: 'http://localhost:3100/api' },
    },
  ],
});
