/* Вход: /api/* обслуживает биржа, остальное отдаётся как обычные файлы сайта */
import { Exchange } from './exchange.js';
export { Exchange };

/* Биржа одна на всех, данные хранятся в ЕС. LOCAL включается только для проверки на своём компьютере */
const exchange = env => { const ns = env.LOCAL ? env.EX : env.EX.jurisdiction('eu'); return ns.get(ns.idFromName('main')); };

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.pathname === '/api/ws') {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
      const o = req.headers.get('Origin'); if (o && new URL(o).host !== u.host) return new Response('Forbidden', { status: 403 });
      return exchange(env).fetch(req);
    }
    if (u.pathname === '/api/status' || u.pathname === '/api/market') return req.method === 'GET' ? exchange(env).fetch(req) : new Response('Method not allowed', { status: 405 });
    return Response.json({ error: 'not_found' }, { status: 404 });
  },
  /* Раз в сутки биржа просыпается сама: закрывает день, матч и сезон, удаляет брошенные счета, даже если на сайт никто не заходил */
  async scheduled(_, env) { await exchange(env).night(); }
};
