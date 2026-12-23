/* Клиент биржи: соединение, состояние рынка, числа, имена, живые цены на странице */
import { TICK, FEE, SUPPLY, basePrice } from './ladder.js';
import { rankPeople, GROUPS, NICKS, tagNews } from './shared.js';

export const T = window.BPE_T, LANG = window.BPE_LANG, LOC = window.BPE_LOC;
export const PEOPLE = window.BPE_PEOPLE, BY = {}, TOK = {};
PEOPLE.forEach(p => { BY[p.id] = p; TOK[p.tok] = p; }); if (window.BPE_NEWS) tagNews(window.BPE_NEWS, PEOPLE);
export const GN = { lead: 'Лидеры', cab: 'Кабинет и Офис', cc: 'Координационный совет', pol: 'Политики и кандидаты', hr: 'Правозащита и медиа', pub: 'Общество', mem: 'Мемориал' };
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch { return d; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* хранилище закрыто */ } } };
export const js = (k, d) => { try { return JSON.parse(ls.get(k, '')) ?? d; } catch { return d; } };

['bpe_v4', 'bpe_cand_v1', 'bpe_votes_v4'].forEach(k => ls.set(k, null));   // прежняя версия сайта держала в браузере почту и пароль, они больше не нужны

/* ---------- числа ---------- */
const nf = (a, b, o) => new Intl.NumberFormat(LOC, { minimumFractionDigits: a, maximumFractionDigits: b, ...o }), F4 = nf(4, 4), F2 = nf(2, 2), F0 = nf(0, 0), FC = new Intl.NumberFormat(LOC, { notation: 'compact', maximumFractionDigits: 1 });
export const p4 = x => F4.format(x), tal = x => F2.format(Math.abs(x) < 0.005 ? 0 : x), n0 = x => F0.format(x), cmp = x => Math.abs(x) < 1000 ? F0.format(x) : FC.format(x);
export const sgn = x => x > 0 ? '+' : x < 0 ? '−' : '';
export const pct = (x, d = 2) => { const v = Math.abs(x * 100), s = nf(d, d).format(v); return (+v.toFixed(d) ? sgn(x) : '') + s + '%'; };
export const dtal = x => sgn(+x.toFixed(2)) + F2.format(Math.abs(x));
export const cls = (x, d = 2) => { const e = 0.5 / 10 ** (d + 2); return x > e ? 'up' : x < -e ? 'dn' : ''; };
const BEM = 'студзеня лютага сакавіка красавіка траўня чэрвеня ліпеня жніўня верасня кастрычніка лістапада снежня'.split(' ');
export const dday = d => { d = new Date(d); return LANG === 'be' ? d.getDate() + ' ' + BEM[d.getMonth()] + ' ' + d.getFullYear() : d.toLocaleDateString(LOC, { day: 'numeric', month: 'long', year: 'numeric' }); };
export const dtime = t => new Date(t).toLocaleString(LOC, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export const hms = t => new Date(t).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
export const left = ms => { ms = Math.max(0, ms); const h = Math.floor(ms / 36e5), m = Math.floor(ms / 6e4) % 60, s = Math.floor(ms / 1e3) % 60, z = x => String(x).padStart(2, '0'); return h > 47 ? T('{n} дн.', { n: Math.floor(h / 24) }) : z(h) + ':' + z(m) + ':' + z(s); };

/* ---------- имена и рисунки ---------- */
const NI = { be: 0, uk: 1, pl: 2, en: 2, de: 2 }[LANG];
export const nm = p => (NI != null && window.BPE_NAMES?.[p.id]?.[NI]) || p.real;
export const nick = a => a ? NICKS[a[0] % NICKS.length][LANG === 'ru' || LANG === 'uk' || LANG === 'be' ? 0 : 1] + '-' + a[1] : T('Участник');
export const tok = id => id[0] === '#' ? T({ '#all': 'Весь рынок', '#top10': 'Топ-10' }[id] || GN[id.slice(1)]) : BY[id]?.tok || id;
export const url = id => 'token?s=' + (BY[id]?.tok || id);
export const logo = (id, s = 40) => `<img class="lg" style="--s:${s}px" src="logos/${id}.svg" width="${s}" height="${s}" alt="" loading="lazy" decoding="async">`;
/* Фото человека, если владелец сайта его добавил: поле photo в data/people.js, файл в photos/ */
export const photo = (p, s) => p.photo ? `<img class="ph" style="--s:${s}px" src="${esc(p.photo)}" width="${s}" height="${s}" alt="${esc(nm(p))}" loading="lazy" decoding="async">` : '';
export function coin3d(id, s, spin) {
  const h = Math.max(1.5, s / 18), n = 5; let e = ''; for (let k = 0; k < n; k++) e += `<i class="e" style="--z:${(-h + 2 * h * k / (n - 1)).toFixed(2)}px"></i>`;
  return `<span class="c3w" style="--s:${s}px;--h:${h.toFixed(2)}px"><span class="c3 ${(window.BPE_COIN || {})[id] || 'red'}${spin ? ' spin' : ''}">${e}<span class="f"><img src="logos/${id}.svg" alt=""></span><span class="k"><img src="logos/pahonia.webp" alt=""></span></span></span>`;
}
/* Орнамент-аватар: узор вышивки, который строится из случайного кода счёта */
export function ava(seed, s = 36) {
  let h = 2166136261; for (const c of String(seed)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  const r = () => { h = Math.imul(h ^ h >>> 15, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; }; r();
  const C = [['#C8102E', '#7A0F24'], ['#C8102E', '#2457C5'], ['#7A0F24', '#C8A04A'], ['#C8102E', '#2A1D21']][Math.floor(r() * 4)]; let o = '';
  const D = ['', ''];
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if (r() < (x + y < 3 ? 0.7 : x + y < 6 ? 0.5 : 0.22)) { const k = r() < 0.68 ? 0 : 1; for (const q of new Set([[4 + x, 4 + y], [4 - x, 4 + y], [4 + x, 4 - y], [4 - x, 4 - y]].map(z => z.join(' ')))) D[k] += `M${q}h1v1h-1z`; }
  D.forEach((d, k) => { if (d) o += `<path fill="${C[k]}" d="${d}"/>`; });
  return `<svg class="av" width="${s}" height="${s}" viewBox="-1 -1 11 11" shape-rendering="crispEdges" aria-hidden="true"><path fill="#fff" d="M-1-1h11v11h-11z"/>${o}</svg>`;
}
export const botIcon = (s = 36) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path fill="var(--soft2)" d="M0 0h24v24H0z"/><path fill="var(--bord)" d="M11 3h2v3h-2zM5 7h14v11H5z"/><path fill="var(--panel)" d="M8 10h3v3H8zM13 10h3v3h-3zM9 15h6v1.5H9z"/><path fill="var(--red)" d="M10 2h4v2h-4zM3 11h2v4H3zM19 11h2v4h-2z"/></svg>`;
const I = {
  market: '<path d="M7 3l4 4-4 4-4-4zM17 3l4 4-4 4-4-4zM7 13l4 4-4 4-4-4zM17 13l4 4-4 4-4-4z"/>', trade: '<path d="M7 3v3M7 14v4M17 6v3M17 17v4M4.5 6h5v8h-5zM14.5 9h5v8h-5z"/>', people: '<circle cx="9" cy="8" r="3.4"/><path d="M2.5 20c0-3.6 2.8-6 6.5-6s6.5 2.4 6.5 6M16 4.9a3.4 3.4 0 010 6.3M18.5 14.6c1.9.8 3 2.7 3 5.4"/>',
  arena: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>', wallet: '<path d="M4 6.5h14a2 2 0 012 2V18a2 2 0 01-2 2H4zM4 6.5V6a2 2 0 012-2h10M15.5 13.2h.01"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', bell: '<path d="M6 16.5V11a6 6 0 0112 0v5.5l1.5 2h-15zM10 21h4"/>',
  star: '<path d="M12 3.5l2.5 5.4 5.9.7-4.4 4 1.2 5.8L12 16.5l-5.2 2.9L8 13.6l-4.4-4 5.9-.7z"/>', share: '<path d="M12 15V3.5M7.5 8L12 3.5 16.5 8M5 13v6.5h14V13"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', moon: '<path d="M20 14.5A8.5 8.5 0 119.5 4a7 7 0 0010.5 10.5z"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4"/>',
  gift: '<path d="M4 11h16v9H4zM3 7.5h18V11H3zM12 7.5V20M12 7.5C9 7.5 7 6.5 7 4.8S9.5 2.7 12 7.5c2.5-4.8 5-4.4 5-2.7s-2 2.7-5 2.7z"/>', swap: '<path d="M4 9h14l-4-4M20 15H6l4 4"/>', copy: '<path d="M9 9h11v11H9zM15 9V4H4v11h5"/>', clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5.5l3.5 2"/>', full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', lock: '<path d="M5.5 11h13v9.5h-13zM8.5 11V8a3.5 3.5 0 017 0v3"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', dice: '<path d="M4 4h16v16H4zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01"/>', down: '<path d="M6 9.5l6 6 6-6"/>', news: '<path d="M4 5h13v14H6a2 2 0 01-2-2zM17 9h3v8a2 2 0 01-2 2M7.5 9H13M7.5 12.5H13M7.5 16H11"/>', vote: '<path d="M4 12h16v8H4zM8 12V4h8v8M10.5 8l1.2 1.2L14 7"/>', flame: '<path d="M12 3c1 4 5 5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-5 1-9z"/>'
};
export const ic = k => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${I[k] || ''}</svg>`;

/* ---------- состояние ---------- */
export const S = { live: false, ready: false, t: Date.now(), dt: 0, ids: [], ix: {}, px: [], o: [], h: [], l: [], v: [], u: [], s: [], sp: [], ev: [], duel: null, me: null, pv: {}, acc: 0, on: 0, open: 0, sim0: 0, sub: null, book: null };
const L = {}; export const on = (k, f) => { (L[k] = L[k] || []).push(f); return f; }; const emit = (k, d) => (L[k] || []).forEach(f => { try { f(d); } catch (e) { console.error(k, e); } });
export const now = () => Date.now() + S.dt;
const ix = id => S.ix[id];
export const px = id => (S.px[ix(id)] || 1e4) / 1e4, chg = id => { const i = ix(id); return S.o[i] ? S.px[i] / S.o[i] - 1 : 0; }, sold = id => S.s[ix(id)] || 0;
export const chg7 = id => { const a = S.sp[ix(id)]; return a && a[0] ? S.px[ix(id)] / a[0] - 1 : 0; };
export const rank = () => rankPeople(PEOPLE, sold), place = id => rank().findIndex(p => p.id === id) + 1;
export const base = id => basePrice(sold(id));
export const hold = id => S.me?.pos[id]?.[0] || 0;
export const worth = me => { let v = me.cash; for (const id in me.pos) v += me.pos[id][0] * px(id); for (const c of me.cop) { v += c.cash; for (const id in c.pos) v += c.pos[id][0] * px(id); } return v; };
export const free = id => { let q = hold(id); (S.me?.ord || []).forEach(o => { if (o.s === id && o.sd < 0) q -= o.q - o.f; }); return q; };

function snap(o, full) {
  S.px = o.px; S.o = o.o; S.h = o.h; S.l = o.l; S.v = o.v; S.u = o.u; S.s = o.s; S.acc = o.acc; S.on = o.on; S.t = o.t; S.dt = o.t - Date.now();
  if (full) { S.ids = o.ids; S.sp = o.sp; S.open = o.open; S.sim0 = o.sim0; S.ev = o.ev; S.duel = o.duel; S.pv = o.pv || {}; S.sn = o.sn; S.ix = {}; o.ids.forEach((id, i) => S.ix[id] = i); ['#all', ...GROUPS.map(g => '#' + g)].forEach((k, i) => S.ix[k] = o.ids.length + i); S.ready = true; }
}
/* ---------- соединение ---------- */
let ws = null, n = 0, tries = 0, again = 0, offT = 0, paused = false; const wait = new Map();
export const key = () => ls.get('bpe_key', '');
const rawCall = (m, p) => new Promise((ok, no) => { const i = ++n; wait.set(i, [ok, no]); ws.send(JSON.stringify({ ...p, i, m })); setTimeout(() => { if (wait.delete(i)) no({ code: 'timeout' }); }, 12000); });
export async function call(m, p = {}) {
  if (!S.live) throw { code: 'offline' }; const r = await rawCall(m, p); if (r.me) setMe(r.me); return r.ok;
}
function setMe(me) { const was = S.me; S.me = me; emit('me', { me, was }); }
export const login = me => { if (!S.me) setMe(me); };
export function connect() {
  clearTimeout(again); if (ws && ws.readyState < 2) return; paused = false;
  const w = ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/ws');
  if (!offT) offT = setTimeout(() => { if (!S.live) emit('off', true); }, 3500);
  w.onopen = hello; w.onmessage = e => { if (w === ws) got(JSON.parse(e.data)); };
  w.onclose = () => { if (w !== ws) return; S.live = false; for (const [, f] of wait) f[1]({ code: 'offline' }); wait.clear(); emit('live', false); if (!paused) { if (!offT) offT = setTimeout(() => { if (!S.live) emit('off', true); }, 3500); again = setTimeout(connect, Math.min(20000, 700 * 2 ** tries++) * (0.7 + Math.random() * 0.6)); } };
}
async function hello() {
  try {
    const r = await rawCall('hi', { key: key() }), o = r.ok; tries = 0; clearTimeout(offT); offT = 0; snap(o.snap, true);
    if (o.er && key()) { ls.set('bpe_key_lost', key()); ls.set('bpe_key', null); S.me = null; emit('lost'); }
    S.live = true; const first = !S.was; S.was = true; if (o.me) S.me = o.me; emit('off', false); emit('ready', first); emit('live', true); setMe(o.me || null);
    if (S.sub) subscribe(S.sub); try { ls.set('bpe_snap', JSON.stringify(o.snap)); } catch { /* места нет */ }
  } catch { ws.close(); }
}
function got(o) {
  if (o.i != null) { const f = wait.get(o.i); if (f) { wait.delete(o.i); o.er ? f[1]({ code: o.er, args: o.a }) : f[0](o); } return; }
  if (o.k === 't') { const was = S.px; S.px = o.p; S.t = o.t; S.dt = o.t - Date.now(); if (o.d && S.duel) [S.duel.na, S.duel.nb] = o.d; if (o.e) { S.ev.push(...o.e); S.ev = S.ev.slice(-60); emit('ev', o.e); } paint(was); emit('tick'); }
  else if (o.k === 'b') { if (o.s === S.sub) { S.book = o; emit('book', o); } }
  else if (o.k === 's') { snap(o); paintAll(); emit('stat'); }
  else if (o.k === 'me') setMe(o.me);
  else if (o.k === 're') hello();
}
export async function subscribe(id) { S.sub = id; if (!S.live) return; const r = await call('sub', { s: id }).catch(() => null); if (r && S.sub === id && id) { S.book = { k: 'b', s: id, m: r.m, b: r.b, a: r.a, r: [] }; emit('book', S.book); emit('tape', r.tape); } }
setInterval(() => { if (S.live) rawCall('hb').catch(() => {}); }, 55000);
let hid = 0; document.addEventListener('visibilitychange', () => { clearTimeout(hid); if (document.hidden) hid = setTimeout(() => { paused = true; ws?.close(); }, 120000); else connect(); });
addEventListener('online', connect); addEventListener('pageshow', e => { if (e.persisted) connect(); });
const old = js('bpe_snap', null); if (old && old.ids) { try { snap(old, true); S.dt = 0; S.t = Date.now(); } catch { S.ready = false; } }

/* ---------- живые значения: data-px="id", data-ch="id", data-pill="id" ---------- */
let reg = new Map(), due = 0;
const put = (el, k, id, up) => {
  if (k === 'px') { const s = p4(px(id)); if (el.textContent !== s) { el.textContent = s; if (up) { el.classList.remove('fu', 'fd'); void el.offsetWidth; el.classList.add(up > 0 ? 'fu' : 'fd'); } } }
  else { const c = chg(id), s = pct(c); if (el.textContent !== s) { el.textContent = s; el.classList.remove('up', 'dn'); const z = cls(c); if (z) el.classList.add(z); } }
};
export function bind() { cancelAnimationFrame(due); due = requestAnimationFrame(() => { reg = new Map(); for (const k of ['px', 'ch', 'pill']) $$(`[data-${k}]`).forEach(el => { const id = el.dataset[k], i = ix(id); if (i == null) return; let a = reg.get(i); if (!a) reg.set(i, a = []); a.push([el, k, id]); }); paintAll(); }); }
function paint(was) { for (const [i, a] of reg) if (S.px[i] !== was[i]) for (const [el, k, id] of a) put(el, k, id, el.dataset.fl != null ? S.px[i] - was[i] : 0); }
function paintAll() { for (const [, a] of reg) for (const [el, k, id] of a) put(el, k, id, 0); }
export const lpx = (id, fl) => `<span data-px="${id}"${fl ? ' data-fl' : ''}>${p4(px(id))}</span>`, lch = id => { const c = chg(id); return `<span data-ch="${id}" class="${cls(c)}">${pct(c)}</span>`; }, lpill = id => { const c = chg(id); return `<span data-pill="${id}" class="pill ${cls(c)}">${pct(c)}</span>`; };

/* Полоса вкладок: выбранная вкладка прокручивается в видимую область */
export const segTo = el => { const b = el && $('.on', el); if (b) el.scrollLeft = Math.max(0, b.offsetLeft - el.offsetLeft - (el.clientWidth - b.offsetWidth) / 2); };
/* Мини-график */
export function spark(v, w = 100, h = 30, col) {
  if (!v || v.length < 2) return ''; const a = Math.min(...v), b = Math.max(...v), z = b - a || 1, up = v[v.length - 1] >= v[0];
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline fill="none" stroke="${col || (up ? 'var(--up)' : 'var(--dn)')}" stroke-width="1.8" stroke-linejoin="round" points="${v.map((y, i) => (i / (v.length - 1) * (w - 2) + 1).toFixed(1) + ',' + (h - 3 - (y - a) / z * (h - 6)).toFixed(1)).join(' ')}"/></svg>`;
}
/* избранное хранится в браузере */
export const favs = () => js('bpe_fav_v1', []), isFav = id => favs().includes(id);
export const toggleFav = id => { let a = favs(); a = a.includes(id) ? a.filter(x => x !== id) : a.concat(id); ls.set('bpe_fav_v1', JSON.stringify(a)); emit('fav', id); return a.includes(id); };
export { emit, TICK, FEE, SUPPLY };
