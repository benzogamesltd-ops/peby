/* Оболочка: шапка, меню, окна, сообщения, вход, поиск, уведомления, настройки */
import { S, T, $, $$, on, call, connect, key, ls, js, esc, ic, ava, nick, tal, dtal, pct, p4, n0, cls, worth, px, chg, tok, url, logo, nm, PEOPLE, BY, coin3d, lpx, lch, bind, dtime, dday, LANG, now, rank, emit, login } from './core.js';
import { levelOf, LEVELS } from './shared.js';

/* ---------- тексты ошибок и событий ---------- */
export const RANKS = ['Гость', 'Мещанин', 'Купец', 'Шляхтич', 'Староста', 'Каштелян', 'Воевода', 'Гетман'];
export const QN = { trade: 'Сделка дня', fresh: 'Новый человек в портфеле', news: 'Новость дня прочитана', all: 'Все задания дня' };
export const AN = { first: ['Первый стежок', 'Совершить первую сделку'], div10: ['Десять имён', 'Держать токены 10 человек'], div30: ['Весь рушник', 'Держать токены 30 человек'], groups: ['Семь узоров', 'Держать токены из всех семи групп'], limit: ['Точный расчёт', 'Исполнить лимитную заявку'], guard: ['Холодная голова', 'Сработал стоп-лосс или тейк-профит'], copy: ['Ученик', 'Скопировать чужой портфель'], leader: ['Наставник', 'Ваш портфель кто-то копирует'], plan: ['Терпение', 'Запустить автопокупку'], idx: ['Целый пояс', 'Купить индекс'], week: ['Семь дней', 'Забирать бонус 7 дней подряд'], gain10: ['Плюс десять', 'Доходность 10%'], gain50: ['Плюс пятьдесят', 'Доходность 50%'], vol: ['Большой оборот', 'Оборот 100 000 TAL'], duel: ['Победа в матче', 'Поддержать победителя матча дня'], gift: ['Щедрость', 'Подарить токены'] };
const ERR = { offline: 'Нет связи с биржей. Подключаемся…', timeout: 'Биржа не ответила. Попробуйте ещё раз.', auth: 'Сначала откройте счёт', no_cash: 'Не хватает талеров', no_tokens: 'Не хватает токенов. Доступно: {0}', min_order: 'Сумма слишком мала', too_small: 'Сумма меньше цены одного токена', sold_out: 'Все токены выкуплены', px_range: 'Цена должна быть от {0} до {1}', many_orders: 'Не больше {0} открытых заявок', sl_high: 'Стоп-лосс должен быть ниже текущей цены {0}', tp_low: 'Тейк-профит должен быть выше текущей цены {0}', bad_trail: 'Отступ следящего стопа: от {0} до {1}%', min_basket: 'Для этой корзины нужно не меньше {0} TAL', min_copy: 'Минимум для копирования: {0} TAL', copied: 'Вы уже копируете этот портфель', many_copies: 'Не больше {0} копий', no_trader: 'Этот портфель закрыт', bonus_taken: 'Бонус за сегодня уже получен', gift_big: 'Подарок не больше {0} TAL', many_gifts: 'Не больше {0} открытых подарков', no_gift: 'Подарок уже забрали или ссылка неверна', reset_wait: 'Начать заново можно раз в сутки', bad_key: 'Счёт с таким ключом не найден', many_accounts: 'Слишком много новых счетов с этого подключения. Попробуйте завтра.', full: 'Биржа пока не открывает новые счета: все места заняты. Попробуйте позже.', many_plans: 'Не больше {0} планов', no_order: 'Заявка уже исполнена или снята', no_token: 'Токен не найден' };
const PXERR = new Set(['px_range', 'sl_high', 'tp_low']);
export const errText = e => { const k = e?.code; if (!ERR[k]) { if (!k) console.error(e); return T('Не получилось. Попробуйте ещё раз.'); } const a = {}; (e.args || []).forEach((x, i) => a[i] = PXERR.has(k) ? p4(x / 1e4) : typeof x === 'number' ? n0(x) : x); return T(ERR[k], a); };
export function noteText([, k, ...a]) {
  const t = id => tok(id), P = x => p4(x / 1e4);
  switch (k) {
    case 'filled': return [T(a[1] > 0 ? 'Заявка исполнена: куплено {q} {t} по {p}' : 'Заявка исполнена: продано {q} {t} по {p}', { q: n0(a[2]), t: t(a[0]), p: P(a[3]) }), a[0]];
    case 'sl': return [T('Стоп-лосс: продано {q} {t} по {p}', { q: n0(a[1]), t: t(a[0]), p: P(a[2]) }), a[0]];
    case 'tp': return [T('Тейк-профит: продано {q} {t} по {p}', { q: n0(a[1]), t: t(a[0]), p: P(a[2]) }), a[0]];
    case 'tr': return [T('Следящий стоп: продано {q} {t} по {p}', { q: n0(a[1]), t: t(a[0]), p: P(a[2]) }), a[0]];
    case 'quest': return [T(QN[a[0]]) + ': +' + a[1] + ' TAL'];
    case 'ach': return [T('Достижение «{n}»', { n: T(AN[a[0]][0]) }) + ': +' + a[1] + ' TAL'];
    case 'level': return [T('Новый ранг: {n}', { n: T(RANKS[a[0]]) })];
    case 'duel': return [T('{t} победил в матче дня: +{v} TAL', { t: t(a[0]), v: a[1] }), a[0]];
    case 'plan_fail': return [T('Автопокупка пропущена: не хватает талеров ({t})', { t: t(a[0]) })];
    case 'season': return [T('Сезон {s} окончен. Ваше место: {n}', { s: a[0], n: a[1] })];
    case 'copied': return [T('Ваш портфель начали копировать на {v} TAL', { v: n0(a[0]) })];
    case 'copy_end': return [T('Портфель, который вы копировали, закрыт. Деньги вернулись на счёт.')];
    case 'gift_ok': return [T('Ваш подарок забрали: {q} {t}', { q: n0(a[1]), t: t(a[0]) }), a[0]];
    case 'gift_back': return [T('Подарок никто не забрал, {q} {t} вернулись к вам', { q: n0(a[1]), t: t(a[0]) }), a[0]];
    case 'gone': return [T('Токен {t} снят с торгов, талеры вернулись на счёт', { t: t(a[0]) })];
    default: return [k];
  }
}

/* ---------- сообщения, звук, конфетти ---------- */
const tw = document.createElement('div'); tw.id = 'toasts'; tw.setAttribute('aria-live', 'polite'); tw.setAttribute('translate', 'no');
export function toast(text, { id, er } = {}) { const t = document.createElement('div'); t.className = 'ts' + (er ? ' er' : ''); t.innerHTML = (id && BY[id] ? logo(id, 30) : '') + `<span>${esc(text)}</span>`; tw.append(t); while (tw.children.length > (innerWidth < 700 ? 3 : 4)) tw.firstChild.remove(); setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, 4600); }
export const fail = e => toast(errText(e), { er: 1 });
let ac; export function clink(up = 1) { if (ls.get('bpe_snd') !== '1') return; try { ac = ac || new AudioContext(); const t = ac.currentTime; [up > 0 ? 1980 : 1320, up > 0 ? 2960 : 1760].forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; o.type = 'sine'; g.gain.setValueAtTime(0.0001, t + i * 0.05); g.gain.exponentialRampToValueAtTime(0.12, t + i * 0.05 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.05 + 0.35); o.connect(g).connect(ac.destination); o.start(t + i * 0.05); o.stop(t + 0.5); }); } catch { /* звук недоступен */ } }
export function confetti() { if (matchMedia('(prefers-reduced-motion:reduce)').matches) return; const c = ['#C8102E', '#fff', '#C8102E', '#2457C5', '#E3C074']; for (let i = 0; i < 40; i++) { const e = document.createElement('i'); e.className = 'cf'; e.style.cssText = `left:50%;top:38%;background:${c[i % 5]};--x:${(Math.random() - 0.5) * 560}px;--y:${Math.random() * 420 - 140}px;--r:${Math.random() * 540}deg`; document.body.append(e); setTimeout(() => e.remove(), 1400); } }

/* ---------- окна ---------- */
let ov = null, back = null;
export function modal(html, { wide, onClose } = {}) {
  close(); back = document.activeElement; ov = document.createElement('div'); ov.className = 'ov'; ov.setAttribute('translate', 'no'); ov._c = onClose;
  ov.innerHTML = `<div class="bx${wide ? ' wide' : ''}" role="dialog" aria-modal="true"><button class="ib cl" aria-label="${T('Закрыть')}">${ic('x')}</button>${html}</div>`;
  ov.addEventListener('mousedown', e => { if (e.target === ov) close(); }); $('.cl', ov).onclick = close; document.body.append(ov); document.body.style.overflow = 'hidden'; const f = $('[autofocus]', ov) || $('.cl', ov); f.focus({ preventScroll: true }); return $('.bx', ov);
}
export function close() { if (!ov) return; const c = ov._c; ov.remove(); ov = null; document.body.style.overflow = ''; back?.focus?.({ preventScroll: true }); c?.(); calm(); }
/* Действия, которые ждут, пока человек закроет окно, например окно с новым ключом */
const wait = [], calm = () => setTimeout(() => { if (!ov) wait.splice(0).forEach(f => f()); }); const whenClosed = f => { wait.push(f); calm(); };
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') close();
  if (ov && e.key === 'Tab') { const f = $$('button,a[href],input,select,textarea', ov).filter(x => !x.disabled && x.offsetParent); if (!f.length) return; const a = f[0], b = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { b.focus(); e.preventDefault(); } else if (!e.shiftKey && document.activeElement === b) { a.focus(); e.preventDefault(); } }
  if (!ov && (e.key === '/' || (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey))) && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) { e.preventDefault(); search(); }
});
export const ask = (title, text, yes, danger) => new Promise(ok => { let r = false; const b = modal(`<h2>${esc(title)}</h2><p class="mut">${esc(text)}</p><div style="display:flex;gap:8px;margin-top:18px"><button class="btn${danger ? ' sell' : ''}" id="y">${esc(yes)}</button><button class="btn o" id="n">${T('Отмена')}</button></div>`, { onClose: () => ok(r) }); $('#y', b).onclick = () => { r = true; close(); }; $('#n', b).onclick = close; });
export async function busy(btn, f) { if (btn.classList.contains('busy')) return; btn.classList.add('busy'); try { return await f(); } finally { btn.classList.remove('busy'); } }
export async function copyText(t, msg) { try { await navigator.clipboard.writeText(t); toast(msg || T('Скопировано')); } catch { modal(`<h2>${T('Скопируйте вручную')}</h2><textarea class="inp" rows="4" readonly autofocus>${esc(t)}</textarea>`); } }

/* ---------- счёт ---------- */
export const fmtKey = k => k.replace(/^(.{5})(.{5})(.{5})(.{5})/, '$1-$2-$3-$4-');
export const need = () => { if (S.me) return true; openAcc(); return false; };
export function openAcc(mode = 'new') {
  if (mode === 'key') { const b = modal(`<h2>${T('Войти по ключу')}</h2><p class="mut">${T('Введите ключ, который биржа показала при открытии счёта.')}</p><label class="f" for="kk">${T('Ключ счёта')}</label><input class="inp" id="kk" autocomplete="off" spellcheck="false" autofocus placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXXX"><div class="err" id="ke"></div><button class="btn w" id="kg">${T('Войти')}</button><p style="margin-top:14px;text-align:center"><button class="lnk" id="kn">${T('Открыть новый счёт')}</button></p>`); $('#kn', b).onclick = () => openAcc(); $('#kg', b).onclick = e => busy(e.currentTarget, async () => { const k = $('#kk', b).value.toUpperCase().replace(/[^0-9A-Z]/g, ''); try { const r = await call('auth', { key: k }); ls.set('bpe_key', k); close(); login(r.me); toast(T('С возвращением, {n}', { n: nick(r.me.nk) })); } catch (x) { $('#ke', b).textContent = errText(x); } }); return; }
  const b = modal(`<h2>${T('Открыть счёт')}</h2><p>${T('Вы получите 10 000 талеров (TAL). Это игровая валюта биржи: её нельзя купить, продать или вывести.')}</p>
   <ul class="note" style="padding-left:18px;margin:12px 0"><li>${T('Без имени, почты и телефона. Биржа не знает, кто вы.')}</li><li>${T('Вместо пароля будет ключ. Сохраните его: восстановить счёт иначе нельзя.')}</li><li>${T('Имя для рейтинга выдаёт биржа, настоящее вводить негде.')}</li></ul>
   <label style="display:flex;gap:10px;align-items:flex-start;margin:12px 0;cursor:pointer"><input type="checkbox" id="pb" style="width:20px;height:20px;accent-color:var(--red);flex:none"><span><b>${T('Показывать меня в рейтинге трейдеров')}</b><br><span class="note">${T('Под случайным именем. Другие увидят доходность и состав портфеля и смогут его копировать. Можно выключить в любой момент.')}</span></span></label>
   <div class="err" id="oe"></div><button class="btn w" id="og">${T('Открыть счёт и получить 10 000 TAL')}</button><p class="note" style="margin-top:12px">${T('Нажимая кнопку, вы подтверждаете, что вам есть 18 лет и вы принимаете')} <a class="lnk" href="terms">${T('условия')}</a>.</p><p style="margin-top:14px;text-align:center"><button class="lnk" id="ok">${T('У меня уже есть ключ')}</button></p>`);
  $('#ok', b).onclick = () => openAcc('key');
  $('#og', b).onclick = e => busy(e.currentTarget, async () => { try { const r = await call('open', { pub: $('#pb', b).checked }); ls.set('bpe_key', r.key); login(r.me); showKey(r.key, true); confetti(); clink(); } catch (x) { $('#oe', b).textContent = errText(x); } });
}
export function showKey(k = key(), first) {
  const b = modal(`<h2>${first ? T('Счёт открыт') : T('Ключ счёта')}</h2>${first ? `<div style="display:flex;gap:12px;align-items:center;margin-bottom:14px">${ava(S.me.av, 48)}<div><b class="d" style="font-size:17px">${nick(S.me.nk)}</b><br><span class="mut">${n0(10000)} TAL</span></div></div>` : ''}<p>${T('Это ваш ключ. С ним вы войдёте с другого телефона или после очистки браузера.')}</p><p class="inp d" style="margin:12px 0;font-size:15px;line-height:1.5;overflow-wrap:anywhere;user-select:all;text-align:center;letter-spacing:.02em">${fmtKey(k)}</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn s" id="kc">${ic('copy')}${T('Скопировать')}</button><button class="btn s o" id="kf">${T('Скачать файлом')}</button></div><p class="warn" style="margin-top:14px">${T('Никому не показывайте ключ: кто его знает, тот и владеет счётом. Восстановить потерянный ключ нельзя.')}</p>${first ? `<button class="btn w" id="kz" style="margin-top:14px">${T('Ключ сохранён, к торгам')}</button>` : ''}`);
  $('#kc', b).onclick = () => copyText(fmtKey(k), T('Ключ скопирован')); $('#kf', b).onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([fmtKey(k) + '\n' + location.origin + '\n'], { type: 'text/plain' })); a.download = 'birzha-key.txt'; a.click(); }; if (first) $('#kz', b).onclick = () => { ls.set('bpe_saved', '1'); close(); };
}

/* ---------- поиск ---------- */
const LAT = { а: 'a', б: 'b', в: 'v', г: 'h', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ы: 'y', э: 'e', ю: 'yu', я: 'ya', ь: '', ъ: '' };
const hay = {}; PEOPLE.forEach(p => { const r = p.real.toLowerCase(); hay[p.id] = [p.tok, r, [...r].map(c => LAT[c] ?? c).join(''), ...(window.BPE_NAMES?.[p.id] || [])].join(' ').toLowerCase(); });
export const match = (p, q) => q.toLowerCase().split(/\s+/).filter(Boolean).every(w => hay[p.id].includes(w));
export function search() {
  const b = modal(`<h2>${T('Поиск')}</h2><input class="inp" id="sq" type="search" autofocus autocomplete="off" placeholder="${T('Имя или токен')}"><div id="sr" style="margin-top:10px"></div>`), q = $('#sq', b), r = $('#sr', b);
  const draw = () => { const l = (q.value.trim() ? rank().filter(p => match(p, q.value)) : rank()).slice(0, 8); r.innerHTML = l.map(p => `<a href="${url(p.id)}" class="mr" style="grid-template-columns:36px minmax(0,1fr) auto 78px">${logo(p.id, 36)}<div class="t"><div><b>${p.tok}</b><small>${esc(nm(p))}</small></div></div><div class="p">${lpx(p.id)}</div>${`<span data-pill="${p.id}" class="pill ${cls(chg(p.id))}">${pct(chg(p.id))}</span>`}</a>`).join('') || `<p class="empty">${T('Никого не найдено.')}</p>`; bind(); };
  q.oninput = draw; q.onkeydown = e => { if (e.key === 'Enter') { const a = $('a', r); if (a) location.href = a.href; } }; draw();
}

/* ---------- уведомления и настройки ---------- */
function bell() {
  if (!need()) return; const me = S.me, u = me.ns || 0;
  modal(`<h2>${T('Уведомления')}</h2>${me.nt.length ? me.nt.map(x => { const [t, id] = noteText(x); return `<div style="display:flex;gap:12px;padding:11px 0;border-bottom:1px solid var(--line);align-items:center">${id && BY[id] ? logo(id, 32) : `<span style="width:32px;display:grid;place-items:center">${ic('bell')}</span>`}<div>${x[0] > u ? '<b>' : ''}${esc(t)}${x[0] > u ? '</b>' : ''}<br><span class="note">${dtime(x[0])}</span></div></div>`; }).join('') : `<p class="empty">${T('Пока пусто. Здесь появятся исполненные заявки, стопы и награды.')}</p>`}`); call('seen').then(() => { me.ns = now(); head(); }).catch(() => {});
}
export function setTheme(t) { document.documentElement.dataset.theme = t; ls.set('bpe_theme', t); emit('theme', t); head(); }
function settings() {
  const me = S.me, th = document.documentElement.dataset.theme, b = modal(`<h2>${T('Настройки')}</h2>
   ${me ? `<div style="display:flex;gap:12px;align-items:center;margin-bottom:8px">${ava(me.av, 48)}<div style="flex:1"><b class="d">${nick(me.nk)}</b><br><span class="note">${T(RANKS[levelOf(me.xp)])}, ${T('счёт открыт')} ${dday(me.cr)}</span></div><button class="ib" id="nk" title="${T('Другое имя')}" aria-label="${T('Другое имя')}">${ic('dice')}</button></div>
   <label style="display:flex;gap:10px;padding:10px 0;cursor:pointer"><input type="checkbox" id="pb" ${me.pb ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--red)"><span><b>${T('Показывать меня в рейтинге трейдеров')}</b><br><span class="note">${T('Если выключить, портфель перестанут видеть и копировать.')}</span></span></label>` : ''}
   <label style="display:flex;gap:10px;padding:10px 0;cursor:pointer"><input type="checkbox" id="sn" ${ls.get('bpe_snd') === '1' ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--red)"><b>${T('Звук сделок')}</b></label>
   <label style="display:flex;gap:10px;padding:10px 0;cursor:pointer"><input type="checkbox" id="nt" ${th === 'night' ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--red)"><b>${T('Ночная тема «Бордо»')}</b></label>
   <label class="f" for="lg2">${T('Язык')}</label><select class="sel" id="lg2">${window.BPE_LANGS.map(([k, n]) => `<option value="${k}"${k === LANG ? ' selected' : ''}>${n}</option>`).join('')}</select>
   ${me ? `<div style="display:grid;gap:8px;margin-top:18px"><button class="btn o" id="ky">${ic('lock')}${T('Показать ключ счёта')}</button><button class="btn o" id="lo">${T('Выйти на этом устройстве')}</button><button class="btn o" id="rs">${T('Начать заново с 10 000 TAL')}</button><button class="btn o" id="wp">${T('Стереть следы на этом устройстве')}</button><button class="lnk" id="dl" style="padding:10px">${T('Удалить счёт навсегда')}</button></div>` : `<div style="display:grid;gap:8px;margin-top:18px"><button class="btn" id="oa">${T('Открыть счёт')}</button><button class="btn o" id="ka">${T('Войти по ключу')}</button><button class="btn o" id="wp">${T('Стереть следы на этом устройстве')}</button></div>`}`);
  $('#sn', b).onchange = e => { ls.set('bpe_snd', e.target.checked ? '1' : '0'); clink(); }; $('#nt', b).onchange = e => setTheme(e.target.checked ? 'night' : 'light'); $('#lg2', b).onchange = e => setLang(e.target.value); $('#wp', b).onclick = wipe;
  if (!me) { $('#oa', b).onclick = () => openAcc(); $('#ka', b).onclick = () => openAcc('key'); return; }
  $('#nk', b).onclick = () => call('nick').then(settings).catch(fail); $('#pb', b).onchange = e => call('pub', { on: e.target.checked }).catch(fail); $('#ky', b).onclick = () => showKey();
  $('#lo', b).onclick = async () => { if (await ask(T('Выйти на этом устройстве?'), T('Счёт останется на бирже. Чтобы вернуться, понадобится ключ.'), T('Выйти'))) { ls.set('bpe_key', null); location.reload(); } };
  $('#rs', b).onclick = async () => { if (await ask(T('Начать заново?'), T('Все токены, заявки и копии закроются, на счёте снова будет 10 000 TAL. Достижения останутся.'), T('Начать заново'), 1)) call('reset').then(() => toast(T('Счёт начат заново'))).catch(fail); };
  $('#dl', b).onclick = async () => { if (await ask(T('Удалить счёт навсегда?'), T('Биржа сотрёт счёт, портфель и историю. Вернуть их будет нельзя.'), T('Удалить'), 1)) call('del').then(() => { ls.set('bpe_key', null); location.href = './'; }).catch(fail); };
}
async function wipe() {
  if (!await ask(T('Стереть следы на этом устройстве?'), T('Сайт удалит из этого браузера ключ, настройки и кеш и откроет поисковик. Без сохранённого ключа вернуться к счёту нельзя. Историю браузера сайт стереть не может, очистите её сами.'), T('Стереть и уйти'), 1)) return;
  try { localStorage.clear(); sessionStorage.clear(); } catch { /* хранилище закрыто */ }
  try { for (const k of await caches.keys()) await caches.delete(k); for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); } catch { /* кеша нет */ }
  location.replace('https://www.google.com/');
}
const setLang = v => { ls.set('bpe_lang', v); location.reload(); };

/* ---------- шапка, меню, подвал ---------- */
const NAV = [['home', './', 'Рынок', 'market'], ['trade', 'token', 'Торги', 'trade'], ['traders', 'traders', 'Трейдеры', 'people'], ['arena', 'arena', 'Арена', 'arena'], ['folio', 'portfolio', 'Портфель', 'wallet']], MORE = [['vote', 'vote', 'Голосование'], ['news', 'news', 'Новости']];
const page = document.body.dataset.page, last = () => { const t = ls.get('bpe_last'); return 'token?s=' + (t && BY[t] ? BY[t].tok : 'TIKH'); };
/* Знак биржи: медаль с цаплей, на обороте Погоня. Исходники модели лежат в tools/heron */
const MARK = '<span class="her" aria-hidden="true"><img src="/icons/heron.webp" width="88" height="64" alt=""></span>';
let turning = false;
async function turn() {                                    // один оборот медали; кадры загружаются только перед первым оборотом
  if (turning || matchMedia('(prefers-reduced-motion:reduce)').matches) return; turning = true;
  try { const im = new Image(); im.src = '/icons/heron-turn.webp'; await im.decode(); } catch { turning = false; return; }
  const h = $('#hdr .her'); if (!h) { turning = false; return; } const i = document.createElement('i'), end = () => { h.classList.remove('go'); i.remove(); turning = false; }; h.append(i); h.classList.add('go'); i.onanimationend = end; setTimeout(() => turning && end(), 2500);
}
function head() {
  const h = $('#hdr'), me = S.me, eq = me ? worth(me) : 0, un = me ? me.nt.filter(x => x[0] > (me.ns || 0)).length : 0, nav = NAV.map(([k, u, n]) => `<a href="${k === 'trade' ? last() : u}" class="${k === page ? 'on' : ''}">${T(n)}</a>`).join('') + MORE.map(([k, u, n]) => `<a href="${u}" class="${k === page ? 'on' : ''}">${T(n)}</a>`).join('');
  h.innerHTML = `<div class="orn"></div><div class="wrap hd"><a class="logo" href="./" aria-label="${T('Политическая биржа Беларуси')}">${MARK}<span class="nm">${T('Политическая биржа')}<small>${T('Беларуси')}</small></span></a><nav class="nav" aria-label="${T('Разделы')}">${nav}</nav>
   <button class="ib" id="h-s" aria-label="${T('Поиск')}">${ic('search')}</button><button class="ib only-d" id="h-t" aria-label="${T('Ночная тема «Бордо»')}">${ic(document.documentElement.dataset.theme === 'night' ? 'sun' : 'moon')}</button><select class="lang only-d" id="h-l" aria-label="${T('Язык')}">${window.BPE_LANGS.map(([k, n]) => `<option value="${k}"${k === LANG ? ' selected' : ''}>${n}</option>`).join('')}</select>
   ${me ? `<button class="ib" id="h-b" aria-label="${T('Уведомления')}">${ic('bell')}${un ? `<span class="dot">${un > 9 ? '9+' : un}</span>` : ''}</button><a class="bal" href="portfolio"><span id="h-e">${tal(eq)}</span><small id="h-r" class="${cls(eq / me.base - 1)}">${pct(eq / me.base - 1)}</small></a>` : `<button class="btn s" id="h-o">${T('Открыть счёт')}</button>`}<button class="ib" id="h-g" aria-label="${T('Настройки')}">${ic('gear')}</button></div>`;
  $('.logo', h).onpointerenter = e => { if (e.pointerType === 'mouse') turn(); };
  $('#h-s').onclick = search; $('#h-t').onclick = () => setTheme(document.documentElement.dataset.theme === 'night' ? 'light' : 'night'); $('#h-l').onchange = e => setLang(e.target.value); $('#h-g').onclick = settings; if (me) $('#h-b').onclick = bell; else $('#h-o').onclick = () => openAcc();
}
const tick = () => { const me = S.me, e = $('#h-e'); if (!me || !e) return; const v = worth(me), r = $('#h-r'), k = v / me.base - 1; e.textContent = tal(v); r.textContent = pct(k); r.className = cls(k); };
function frame() {
  for (const id of ['hdr', 'ftr']) { const e = $('#' + id); if (e) e.setAttribute('translate', 'no'); }
  const o = document.createElement('div'); o.id = 'off'; o.hidden = true; o.setAttribute('role', 'status'); o.textContent = T('Нет связи с биржей, показаны последние цены. Подключаемся…'); $('#hdr').after(o); document.body.append(tw);
  const t = document.createElement('nav'); t.className = 'tabbar'; t.setAttribute('translate', 'no'); t.setAttribute('aria-label', T('Меню')); t.innerHTML = NAV.map(([k, u, n, i]) => `<a href="${k === 'trade' ? last() : u}" class="${k === page ? 'on' : ''}">${ic(i)}<span>${T(n)}</span></a>`).join(''); document.body.append(t);
  const f = $('#ftr'); if (f) f.innerHTML = `<div class="wrap"><p><b>${T('Все деньги здесь игровые.')}</b> ${T('Талеры и токены нельзя купить за деньги или вывести. Это не ценные бумаги, не криптоактивы и не предложение инвестировать.')}</p><p>${T('Цены двигают сделки участников и роботы биржи. Цена и место в рейтинге не означают оценку человека или уровень доверия к нему.')} ${T('Люди показаны по открытым источникам. Они не участвуют в проекте и не получают от него денег.')}</p><nav>${[['how', 'Как устроена биржа'], ['vote', 'Голосование'], ['news', 'Новости'], ['privacy', 'Конфиденциальность'], ['privacy#by', 'Если вы в Беларуси'], ['terms', 'Условия'], ['legal', 'Юридические аспекты'], ['/api/status', 'Состояние биржи']].map(([u, n]) => `<a href="${u}">${T(n)}</a>`).join('')}<a href="https://www.tradingview.com/" target="_blank" rel="noopener">Charts by TradingView</a></nav><p class="made">${T('Создано')} <a href="https://www.vacorpai.com/" target="_blank" rel="noopener">vacorpai.com</a> · VA&nbsp;Corporation</p></div>`;
  head();
}
frame(); if (page === 'home') setTimeout(() => $('.md') || turn(), 1600);
on('me', ({ me, was }) => { head(); if (!me || !was) return; const t0 = was.nt[0]?.[0] || 0, fresh = me.nt.filter(x => x[0] > t0 || (x[0] === t0 && !was.nt.some(y => String(y) === String(x)))).slice(0, 4).reverse(); fresh.forEach(x => { const [t, id] = noteText(x); toast(t, { id }); if (x[1] === 'ach' || x[1] === 'level' || x[1] === 'duel') confetti(); if (x[1] === 'filled' || x[1] === 'tp') clink(); }); });
on('tick', tick); on('off', v => $('#off').hidden = !v); on('lost', () => toast(T('Счёт с этим ключом не найден. Откройте новый.'), { er: 1 })); on('ready', head);

/* ---------- подарок по ссылке ---------- */
const giftCode = new URLSearchParams(location.search).get('gift');
if (giftCode) { const go = async () => { try { const g = await call('peek', { c: giftCode }), p = BY[g.s]; const b = modal(`<div style="text-align:center"><div style="display:grid;place-items:center;margin:10px 0 16px">${coin3d(g.s, 110, 1)}</div><h2 style="padding:0">${T('Вам подарок: {q} {t}', { q: n0(g.q), t: p.tok })}</h2><p class="mut">${esc(nm(p))}${g.nk ? '<br>' + T('от участника {n}', { n: nick(g.nk) }) : ''}</p><button class="btn w" id="gc" style="margin-top:16px">${S.me ? T('Забрать токены') : T('Открыть счёт и забрать')}</button></div>`); $('#gc', b).onclick = () => { if (!S.me) { ls.set('bpe_gift', giftCode); return openAcc(); } close(); take(giftCode); }; } catch (e) { fail(e); } }; on('ready', f => { if (f) go(); }); }
const take = c => call('claim', { c }).then(r => { confetti(); toast(T('Получено: {q} {t}', { q: n0(r.q), t: tok(r.s) }), { id: r.s }); history.replaceState(null, '', location.pathname); }).catch(fail);
on('me', ({ me, was }) => { const c = ls.get('bpe_gift'); if (me && !was && c) { ls.set('bpe_gift', null); whenClosed(() => take(c)); } });

/* ---------- ценовые сигналы: хранятся в браузере, работают, пока сайт открыт ---------- */
export const alerts = () => js('bpe_alerts', []); export const setAlerts = a => ls.set('bpe_alerts', JSON.stringify(a));
on('tick', () => { const a = alerts(); if (!a.length) return; const keep = a.filter(x => { const p = px(x.s), hit = x.up ? p >= x.p : p <= x.p; if (hit) { const t = T(x.up ? '{t} поднялся до {p}' : '{t} опустился до {p}', { t: tok(x.s), p: p4(p) }); toast(t, { id: x.s }); clink(); try { if (Notification.permission === 'granted') new Notification(T('Политическая биржа'), { body: t, icon: '/icons/heron-192.png' }); } catch { /* уведомления недоступны */ } } return !hit; }); if (keep.length !== a.length) setAlerts(keep); });

/* монеты в списках: плоские, при наведении на строку превращаются в объёмную и крутятся, уходя докручивают оборот */
export function hoverCoins(root) {
  if (!matchMedia('(hover:hover)').matches) return; let cur = null;
  const stop = r => { const c = $('.c3', r); if (c?._a) { const i = c._a.effect.getComputedTiming().currentIteration || 0; c._a.effect.updateTiming({ iterations: i + 1 }); } };
  root.addEventListener('mouseover', e => { const r = e.target.closest('[data-coin]'); if (!r || r === cur) return; if (cur) stop(cur); cur = r; const h = $('.coin', r); let c = $('.c3', h); if (!c) { h._f = h.innerHTML; h.innerHTML = coin3d(r.dataset.coin, +h.dataset.s || 40); c = $('.c3', h); } if (c._a) c._a.effect.updateTiming({ iterations: Infinity }); else { c._a = c.animate([{ transform: 'rotateY(0)' }, { transform: 'rotateY(360deg)' }], { duration: 2200, iterations: Infinity }); c._a.onfinish = () => { if (h._f) h.innerHTML = h._f; }; } });
  root.addEventListener('mouseout', e => { const r = e.target.closest('[data-coin]'); if (r && r === cur && !r.contains(e.relatedTarget)) { stop(r); cur = null; } });
}
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
connect();
