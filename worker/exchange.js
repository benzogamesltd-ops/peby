/* Durable Object: одна биржа на всех. Держит соединения, раз в секунду двигает рынок и рассылает цены.
   Когда на сайте никого нет, засыпает; при пробуждении проходит пропущенное время.
   IP-адреса не сохраняются: для защиты от наплыва счетов используется хеш со случайной солью, живущей только в памяти. */
import { DurableObject } from 'cloudflare:workers';
import { Core, API } from './core.js';
import { makeStore } from './store.js';
import { PEOPLE, NEWS, ITEMS } from './data.js';

const TICK_MS = 1000, SAVE_MS = 15000, STAT_MS = 20000, MAX_SOCKETS = 3000, PER_IP = 150, OPEN_PER_DAY = 40;   // запас для мобильных сетей, VPN и Tor, где много людей сидит за одним адресом
const P = x => Math.round(x * 1e4);

export class Exchange extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    this.core = new Core({ store: makeStore((q, ...a) => sql.exec(q, ...a).toArray()), people: PEOPLE, news: NEWS, items: ITEMS });
    this.core.online = new Set();
    this.core.boot();
    this.S = new Map(); this.timer = null; this.saved = this.stat = Date.now(); this.snapC = null; this.evN = 0;
    this.salt = crypto.randomUUID(); this.ips = new Map(); this.opens = new Map();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    for (const ws of ctx.getWebSockets()) { this.S.set(ws, this.session('')); try { ws.send('{"k":"re"}'); } catch { /* закрыт */ } }
    if (this.S.size) this.start();
  }
  session(ip) { return { ip, acc: null, key: null, sub: null, n: 0, w: 0 }; }
  start() { if (!this.timer) this.timer = setInterval(() => { try { this.tick(); } catch (e) { console.error('tick', e && (e.stack || e.code)); } }, TICK_MS); }
  stop() { clearInterval(this.timer); this.timer = null; this.core.advance(); this.core.save(true); this.wake(); }
  /* Будильник: планы автопокупки и чужие заявки исполняются, даже если сайт никто не открыл */
  wake() {
    const c = this.core; let t = c.nextPlan; if (c.books.some(b => b.b.length || b.a.length) || c.gd.some(g => g.size)) t = Math.min(t, Date.now() + 6e5);
    if (t < Infinity) this.ctx.storage.setAlarm(Math.max(Date.now() + 1000, t));
  }
  async alarm() { this.night(); }
  night() { this.core.advance(); this.core.save(true); if (!this.timer) this.wake(); }   // зовут будильник и ночное расписание из wrangler.jsonc

  async fetch(req) {
    const u = new URL(req.url), c = this.core;
    if (u.pathname === '/api/ws') {
      if (this.S.size >= MAX_SOCKETS) return new Response('busy', { status: 503 });
      const ip = await this.ipHash(req), n = this.ips.get(ip) || 0; if (n >= PER_IP) return new Response('too many', { status: 429 });
      const [client, server] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(server);
      this.ips.set(ip, n + 1); this.S.set(server, this.session(ip)); this.start();
      return new Response(null, { status: 101, webSocket: client });
    }
    c.advance(); const h = { 'Cache-Control': 'public, max-age=5', 'Access-Control-Allow-Origin': '*' };
    if (u.pathname === '/api/market') return Response.json(this.full(), { headers: h });
    return Response.json({ ok: true, time: new Date(c.m.t).toISOString(), opened: new Date(c.m.open).toISOString(), tokens: c.m.ids.filter((_, i) => c.m.meta[i]).length, accounts: c.A.size, online: this.S.size, index: +(c.m.M[120] * 1000).toFixed(2), region: this.ctx.id.jurisdiction || 'auto' }, { headers: h });
  }
  async ipHash(req) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(this.salt + (req.headers.get('CF-Connecting-IP') || ''))); return btoa(String.fromCharCode(...new Uint8Array(b).slice(0, 9))); }

  full() { const c = this.core; c.onNow = this.S.size; if (!this.snapC || c.m.t - this.snapC.t > 4000) this.snapC = c.snap(true); return this.snapC; }
  send(ws, o) { try { ws.send(typeof o === 'string' ? o : JSON.stringify(o)); } catch { this.drop(ws); } }

  tick() {
    const c = this.core, now = Date.now(); if (!this.S.size) return this.stop();
    c.online = new Set([...this.S.values()].map(s => s.acc).filter(Boolean)); c.onNow = this.S.size; c.advance();
    const m = c.m, n = m.ids.length, px = new Array(n + 8); for (let i = 0; i < n; i++) px[i] = P(m.M[i]); for (let k = 0; k < 8; k++) px[n + k] = P(m.M[120 + k]);
    const msg = { k: 't', t: m.t, p: px }; if (c.evNew) { c.evNew = false; const last = this.evT || 0; msg.e = c.ev.filter(e => e[0] > last || !this.evT).slice(-10); this.evT = m.t; if (c.duel) msg.d = [c.duel.na, c.duel.nb]; }
    let base = JSON.stringify(msg); const book = new Map();
    let stat = null; if (now - this.stat >= STAT_MS) { this.stat = now; stat = JSON.stringify({ k: 's', ...c.snap(false) }); }
    for (const [ws, s] of this.S) {
      this.send(ws, base); if (stat) this.send(ws, stat);
      if (s.sub != null) { let b = book.get(s.sub); if (!b) { const [x, y] = c.rests(s.sub); b = JSON.stringify({ k: 'b', s: m.ids[s.sub], m: m.M[s.sub], b: x, a: y, r: m.tape[s.sub].filter(z => z[0] > m.t - 2500 && z[0] <= m.t).slice(-12) }); book.set(s.sub, b); } this.send(ws, b); }
    }
    this.pushMe();
    if (now - this.saved >= SAVE_MS) { this.saved = now; c.save(); } else c.flush();
  }
  pushMe(skip) {                                           // изменения счёта уходят всем его вкладкам
    const c = this.core; if (!c.note.size) return; const ids = c.note; c.note = new Set();
    for (const [ws, s] of this.S) if (s.acc && ids.has(s.acc) && ws !== skip) { const me = c.mePush(s.acc); if (me) this.send(ws, { k: 'me', me }); }
  }

  async webSocketMessage(ws, raw) {
    let s = this.S.get(ws); if (!s) { s = this.session(''); this.S.set(ws, s); this.start(); }
    const now = Date.now(); if (now - s.w > 5000) { s.w = now; s.n = 0; } if (++s.n > 40) return ws.close(1008, 'rate');
    if (typeof raw !== 'string' || raw.length > 4000) return; let q; try { q = JSON.parse(raw); } catch { return; }
    const c = this.core, i = q.i; if (!q || typeof q.m !== 'string') return;
    try {
      c.advance(); let r;
      if (q.m === 'hi') { r = { v: 1, snap: this.full() }; if (q.key) try { Object.assign(r, await API.auth(c, s, { key: q.key })); } catch (e) { r.er = e.code || 'bad_key'; } }
      else if (q.m === 'hb') r = 1;
      else {
        const f = Object.hasOwn(API, q.m) && API[q.m]; if (!f) throw { code: 'bad' };
        if (q.m === 'open') { const d = Math.floor(now / 864e5), k = s.ip + d, n = this.opens.get(k) || 0; if (n >= OPEN_PER_DAY) throw { code: 'many_accounts' }; if (this.opens.size > 5000) this.opens.clear(); this.opens.set(k, n + 1); }
        r = await f(c, s, q);
      }
      c.flush(); const o = { i, ok: r ?? {} }; if (s.acc && c.note.has(s.acc)) o.me = c.mePush(s.acc);
      this.send(ws, o); this.pushMe(o.me ? ws : null);
    } catch (e) {
      c.flush(); if (!e || !e.code) console.error('call', q.m, e && (e.stack || String(e)));
      this.send(ws, { i, er: (e && e.code) || 'fail', a: (e && e.args) || [] }); this.pushMe(null);
    }
  }
  drop(ws) { const s = this.S.get(ws); if (!s) return; this.S.delete(ws); const n = (this.ips.get(s.ip) || 1) - 1; if (n > 0) this.ips.set(s.ip, n); else this.ips.delete(s.ip); if (!this.S.size && this.timer) this.stop(); }
  webSocketClose(ws) { this.drop(ws); }
  webSocketError(ws) { this.drop(ws); }
}
