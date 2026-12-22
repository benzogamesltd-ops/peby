/* Проверка движка без Cloudflare: node worker/test.mjs */
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import './shim.js'; import '../data/people.js'; import '../data/news.js';
import { Core, API, START } from './core.js';
import { makeStore } from './store.js';
import { DAY, HOUR, MIN, IX } from './market.js';
import { TICK, FEE, sweep, SUPPLY } from '../app/ladder.js';
import { tagNews } from '../app/shared.js';

const PEOPLE = window.BPE_PEOPLE, NEWS = tagNews(window.BPE_NEWS, PEOPLE).map(n => ({ d: n.d, p: n.p?.length ? n.p : null }));
const db = new DatabaseSync(':memory:');
let writes = 0;
const store = makeStore((q, ...a) => { const s = db.prepare(q); a = a.map(x => x instanceof ArrayBuffer ? new Uint8Array(x) : x); if (/^SELECT/.test(q)) return s.all(...a).map(r => r.v instanceof Uint8Array ? { ...r, v: r.v.buffer.slice(r.v.byteOffset, r.v.byteOffset + r.v.byteLength) } : r); if (/^(INSERT|DELETE)/.test(q)) writes++; s.run(...a); return []; });
let T = Date.UTC(2026, 11, 22, 20, 0, 13), seed = +(process.argv[2] || 7); const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const mk = (people = PEOPLE) => { const c = new Core({ store, people, news: NEWS, items: ['BPE-L01', 'cand'], now: () => T, rnd }); c.online = new Set(); c.boot(); return c; };
let c = mk(); const call = async (s, m, p = {}) => { c.advance(); const r = await API[m](c, s, p); c.flush(); return r; };
const bad = async (code, s, m, p) => { try { await call(s, m, p); } catch (e) { assert.equal(e.code, code, `${m}: ждали ${code}, пришло ${e.code || e.stack}`); return; } assert.fail(`${m}: ждали ошибку ${code}`); };
const near = (a, b, e, t) => assert.ok(Math.abs(a - b) <= e, `${t}: ${a} и ${b}`);
/* Инварианты: куплено = сумма на руках, цена согласована с расчётом, нет отрицательных денег */
const check = t => {
  const S = {}; const add = p => { for (const id in p) { assert.ok(p[id][0] > 0 && Number.isInteger(p[id][0]), t + ' позиция ' + id + ' ' + p[id]); S[id] = (S[id] || 0) + p[id][0]; } };
  for (const a of c.A.values()) { add(a.pos); a.cop.forEach(x => { add(x.pos); assert.ok(x.cash > -0.01, t + ' деньги копии ' + x.cash); }); assert.ok(a.cash > -0.01, t + ' деньги ' + a.cash); assert.ok(c.avail(a) > -0.01, t + ' доступно ' + c.avail(a)); for (const o of a.ord) assert.ok(o.sd > 0 || c.free(a, o.s) >= 0, t + ' резерв токенов'); }
  for (const g of Object.values(c.gifts)) S[g.s] = (S[g.s] || 0) + g.q;
  c.m.ids.forEach((id, i) => { assert.equal(c.m.S[i], S[id] || 0, t + ' куплено ' + id); if (c.m.meta[i]) near(c.m.M[i], c.m.calc(i), 1e-6, t + ' цена ' + id); });
};
check('старт');
const A = {}, B = {}, D = {};
const ka = (await call(A, 'open', { pub: true })).key; await call(B, 'open', {}); await call(D, 'open', { pub: true });
const acc = s => c.A.get(s.acc);
assert.equal(acc(A).cash, START); assert.equal(ka.length, 26);

// рыночная покупка совпадает с предварительным расчётом в браузере
let i = c.m.ix.pogonya, q0 = sweep(i, c.m.M[i], 1, 1000); let r = await call(A, 'order', { s: 'pogonya', sd: 1, ty: 'M', q: 1000 });
assert.equal(r.got, 1000); near(r.avg, q0.avg, 1e-9, 'предрасчёт'); check('покупка');
assert.ok(acc(A).ach.first && acc(A).q.f & 1 && acc(A).q.f & 2, 'задания');
// покупка на сумму
r = await call(A, 'order', { s: 'tiha', sd: 1, ty: 'M', amt: 500, sl: Math.round(c.m.M[c.m.ix.tiha] / TICK * 0.9), tp: Math.round(c.m.M[c.m.ix.tiha] / TICK * 1.2) }); assert.ok(r.sum + r.fee <= 500.001 && r.sum + r.fee > 497, 'сумма ' + (r.sum + r.fee)); assert.ok(acc(A).gd.tiha.sl); check('на сумму');
await bad('no_cash', A, 'order', { s: 'tiha', sd: 1, ty: 'M', amt: 1e6 }); await bad('no_tokens', A, 'order', { s: 'latka', sd: -1, ty: 'M', q: 5 }); await bad('no_token', A, 'order', { s: 'xxx', sd: 1, ty: 'M', q: 5 }); await bad('auth', {}, 'order', { s: 'tiha', sd: 1, ty: 'M', q: 5 });
await bad('bad', A, 'order', { s: 'tiha', sd: 1, ty: 'M', q: 'abc' }); await bad('bad', A, 'order', { s: 'tiha', sd: 1, ty: 'M', q: -5 }); await bad('no_token', A, 'order', { s: '__proto__', sd: 1, ty: 'M', q: 5 });
// лимитная заявка: стоит, резервирует деньги, исполняется встречной заявкой другого человека по её цене
i = c.m.ix.latka; await call(D, 'order', { s: 'latka', sd: 1, ty: 'M', q: 900 }); let px = Math.round(c.m.M[i] / TICK) + 1; r = await call(B, 'order', { s: 'latka', sd: 1, ty: 'L', px, q: 700 }); assert.equal(r.rest, 700); near(c.avail(acc(B)), START - 700 * px * TICK * (1 + FEE), 0.01, 'резерв'); check('лимит стоит');
const s0 = c.m.S[i], left0 = 700;
r = await call(D, 'order', { s: 'latka', sd: -1, ty: 'M', q: 900 }); check('встречная'); assert.equal(acc(B).ord.length, 0, 'заявка B исполнена'); assert.equal(acc(B).pos.latka[0], 700); assert.ok(acc(B).ach.limit); assert.ok(acc(B).nt.some(n => n[1] === 'filled'));
assert.equal(c.m.S[i], s0 - 900 + left0, 'между людьми число купленных не меняется');
// собственная встречная заявка не исполняется сама о себя
px = Math.round(c.m.M[i] / TICK); await call(B, 'order', { s: 'latka', sd: -1, ty: 'L', px: px + 60, q: 100 }); await call(B, 'order', { s: 'latka', sd: 1, ty: 'M', q: 50 }); check('свои заявки'); await call(B, 'cancel', { all: 1 }); assert.equal(acc(B).ord.length, 0);
// лимитная заявка исполняется движением рынка, пока никого нет
px = Math.round(c.m.M[i] / TICK); await call(B, 'order', { s: 'latka', sd: 1, ty: 'L', px: Math.round(px * 0.985), q: 300 }); await call(B, 'order', { s: 'latka', sd: -1, ty: 'L', px: Math.round(px * 1.015), q: 300 }); T += 3 * DAY; c.advance(); check('простой'); assert.ok(acc(B).ord.length < 2, 'за три дня исполнилась хотя бы одна');
// стоп и тейк
for (const [k, f] of [['sl', 0.995], ['tp', 1.005]]) { await call(D, 'order', { s: 'sanki', sd: 1, ty: 'M', q: 400 }); const p = Math.round(c.m.M[c.m.ix.sanki] / TICK); await call(D, 'guard', { s: 'sanki', [k]: Math.round(p * f) }); for (let k2 = 0; k2 < 4000 && acc(D).pos.sanki; k2++) { T += HOUR; c.advance(); } assert.ok(!acc(D).pos.sanki, k + ' сработал'); assert.ok(acc(D).nt.some(n => n[1] === k)); check(k); }
await call(D, 'order', { s: 'sanki', sd: 1, ty: 'M', q: 400 }); await call(D, 'guard', { s: 'sanki', tr: 1 }); T += 2 * DAY; c.advance(); assert.ok(!acc(D).pos.sanki, 'следящий стоп'); await bad('sl_high', A, 'guard', { s: 'pogonya', sl: 99999 });
// обмен, корзина, план
await call(A, 'swap', { a: 'pogonya', b: 'latka', q: 300 }); check('обмен'); await bad('min_basket', A, 'basket', { k: '#all', amt: 20 }); r = await call(A, 'basket', { k: '#lead', amt: 400 }); assert.equal(r.n, 4); assert.ok(r.sum <= 400.01); check('корзина');
await call(A, 'plan', { k: 'latka', amt: 50, per: 1 }); const had = acc(A).pos.latka[0]; T += 2 * DAY + MIN; c.advance(); assert.ok((acc(A).pos.latka[0] - had) * c.m.M[c.m.ix.latka] > 85, 'план купил ' + (acc(A).pos.latka[0] - had)); await call(A, 'planx', { id: acc(A).pl[0].id }); assert.equal(c.nextPlan, Infinity); check('план');
// копирование человека и робота
await call(B, 'copy', { l: A.acc, amt: 2000 }); check('копия'); let z = acc(B).cop[0]; assert.ok(Object.keys(z.pos).length >= 4); const bq = z.pos.guba?.[0] || 0; await call(A, 'order', { s: 'guba', sd: 1, ty: 'M', q: 800 }); assert.ok((z.pos.guba?.[0] || 0) > bq, 'копия повторила покупку'); await call(A, 'order', { s: 'guba', sd: -1, ty: 'M', all: 1 }); assert.ok(!z.pos.guba, 'копия повторила продажу'); check('повтор');
await call(B, 'copy', { l: 'r:value', amt: 1000 }); T += 2 * DAY; c.advance(); check('копия робота'); await bad('copied', B, 'copy', { l: 'r:value', amt: 1000 }); await bad('no_trader', D, 'copy', { l: B.acc, amt: 1000 }); await bad('min_copy', D, 'copy', { l: A.acc, amt: 10 });
r = await call(B, 'copyx', { id: acc(B).cop[1].id }); assert.equal(acc(B).cop.length, 1); check('конец копии'); await call(A, 'pub', { on: 0 }); assert.equal(acc(B).cop.length, 0, 'скрытый счёт больше не копируют'); check('скрытие'); await call(A, 'pub', { on: 1 });
// бонус, подарок, голоса
await call(A, 'bonus'); await bad('bonus_taken', A, 'bonus'); T += DAY; r = await call(A, 'bonus'); assert.equal(r.n, 2);
r = await call(A, 'gift', { s: 'latka', q: 100 }); check('подарок'); assert.equal((await call({}, 'peek', { c: r.code })).q, 100); await call(D, 'claim', { c: r.code }); assert.ok(acc(D).pos.latka[0] >= 100); await bad('no_gift', D, 'claim', { c: r.code }); check('подарок получен');
r = await call(A, 'gift', { s: 'latka', q: 50 }); T += 31 * DAY; c.advance(); c.flush(); assert.equal(Object.keys(c.gifts).length, 0); check('подарок вернулся');
await call(A, 'vote', { it: 'BPE-L01', c: 1 }); await call(A, 'vote', { it: 'BPE-L01', c: -1 }); await call(D, 'vote', { it: 'BPE-L01', c: -1 }); assert.deepEqual({ ...c.vc['BPE-L01'] }, { 1: 0, '-1': 2 }); assert.equal((await call(A, 'myvotes'))['BPE-L01'], '-1'); await bad('bad', A, 'vote', { it: 'cand', c: 'amelchanka' }); await call(A, 'vote', { it: 'cand', c: 'latka' });
assert.ok(!JSON.stringify(db.prepare('SELECT * FROM votes').all()).includes(A.acc), 'голос не связан со счётом'); assert.ok(!db.prepare('SELECT d FROM acc').all().some(x => x.d.includes(ka)), 'ключ не хранится');
await call(A, 'support', { s: 'latka' }); assert.equal(c.pv.latka, 1); assert.ok(c.seasons.length >= 1, 'сезон сменился'); assert.ok(c.duels.length > 5, 'матчи дня'); check('голоса');
// перезапуск: всё на месте
c.save(true); const m0 = Array.from(c.m.M.slice(0, 92)), eqA = c.eq(acc(A)), w0 = writes, k1 = JSON.stringify(c.m.candles(3, '1h', 200)), k2 = JSON.stringify(c.m.candles(3, '1m', 500)); c = mk(); check('перезапуск'); m0.forEach((x, k) => near(x, c.m.M[k], 2e-6, 'цена после перезапуска ' + k)); near(eqA, c.eq(acc(A)), 0.05, 'капитал'); assert.equal(JSON.stringify(c.m.candles(3, '1h', 200)), k1); assert.equal(JSON.stringify(c.m.candles(3, '1m', 500)), k2); console.log('строк записано при перезапуске', writes - w0); assert.ok(writes - w0 < 12);
const A2 = {}; await call(A2, 'auth', { key: ka.toLowerCase().replace(/(.{5})/g, '$1-') }); assert.equal(A2.acc, A.acc); await bad('bad_key', {}, 'auth', { key: 'X'.repeat(26) });
// человека убрали с сайта: токены возвращаются деньгами
await call(D, 'order', { s: 'sanki', sd: 1, ty: 'M', q: 500 }); await call(D, 'order', { s: 'sanki', sd: -1, ty: 'L', px: 30000, q: 100 }); c.save(true); const eqD = c.eq(acc(D)); c = mk(PEOPLE.filter(p => p.id !== 'sanki')); assert.ok(!acc(D).pos.sanki); assert.equal(acc(D).ord.length, 0); near(c.eq(acc(D)), eqD, 0.2, 'после снятия'); check('снятие'); c.save(true); c = mk(); check('возврат в список'); await call(D, 'order', { s: 'sanki', sd: 1, ty: 'M', q: 10 });
// удаление и сброс
await call(A, 'reset'); assert.equal(acc(A).cash, START); check('сброс'); const v0 = c.vc['BPE-L01']['-1']; await call(D, 'del'); assert.equal(c.vc['BPE-L01']['-1'], v0 - 1, 'голос удалён вместе со счётом'); assert.equal(D.acc, null); assert.equal(c.A.size, 2); assert.equal(db.prepare('SELECT count(*) n FROM acc').get().n, 2); check('удаление');
// хаос: случайные действия многих людей, инварианты держатся
const U = []; for (let k = 0; k < 14; k++) { const s = {}; await call(s, 'open', { pub: k % 2 }); U.push(s); } let ok = 0, no = 0;
const pick = a => a[Math.floor(rnd() * a.length)], ids = PEOPLE.slice(0, 9).map(p => p.id);
for (let n = 0; n < 4000; n++) { T += Math.floor(rnd() * 40000); const s = pick(U), a = acc(s), id = pick(ids), p = Math.round(c.m.M[c.m.ix[id]] / TICK);
  const f = pick([['order', { s: id, sd: 1, ty: 'M', q: 1 + Math.floor(rnd() * 3000) }], ['order', { s: id, sd: 1, ty: 'M', amt: rnd() * 2500 }], ['order', { s: id, sd: -1, ty: 'M', q: 1 + Math.floor(rnd() * 1500) }], ['order', { s: id, sd: -1, ty: 'M', all: 1 }], ['order', { s: id, sd: 1, ty: 'L', px: Math.round(p * (0.985 + rnd() * 0.02)), q: 1 + Math.floor(rnd() * 2000) }], ['order', { s: id, sd: -1, ty: 'L', px: Math.round(p * (0.995 + rnd() * 0.02)), q: 1 + Math.floor(rnd() * 900) }], ['cancel', { all: 1 }], ['guard', { s: id, sl: Math.round(p * 0.99), tp: Math.round(p * 1.01) }], ['guard', { s: id, tr: 1 + rnd() * 3 }], ['swap', { a: id, b: pick(ids), q: 1 + Math.floor(rnd() * 500) }], ['copy', { l: pick([...U.map(u => u.acc), 'r:mom', 'r:contra']), amt: 500 + rnd() * 900 }], ['copyx', { id: a.cop[0]?.id }], ['basket', { k: pick(['#lead', '#top10', '#mem']), amt: 30 + rnd() * 300 }], ['gift', { s: id, q: 5 }], ['claim', { c: Object.keys(c.gifts)[0] }], ['bonus', {}], ['plan', { k: id, amt: 20, per: 1 }], ['planx', { id: a.pl[0]?.id }], ['pub', { on: rnd() < 0.8 }]]);
  try { await call(s, f[0], f[1]); ok++; } catch (e) { if (!e.code) throw e; no++; } if (n % 50 === 0) check('хаос ' + n + ' ' + f[0]); }
check('хаос, итог'); let tot = 0; for (const s of U) tot += c.eq(acc(s)) / acc(s).base - 1; console.log('хаос: выполнено', ok, 'отклонено', no, 'средняя доходность случайной торговли', (tot / U.length * 100).toFixed(1) + '%');
c.save(true); c = mk(); check('перезапуск после хаоса'); const bo = await call(U[0], 'board'); console.log('роботы 30 дней:', bo.bots.map(b => b.id.slice(2) + ' ' + (b.r30 * 100).toFixed(1) + '% риск ' + b.rk).join(', ')); console.log('в рейтинге людей', bo.l.length); const st = JSON.stringify(c.snap(true)); console.log('снимок', st.length, 'байт; me', JSON.stringify(c.me(acc(U[0]))).length); await call(U[1], 'trader', { id: 'r:index' });
console.log('Все проверки пройдены');
