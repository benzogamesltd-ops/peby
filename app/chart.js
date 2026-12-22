/* Свечной график на TradingView Lightweight Charts (Apache-2.0, vendor/lightweight-charts.js) */
import { S, T, on, call, ls, js, p4, pct, cmp, cls, tok, left, now } from './core.js';
import { basePrice } from './ladder.js';
const L = window.LightweightCharts, STEP = { '1m': 6e4, '5m': 3e5, '15m': 9e5, '30m': 18e5, '1h': 36e5, '4h': 144e5, '1d': 864e5, '1w': 6048e5 };
export const TFS = [['1m', '1м'], ['5m', '5м'], ['15m', '15м'], ['30m', '30м'], ['1h', '1ч'], ['4h', '4ч'], ['1d', '1Д'], ['1w', '1Н']];
export const IND = [['vol', 'Объём'], ['ma', 'MA 7, 25, 99'], ['ema', 'EMA 9, 21'], ['boll', 'Полосы Боллинджера'], ['base', 'Базовая цена'], ['rsi', 'RSI 14'], ['macd', 'MACD'], ['news', 'Новости на графике'], ['mine', 'Мои сделки и заявки']];
const PF = { type: 'custom', formatter: p4, minMove: 0.0001 };
const css = k => getComputedStyle(document.documentElement).getPropertyValue(k).trim(), OFF = -new Date().getTimezoneOffset() * 60, X = ms => ms / 1000 + OFF;

/* ---------- расчёт индикаторов ---------- */
const sma = (a, n) => { let s = 0; return a.map((v, i) => { s += v; if (i >= n) s -= a[i - n]; return i >= n - 1 ? s / n : null; }); };
const ema = (a, n) => { const k = 2 / (n + 1); let e = null; return a.map((v, i) => { e = e == null ? v : v * k + e * (1 - k); return i >= n - 1 ? e : null; }); };
const boll = (a, n = 20, m = 2) => { const ma = sma(a, n); return ma.map((v, i) => { if (v == null) return null; let s = 0; for (let j = i - n + 1; j <= i; j++) s += (a[j] - v) ** 2; const d = Math.sqrt(s / n) * m; return [v + d, v, v - d]; }); };
const rsi = (a, n = 14) => { let g = 0, l = 0; return a.map((v, i) => { if (!i) return null; const d = v - a[i - 1], u = Math.max(d, 0), w = Math.max(-d, 0); if (i <= n) { g += u / n; l += w / n; } else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + w) / n; } return i >= n ? 100 - 100 / (1 + g / (l || 1e-9)) : null; }); };
const macd = a => { const f = ema(a, 12), s = ema(a, 26), m = a.map((_, i) => s[i] == null ? null : f[i] - s[i]), k = m.findIndex(v => v != null); if (k < 0) return []; const sg = ema(m.slice(k), 9); return m.map((v, i) => v == null ? null : [v, sg[i - k], sg[i - k] == null ? null : v - sg[i - k]]); };

/* Заштрихованная область до открытия торгов: там цену двигали только роботы */
class Before { constructor(t, text) { this.t = t; this.text = text; } attached({ chart, requestUpdate }) { this.c = chart; this.u = requestUpdate; } detached() { this.c = null; }
  view(z, draw) { const me = this; return { zOrder: () => z, renderer: () => ({ draw(tg) { if (!me.c) return; const ts = me.c.timeScale(), r = ts.getVisibleRange(); if (!r || r.from >= me.t) return; const x = me.t >= r.to ? null : ts.timeToCoordinate(me.t); tg.useBitmapCoordinateSpace(({ context: g, bitmapSize: b, horizontalPixelRatio: h, verticalPixelRatio: v }) => draw(g, x == null ? b.width : x * h, x != null, b.height, h, v)); } }) }; }
  paneViews() {
    const me = this; return [this.view('bottom', (g, w, edge, H, h, v) => { g.fillStyle = css('--soft'); g.fillRect(0, 0, w, H); if (edge) { g.fillStyle = css('--line2'); for (let y = 0; y < H; y += 8 * v) g.fillRect(w - h, y, 2 * h, 4 * v); } }),
      this.view('top', (g, w, edge, H, h, v) => { if (w <= 150 * h) return; g.font = `600 ${11 * v}px Manrope`; g.textBaseline = 'top'; g.textAlign = 'left'; const m = g.measureText(me.text).width; if (m > w) return; g.fillStyle = css('--soft'); g.fillRect(6 * h, 3 * v, m + 8 * h, 16 * v); g.fillStyle = css('--mut'); g.fillText(me.text, 10 * h, 6 * v); })];
  }
}

export class Chart {
  constructor(el, id) {
    this.el = el; this.id = id; this.tf = ls.get('bpe_tf', '5m'); if (!STEP[this.tf]) this.tf = '5m'; this.type = ls.get('bpe_ct', 'candles'); this.ind = { vol: 1, news: 1, mine: 1, ...js('bpe_ind', {}) }; this.cmp = null; this.lines = []; this.extra = []; this.d = null;
    this.c = L.createChart(el, { autoSize: true, layout: { fontFamily: 'Manrope, sans-serif', fontSize: 11, attributionLogo: true, panes: { separatorColor: css('--line'), enableResize: true } }, rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.1, bottom: 0.22 } }, timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false, rightOffset: 4, barSpacing: innerWidth < 700 ? 7 : 8, minBarSpacing: 1.5 }, crosshair: { mode: 0 }, localization: { locale: window.BPE_LOC }, handleScroll: { vertTouchDrag: false } });
    this.c.subscribeCrosshairMove(p => this.legend(p)); this.c.subscribeClick(p => { const h = p.hoveredObjectId; if (typeof h === 'string' && h[0] === 'n') this.onNews?.(+h.slice(1)); }); this.c.timeScale().subscribeVisibleLogicalRangeChange(() => this.before?.u?.()); this.theme(); on('theme', () => { this.theme(); this.draw(); });
  }
  theme() { this.c.applyOptions({ layout: { background: { type: 'solid', color: 'transparent' }, textColor: css('--mut'), panes: { separatorColor: css('--line') } }, grid: { vertLines: { color: css('--soft2') }, horzLines: { color: css('--soft2') } }, crosshair: { vertLine: { color: css('--mut'), labelBackgroundColor: css('--ink') }, horzLine: { color: css('--mut'), labelBackgroundColor: css('--ink') } } }); }
  async load(keep) {
    const tf = this.tf, k = ++this._k || (this._k = 1); let r; try { r = await call('candles', { s: this.id, tf, n: 800 }); } catch { return; } if (k !== this._k) return; this.at = Date.now();
    if (this.cmp) { const z = await call('candles', { s: this.cmp, tf, n: 800 }).catch(() => null); this.z = z; } else this.z = null;
    this.d = { t0: r.t0, dt: r.dt, o: r.o.map(x => x / 1e4), h: r.h.map(x => x / 1e4), l: r.l.map(x => x / 1e4), c: r.c.map(x => x / 1e4), v: r.v, u: r.u }; this.draw(!keep);
  }
  T(i) { return X(this.d.t0 + i * this.d.dt); }
  add(def, o, pane = 0) { const s = this.c.addSeries(def, { priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, ...o }, pane); this.extra.push(s); return s; }
  line(a, color, o = {}, pane) { const s = this.add(L.LineSeries, { color, lineWidth: 1.5, priceFormat: PF, ...o }, pane); s.setData(a.map((v, i) => v == null ? { time: this.T(i) } : { time: this.T(i), value: v })); return s; }
  draw(fit) {
    const d = this.d; if (!d) return; const ts = this.c.timeScale(), rg = fit ? null : ts.getVisibleLogicalRange(); this.mk?.detach?.(); this.mk = null; this.extra.forEach(s => this.c.removeSeries(s)); this.extra = []; if (this.main) this.c.removeSeries(this.main); this.lines = [];
    const up = css('--up'), dn = css('--dn'), pf = { priceFormat: PF }, cd = this.type === 'candles'; this.cd = cd;
    this.c.priceScale('right').applyOptions({ mode: this.z ? 2 : 0 });
    this.main = cd ? this.c.addSeries(L.CandlestickSeries, { upColor: up, downColor: dn, wickUpColor: up, wickDownColor: dn, borderVisible: false, ...pf }) : this.type === 'line' ? this.c.addSeries(L.LineSeries, { color: css('--red'), lineWidth: 2, ...pf }) : this.c.addSeries(L.AreaSeries, { lineColor: css('--red'), topColor: css('--red') + '40', bottomColor: css('--red') + '00', lineWidth: 2, ...pf });
    this.main.setData(d.c.map((c, i) => cd ? { time: this.T(i), open: d.o[i], high: d.h[i], low: d.l[i], close: c } : { time: this.T(i), value: c }));
    this.before = new Before(X(Math.ceil(S.open / d.dt) * d.dt), T('До открытия торгов: симуляция роботов')); this.main.attachPrimitive(this.before);
    if (this.ind.vol) { const o = { priceScaleId: 'vol', priceFormat: { type: 'volume' } }; this.vs = this.add(L.HistogramSeries, { ...o, color: css('--line2') }); this.vu = this.add(L.HistogramSeries, { ...o, color: css('--goldl') }); this.c.priceScale('vol').applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } }); this.vs.setData(d.v.map((v, i) => ({ time: this.T(i), value: v }))); this.vu.setData(d.u.map((v, i) => v ? { time: this.T(i), value: v } : { time: this.T(i) })); } else this.vs = this.vu = null;
    const c = d.c, G = css('--gold'), V = '#8A5FBF', B = css('--upt'); if (this.ind.ma) { this.line(sma(c, 7), G); this.line(sma(c, 25), V); this.line(sma(c, 99), css('--mut')); } if (this.ind.ema) { this.line(ema(c, 9), B); this.line(ema(c, 21), G); }
    if (this.ind.boll) { const b = boll(c); [0, 1, 2].forEach(k => this.line(b.map(v => v && v[k]), k === 1 ? V : css('--mut'), { lineWidth: 1, lineStyle: k === 1 ? 2 : 0 })); }
    if (this.z) { const z = this.z, m = new Map(z.c.map((v, i) => [z.t0 + i * z.dt, v / 1e4])); const s = this.add(L.LineSeries, { color: V, lineWidth: 2, lastValueVisible: true, title: tok(this.cmp), priceFormat: PF }); s.setData(d.c.map((_, i) => { const v = m.get(d.t0 + i * d.dt); return v ? { time: this.T(i), value: v } : { time: this.T(i) }; })); }
    let pane = 1; if (this.ind.rsi) { const s = this.line(rsi(c), V, { priceFormat: { type: 'custom', formatter: v => String(Math.round(v)), minMove: 1 }, lastValueVisible: true, title: 'RSI' }, pane++); [30, 70].forEach(p => s.createPriceLine({ price: p, color: css('--line2'), lineWidth: 1, lineStyle: 2, axisLabelVisible: false })); }
    if (this.ind.macd) { const m = macd(c), h = this.add(L.HistogramSeries, { priceFormat: PF }, pane); h.setData(m.map((v, i) => v && v[2] != null ? { time: this.T(i), value: v[2], color: v[2] >= 0 ? up : dn } : { time: this.T(i) })); this.line(m.map(v => v && v[0]), B, {}, pane); this.line(m.map(v => v && v[1]), G, {}, pane); pane++; }
    this.c.panes().slice(1).forEach(p => p.setHeight(84)); this.marks(); if (rg) ts.setVisibleLogicalRange(rg); else { const n = d.c.length, w = Math.max(40, Math.floor(this.el.clientWidth / (innerWidth < 700 ? 7 : 8))); ts.setVisibleLogicalRange({ from: n - w + 5, to: n + 4 }); } this.legend();
  }
  marks() {
    const d = this.d; if (!d || !this.main) return; this.lines.forEach(l => this.main.removePriceLine(l)); this.lines = []; const m = [], me = S.me, id = this.id, end = d.t0 + d.c.length * d.dt, slot = t => X(d.t0 + Math.floor((t - d.t0) / d.dt) * d.dt), PL = (p, color, title, st = 2) => this.lines.push(this.main.createPriceLine({ price: p, color, title, lineWidth: 1, lineStyle: st, axisLabelVisible: true }));
    if (this.ind.news) (window.BPE_NEWS || []).forEach((n, k) => { const t = Date.parse(n.d + 'T09:00:00Z'); if ((n.p || []).includes(id) && t >= d.t0 && t < end) m.push({ time: slot(t), position: 'aboveBar', shape: 'square', color: css('--gold'), text: T('Н'), id: 'n' + k, size: 1 }); });
    if (this.ind.mine && me) { me.h.filter(h => h[1] === id && h[0] >= d.t0).forEach(h => m.push({ time: slot(h[0]), position: h[2] > 0 ? 'belowBar' : 'aboveBar', shape: h[2] > 0 ? 'arrowUp' : 'arrowDown', color: h[2] > 0 ? css('--up') : css('--dn') })); const p = me.pos[id], g = me.gd[id] || {}; if (p) PL(p[1] / p[0], css('--mut'), T('вход'), 1); if (g.sl) PL(g.sl / 1e4, css('--dn'), T('стоп')); if (g.tp) PL(g.tp / 1e4, css('--up'), T('тейк')); me.ord.filter(o => o.s === id).forEach(o => PL(o.px / 1e4, o.sd > 0 ? css('--up') : css('--dn'), T(o.sd > 0 ? 'покупка' : 'продажа'), 3)); }
    if (this.ind.base) PL(basePrice(S.s[S.ix[id]] || 0), css('--goldl'), T('базовая'), 0);
    m.sort((a, b) => a.time - b.time); if (this.mk) this.mk.setMarkers(m); else this.mk = L.createSeriesMarkers(this.main, m);
  }
  /* Новая цена и сделки: дописывают последнюю свечу или открывают следующую */
  live(p, rows) {
    const d = this.d; if (!d || !this.main) return; let i = d.c.length - 1; const b = Math.floor((S.t - d.t0) / d.dt); if (b > i + 1 || Date.now() - this.at > 6e5) { this.at = Date.now(); return this.load(true); }
    if (b === i + 1) { const c = d.c[i]; d.o.push(c); d.h.push(c); d.l.push(c); d.c.push(c); d.v.push(0); d.u.push(0); i++; }
    d.c[i] = p; d.h[i] = Math.max(d.h[i], p); d.l[i] = Math.min(d.l[i], p); for (const [, x, q, , u] of rows) { d.v[i] += q; if (u) { d.u[i] += q; d.h[i] = Math.max(d.h[i], x / 1e4); d.l[i] = Math.min(d.l[i], x / 1e4); } }
    const t = this.T(i); this.main.update(this.cd ? { time: t, open: d.o[i], high: d.h[i], low: d.l[i], close: p } : { time: t, value: p }); if (this.vs) { this.vs.update({ time: t, value: d.v[i] }); if (d.u[i]) this.vu.update({ time: t, value: d.u[i] }); } if (!this.hov) this.legend();
  }
  legend(p) {
    const d = this.d, el = this.lg; if (!d || !el) return; let i = d.c.length - 1; this.hov = !!(p && p.time); if (this.hov) { const k = Math.round((p.time - OFF) * 1000 - d.t0) / d.dt; if (k >= 0 && k <= i) i = Math.round(k); } const c = d.c[i], o = d.o[i], z = c / o - 1, f = (n, v) => `<span>${n} <b>${v}</b></span>`;
    el.innerHTML = `<span class="mut">${new Date(d.t0 + i * d.dt).toLocaleString(window.BPE_LOC, d.dt >= 864e5 ? { day: '2-digit', month: '2-digit', year: '2-digit' } : { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>${f(T('О'), p4(o))}${f(T('Макс'), p4(d.h[i]))}${f(T('Мин'), p4(d.l[i]))}${f(T('З'), p4(c))}<b class="${cls(z)}">${pct(z)}</b>${this.ind.vol ? `<span>${T('Объём')} <b>${cmp(d.v[i])}</b>${d.u[i] ? `, ${T('люди')} <b style="color:var(--gold)">${cmp(d.u[i])}</b>` : ''}</span>` : ''}`;
  }
  set(k, v) { if (k === 'tf') { this.tf = v; ls.set('bpe_tf', v); this.load(); } else if (k === 'type') { this.type = v; ls.set('bpe_ct', v); this.draw(); } else if (k === 'cmp') { this.cmp = v; this.load(true); } else { this.ind[k] = v ? 1 : 0; ls.set('bpe_ind', JSON.stringify(this.ind)); this.draw(); } }
  closes() { const d = this.d; return d ? left(d.t0 + d.c.length * d.dt - now()) : ''; }
}
