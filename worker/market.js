/* Рынок: цены, свечи, роботы-маркетмейкеры. Без сети и базы, поэтому проверяется обычным Node.
   Цена токена = базовая цена (зависит только от покупок людей) × колебание, которое создают роботы.
   Колебание медленно возвращается к нулю (половина пути примерно за месяц), поэтому надолго цену двигают только люди. */
import { TICK, basePrice, sweep, halfSpread } from '../app/ladder.js';

export const MIN = 6e4, HOUR = 36e5, DAY = 864e5;
export const NS = 128, IX = 120;                        // 120 мест под токены и 8 под индексы
export const GROUPS = ['lead', 'cab', 'cc', 'pol', 'hr', 'pub', 'mem'];
export const N1 = 5760, NH = 2880, ND = 1460;           // минуты за 4 дня, часы за 120 дней, дни за 4 года
const F = 6, ROW = NS * F, LN2 = Math.LN2, HLE = 30 * 86400;
const HOT = ['tiha', 'latka', 'ryzhik', 'tapok'];

/* Кольцевой буфер свечей: на каждую корзину времени NS строк по [o, h, l, c, объём, объём людей] */
export class Ring {
  constructor(step, n) { this.step = step; this.n = n; this.d = new Float32Array(n * ROW); this.b = -1; this.b0 = 0; }
  open(b) {
    if (this.b < 0) { this.b = this.b0 = b; return; }
    while (this.b < b) {
      const p = (this.b % this.n) * ROW; this.b++;
      const q = (this.b % this.n) * ROW, d = this.d;
      for (let k = 0; k < ROW; k += F) { const c = d[p + k + 3]; d[q + k] = d[q + k + 1] = d[q + k + 2] = d[q + k + 3] = c; d[q + k + 4] = d[q + k + 5] = 0; }
    }
    if (this.b - this.b0 >= this.n) this.b0 = this.b - this.n + 1;
  }
  put(s, px, hi, lo, v, u) {
    const d = this.d, k = (this.b % this.n) * ROW + s * F;
    if (!d[k]) d[k] = d[k + 1] = d[k + 2] = px;
    if (hi > d[k + 1]) d[k + 1] = hi;
    if (lo < d[k + 2]) d[k + 2] = lo;
    d[k + 3] = px; d[k + 4] += v; d[k + 5] += u;
  }
  at(s, b, f) { return b < this.b0 || b > this.b ? 0 : this.d[(b % this.n) * ROW + s * F + f]; }
  rows(b0, b1) {                                         // блок корзин одним куском для записи в базу
    const out = new Float32Array((b1 - b0 + 1) * ROW);
    for (let b = b0; b <= b1; b++) if (b >= this.b0 && b <= this.b) { const p = (b % this.n) * ROW; out.set(this.d.subarray(p, p + ROW), (b - b0) * ROW); }
    return out;
  }
  load(b0, arr) {
    for (let i = 0; i * ROW < arr.length; i++) {
      const b = b0 + i, r = arr.subarray(i * ROW, i * ROW + ROW); let any = false;
      for (let k = 3; k < ROW; k += F) if (r[k]) { any = true; break; }
      if (!any) continue;
      if (this.b < 0) this.b0 = b;
      if (b > this.b) this.b = b;
      this.d.set(r, (b % this.n) * ROW);
    }
    if (this.b - this.b0 >= this.n) this.b0 = this.b - this.n + 1;
  }
}

const hash01 = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return (h >>> 0) / 4294967296; };

export class Market {
  constructor(people, { rnd = Math.random, now = Date.now, bots = true } = {}) {
    this.rnd = rnd; this.now = now; this.bots = bots; this.people = people;
    this.ids = []; this.ix = {}; this.meta = [];
    const a = () => new Float64Array(NS);
    this.S = a(); this.M = a(); this.E = a(); this.F = a(); this.H = a(); this.D = a();   // куплено, цена, медленное и быстрое колебание, активность, тренд
    this.beta = a(); this.vol = a(); this.lam = a(); this.g = new Int8Array(NS).fill(-1);
    this.mf = 0; this.gf = new Float64Array(GROUPS.length);
    this.t = 0; this.open = 0; this.sim0 = 0;
    this.m1 = new Ring(MIN, N1); this.h1 = new Ring(HOUR, NH); this.d1 = new Ring(DAY, ND);
    this.tape = []; this.news = {};                      // id -> время последней новости, повышает активность
    this.onStep = null; this.onHour = null; this.onDay = null; this._g = null;
  }
  gauss() {
    if (this._g != null) { const g = this._g; this._g = null; return g; }
    let u, v, s; do { u = this.rnd() * 2 - 1; v = this.rnd() * 2 - 1; s = u * u + v * v; } while (s >= 1 || s === 0);
    const m = Math.sqrt(-2 * Math.log(s) / s); this._g = v * m; return u * m;
  }
  /* Состав токенов: порядок мест постоянный, новые люди добавляются в конец, убранные снимаются с торгов */
  list(saved) {
    const P = {}; this.people.forEach(p => P[p.id] = p);
    this.ids = saved ? saved.slice() : [];
    const fresh = [];
    this.people.forEach(p => { if (!this.ids.includes(p.id)) { this.ids.push(p.id); fresh.push(p.id); } });
    if (this.ids.length > IX) throw new Error('Слишком много токенов: ' + this.ids.length);
    this.ids.forEach((id, i) => {
      this.ix[id] = i; const p = P[id], h = hash01(id), h2 = hash01(id + '#');
      this.meta[i] = p ? { id, tok: p.tok, grp: p.grp, dead: p.dead ? 1 : 0 } : null;
      this.g[i] = p ? GROUPS.indexOf(p.grp) : -1;
      this.beta[i] = 0.7 + 0.6 * h; this.vol[i] = 0.75 + 0.7 * h2;
      this.lam[i] = HOT.includes(id) ? 0.11 : 0.015 + 0.06 * h * h;
      this.tape[i] = this.tape[i] || [];
      if (!this.M[i]) this.M[i] = this.calc(i);
    });
    return fresh;
  }
  live(i) { return i != null && i >= 0 && i < this.ids.length && !!this.meta[i]; }
  calc(i) { return basePrice(this.S[i]) * Math.exp(this.beta[i] * this.mf + (this.g[i] >= 0 ? this.gf[this.g[i]] : 0) + this.E[i] + this.F[i]); }
  /* После сделки цена такая, какой её оставила заявка; разница уходит в медленное колебание */
  setM(i, m) { const c = this.calc(i); this.E[i] += Math.log(m / c); this.M[i] = m; }
  ou(x, hl, sd, dt, v) { const a = Math.exp(-LN2 * dt / hl); return x * a + sd * v * Math.sqrt(1 - a * a) * this.gauss(); }

  /* Продвигает рынок до момента now; длинный простой проходит часами и минутами */
  advance(now) {
    this.goal = now;
    while (this.t < now) {
      const left = now - this.t;
      const step = left > N1 * MIN ? HOUR : left > 5000 ? MIN : 0;
      const t1 = step ? Math.min(now, (Math.floor(this.t / step) + 1) * step) : now;
      this.step(t1);
    }
  }
  step(t1) {
    const t0 = this.t, dt = Math.max(0.001, (t1 - t0) / 1000), n = this.ids.length, bots = this.bots;
    for (const r of [this.m1, this.h1, this.d1]) r.open(Math.floor((t1 - 1) / r.step));
    if (bots) { this.mf = this.ou(this.mf, 10 * 86400, 0.045, dt, 1); for (let k = 0; k < this.gf.length; k++) this.gf[k] = this.ou(this.gf[k], 7 * 86400, 0.03, dt, 1); }
    const fine = dt <= 5, sE = 0.115 * Math.sqrt(Math.min(1, 2 * LN2 * dt / HLE)), sF = 0.006 * Math.sqrt(Math.min(1, 2 * LN2 * dt / 2400));
    const sum = new Float64Array(8), cnt = new Float64Array(8), hiS = new Float64Array(8), loS = new Float64Array(8), vS = new Float64Array(8);
    for (let i = 0; i < n; i++) {
      if (!this.meta[i]) continue;
      const m0 = this.M[i]; let m1 = m0, hi = m0, lo = m0, v = 0;
      if (bots) {
        const hot = this.news[this.ids[i]] > t1 - 2 * DAY ? 0.35 : 0;
        this.H[i] = this.ou(this.H[i], 7200, 0.4, dt, 1);
        const vv = Math.exp(this.H[i] - 0.08 + hot);
        this.D[i] = this.ou(this.D[i], 72000, 0.013, dt, 1);
        this.E[i] = this.ou(this.E[i], HLE, 0.115 * this.vol[i], dt, 1) + this.D[i] * dt / 86400;
        this.F[i] = this.ou(this.F[i], 2400, 0.006 * this.vol[i], dt, vv);
        m1 = this.calc(i); hi = Math.max(m0, m1); lo = Math.min(m0, m1);
        if (!fine) { const x = m1 * Math.hypot(sE, sF * vv) * this.vol[i] * 0.45; hi += x * Math.abs(this.gauss()); lo -= x * Math.abs(this.gauss()); }
        v = this.robots(i, t1, dt, vv, m0, m1, fine);
        this.M[i] = m1;
      }
      for (const r of [this.m1, this.h1, this.d1]) r.put(i, m1, hi, lo, v, 0);
    }
    if (this.onStep) this.onStep(t1);
    this.indices();
    this.t = t1;
    if (this.onHour && Math.floor(t1 / HOUR) !== Math.floor(t0 / HOUR)) this.onHour(Math.floor(t1 / HOUR), t1);
    if (this.onDay && Math.floor(t1 / DAY) !== Math.floor(t0 / DAY)) this.onDay(Math.floor(t1 / DAY), t1);
  }
  /* Индексы: средняя цена всех токенов и каждой группы */
  indices() {
    const s = new Float64Array(8), c = new Float64Array(8);
    for (let i = 0; i < this.ids.length; i++) { const g = this.g[i]; if (g < 0) continue; s[0] += this.M[i]; c[0]++; s[g + 1] += this.M[i]; c[g + 1]++; }
    for (let k = 0; k < 8; k++) { const v = c[k] ? s[k] / c[k] : 1, i = IX + k; this.M[i] = v; for (const r of [this.m1, this.h1, this.d1]) r.put(i, v, v, v, 0, 0); }
  }
  /* Мелкие сделки роботов: оживляют ленту, но не меняют число купленных токенов */
  robots(i, t, dt, vv, m0, m1, fine) {
    const mean = this.lam[i] * vv * dt;
    if (!fine) {
      const v = Math.max(0, mean * 55 * (1 + this.gauss() * Math.min(0.5, 1 / Math.sqrt(mean + 0.3))));
      if (this.goal - t < 20 * MIN) {                     // биржа только что проснулась: последние сделки этой минуты попадают в ленту
        const n = Math.min(5, Math.round(mean)), T = Array.from({ length: n }, () => t - Math.floor(this.rnd() * dt * 1000)).sort((a, b) => a - b), h = halfSpread(m1);
        T.forEach(x => { const up = this.rnd() < (m1 > m0 ? 0.6 : 0.4) ? 1 : -1, z = 1 - (t - x) / (dt * 1000); this.print(i, [x, Math.round((m0 + (m1 - m0) * z) / TICK) + up * h, Math.max(1, Math.round(v / (n + 1) * (0.4 + 1.2 * this.rnd()))), up, 0]); });
      }
      return v;
    }
    let v = 0, k = 0; const L = Math.exp(-mean); let p = this.rnd(); while (p > L && k < 4) { k++; p *= this.rnd(); }
    for (; k > 0; k--) {
      const up = this.rnd() < (m1 > m0 ? 0.66 : 0.34) ? 1 : -1, h = halfSpread(m1), q = Math.max(1, Math.round(Math.exp(3.5 + this.gauss())));
      this.print(i, [t - Math.floor(this.rnd() * dt * 1000), Math.round(m1 / TICK) + up * h, q, up, 0]); v += q;
    }
    return v;
  }
  print(i, row) { const l = this.tape[i]; l.push(row); if (l.length > 60) l.splice(0, l.length - 60); }

  /* Рыночная заявка: возвращает исполнения, двигает цену. rest: заявки людей на другой стороне */
  take(i, side, want, opt) {
    const r = sweep(i, this.M[i], side, want, opt);
    if (!r.got) return r;
    this.S[i] += side * r.mm;
    if (r.mm) this.setM(i, r.M);
    this.H[i] = Math.max(this.H[i], Math.min(0.8, this.H[i] + 0.1));
    const px = r.fills.map(f => f.px * TICK), hi = Math.max(this.M[i], ...px), lo = Math.min(this.M[i], ...px);
    for (const g of [this.m1, this.h1, this.d1]) g.put(i, this.M[i], hi, lo, r.got, r.got);
    this.print(i, [this.t, Math.round(r.avg / TICK), r.got, side, 1]);
    return r;
  }
  /* Заявка человека стояла в стакане, цена до неё дошла: маркет-мейкер исполняет её по её цене */
  hitRest(i, o) {
    const h = halfSpread(this.M[i]), side = o.sd;       // человек покупает: цена вверх от заявки
    if (side > 0 ? Math.round(this.M[i] / TICK) + h > o.px : Math.round(this.M[i] / TICK) - h < o.px) return 0;
    const r = sweep(i, this.M[i], side, o.left, { lim: o.px });
    if (!r.mm) return 0;
    this.S[i] += side * r.mm; this.setM(i, r.M);
    const px = o.px * TICK;
    for (const g of [this.m1, this.h1, this.d1]) g.put(i, this.M[i], Math.max(px, this.M[i]), Math.min(px, this.M[i]), r.mm, r.mm);
    this.print(i, [this.t, o.px, r.mm, -side, 1]);
    return r.mm;
  }

  /* Свечи для графика. Мелкие из минут, часовые из часов, дневные из дней */
  candles(i, tf, n) {
    const T = { '1m': [this.m1, 1], '5m': [this.m1, 5], '15m': [this.m1, 15], '30m': [this.m1, 30], '1h': [this.h1, 1], '4h': [this.h1, 4], '1d': [this.d1, 1], '1w': [this.d1, 7] }[tf];
    if (!T || i < 0 || i >= NS) return null;
    const [r, k] = T, off = k === 7 ? 4 : 0;             // неделя начинается с понедельника
    const last = Math.floor((r.b + (k === 7 ? 3 : 0)) / k); let first = Math.max(Math.ceil((r.b0 + (k === 7 ? 3 : 0)) / k), last - n + 1);
    const P = x => Math.round(x * 1e4), o = [], h = [], l = [], c = [], v = [], u = []; let t0 = null;
    for (let b = first; b <= last; b++) {
      let O = 0, H = 0, L = 0, C = 0, V = 0, U = 0;
      for (let j = 0; j < k; j++) {
        const q = b * k + j - (k === 7 ? 3 : 0), cc = r.at(i, q, 3); if (!cc) continue;
        if (!O) { O = r.at(i, q, 0); H = r.at(i, q, 1); L = r.at(i, q, 2); } else { H = Math.max(H, r.at(i, q, 1)); L = Math.min(L, r.at(i, q, 2)); }
        C = cc; V += r.at(i, q, 4); U += r.at(i, q, 5);
      }
      if (!O) { if (t0 == null) continue; O = H = L = C = c[c.length - 1] / 1e4; }
      if (t0 == null) t0 = (b * k - (k === 7 ? 3 : 0)) * r.step;
      o.push(P(O)); h.push(P(H)); l.push(P(L)); c.push(P(C)); v.push(Math.round(V)); u.push(Math.round(U));
    }
    return { t0, dt: k * r.step, o, h, l, c, v, u };
  }
  priceAgo(i, ms) {                                       // цена ms назад
    const t = this.t - ms, b = Math.floor(t / MIN);
    if (b >= this.m1.b0) return this.m1.at(i, b, 3) || this.M[i];
    const c = Math.floor(t / HOUR); return this.h1.at(i, Math.max(c, this.h1.b0), 3) || this.M[i];
  }
  day(i) {                                                // сутки: открытие, максимум, минимум, объём, объём людей
    const b1 = this.m1.b, b0 = Math.max(this.m1.b0, b1 - 1439), d = this.m1.d; let h = 0, l = 1e9, v = 0, u = 0;
    for (let b = b0; b <= b1; b++) { const k = (b % N1) * ROW + i * F; if (!d[k + 3]) continue; if (d[k + 1] > h) h = d[k + 1]; if (d[k + 2] < l) l = d[k + 2]; v += d[k + 4] * d[k + 3]; u += d[k + 5] * d[k + 3]; }
    return { o: this.priceAgo(i, DAY), h: h || this.M[i], l: l === 1e9 ? this.M[i] : l, v, u };
  }
  spark(i, n = 28, hrs = 6) { const out = []; for (let k = n - 1; k >= 0; k--) { const b = this.h1.b - k * hrs; out.push(Math.round((this.h1.at(i, Math.max(b, this.h1.b0), 3) || this.M[i]) * 1e4)); } out[n - 1] = Math.round(this.M[i] * 1e4); return out; }

  dump() {
    const n = this.ids.length, a = x => Array.from(x.subarray(0, n), z => +z.toPrecision(9));
    return { t: this.t, open: this.open, sim0: this.sim0, ids: this.ids, M: a(this.M), E: a(this.E), F: a(this.F), H: a(this.H), D: a(this.D), mf: this.mf, gf: Array.from(this.gf) };
  }
  restore(s) {
    this.t = s.t; this.last = s.M || []; this.open = s.open; this.sim0 = s.sim0; this.mf = s.mf; s.gf.forEach((v, i) => this.gf[i] = v);
    s.E.forEach((v, i) => { this.E[i] = v; this.F[i] = s.F[i]; this.H[i] = s.H[i]; this.D[i] = s.D[i]; });
  }
}
