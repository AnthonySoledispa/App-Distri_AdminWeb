// R2 simulado para las pruebas E2E del plan R2 (lo levanta playwright.config.js en 127.0.0.1:3199). Imita lo que usan
// el backend (HEAD, GET con Range, DELETE) y el navegador (PUT con la URL firmada, GET de lectura y su preflight CORS).
// No valida firmas: el backend real firma igual; aquí se prueba el flujo del panel de punta a punta sin internet.
// Extras solo de prueba: GET /salud y GET /_estado (llaves guardadas y llamadas, para las aserciones).
import http from 'node:http';

export const PUERTO_R2 = 3199;
export const BUCKET_R2 = 'distrigo-comprobantes-e2e';

const objetos = new Map(); // llave -> { cuerpo, tipo }
const llamadas = []; // 'METODO llave'
const CORS = {
  'Access-Control-Allow-Origin': 'http://localhost:5174',
  'Access-Control-Allow-Methods': 'PUT, GET',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Max-Age': '600',
};
const llaveDe = (url) => decodeURIComponent(url.split('?')[0].replace(`/${BUCKET_R2}/`, ''));

const servidor = http.createServer((req, res) => {
  const partes = [];
  req.on('data', (c) => partes.push(c));
  req.on('end', () => {
    if (req.url === '/salud') { res.writeHead(200); return res.end('ok'); }
    if (req.url === '/_estado') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ llaves: [...objetos.keys()], llamadas }));
    }
    if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
    const llave = llaveDe(req.url);
    llamadas.push(`${req.method} ${llave}`);
    const o = objetos.get(llave);
    if (req.method === 'PUT') {
      objetos.set(llave, { cuerpo: Buffer.concat(partes), tipo: req.headers['content-type'] });
      res.writeHead(200, { ...CORS, ETag: '"e2e"' }); return res.end();
    }
    if (req.method === 'DELETE') { objetos.delete(llave); res.writeHead(204); return res.end(); }
    if (!o) {
      res.writeHead(404, { ...CORS, 'Content-Type': 'application/xml' });
      return res.end(req.method === 'HEAD' ? undefined : '<Error><Code>NoSuchKey</Code></Error>');
    }
    if (req.method === 'HEAD') { res.writeHead(200, { 'Content-Length': o.cuerpo.length, 'Content-Type': o.tipo }); return res.end(); }
    if (req.method === 'GET') {
      const m = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range || '');
      if (!m) { res.writeHead(200, { ...CORS, 'Content-Type': o.tipo, 'Content-Length': o.cuerpo.length }); return res.end(o.cuerpo); }
      const desde = Number(m[1]);
      if (desde >= o.cuerpo.length) { res.writeHead(416, { 'Content-Type': 'application/xml' }); return res.end('<Error><Code>InvalidRange</Code></Error>'); }
      const trozo = o.cuerpo.subarray(desde, Number(m[2]) + 1);
      res.writeHead(206, { 'Content-Type': o.tipo, 'Content-Length': trozo.length, 'Content-Range': `bytes ${desde}-${desde + trozo.length - 1}/${o.cuerpo.length}` });
      return res.end(trozo);
    }
    res.writeHead(405); return res.end();
  });
});

if (process.argv[1] && process.argv[1].endsWith('r2Simulado.js')) {
  servidor.listen(PUERTO_R2, '127.0.0.1');
}
