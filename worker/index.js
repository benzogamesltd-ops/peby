/* Вход: /api/* обслуживает биржа, остальное отдаётся как обычные файлы сайта */
import { Exchange } from './exchange.js';
export { Exchange };

export default {
  async fetch(req, env) {
    const u = new URL(req.url), ex = () => { const ns = env.LOCAL ? env.EX : env.EX.jurisdiction('eu'); return ns.get(ns.idFromName('main')); };   // данные хранятся в ЕС; LOCAL только для проверки на своём компьютере
    if (u.pathname === '/api/ws') {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
      const o = req.headers.get('Origin'); if (o && new URL(o).host !== u.host) return new Response('Forbidden', { status: 403 });
      return ex().fetch(req);
    }
    if (u.pathname === '/api/status' || u.pathname === '/api/market') return req.method === 'GET' ? ex().fetch(req) : new Response('Method not allowed', { status: 405 });
    return Response.json({ error: 'not_found' }, { status: 404 });
  }
};
