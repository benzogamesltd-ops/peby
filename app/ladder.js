/* Математика стакана. Один файл на двоих: сервер (worker/) исполняет по нему сделки,
   браузер по нему же рисует стакан и заранее считает цену исполнения. */
export const TICK = 1e-4;                 // шаг цены
export const K = 1e6;                     // базовая цена растёт на 1,0000 за каждый купленный миллион
export const SUPPLY = 1e7;                // выпуск каждого токена
export const Q = K * TICK;                // в среднем 100 токенов на один шаг цены
export const FEE = 0.001;                 // комиссия рыночной заявки, 0,1 %
export const FEE_MAKER = 0.0005;          // комиссия лимитной заявки, стоявшей в стакане, 0,05 %

export const basePrice = sold => 1 + sold / K;
export const halfSpread = M => Math.max(1, Math.round(M * 3));   // половина спреда в шагах, около 0,03 %

const mix = (a, b) => {
  let h = Math.imul(a ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul((b + 0x7F4A7C15) | 0, 0xC2B2AE35);
  h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
};
/* Толщина уровня. Зависит только от токена и цены, поэтому путь цены вверх и вниз
   стоит одинаково и на «качелях» маркет-мейкера заработать нельзя. Среднее значение 1. */
export const weight = (s, c) =>
  (0.35 + 1.3 * mix(s + 1, c)) * (0.5 + mix(s + 501, c >> 3)) * (0.6 + 0.8 * mix(s + 1001, c >> 5));

/* Проводит заявку через лестницу маркет-мейкера и встречные заявки людей.
   side: 1 покупка, -1 продажа; want: сколько токенов; opt.cap: потолок в талерах с комиссией;
   opt.lim: предельная цена в шагах; opt.rest: встречные заявки, лучшие первыми, {px, left}. */
export function sweep(s, M, side, want, opt = {}) {
  const h = halfSpread(M), fee = opt.fee ?? FEE, lim = opt.lim, rest = opt.rest || [], cap = opt.cap ?? Infinity;
  let x = M / TICK, left = want, spent = 0, got = 0, mm = 0, ri = 0, n = 0;
  let c = side > 0 ? Math.floor(x + 1e-9) : Math.ceil(x - 1e-9) - 1;
  const fills = [];
  const can = (px, q) => cap === Infinity ? q : Math.min(q, Math.floor((cap - spent) / (px * TICK * (1 + fee)) + 1e-9));
  const add = (px, q, o) => {
    const f = fills[fills.length - 1];
    if (f && !o && !f.o && f.px === px) f.q += q; else fills.push({ px, q, o: o || null });
    left -= q; got += q; spent += q * px * TICK * (1 + fee); if (!o) mm += q;
  };
  while (left >= 1 && n++ < 200000) {
    const px = side > 0 ? c + 1 + h : c - h, o = rest[ri];
    if (o && (side > 0 ? o.px <= px : o.px >= px)) {            // заявка человека не хуже: она первая
      if (lim != null && (side > 0 ? o.px > lim : o.px < lim)) break;
      const all = o.left, q = can(o.px, Math.min(left, all));
      if (q < 1) break;
      add(o.px, q, o);
      if (q < all) break;
      ri++; continue;
    }
    if (px < 1 || (lim != null && (side > 0 ? px > lim : px < lim))) break;
    const W = weight(s, c) * Q, have = Math.floor(W * (side > 0 ? c + 1 - x : x - c) + 1e-9);
    if (have >= 1) {
      const q = can(px, Math.min(left, have));
      if (q < 1) break;
      add(px, q);
      if (q < have) { x += side * q / W; break; }
    }
    x = side > 0 ? c + 1 : c; c += side;
  }
  let sum = 0; for (const f of fills) sum += f.px * f.q;
  return { fills, got, mm, M: x * TICK, sum: sum * TICK, avg: got ? sum * TICK / got : 0, last: fills.length ? fills[fills.length - 1].px : 0 };
}

/* Уровни стакана для показа: n уровней с шагом group, вместе с заявками людей (rest: [px, q]). */
export function levels(s, M, side, group, n, rest = []) {
  const h = halfSpread(M), x = M / TICK, out = [], at = px => side > 0 ? Math.ceil(px / group) * group : Math.floor(px / group) * group;
  let c = side > 0 ? Math.floor(x + 1e-9) : Math.ceil(x - 1e-9) - 1, first = true, cur = null;
  for (let i = 0; i < n * group + group + 2; i++) {
    const px = side > 0 ? c + 1 + h : c - h; if (px < 1) break;
    const q = weight(s, c) * Q * (first ? (side > 0 ? c + 1 - x : x - c) : 1); first = false;
    const b = at(px);
    if (!cur || cur.px !== b) { if (out.length === n) break; cur = { px: b, q: 0, u: 0 }; out.push(cur); }
    cur.q += q; c += side;
  }
  for (const [px, q] of rest) {
    const b = at(px); let l = out.find(z => z.px === b);
    if (!l) { if (!out.length || (side > 0 ? b > out[out.length - 1].px : b < out[out.length - 1].px)) continue; l = { px: b, q: 0, u: 0 }; out.push(l); }
    l.q += q; l.u += q;
  }
  out.sort((a, b) => side > 0 ? a.px - b.px : b.px - a.px);
  return out.slice(0, n);
}
