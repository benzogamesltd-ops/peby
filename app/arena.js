/* Арена: бонус дня, задания, быстрый выбор карточками, матч дня, ранги и достижения */
import { S, T, $, $$, on, call, PEOPLE, BY, GN, esc, ic, tok, nm, url, logo, coin3d, ava, nick, px, chg, p4, tal, dtal, n0, pct, cls, lpx, lch, bind, spark, now, left, ls, js, worth, isFav, toggleFav, photo } from './core.js';
import { openAcc, busy, fail, toast, RANKS, QN, AN, confetti } from './shell.js';
import { levelOf, LEVELS, QUESTS, ACH } from './shared.js';
import { quickBuy, done } from './deal.js';
const app = $('#app'), DAY = 864e5, day = () => Math.floor(now() / DAY), DIA = '<path d="M5 0h2v1h1v1h1v1h1v1h1v1h1v2h-1v1h-1v1H9v1H8v1H7v1H5v-1H4v-1H3V9H2V8H1V7H0V5h1V4h1V3h1V2h1V1h1z"/>';

app.innerHTML = `<section class="top0"><h1>${T('Арена')}</h1><p class="lead">${T('Бонус дня, задания, матч и быстрый выбор. Все награды приходят талерами и не влияют на место в рейтинге трейдеров.')}</p></section>
 <section class="sec duo2" style="border-top:0;padding-top:6px"><div id="bon"></div><div id="qst"></div></section>
 <section class="sec duo2"><div><div class="sh"><h2>${T('Быстрый выбор')}</h2><p>${T('Листайте карточки: вправо, чтобы купить, влево, чтобы пропустить. Порядок случайный.')}</p></div><div class="dk" id="dk" tabindex="0" role="group" aria-label="${T('Карточки людей. Стрелка вправо покупает, стрелка влево пропускает.')}"></div><div class="dkb" id="dkb"></div><div class="amt" id="amt"></div></div><div id="mat"></div></section>
 <section class="sec"><div class="sh"><h2>${T('Ранги')}</h2><p>${T('Очки дают сделки, задания, бонусы дня и достижения. Ранг виден рядом с вашим именем в рейтинге.')}</p></div><div class="rks" id="rks"></div></section>
 <section class="sec"><div class="sh"><h2>${T('Достижения')}</h2><span class="mut" id="acn"></span></div><div class="ags" id="ags"></div></section>`;

/* ---------- бонус дня ---------- */
const prize = n => Math.min(300, 80 + 20 * n);
function bon() {
  const st = S.me ? S.me.st : [0, 0], d = day(), got = st[0] === d, n = got ? st[1] : st[0] === d - 1 ? st[1] + 1 : 1, from = Math.max(1, n - 5);
  $('#bon').innerHTML = `<h2>${T('Бонус дня')}</h2><p class="mut" style="margin-top:4px">${got ? T('Сегодня получен. Следующий через') + ` <b class="num" id="bt">${left((d + 1) * DAY - now())}</b>` : T('Заходите каждый день: с каждым днём подряд бонус растёт, до 300 TAL.')}</p><div class="days">${Array.from({ length: 7 }, (_, k) => { const i = from + k, c = i < n || (got && i === n) ? 'd1' : i === n ? 'd2' : 'd0'; return `<div class="${c}"><svg viewBox="0 0 12 12" aria-hidden="true">${DIA}</svg>${prize(i)}</div>`; }).join('')}</div><button class="btn w" id="bb" ${got ? 'disabled' : ''}>${got ? T('Бонус получен') : S.me ? T('Забрать {n} TAL', { n: prize(n) }) : T('Открыть счёт и получить 10 000 TAL')}</button>`;
  $('#bb').onclick = e => S.me ? busy(e.currentTarget, () => call('bonus').then(r => { confetti(); toast(T('Бонус дня: +{n} TAL', { n: r.v })); }).catch(fail)) : openAcc();
}
/* ---------- задания ---------- */
const QT = { trade: ['Купите или продайте любой токен', './#market'], fresh: ['Купите токен, которого у вас ещё нет', '#dk'], news: ['Откройте страницу новостей', 'news'] };
function qst() {
  const d = S.me?.day, f = d && d.d === day() ? d.f : 0, k3 = ['trade', 'fresh', 'news'], n = k3.filter(k => f & QUESTS[k][0]).length;
  $('#qst').innerHTML = `<div style="display:flex;justify-content:space-between;align-items:baseline"><h2>${T('Задания дня')}</h2><span class="mut num">${n} / 3</span></div><div style="margin-top:6px">${k3.map(k => { const ok = f & QUESTS[k][0]; return `<a class="q${ok ? ' ok' : ''}" href="${QT[k][1]}"><span class="bx0">${ok ? ic('check') : ''}</span><span><b>${T(QN[k])}</b><small>${T(QT[k][0])}</small></span><b class="n num">+${QUESTS[k][1]} TAL</b></a>`; }).join('')}<div class="q${f & 8 ? ' ok' : ''}"><span class="bx0">${f & 8 ? ic('check') : ''}</span><span><b>${T('Все три задания')}</b><small>${T('Обновятся через {t}', { t: left((day() + 1) * DAY - now()) })}</small></span><b class="n num">+${QUESTS.all[1]} TAL</b></div></div>`;
}
/* ---------- быстрый выбор ---------- */
const POOL = PEOPLE.filter(p => !p.dead && p.id !== 'amelchanka'), SEEN = 'bpe_seen_v1'; let deck = [], amt = +ls.get('bpe_swa', 100), lock = false;
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function fillDeck() { const s = new Set(js(SEEN, [])); deck = shuffle(POOL.filter(p => !s.has(p.id))); if (!deck.length) { ls.set(SEEN, null); deck = shuffle(POOL.slice()); } }
const face = p => { const b = p.bio || (window.BPE_BIO || {})[p.id], c7 = S.sp[S.ix[p.id]]; return `<span class="mk y">${T('Купить')}</span><span class="mk no">${T('Дальше')}</span>${p.photo ? `<span style="position:relative">${photo(p, 112)}<span style="position:absolute;right:-14px;bottom:-4px">${logo(p.id, 44)}</span></span>` : coin3d(p.id, 96, 1)}<h3>${p.tok}</h3><span class="mut b">${esc(nm(p))}</span><p class="role">${esc(T(p.role))}</p>${b ? `<p class="bio">${esc(T(b))}</p>` : `<span class="tag" style="margin-top:4px">${T(GN[p.grp])}</span>`}<div class="ft0"><div><b class="d num" style="font-size:18px">${lpx(p.id)}</b><br><b class="num sm">${lch(p.id)}</b></div>${spark(c7, 110, 40)}<a class="lnk sm r" href="${url(p.id)}">${T('Открыть')}</a></div>`; };
function cards() {
  const el = $('#dk'); if (!S.ready) return; if (deck.length < 1) fillDeck();
  el.innerHTML = [2, 1, 0].filter(k => deck[k]).map(k => `<article class="cdx${k ? ' b' + k : ''}"${k ? ' aria-hidden="true"' : ''}>${k ? '' : face(deck[0])}</article>`).join(''); bind(); drag(el.lastElementChild);
  $('#dkb').innerHTML = `<button class="btn o" data-d="no" aria-label="${T('Дальше')}">${ic('x')}</button><button class="btn o${isFav(deck[0].id) ? ' fv' : ''}" data-d="fav" aria-label="${T('В избранное')}" aria-pressed="${isFav(deck[0].id)}" style="color:${isFav(deck[0].id) ? 'var(--gold)' : 'inherit'}">${ic('star')}</button><button class="btn buy" data-d="yes">${T('Купить на {n} TAL', { n: amt })}</button>`;
  $('#amt').innerHTML = `<span>${T('Сумма')}</span>` + [50, 100, 250, 500].map(v => `<button data-v="${v}" class="${v === amt ? 'on' : ''}">${v}</button>`).join('');
}
async function act(yes) {
  if (lock || !deck[0]) return; const p = deck[0], c = $('#dk').lastElementChild; if (yes && !S.me) { c.style.transform = ''; return openAcc(); }
  lock = true; if (yes) { try { done(p.id, 1, await call('order', { s: p.id, sd: 1, ty: 'M', amt, via: 'sw' })); } catch (e) { fail(e); c.style.transform = ''; $$('.mk', c).forEach(m => m.style.opacity = 0); lock = false; return; } }
  c.classList.remove('drag'); c.style.transform = `translateX(${yes ? 130 : -130}%) rotate(${yes ? 16 : -16}deg)`; c.style.opacity = 0; ls.set(SEEN, JSON.stringify([...new Set(js(SEEN, []).concat(p.id))])); deck.shift(); setTimeout(() => { lock = false; cards(); }, 240);
}
function drag(c) {
  let x0 = 0, y0 = 0, dx = 0, id = null; if (!c) return; const Y = $('.mk.y', c), N = $('.mk.no', c);
  c.onpointerdown = e => { if (e.target.closest('a') || lock || (e.pointerType === 'mouse' && e.button)) return; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; dx = 0; };
  c.onpointermove = e => { if (e.pointerId !== id) return; dx = e.clientX - x0; if (!c.classList.contains('drag')) { if (Math.abs(dx) < 7) return; c.classList.add('drag'); try { c.setPointerCapture(id); } catch { /* палец уже ушёл */ } } c.style.transform = `translateX(${dx}px) rotate(${dx / 22}deg)`; Y.style.opacity = Math.max(0, Math.min(1, dx / 90)); N.style.opacity = Math.max(0, Math.min(1, -dx / 90)); };
  c.onpointerup = c.onpointercancel = e => { if (e.pointerId !== id) return; id = null; if (!c.classList.contains('drag')) return; c.classList.remove('drag'); if (e.type === 'pointerup' && Math.abs(dx) > 95) act(dx > 0); else { c.style.transform = ''; Y.style.opacity = N.style.opacity = 0; } };
}
$('#dk').onkeydown = e => { if (e.target.closest('a')) return; if (e.key === 'ArrowRight') { e.preventDefault(); act(true); } else if (e.key === 'ArrowLeft') { e.preventDefault(); act(false); } };
$('#dkb').onclick = e => { const k = e.target.closest('[data-d]')?.dataset.d; if (k === 'fav') { toggleFav(deck[0].id); cards(); } else if (k) act(k === 'yes'); };
$('#amt').onclick = e => { const v = +e.target.dataset.v; if (v) { amt = v; ls.set('bpe_swa', v); cards(); } };

/* ---------- матч дня ---------- */
function mat() {
  const d = S.duel, el = $('#mat'); if (!d || !BY[d.a] || !BY[d.b]) { el.innerHTML = ''; return; } const a = Math.max(0, d.na), b = Math.max(0, d.nb), w = a + b ? a / (a + b) * 100 : 50, my = S.me?.dl, side = (id, v, k) => `<div style="text-align:center;min-width:0"><a href="${url(id)}">${coin3d(id, 84, 1)}</a><b class="d" style="display:block;margin-top:10px;font-size:17px">${tok(id)}</b><small class="mut" style="display:block">${esc(nm(BY[id]))}</small><b class="num" style="display:block;margin-top:4px">${dtal(v)} TAL</b>${my && my[k] ? `<span class="tag g" style="margin-top:4px">${T('вы: {n}', { n: dtal(my[k]) })}</span>` : ''}</div>`;
  el.innerHTML = `<div class="sh"><h2>${T('Матч дня')}</h2><span class="mut num" id="mt">${left((d.d + 1) * DAY - now())}</span><p>${T('Побеждает тот, чьих токенов люди за сутки купят больше. Поддержали победителя на 100 TAL и больше: получите ещё 100.')}</p></div>
   <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;justify-items:center">${side(d.a, d.na, 0)}${side(d.b, d.nb, 1)}</div><div style="display:flex;height:12px;margin:16px 0 14px;gap:2px"><i style="width:${w}%;background:var(--red)"></i><i style="flex:1;background:var(--up)"></i></div><div style="display:flex;gap:8px"><button class="btn" style="flex:1" data-b="${d.a}">${T('За {t}', { t: tok(d.a) })}</button><button class="btn buy" style="flex:1" data-b="${d.b}">${T('За {t}', { t: tok(d.b) })}</button></div>
   ${d.past && d.past.length ? `<h3 style="margin:26px 0 4px">${T('Прошлые матчи')}</h3>${d.past.map(([, x, y, nx, ny, win]) => `<div class="pst"><span class="${win === 0 ? 'w' : 'mut'}">${tok(x)}</span><b>${n0(Math.max(0, nx))} : ${n0(Math.max(0, ny))}</b><span class="r ${win === 1 ? 'w' : 'mut'}">${tok(y)}</span><span class="tag">${win < 0 ? T('ничья') : tok(win ? y : x)}</span></div>`).join('')}` : ''}`; $$('.c3w', el).forEach(c => c.style.margin = '0 auto');
}
/* ---------- ранги и достижения ---------- */
function rks() { const xp = S.me ? S.me.xp : 0, l = S.me ? levelOf(xp) : -1; $('#rks').innerHTML = RANKS.map((r, i) => `<div class="rk${i < l ? ' ok' : i === l ? ' now' : ''}"><i></i>${T(r)}<small>${i === l && LEVELS[i + 1] ? n0(xp) + ' / ' + n0(LEVELS[i + 1]) : n0(LEVELS[i])}</small></div>`).join(''); }
function ags() {
  const me = S.me, has = me?.ach || {}, n = me ? Object.keys(me.pos).length : 0, g = me ? worth(me) / me.base - 1 : 0, P = me ? { div10: [n, 10], div30: [n, 30], groups: [new Set(Object.keys(me.pos).map(i => BY[i]?.grp)).size, 7], week: [me.st[1], 7], gain10: [Math.max(0, g * 100), 10], gain50: [Math.max(0, g * 100), 50], vol: [me.vol, 1e5] } : {};
  $('#acn').textContent = T('{a} из {b}, за каждое +100 TAL', { a: Object.keys(has).length, b: ACH.length });
  $('#ags').innerHTML = ACH.slice().sort((a, b) => !!has[b] - !!has[a]).map(k => { const p = P[k]; return `<div class="ag${has[k] ? ' ok' : ''}">${ava('ach-' + k, 48)}<div><b>${T(AN[k][0])}</b><small>${T(AN[k][1])}</small>${!has[k] && p ? `<div class="bar" role="progressbar" aria-valuenow="${Math.round(p[0])}" aria-valuemax="${p[1]}" aria-label="${T(AN[k][0])}"><i style="width:${Math.min(100, p[0] / p[1] * 100)}%"></i></div>` : ''}</div></div>`; }).join('');
}
app.addEventListener('click', e => { const b = e.target.closest('[data-b]'); if (b) quickBuy(b.dataset.b); });
const all = () => { bon(); qst(); rks(); ags(); if (S.ready) { mat(); if (!deck.length) { fillDeck(); cards(); } } };
all(); on('ready', all); on('me', () => { bon(); qst(); rks(); ags(); mat(); }); on('ev', mat); on('fav', () => {});
let dd = day(); on('tick', () => { const d = S.duel, m = $('#mt'), b = $('#bt'); if (d && m) m.textContent = left((d.d + 1) * DAY - now()); if (b) b.textContent = left((day() + 1) * DAY - now()); if (dd !== day()) { dd = day(); call('duel').then(x => { S.duel = x; mat(); }).catch(() => {}); bon(); qst(); } });
setInterval(() => { if (!document.hidden) qst(); }, 30000);
