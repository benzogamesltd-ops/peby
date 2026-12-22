/* Биржа: счета, заявки, стопы, копирование, планы, сезоны, матч дня, голоса.
   Состояние живёт в памяти, каждое изменение счёта сразу пишется в базу (store).
   О человеке не хранится ничего: ни имени, ни почты, ни IP. Ключ счёта хранится только как хеш. */
import { TICK, SUPPLY, FEE, FEE_MAKER, halfSpread, basePrice } from '../app/ladder.js';
import { rankPeople, TOP, LAST, QUESTS, ACH_BONUS, BOTS, NICKS, levelOf } from '../app/shared.js';
import { Market, MIN, HOUR, DAY, NS, IX, GROUPS, N1, NH, ND } from './market.js';

export const START = 10000, MIN_ORDER = 1, MAX_ORDERS = 40, MAX_COPIES = 10, MIN_COPY = 500, PRE = 30 * DAY, VOTE = 100, MAX_ACC = 9000, IDLE = 30 * DAY;
const r4 = x => Math.round(x * 1e4) / 1e4, dayOf = t => Math.floor(t / DAY);
const err = (code, ...args) => { throw { code, args }; };
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const rid = n => { const b = crypto.getRandomValues(new Uint8Array(n)); let s = ''; for (const x of b) s += B32[x & 31]; return s; };
export const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const season = t => new Date(t).toISOString().slice(0, 7);
const num = (x, lo, hi, code = 'bad') => { x = +x; if (!Number.isFinite(x) || x < lo || x > hi) err(code, lo, hi); return x; };

/* Счёт. История сделок, кривая доходности и уведомления занимают больше всего памяти,
   поэтому у тех, кого нет на сайте, они лежат одной строкой и разворачиваются только при обращении */
const FAT = ['h', 'eq', 'nt'];
export class Acc {
  #z = ''; #f = null;
  constructor(d) { const f = {}; for (const k in d) if (FAT.includes(k)) f[k] = d[k]; else this[k] = d[k]; this.#z = JSON.stringify(f); }
  #fat() { if (!this.#f) { this.#f = JSON.parse(this.#z); this.#z = ''; } return this.#f; }
  get h() { return this.#fat().h; } set h(v) { this.#fat().h = v; }
  get eq() { return this.#fat().eq; } set eq(v) { this.#fat().eq = v; }
  get nt() { return this.#fat().nt; } set nt(v) { this.#fat().nt = v; }
  pack() { if (this.#f) { this.#z = JSON.stringify(this.#f); this.#f = null; } }
  out() { const { kh, ...d } = this; return JSON.stringify(d).slice(0, -1) + ',' + (this.#f ? JSON.stringify(this.#f) : this.#z).slice(1); }
}

export class Core {
  constructor({ store, people, news = [], items = [], now = Date.now, rnd = Math.random, bots = true }) {
    this.st = store; this.now = now; this.people = people; this.news = news; this.items = new Set(items);
    this.m = new Market(people, { now, rnd, bots });
    this.A = new Map(); this.KH = new Map(); this.R = {}; this.dirty = new Set(); this.note = new Set();
    this.books = []; this.gd = []; this.fol = new Map(); this.ev = []; this.seasons = []; this.duel = null; this.duels = [];
    this.pv = {}; this.vc = {}; this.gifts = {}; this.nextPlan = Infinity; this.sn = ''; this._bd = null;
    this.savedMin = -1; this.savedHour = -1; this.savedDay = -1;
  }

  /* ---------- запуск ---------- */
  boot() {
    const m = this.m, now = this.now(), raw = this.st.kv('state'), s = raw ? JSON.parse(raw) : null;
    for (let i = 0; i < NS; i++) { this.books[i] = { b: [], a: [] }; this.gd[i] = new Set(); }
    const tag = this.news.filter(n => n.p); m.news = {}; tag.forEach(n => n.p.forEach(id => { const t = Date.parse(n.d + 'T09:00:00Z'); if (!(m.news[id] > t)) m.news[id] = t; }));
    m.onStep = t => this.onStep(t); m.onHour = (h, t) => this.onHour(h, t); m.onDay = (d, t) => this.onDay(d, t);
    const x = k => { const v = this.st.kv(k); return v ? JSON.parse(v) : null; };
    this.pv = x('pv') || {}; this.vc = x('vc') || {}; this.gifts = x('gifts') || {}; this.seasons = x('seasons') || [];
    if (s) { this.R = x('robots') || {}; this.ev = s.ev; this.duel = s.duel; this.duels = s.duels; this.sn = s.sn; }
    const fresh = m.list(s && s.m.ids);
    for (const row of this.st.accs()) { const a = new Acc(JSON.parse(row.d)); a.kh = row.kh; this.A.set(a.id, a); this.KH.set(a.kh, a.id); }
    if (s) m.restore(s.m);
    this.recount();
    for (let i = 0; i < m.ids.length; i++) m.M[i] = m.calc(i);
    if (s) {
      for (const [r, p, k] of [[m.m1, 'm', 60], [m.h1, 'h', 24], [m.d1, 'd', 32]]) for (const c of this.st.cnds(p)) r.load(c.n * k, new Float32Array(c.v));
      this.savedMin = m.m1.b; this.savedHour = m.h1.b; this.savedDay = m.d1.b;
      this.delist();
    } else {
      m.open = now; m.sim0 = m.t = now - PRE; this.sn = season(now);
      this.rDirty = true; BOTS.forEach(([k]) => this.R['r:' + k] = { id: 'r:' + k, cash: START, pos: {}, eq: [[m.t, START, 1]], h: [], sb: START });
    }
    this.index();
    m.advance(now);
    if (!this.duel) this.duel = this.pick(dayOf(now));
    if (s) fresh.forEach(id => this.event('L', id));
    this.save(true);
  }
  recount() {                                              // сколько токенов на руках у людей
    const m = this.m; m.S.fill(0); const add = pos => { for (const id in pos) if (m.ix[id] != null) m.S[m.ix[id]] += pos[id][0]; };
    for (const a of this.A.values()) { add(a.pos); a.cop.forEach(c => add(c.pos)); }
    for (const c in this.gifts) { const g = this.gifts[c]; if (m.ix[g.s] != null) m.S[m.ix[g.s]] += g.q; }
  }
  index() {                                                // стаканы, стопы, подписчики и планы из счетов
    for (const a of this.A.values()) {
      a.ord.forEach(o => this.bookAdd(a, o));
      for (const id in a.gd) this.gd[this.m.ix[id]]?.add(a.id);
      a.cop.forEach(c => this.follow(c.l, a.id));
    }
    this.planNext();
  }
  delist() {                                               // человека убрали из data/people.js: токены возвращаются талерами
    const m = this.m, gone = id => m.ix[id] == null || !m.meta[m.ix[id]];
    for (const a of this.A.values()) {
      let ch = false; const w = [a, ...a.cop];
      for (const z of w) for (const id in z.pos) if (gone(id)) { const i = m.ix[id], px = i == null ? 1 : m.last?.[i] || m.M[i]; z.cash = r4(z.cash + z.pos[id][0] * px); delete z.pos[id]; ch = true; this.notify(a, 'gone', id); }
      a.ord = a.ord.filter(o => !gone(o.s) || (ch = true, false)); for (const id in a.gd) if (gone(id)) { delete a.gd[id]; ch = true; }
      a.pl = a.pl.filter(p => p.k[0] === '#' || !gone(p.k) || (ch = true, false));
      if (ch) this.dirty.add(a);
    }
    for (const r of Object.values(this.R)) for (const id in r.pos) if (gone(id)) { r.cash += r.pos[id] * (m.ix[id] == null ? 1 : m.M[m.ix[id]]); delete r.pos[id]; }
    if (this.duel && (gone(this.duel.a) || gone(this.duel.b))) this.duel = null;
    this.recount();
  }

  /* ---------- запись в базу ---------- */
  save(all) {
    const m = this.m;
    for (const a of this.dirty) if (this.A.has(a.id)) this.st.putAcc(a.id, a.kh, a.out());
    this.dirty.clear();
    const part = (r, p, k, from) => { const cur = Math.floor(r.b / k); for (let c = Math.max(Math.floor(r.b0 / k), from < 0 ? 0 : from); c <= cur; c++) this.st.putCnd(p, c, r.rows(c * k, c * k + k - 1).buffer); return cur; };
    const mb = m.m1.b, hb = m.h1.b, db = m.d1.b;
    if (all || mb !== this.savedMin) {
      const q = part(m.m1, 'm', 60, this.savedMin < 0 ? -1 : Math.floor(this.savedMin / 60)); this.savedMin = mb;
      if (hb !== this.savedHour) { const z = part(m.h1, 'h', 24, this.savedHour < 0 ? -1 : Math.floor(this.savedHour / 24)); this.savedHour = hb; this.st.trimCnd('m', q - N1 / 60); this.st.trimCnd('h', z - NH / 24); }
      if (db !== this.savedDay) { part(m.d1, 'd', 32, this.savedDay < 0 ? -1 : Math.floor(this.savedDay / 32)); this.savedDay = db; }
    }
    if (this.rDirty) { this.rDirty = false; this.st.setKv('robots', JSON.stringify(this.R)); }
    this.st.setKv('state', JSON.stringify({ m: m.dump(), ev: this.ev, duel: this.duel, duels: this.duels, sn: this.sn }));
  }
  flush() { for (const a of this.dirty) if (this.A.has(a.id)) this.st.putAcc(a.id, a.kh, a.out()); this.dirty.clear(); }

  /* ---------- время ---------- */
  advance() { this.m.advance(this.now()); }
  onStep(t) {
    for (let i = 0; i < this.m.ids.length; i++) { const B = this.books[i]; if (B.b.length || B.a.length || this.gd[i].size) this.work(i, t); }
    if (t >= this.nextPlan) this.runPlans(t);
  }
  work(i, t) {
    const m = this.m, B = this.books[i];
    for (const L of [B.b, B.a]) for (;;) { const o = L[0]; if (!o) break; const q = m.hitRest(i, o); if (!q) break; this.maker(o, q, t); if (o.left > 0) break; }
    if (this.gd[i].size) for (const aid of [...this.gd[i]]) {
      const a = this.A.get(aid), id = m.ids[i], g = a && a.gd[id]; if (!g) { this.gd[i].delete(aid); continue; }
      const px = Math.round(m.M[i] / TICK); let why = null;
      if (g.tr) { if (px > g.hi) g.hi = px; if (px <= g.hi * (1 - g.tr / 100)) why = 'tr'; }
      if (g.sl && px <= g.sl) why = 'sl'; if (g.tp && px >= g.tp) why = 'tp';
      if (!why) continue;
      const q = Math.min(a.pos[id] ? a.pos[id][0] : 0, this.free(a, id)); this.unguard(a, id);
      if (q >= 1) { const r = this.taker(a, a, i, -1, q, { via: why, t }); if (r) { this.notify(a, why, id, r.got, Math.round(r.avg / TICK), r.pnl); this.ach(a, 'guard'); } }
      this.touch(a);
    }
  }
  onHour(h, t) {
    this.rDirty = true;
    for (const [k, every] of BOTS) { const r = this.R['r:' + k]; if (r && h % every === (every > 12 ? 6 : 0)) this.rebal(k, r, t); else if (r && !Object.keys(r.pos).length) this.rebal(k, r, t); }
    for (const r of Object.values(this.R)) this.sample(r, t, this.eqR(r));
    if (t >= this.m.open) for (const a of this.A.values()) { const on = this.online?.has(a.id); if ((h % 24 === 0 || on) && (Object.keys(a.pos).length || a.cop.length)) { this.sample(a, t, this.eq(a)); this.dirty.add(a); } if (!on) a.pack(); }
    for (const c in this.gifts) if (t - this.gifts[c].t > 30 * DAY) this.giftBack(c);
  }
  sample(w, t, v) {                                        // [время, капитал, капитал/вложено]: неделю по часам, дальше по дням
    w.eq.push([t, Math.round(v * 100) / 100, +(v / (w.base || START)).toFixed(5)]);
    if (w.eq.length > 260) { const cut = t - 7 * DAY; let d = -1; w.eq = w.eq.filter(e => { if (e[0] >= cut) return true; const k = dayOf(e[0]); if (k === d) return false; d = k; return true; }).slice(-420); }
    w.rk = this.risk(w.eq);
  }
  onDay(d, t) {
    if (t < this.m.open) return;
    this.settle(d, t);
    for (const a of this.A.values()) if (!a.n && t - a.cr > IDLE && !Object.keys(a.pos).length && !a.cop.length && !this.online?.has(a.id)) { this.wipe(a); this.A.delete(a.id); this.KH.delete(a.kh); this.st.delAcc(a.id); this.dirty.delete(a); }   // счёт открыли и ни разу не торговали
    const s = season(t); if (s !== this.sn) this.newSeason(s, t);
  }
  newSeason(s, t) {
    const top = this.board(true).slice(0, 3);
    this.seasons.unshift({ s: this.sn, top: top.map(x => [x.nk, x.av, x.r]) }); this.seasons = this.seasons.slice(0, 24); this.st.setKv('seasons', JSON.stringify(this.seasons));
    top.forEach((x, k) => { const a = this.A.get(x.id); if (a) { (a.tro = a.tro || []).push([this.sn, k + 1]); this.notify(a, 'season', this.sn, k + 1); this.touch(a); } });
    this.sn = s; for (const a of this.A.values()) { a.sb = this.eq(a); this.dirty.add(a); }
    for (const r of Object.values(this.R)) r.sb = this.eqR(r);
    this.event('S', s);
  }

  /* ---------- оценка ---------- */
  val(pos) { let v = 0; for (const id in pos) { const i = this.m.ix[id]; if (i != null) v += pos[id][0] * this.m.M[i]; } return v; }
  eq(a) { let v = a.cash + this.val(a.pos); for (const c of a.cop) v += c.cash + this.val(c.pos); return v; }
  eqR(r) { let v = r.cash; for (const id in r.pos) { const i = this.m.ix[id]; if (i != null) v += r.pos[id] * this.m.M[i]; } return v; }
  held(a) { let v = 0; for (const o of a.ord) if (o.sd > 0) v += (o.q - o.f) * o.px * TICK * (1 + FEE); return v; }
  avail(a) { return a.cash - this.held(a); }
  free(a, id) { let q = a.pos[id] ? a.pos[id][0] : 0; for (const o of a.ord) if (o.s === id && o.sd < 0) q -= o.q - o.f; return q; }
  sym(id) { const i = this.m.ix[id]; if (typeof id !== 'string' || !this.m.live(i)) err('no_token'); return i; }

  /* ---------- сделки ---------- */
  add(w, id, q, cost) { const p = w.pos[id] || (w.pos[id] = [0, 0]); p[0] += q; p[1] = r4(p[1] + cost); }
  cut(w, id, q, got) { const p = w.pos[id], c = r4(p[1] * q / p[0]); p[0] -= q; p[1] = r4(p[1] - c); if (p[0] <= 0) delete w.pos[id]; return r4(got - c); }
  hist(a, row) { a.h.unshift(row); if (a.h.length > 120) a.h.length = 120; }
  notify(a, code, ...args) { a.nt.unshift([this.m.t, code, ...args]); if (a.nt.length > 40) a.nt.length = 40; this.touch(a); }
  touch(a) { this.dirty.add(a); this.note.add(a.id); }
  event(k, ...args) { this.ev.push([this.m.t, k, ...args]); if (this.ev.length > 60) this.ev.shift(); this.evNew = true; }

  /* w: кошелёк, который торгует: сам счёт или его копия чужого портфеля */
  taker(a, w, i, side, want, { cap, lim, via = '', t = this.m.t } = {}) {
    const m = this.m, id = m.ids[i], B = this.books[i], rest = (side > 0 ? B.a : B.b).filter(o => o.aid !== a.id);
    if (side > 0) { want = Math.min(want, SUPPLY - m.S[i]); if (want < 1) err('sold_out'); }
    const main = w === a, eq0 = main && this.fol.get(a.id)?.size ? this.eq(a) : 0, had = w.pos[id] ? w.pos[id][0] : 0;
    const r = m.take(i, side, Math.floor(want), { cap, lim, rest });
    if (!r.got) return null;
    for (const f of r.fills) if (f.o) this.maker(f.o, f.q, t);
    const v = r4(r.sum), fee = r4(v * FEE); let pnl = 0;
    if (side > 0) { w.cash = r4(w.cash - v - fee); this.add(w, id, r.got, v + fee); }
    else { pnl = this.cut(w, id, r.got, v - fee); w.cash = r4(w.cash + v - fee); }
    if (w.cash < 0 && w.cash > -0.01) w.cash = 0;
    const out = { got: r.got, avg: r.avg, sum: v, fee, pnl, left: want - r.got };
    if (main) { this.hist(a, [t, id, side, r.got, Math.round(r.avg / TICK), fee, via, pnl]); this.after(a, i, side, r.got, v, pnl, via, had); if (eq0) this.mirror(a.id, id, side, r.got, v, eq0, had); }
    this.touch(a);
    return out;
  }
  /* Исполнение заявки, стоявшей в стакане */
  maker(o, q, t) {
    const a = this.A.get(o.aid), id = o.o.s, v = r4(q * o.px * TICK), fee = r4(v * FEE_MAKER), eq0 = this.fol.get(a.id)?.size ? this.eq(a) : 0, had = a.pos[id] ? a.pos[id][0] : 0; let pnl = 0;
    if (o.sd > 0) { a.cash = r4(a.cash - v - fee); this.add(a, id, q, v + fee); } else { pnl = this.cut(a, id, q, v - fee); a.cash = r4(a.cash + v - fee); }
    o.o.f += q;
    this.hist(a, [t, id, o.sd, q, o.px, fee, 'lim', pnl]);
    if (o.left <= 0) { this.bookDel(a, o.o); a.ord = a.ord.filter(z => z !== o.o); this.notify(a, 'filled', id, o.sd, o.o.q, o.px); }
    this.after(a, this.m.ix[id], o.sd, q, v, pnl, 'lim', had); this.ach(a, 'limit');
    if (eq0) this.mirror(a.id, id, o.sd, q, v, eq0, had);
    this.touch(a);
  }
  after(a, i, side, q, v, pnl, via, had) {
    const id = this.m.ids[i], d = this.duel;
    a.n++; a.vol = r4(a.vol + v); if (side < 0) { a.w = (a.w || 0) + (pnl > 0 ? 1 : 0); a.ls = (a.ls || 0) + 1; }
    if (side < 0 && !a.pos[id]) this.unguard(a, id);
    if (a.gd[id] && side > 0 && a.gd[id].hi) a.gd[id].hi = Math.max(a.gd[id].hi, Math.round(this.m.M[i] / TICK));
    const qd = this.today(a); if (qd.x < 20) { qd.x++; a.xp += 5; }
    this.quest(a, 'trade'); if (side > 0 && !had && via !== 'bk') this.quest(a, 'fresh');
    this.ach(a, 'first'); const n = Object.keys(a.pos).length; if (n >= 10) this.ach(a, 'div10'); if (n >= 30) this.ach(a, 'div30');
    if (n >= 7 && new Set(Object.keys(a.pos).map(z => this.m.meta[this.m.ix[z]]?.grp)).size >= 7) this.ach(a, 'groups');
    if (a.vol >= 100000) this.ach(a, 'vol'); const g = this.eq(a) / a.base - 1; if (g >= 0.1) this.ach(a, 'gain10'); if (g >= 0.5) this.ach(a, 'gain50');
    if (d && (id === d.a || id === d.b)) { const k = id === d.a ? 0 : 1; d[k ? 'nb' : 'na'] = r4(d[k ? 'nb' : 'na'] + side * v); const z = d.p[a.id] || (d.p[a.id] = [0, 0]); z[k] = r4(z[k] + side * v); }
    if (v >= 20 && via !== 'bk') this.event('T', id, side, q, a.pb ? a.nk : 0);
  }
  mirror(lead, id, side, q, v, eq0, had) {
    const F = this.fol.get(lead); if (!F) return; const i = this.m.ix[id];
    for (const aid of [...F]) { const a = this.A.get(aid); if (!a) continue;
      for (const c of a.cop) { if (c.l !== lead) continue;
        try {
          if (side > 0) { const cap = Math.min(c.cash, (c.cash + this.val(c.pos)) * v / eq0); if (cap >= 1) this.taker(a, c, i, 1, SUPPLY, { cap }); }
          else if (c.pos[id]) { const n = Math.min(c.pos[id][0], Math.round(c.pos[id][0] * Math.min(1, q / had))); if (n >= 1) this.taker(a, c, i, -1, n); }
        } catch (e) { if (!e || !e.code) throw e; } } }
  }
  bookAdd(a, o) {
    const i = this.m.ix[o.s]; if (i == null) return;
    const e = { o, aid: a.id, px: o.px, sd: o.sd, get left() { return this.o.q - this.o.f; } }, L = o.sd > 0 ? this.books[i].b : this.books[i].a;
    let k = L.length; while (k > 0 && (o.sd > 0 ? L[k - 1].px < o.px : L[k - 1].px > o.px)) k--; L.splice(k, 0, e);
  }
  bookDel(a, o) { const B = this.books[this.m.ix[o.s]], L = o.sd > 0 ? B.b : B.a, k = L.findIndex(e => e.o === o); if (k >= 0) L.splice(k, 1); }
  unguard(a, id) { if (a.gd[id]) { delete a.gd[id]; this.gd[this.m.ix[id]].delete(a.id); this.touch(a); } }
  follow(l, aid) { let s = this.fol.get(l); if (!s) this.fol.set(l, s = new Set()); s.add(aid); }
  rests(i) { const f = L => { const o = {}; for (const e of L) o[e.px] = (o[e.px] || 0) + e.left; return Object.entries(o).map(([p, q]) => [+p, q]); }; const B = this.books[i]; return [f(B.b), f(B.a)]; }

  /* ---------- задания, достижения, бонусы ---------- */
  today(a) { const d = dayOf(this.m.t); if (!a.q || a.q.d !== d) a.q = { d, f: 0, x: 0 }; return a.q; }
  credit(a, v) { a.cash = r4(a.cash + v); a.base = r4(a.base + v); a.sb = r4(a.sb + v); this.touch(a); }
  quest(a, k) { const q = this.today(a), [bit, v] = QUESTS[k]; if (q.f & bit) return; q.f |= bit; a.xp += 20; this.credit(a, v); this.notify(a, 'quest', k, v); if ((q.f & 7) === 7) this.quest(a, 'all'); }
  ach(a, k) { if (a.ach[k]) return; const l = levelOf(a.xp); a.ach[k] = this.m.t; a.xp += 50; this.credit(a, ACH_BONUS); this.notify(a, 'ach', k, ACH_BONUS); if (levelOf(a.xp) > l) this.notify(a, 'level', levelOf(a.xp)); }

  /* ---------- матч дня: чей токен за сутки купят больше ---------- */
  pick(d) {
    const G = ['pol', 'cab', 'cc', 'hr', 'lead'], g = G[d % G.length], P = this.people.filter(p => p.grp === g && !p.dead && !LAST.includes(p.id));
    if (P.length < 2) return null; const h = k => { let x = Math.imul(d * 7 + k, 2654435761) >>> 0; x ^= x >>> 15; return x >>> 0; };
    const a = h(1) % P.length; let b = h(2) % (P.length - 1); if (b >= a) b++;
    return { d, a: P[a].id, b: P[b].id, na: 0, nb: 0, p: {} };
  }
  settle(d, t) {
    const x = this.duel; this.duel = this.pick(d); if (!x) return;
    const w = x.na > x.nb && x.na > 0 ? 0 : x.nb > x.na && x.nb > 0 ? 1 : -1; let n = 0;
    if (w >= 0) for (const aid in x.p) { const a = this.A.get(aid), z = x.p[aid]; if (a && z[w] >= 100 && z[w] > z[1 - w]) { n++; this.credit(a, 100); this.notify(a, 'duel', w ? x.b : x.a, 100); this.ach(a, 'duel'); } }
    this.duels.unshift([x.d, x.a, x.b, Math.round(x.na), Math.round(x.nb), w, n]); this.duels = this.duels.slice(0, 14);
    if (w >= 0) this.event('D', w ? x.b : x.a, w ? x.a : x.b);
  }

  /* ---------- роботы-стратегии ---------- */
  rebal(k, r, t) {
    const m = this.m, live = m.ids.map((id, i) => i).filter(i => m.live(i) && !LAST.includes(m.ids[i])), chg = i => m.M[i] / m.priceAgo(i, DAY) - 1, top = (f, n) => live.slice().sort((a, b) => f(b) - f(a)).slice(0, n);
    const set = k === 'lead' ? TOP.map(id => m.ix[id]).filter(i => m.live(i)) : k === 'index' ? this.rank().slice(0, 20).map(id => m.ix[id]) : k === 'value' ? top(i => basePrice(m.S[i]) / m.M[i], 8)
      : k === 'mom' ? top(chg, 5) : k === 'contra' ? top(i => -chg(i), 5) : [...new Set(this.news.filter(n => n.p && t - Date.parse(n.d + 'T00:00:00Z') < 21 * DAY && Date.parse(n.d + 'T00:00:00Z') <= t).flatMap(n => n.p))].map(id => m.ix[id]).filter(i => m.live(i));
    if (!set.length) return;
    const eq = this.eqR(r), want = {}; set.forEach(i => want[m.ids[i]] = eq * 0.97 / Math.max(set.length, k === 'news' ? 4 : 1));
    const jobs = []; for (const id of new Set([...Object.keys(r.pos), ...Object.keys(want)])) { const i = m.ix[id], d = (want[id] || 0) - (r.pos[id] || 0) * m.M[i]; if (Math.abs(d) > eq * 0.012 || (!want[id] && r.pos[id])) jobs.push([id, i, d]); }
    jobs.sort((a, b) => a[2] - b[2]);
    for (const [id, i, d] of jobs) {
      const side = d > 0 ? 1 : -1, px = m.M[i] + side * halfSpread(m.M[i]) * TICK, had = r.pos[id] || 0, e0 = this.eqR(r);
      let q = side > 0 ? Math.min(d, r.cash / (1 + FEE)) / px : want[id] ? Math.min(had, -d / px) : had; q = r4(q); if (q <= 0) continue;
      const v = q * px; r.cash = r4(r.cash - side * v - v * FEE); r.pos[id] = r4(had + side * q); if (r.pos[id] <= 0.001) delete r.pos[id];
      r.h.unshift([t, id, side, Math.round(q), Math.round(px / TICK)]);
      if (t >= m.open) this.mirror(r.id, id, side, q, v, e0, had);
    }
    r.h = r.h.slice(0, 30);
  }
  rank() { return rankPeople(this.people, id => this.m.S[this.m.ix[id]] || 0).map(p => p.id); }

  /* ---------- планы (автопокупка) ---------- */
  planNext() { let n = Infinity; for (const a of this.A.values()) for (const p of a.pl) n = Math.min(n, p.next); this.nextPlan = n; }
  runPlans(t) {
    for (const a of this.A.values()) for (const p of a.pl) { let k = 0;
      while (p.next <= t && k++ < 3) { p.next += p.per * DAY; try { this.buy(a, p.k, p.amt, 'plan', t); } catch (e) { if (!e || !e.code) throw e; this.notify(a, 'plan_fail', p.k, p.amt); } this.touch(a); }
      while (p.next <= t) p.next += p.per * DAY; }
    this.planNext();
  }
  set(k) {                                                 // состав корзины
    const g = k.slice(1), live = this.people.filter(p => this.m.live(this.m.ix[p.id]));
    const l = g === 'top10' ? this.rank().slice(0, 10) : g === 'all' ? live.map(p => p.id) : GROUPS.includes(g) ? live.filter(p => p.grp === g).map(p => p.id) : null;
    if (!l || !l.length) err('no_token'); return l;
  }
  buy(a, k, amt, via, t) {
    if (amt > this.avail(a) + 1e-9) err('no_cash');
    if (k[0] !== '#') { const r = this.taker(a, a, this.sym(k), 1, SUPPLY, { cap: amt, via, t }); if (!r) err('too_small'); return r; }
    const l = this.set(k), part = amt / l.length; let sum = 0, n = 0;
    const need = Math.max(...l.map(id => this.m.M[this.m.ix[id]])) * 1.01 * l.length; if (amt < need) err('min_basket', Math.ceil(need));
    const h0 = a.h.slice();
    for (const id of l) { const r = this.taker(a, a, this.m.ix[id], 1, SUPPLY, { cap: part, via: 'bk', t }); if (r) { sum += r.sum + r.fee; n++; } }
    a.h = h0; this.hist(a, [t ?? this.m.t, k, 1, n, 0, r4(sum), via === 'plan' ? 'plan' : 'bk', 0]); this.ach(a, 'idx'); this.event('T', k, 1, Math.round(sum), a.pb ? a.nk : 0);
    return { n, sum: r4(sum) };
  }

  /* ---------- рейтинг трейдеров ---------- */
  risk(eq) { const d = {}; for (const [t, , v] of eq) d[dayOf(t)] = v; const v = Object.values(d).slice(-15); if (v.length < 3) return 0; const r = []; for (let i = 1; i < v.length; i++) r.push(v[i] / v[i - 1] - 1); const m = r.reduce((x, y) => x + y, 0) / r.length; return Math.max(1, Math.min(10, Math.round(Math.sqrt(r.reduce((x, y) => x + (y - m) ** 2, 0) / r.length) * 100 * 2.2))); }
  ret(eq, now, ms) {                                       // now: капитал/вложено сейчас
    const c = this.m.t - ms; let b = eq[0]; for (const e of eq) { if (e[0] <= c) b = e; else break; } return b ? now / b[2] - 1 : 0; }
  tops(w, eq, bot) { return Object.entries(w.pos).map(([id, p]) => [id, (bot ? p : p[0]) * this.m.M[this.m.ix[id]] / eq]).sort((x, y) => y[1] - x[1]); }
  card(a) { const e = this.eq(a); return { id: a.id, nk: a.nk, av: a.av, r: e / a.sb - 1, n: a.n, cp: this.fol.get(a.id)?.size || 0, rk: a.rk || 0, lv: levelOf(a.xp), top: this.tops(a, e).slice(0, 3).map(x => x[0]) }; }
  board(force) {
    if (!force && this._bd && this.m.t - this._bd.t < 15000) return this._bd.l;
    const l = []; for (const a of this.A.values()) if (a.pb && a.n > 0) l.push(this.card(a));
    l.sort((x, y) => y.r - x.r); this._bd = { t: this.m.t, l: l.slice(0, 100) }; return this._bd.l;
  }
  robots() { return BOTS.map(([k]) => { const r = this.R['r:' + k], e = this.eqR(r); return { id: r.id, r: e / r.sb - 1, r7: this.ret(r.eq, e / START, 7 * DAY), r30: this.ret(r.eq, e / START, 30 * DAY), rk: this.risk(r.eq), cp: this.fol.get(r.id)?.size || 0, top: this.tops(r, e, true).slice(0, 3).map(x => x[0]), sp: r.eq.filter((_, i, a) => i % Math.ceil(a.length / 40) === 0).map(x => Math.round(x[1])).concat(Math.round(e)) }; }); }
  trader(id) {
    const bot = this.R[id]; if (bot) { const e = this.eqR(bot); return { id, bot: 1, r: e / bot.sb - 1, r7: this.ret(bot.eq, e / START, 7 * DAY), r30: this.ret(bot.eq, e / START, 30 * DAY), rk: this.risk(bot.eq), cp: this.fol.get(id)?.size || 0, w: this.tops(bot, e, true), cash: bot.cash / e, eq: bot.eq.map(x => [x[0], x[2]]).concat([[this.m.t, +(e / START).toFixed(5)]]), h: bot.h.slice(0, 15) }; }
    const a = this.A.get(id); if (!a || !a.pb) err('no_trader'); const e = this.eq(a);
    return { ...this.card(a), since: a.cr, r7: this.ret(a.eq, e / a.base, 7 * DAY), r30: this.ret(a.eq, e / a.base, 30 * DAY), w: this.tops(a, e), cash: a.cash / e, win: a.ls ? a.w / a.ls : null, tro: a.tro || [], eq: a.eq.map(x => [x[0], x[2]]).concat([[this.m.t, +(e / a.base).toFixed(5)]]), h: a.h.filter(x => x[1][0] !== '#').slice(0, 15).map(x => x.slice(0, 5)) };
  }

  /* ---------- снимки ---------- */
  snap(full) {
    const m = this.m, n = m.ids.length, P = x => Math.round(x * 1e4), d = [], N = [...Array(n).keys()], I = [...Array(8).keys()].map(k => IX + k);
    const all = N.concat(I).map(i => m.day(i)); const o = { t: m.t, px: N.concat(I).map(i => P(m.M[i])), o: all.map(x => P(x.o)), h: all.map(x => P(x.h)), l: all.map(x => P(x.l)), v: all.slice(0, n).map(x => Math.round(x.v)), u: all.slice(0, n).map(x => Math.round(x.u)), s: N.map(i => m.S[i]), acc: this.A.size, on: this.onNow || 0 };
    if (full) Object.assign(o, { ids: m.ids, off: N.filter(i => !m.meta[i]), sp: N.concat(I).map(i => m.spark(i)), open: m.open, sim0: m.sim0, ev: this.ev.slice(-30), duel: this.duelPub(), pv: this.pv, sn: this.sn });
    return o;
  }
  duelPub() { const x = this.duel; return x && { d: x.d, a: x.a, b: x.b, na: x.na, nb: x.nb, n: Object.keys(x.p).length, past: this.duels.slice(0, 7) }; }
  me(a) { const { kh, ...d } = a; return { ...d, eq: a.eq, nt: a.nt, h: a.h.slice(0, 60), av_: r4(this.avail(a)), day: this.today(a), dl: this.duel?.p[a.id] || null }; }
  mePush(id) { const a = this.A.get(id); return a ? this.me(a) : null; }
}

/* ---------- запросы клиента ---------- */
const need = (c, s) => { const a = s.acc && c.A.get(s.acc); if (!a) err('auth'); return a; };
export const API = {
  async open(c, s, p) {
    if (c.A.size >= MAX_ACC) err('full'); const key = rid(26), kh = await sha('bpe:' + key), now = c.m.t, d = dayOf(now);
    let id; do id = rid(8); while (c.A.has(id));
    const nk = [crypto.getRandomValues(new Uint8Array(1))[0] % NICKS.length, 1000 + crypto.getRandomValues(new Uint16Array(1))[0] % 9000];
    const a = new Acc({ id, kh, nk, av: rid(6), pb: p.pub ? 1 : 0, cr: now, cash: START, base: START, sb: START, pos: {}, gd: {}, ord: [], cop: [], pl: [], h: [], eq: [[now, START, 1]], xp: 0, ach: {}, q: { d, f: 0, x: 0 }, st: [0, 0], nt: [], n: 0, vol: 0, w: 0, ls: 0 });
    c.A.set(id, a); c.KH.set(kh, id); c.touch(a); s.acc = id; s.key = key;
    return { key, me: c.me(a) };
  },
  async auth(c, s, p) {
    const key = String(p.key || '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1'); if (key.length !== 26) err('bad_key');
    const id = c.KH.get(await sha('bpe:' + key)); if (!id) err('bad_key'); s.acc = id; s.key = key; return { me: c.me(c.A.get(id)) };
  },
  order(c, s, p) {
    const a = need(c, s), i = c.sym(p.s), id = p.s, sd = p.sd > 0 ? 1 : -1, m = c.m; let out;
    if (p.ty === 'L') {
      const px = Math.round(num(p.px, 1, 1e7) ), mid = m.M[i] / TICK, q = Math.floor(num(p.q, 1, SUPPLY));
      if (px < mid * 0.2 || px > mid * 5) err('px_range', Math.ceil(mid * 0.2), Math.floor(mid * 5));
      if (a.ord.length >= MAX_ORDERS) err('many_orders', MAX_ORDERS);
      if (sd > 0 && q * px * TICK * (1 + FEE) > c.avail(a) + 1e-9) err('no_cash'); if (sd < 0 && q > c.free(a, id)) err('no_tokens', c.free(a, id));
      const h = halfSpread(m.M[i]), cross = sd > 0 ? px >= Math.round(mid) + h : px <= Math.round(mid) - h, B = c.books[i], best = (sd > 0 ? B.a : B.b).find(e => e.aid !== a.id);
      let left = q; if (cross || (best && (sd > 0 ? best.px <= px : best.px >= px))) { const r = c.taker(a, a, i, sd, q, { lim: px, via: 'lim' }); if (r) { left -= r.got; out = r; } }
      if (left >= 1) { const o = { id: rid(7), s: id, sd, px, q: left, f: 0, ts: m.t }; a.ord.push(o); c.bookAdd(a, o); out = { ...(out || {}), rest: left }; }
      c.touch(a); return out;
    }
    if (sd > 0) {
      const cap = p.amt != null ? num(p.amt, MIN_ORDER, 1e9, 'min_order') : null, q = cap == null ? Math.floor(num(p.q, 1, SUPPLY)) : SUPPLY, av = c.avail(a);
      if (av < MIN_ORDER || (cap != null && cap > av + 0.005)) err('no_cash');
      out = c.taker(a, a, i, 1, q, { cap: cap == null ? av : Math.min(cap, av), via: p.via === 'sw' ? 'sw' : '' }); if (!out) err('too_small');
      if (cap == null && out.got < q) out.part = 1;
    } else {
      const f = c.free(a, id), q = p.all ? f : Math.floor(num(p.q, 1, SUPPLY)); if (q > f || f < 1) err('no_tokens', f);
      out = c.taker(a, a, i, -1, q, {}); if (!out) err('too_small');
    }
    if (sd > 0 && (p.sl || p.tp || p.tr)) { try { API.guard(c, s, p); } catch (e) { if (!e.code) throw e; out.gerr = e.code; } }
    return out;
  },
  cancel(c, s, p) { const a = need(c, s), l = p.all ? a.ord.slice() : a.ord.filter(o => o.id === p.id); if (!l.length) err('no_order'); l.forEach(o => c.bookDel(a, o)); a.ord = a.ord.filter(o => !l.includes(o)); c.touch(a); return { n: l.length }; },
  guard(c, s, p) {
    const a = need(c, s), i = c.sym(p.s), px = Math.round(c.m.M[i] / TICK); if (!a.pos[p.s]) err('no_tokens', 0);
    const sl = p.sl ? Math.round(num(p.sl, 1, 1e7)) : 0, tp = p.tp ? Math.round(num(p.tp, 1, 1e7)) : 0, tr = p.tr ? num(p.tr, 0.5, 90, 'bad_trail') : 0;
    if (sl && sl >= px) err('sl_high', px); if (tp && tp <= px) err('tp_low', px);
    if (!sl && !tp && !tr) c.unguard(a, p.s); else { a.gd[p.s] = { sl, tp, tr, hi: tr ? px : 0 }; c.gd[i].add(a.id); }
    c.touch(a); return {};
  },
  swap(c, s, p) {
    const a = need(c, s), i = c.sym(p.a), j = c.sym(p.b), q = Math.floor(num(p.q, 1, SUPPLY)); if (i === j) err('bad'); if (q > c.free(a, p.a)) err('no_tokens', c.free(a, p.a));
    const x = c.taker(a, a, i, -1, q, { via: 'cv' }); if (!x) err('too_small'); const y = c.taker(a, a, j, 1, SUPPLY, { cap: x.sum - x.fee, via: 'cv' }); return { q, got: y ? y.got : 0 };
  },
  basket(c, s, p) { const a = need(c, s); return c.buy(a, String(p.k), num(p.amt, 1, 1e9, 'min_order'), 'bk'); },
  plan(c, s, p) {
    const a = need(c, s), k = String(p.k), amt = num(p.amt, 10, 1e6, 'min_order'), per = [1, 7, 30].includes(+p.per) ? +p.per : 7; if (k[0] !== '#') c.sym(k); if (a.pl.length >= 20) err('many_plans', 20);
    const r = c.buy(a, k, amt, 'plan'); a.pl.push({ id: rid(6), k, amt, per, next: c.m.t + per * DAY }); c.planNext(); c.ach(a, 'plan'); c.touch(a); return r;
  },
  planx(c, s, p) { const a = need(c, s); a.pl = a.pl.filter(x => x.id !== p.id); c.planNext(); c.touch(a); return {}; },
  copy(c, s, p) {
    const a = need(c, s), l = String(p.l), amt = num(p.amt, MIN_COPY, 1e9, 'min_copy'), bot = c.R[l], b = bot || c.A.get(l); if (!b || (!bot && !b.pb) || b === a) err('no_trader');
    if (amt > c.avail(a) + 1e-9) err('no_cash'); if (a.cop.length >= MAX_COPIES) err('many_copies', MAX_COPIES); if (a.cop.some(x => x.l === l)) err('copied');
    const z = { id: rid(6), l, amt, cash: amt, pos: {}, ts: c.m.t }; a.cash = r4(a.cash - amt); a.cop.push(z); c.follow(l, a.id);
    const e = bot ? c.eqR(b) : c.eq(b); for (const [id, w] of c.tops(b, e, !!bot)) { const cap = Math.min(z.cash, amt * w); if (cap >= 1 && c.m.live(c.m.ix[id])) c.taker(a, z, c.m.ix[id], 1, SUPPLY, { cap }); }
    c.ach(a, 'copy'); if (!bot) { c.ach(b, 'leader'); c.notify(b, 'copied', amt); } c.touch(a); return { id: z.id };
  },
  copyx(c, s, p) {
    const a = need(c, s), z = a.cop.find(x => x.id === p.id); if (!z) err('no_order');
    a.cop = a.cop.filter(x => x !== z); if (!a.cop.some(x => x.l === z.l)) c.fol.get(z.l)?.delete(a.id);   // сначала отписка: продажа может задеть заявку самого лидера
    for (const id of Object.keys(z.pos)) c.taker(a, z, c.m.ix[id], -1, z.pos[id][0], {});
    a.cash = r4(a.cash + z.cash);
    const pnl = r4(z.cash - z.amt); c.hist(a, [c.m.t, '@' + z.l, -1, 0, 0, 0, 'copy', pnl]); c.touch(a); return { pnl };
  },
  bonus(c, s) {
    const a = need(c, s), d = dayOf(c.m.t); if (a.st[0] === d) err('bonus_taken'); const n = a.st[0] === d - 1 ? a.st[1] + 1 : 1; a.st = [d, n];
    const v = Math.min(300, 80 + 20 * n); a.xp += 10; c.credit(a, v); if (n >= 7) c.ach(a, 'week'); return { v, n };
  },
  read(c, s) { c.quest(need(c, s), 'news'); return {}; },
  board(c) { return { l: c.board(), bots: c.robots(), sn: c.sn, seasons: c.seasons.slice(0, 6), n: [...c.A.values()].filter(a => a.pb).length }; },
  trader(c, s, p) { return c.trader(String(p.id)); },
  duel(c) { return c.duelPub(); },
  votes(c) { return { vc: c.vc, pv: c.pv }; },
  async myvotes(c, s) { if (!s.key) return {}; const o = {}; for (const i of c.items) { const v = c.st.vote(i, await sha('vote:' + s.key + ':' + i)); if (v != null) o[i] = v; } return o; },
  async vote(c, s, p) {                                    // голос хранится отдельно от счёта: по базе их не связать
    need(c, s); const i = String(p.it), v = String(p.c); if (!c.items.has(i)) err('bad'); if (i === 'cand' ? !c.m.live(c.m.ix[v]) || c.m.meta[c.m.ix[v]].dead || LAST.includes(v) : !['1', '0', '-1'].includes(v)) err('bad');
    const h = await sha('vote:' + s.key + ':' + i), was = c.st.vote(i, h); if (was === v) return { vc: c.vc[i] };
    const t = c.vc[i] || (c.vc[i] = {}); if (was != null) t[was] = Math.max(0, (t[was] || 0) - 1); t[v] = (t[v] || 0) + 1; c.st.setVote(i, h, v); c.st.setKv('vc', JSON.stringify(c.vc)); return { vc: t };
  },
  support(c, s, p) {                                       // голос за человека, хранится только общее число
    const a = need(c, s); c.sym(p.s); if (c.avail(a) < VOTE) err('no_cash'); c.credit(a, -VOTE); c.pv[p.s] = (c.pv[p.s] || 0) + 1; c.st.setKv('pv', JSON.stringify(c.pv)); return { n: c.pv[p.s] };
  },
  gift(c, s, p) {
    const a = need(c, s), i = c.sym(p.s), q = Math.floor(num(p.q, 1, SUPPLY)); if (q > c.free(a, p.s)) err('no_tokens', c.free(a, p.s)); const v = q * c.m.M[i]; if (v > 2000) err('gift_big', 2000);
    if (Object.values(c.gifts).filter(g => g.a === a.id).length >= 5) err('many_gifts', 5);
    c.cut(a, p.s, q, 0); a.base = r4(a.base - v); a.sb = r4(a.sb - v); const code = rid(10); c.gifts[code] = { s: p.s, q, a: a.id, t: c.m.t, nk: a.pb ? a.nk : 0 }; c.st.setKv('gifts', JSON.stringify(c.gifts)); if (!a.pos[p.s]) c.unguard(a, p.s); c.ach(a, 'gift'); c.touch(a); return { code };
  },
  peek(c, s, p) { const g = c.gifts[String(p.c || '').toUpperCase()]; if (!g) err('no_gift'); return { s: g.s, q: g.q, nk: g.nk }; },
  claim(c, s, p) {
    const a = need(c, s), k = String(p.c || '').toUpperCase(), g = c.gifts[k]; if (!g) err('no_gift'); if (g.a === a.id) { c.giftBack(k); return { s: g.s, q: g.q, back: 1 }; }
    const v = g.q * c.m.M[c.sym(g.s)]; delete c.gifts[k]; c.st.setKv('gifts', JSON.stringify(c.gifts)); c.add(a, g.s, g.q, r4(v)); a.base = r4(a.base + v); a.sb = r4(a.sb + v); const f = c.A.get(g.a); if (f) c.notify(f, 'gift_ok', g.s, g.q); c.touch(a); return { s: g.s, q: g.q };
  },
  nick(c, s) { const a = need(c, s), b = crypto.getRandomValues(new Uint16Array(2)); a.nk = [b[0] % NICKS.length, 1000 + b[1] % 9000]; a.av = rid(6); c._bd = null; c.touch(a); return {}; },
  pub(c, s, p) {
    const a = need(c, s); a.pb = p.on ? 1 : 0; c._bd = null;
    if (!a.pb) for (const aid of [...(c.fol.get(a.id) || [])]) { const f = c.A.get(aid); f?.cop.filter(x => x.l === a.id).forEach(x => { API.copyx(c, { acc: f.id }, { id: x.id }); c.notify(f, 'copy_end'); }); }
    c.touch(a); return {};
  },
  seen(c, s) { const a = need(c, s); a.ns = c.m.t; c.dirty.add(a); return {}; },
  reset(c, s) {
    const a = need(c, s); if (a.rs && c.m.t - a.rs < DAY) err('reset_wait'); c.wipe(a); Object.assign(a, { cash: START, base: START, sb: START, eq: [[c.m.t, START, 1]], h: [], n: 0, vol: 0, w: 0, ls: 0, rs: c.m.t }); c.touch(a); return {};
  },
  async del(c, s) {
    const a = need(c, s); let ch = false;
    for (const i of c.items) { const h = await sha('vote:' + s.key + ':' + i), v = c.st.vote(i, h); if (v != null) { c.st.delVote(i, h); if (c.vc[i]) c.vc[i][v] = Math.max(0, (c.vc[i][v] || 0) - 1); ch = true; } }
    if (ch) c.st.setKv('vc', JSON.stringify(c.vc)); if (!c.A.has(a.id)) return {};
    c.wipe(a); c.A.delete(a.id); c.KH.delete(a.kh); c.st.delAcc(a.id); if (c.duel) delete c.duel.p[a.id]; c._bd = null; s.acc = s.key = null; return {};
  },
  candles(c, s, p) { const i = p.s[0] === '#' ? IX + (p.s === '#all' ? 0 : GROUPS.indexOf(p.s.slice(1)) + 1) : c.sym(p.s); const r = c.m.candles(i, p.tf, Math.min(1000, Math.max(10, +p.n || 500))); if (!r) err('bad'); return r; },
  sub(c, s, p) { s.sub = p.s ? c.sym(p.s) : null; if (s.sub == null) return {}; const i = s.sub, [b, a] = c.rests(i); return { m: c.m.M[i], b, a, tape: c.m.tape[i].slice(-40) }; }
};
Core.prototype.wipe = function (a) {                       // закрыть всё: заявки, копии, позиции, подписчиков
  a.ord.slice().forEach(o => this.bookDel(a, o)); a.ord = []; for (const id in a.gd) this.unguard(a, id); a.pl = []; this.planNext();
  a.cop.slice().forEach(z => API.copyx(this, { acc: a.id }, { id: z.id }));
  for (const aid of [...(this.fol.get(a.id) || [])]) { const f = this.A.get(aid); f?.cop.filter(x => x.l === a.id).forEach(x => { API.copyx(this, { acc: f.id }, { id: x.id }); this.notify(f, 'copy_end'); }); } this.fol.delete(a.id);
  for (const id of Object.keys(a.pos)) { const i = this.m.ix[id], q = a.pos[id][0], r = this.m.take(i, -1, q, { rest: [] }); delete a.pos[id]; }
  for (const k in this.gifts) if (this.gifts[k].a === a.id) { this.m.S[this.m.ix[this.gifts[k].s]] -= this.gifts[k].q; delete this.gifts[k]; this.st.setKv('gifts', JSON.stringify(this.gifts)); }
};
Core.prototype.giftBack = function (k) { const g = this.gifts[k], a = this.A.get(g.a); delete this.gifts[k]; this.st.setKv('gifts', JSON.stringify(this.gifts)); const v = g.q * this.m.M[this.m.ix[g.s]]; if (a) { this.add(a, g.s, g.q, r4(v)); a.base = r4(a.base + v); a.sb = r4(a.sb + v); this.notify(a, 'gift_back', g.s, g.q); } else this.m.S[this.m.ix[g.s]] -= g.q; };
