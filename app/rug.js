/* Ручник рынка: каждый человек это ромб вышивки. Место от центра по рейтингу, цвет нити по изменению цены. */
import { S, $, $$, PEOPLE, BY, T, rank, chg, chg7, pct, cls, tok, nm, url, logo, esc, lpx, bind, on, p4, px } from './core.js';
const Q = [0.005, 0.025, 0.06];
const step = c => { const a = Math.abs(c), k = a < Q[0] ? 0 : a < Q[1] ? 1 : a < Q[2] ? 2 : 3; return c < 0 ? -k : k; };
/* Ступенчатый ромб из n рядов стежков */
const dia = (R, n) => { const u = R / (n + 0.5), P = (x, y) => (x * u).toFixed(2) + ' ' + (y * u).toFixed(2); let d = 'M' + P(-0.5, -n - 0.5); for (let j = -n; j <= n; j++) { const w = n - Math.abs(j) + 0.5; d += 'L' + P(w, j - 0.5) + 'L' + P(w, j + 0.5); } for (let j = n; j >= -n; j--) { const w = n - Math.abs(j) + 0.5; d += 'L' + P(-w, j + 0.5) + 'L' + P(-w, j - 0.5); } return d + 'z'; };
export function rug(root) {
  let per = 'd', W = 0, cells = {}, sel = null, first = true; const val = id => per === 'd' ? chg(id) : chg7(id);
  root.classList.add('rug'); root.innerHTML = `<div class="rh"></div><div class="rinf" aria-live="off"></div><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div class="lgd" aria-hidden="true"><span>−6%</span>${[-3, -2, -1, 0, 1, 2, 3].map(k => `<i class="q${k + 3}"></i>`).join('')}<span>+6%</span></div><div class="chips" style="margin:0;padding:0"><button data-p="d" class="on">${T('24 часа')}</button><button data-p="w">${T('7 дней')}</button></div></div>`;
  const box = $('.rh', root), inf = $('.rinf', root);
  function layout() {
    const w = Math.round(box.clientWidth); if (!w || w === W) return; W = w; const n = PEOPLE.length, goal = w < 640 ? 47 : 60; let best = null;
    for (let c = 5; c <= 26; c++) for (let r = 3; r <= 25; r += 2) { const cap = (r + 1) / 2 * c + (r - 1) / 2 * (c - 1), D = w / c; if (cap < n || D < 42 || D > 74) continue; const s = (cap - n) * 0.8 + Math.abs(D - goal) * 0.6; if (!best || s < best.s) best = { s, c, r, D }; }
    const { c, r, D } = best, H = (r + 1) * D / 2, at = []; for (let j = 0; j < r; j++) for (let i = 0; i < c - (j % 2); i++) at.push({ x: (i + 0.5 + (j % 2) / 2) * D, y: (j + 1) * D / 2 });
    at.forEach(p => p.d = Math.hypot((p.x - w / 2) / w * 1.5, (p.y - H / 2) / H * 1.1) + p.x * 1e-6); at.sort((a, b) => a.d - b.d);
    const R = D / 2 - 1.1, d = dia(R, 6), f = dia(R * 0.42, 2), big = D > 54, pad = D * 0.3; let s = '';
    rank().forEach((p, k) => { const q = at[k], v = val(p.id); s += `<g transform="translate(${q.x.toFixed(1)} ${q.y.toFixed(1)})" data-id="${p.id}"><g${first ? ` class="in" style="animation-delay:${Math.round(k * 7)}ms"` : ''}><path class="cell" d="${d}"/><text y="${big ? -0.5 : 3.4}">${p.tok}</text>${big ? `<text class="c" y="10.5"></text>` : ''}</g></g>`; });
    at.slice(n).forEach(q => s += `<path class="fil" d="${f}" transform="translate(${q.x.toFixed(1)} ${q.y.toFixed(1)})"/>`);
    for (let i = 0; i <= c; i++) for (const y of [D / 4 - 1, H - D / 4 + 1]) if (i > 0 && i < c) s += `<path class="fil" d="${dia(R * 0.2, 1)}" transform="translate(${(i * D).toFixed(1)} ${y.toFixed(1)})"/>`;
    box.innerHTML = `<svg viewBox="0 0 ${w} ${H.toFixed(1)}" role="img" aria-label="${T('Карта рынка: 92 токена, цвет показывает изменение цены. Те же данные есть в таблице ниже.')}">${s}</svg>`; cells = {}; $$('g[data-id]', box).forEach(g => cells[g.dataset.id] = g); if (first) { first = false; setTimeout(() => $$('.in', box).forEach(g => { g.classList.remove('in'); g.style.animationDelay = ''; }), n * 7 + 400); } color();
  }
  const color = () => { for (const id in cells) { const g = cells[id], v = val(id), q = 'q' + (step(v) + 3); if (g._q !== q) { g.classList.remove(g._q); g.classList.add(q); g._q = q; } const c = $('.c', g); if (c) { const t = pct(v, 1); if (c.textContent !== t) c.textContent = t; } } };
  const hint = `<span class="mut">${T('Каждый ромб это человек. Чем ближе к центру, тем выше место в рейтинге. Синяя нить: цена выросла, красная: упала.')}</span>`; inf.innerHTML = hint;
  const show = id => { if (sel) cells[sel]?.classList.remove('on'); sel = id; if (!id) { inf.innerHTML = hint; return; } cells[id]?.classList.add('on'); const p = BY[id], v = val(id); inf.innerHTML = `${logo(id, 40)}<div style="flex:1;min-width:0"><b class="d" style="font-size:15px">${p.tok}</b> <span class="mut">${esc(nm(p))}</span><br><b class="num">${lpx(id)}</b> <b class="num ${cls(v)}">${pct(v)}</b></div><a class="btn s" href="${url(id)}">${T('Торговать')}</a>`; bind(); };
  const hit = e => e.target.closest?.('g[data-id]')?.dataset.id;
  box.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { const id = hit(e); if (id && id !== sel) show(id); } });
  let type = 'mouse'; box.addEventListener('pointerdown', e => type = e.pointerType); box.addEventListener('click', e => { const id = hit(e); if (!id) return; if (type === 'mouse' || id === sel) location.href = url(id); else show(id); });
  root.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; per = b.dataset.p; $$('[data-p]', root).forEach(x => x.classList.toggle('on', x === b)); color(); if (sel) show(sel); });
  layout(); new ResizeObserver(layout).observe(box); on('tick', color); on('stat', color); on('ready', () => { color(); });
  on('ev', l => l.forEach(([, k, id]) => { const g = k === 'T' && cells[id]; if (!g) return; const c = $('.cell', g).cloneNode(); c.setAttribute('class', 'hit'); g.append(c); setTimeout(() => c.remove(), 1200); }));
}
