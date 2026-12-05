/* Ядро биржи: состояние, ценообразование, покупка/продажа, планы, вход, шапка.
   ДЕМО на виртуальных деньгах: данные в localStorage. Для боевого режима замените save()/trade() на запросы к серверу (см. supabase.sql). */
(()=>{
const K=1e6,SUPPLY=1e7,FEE=.01,EUR=.9048,KEY='bpe_v4',CASH0=1000,DAY=864e5;
const PEOPLE=window.BPE_PEOPLE||[],BY={};PEOPLE.forEach(p=>BY[p.id]=p);
let S={users:{},me:null,sold:{},hist:{},hold:{},cost:{},trades:[],plans:[],dress:{},cur:'usd',seeded:false};
try{Object.assign(S,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}document.dispatchEvent(new Event('bpe'))};
const n0=x=>Math.round(x).toLocaleString((window.BPE_LOC||'ru-RU'));
const usd=x=>'$'+x.toLocaleString((window.BPE_LOC||'ru-RU'),{minimumFractionDigits:2,maximumFractionDigits:2});
const money=x=>S.cur==='eur'?'€'+(x*EUR).toLocaleString((window.BPE_LOC||'ru-RU'),{minimumFractionDigits:2,maximumFractionDigits:2}):usd(x);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sold=id=>S.sold[id]||0,left=id=>SUPPLY-sold(id),price=(id,s)=>1+(s==null?sold(id):s)/K;
const me=()=>S.users[S.me]||null,cash=()=>me()?me().cash:0;
const hold=id=>(S.me&&S.hold[S.me]&&S.hold[S.me][id])||0;
const r2=x=>Math.round(x*100)/100;
function qBuy(id,q){const s=sold(id),raw=q+((s+q)**2-s**2)/(2*K);return{raw,fee:raw*FEE,total:r2(raw*(1+FEE)),avg:raw/q,after:price(id,s+q)}}
function qSell(id,q){const s=sold(id),raw=q+(s**2-(s-q)**2)/(2*K);return{raw,fee:raw*FEE,total:r2(raw*(1-FEE)),avg:raw/q,after:price(id,s-q)}}
function qtyFor(id,usdAmt){const s=sold(id),b=usdAmt/(1+FEE),a=1+s/K;const q=(-a+Math.sqrt(a*a+2*b/K))*K;return Math.max(0,Math.floor(q))}
const stamp=(id,s,t)=>{(S.hist[id]=S.hist[id]||[]).push([t||Date.now(),price(id,s)])};
function trade(side,id,q,opt){opt=opt||{};if(!me())throw'Сначала войдите';if(!BY[id])throw'Токен не найден';q=Math.floor(q);if(!(q>=1))throw'Минимум 1 токен';
 const u=me();
 if(side==='buy'){if(q>left(id))throw'Осталось только '+n0(left(id))+' токенов';const x=qBuy(id,q);if(x.total>u.cash+1e-9)throw'Недостаточно средств: нужно '+usd(x.total)+', на счёте '+usd(u.cash);
  u.cash=r2(u.cash-x.total);S.sold[id]=sold(id)+q;const h=S.hold[S.me]=S.hold[S.me]||{},c=S.cost[S.me]=S.cost[S.me]||{};h[id]=(h[id]||0)+q;c[id]=r2((c[id]||0)+x.total);stamp(id,S.sold[id]);S.trades.push({u:S.me,id,side,q,usd:x.total,p:x.avg,ts:Date.now(),via:opt.via||''});if(!opt.silent)save();return x}
 const have=hold(id);if(q>have)throw'У вас только '+n0(have)+' токенов';const x=qSell(id,q);const c=S.cost[S.me];c[id]=r2((c[id]||0)*(1-q/have));
 u.cash=r2(u.cash+x.total);S.sold[id]=sold(id)-q;S.hold[S.me][id]=have-q;stamp(id,S.sold[id]);S.trades.push({u:S.me,id,side,q,usd:x.total,p:x.avg,ts:Date.now(),via:opt.via||''});if(!opt.silent)save();return x}
function basket(ids,amount){if(!me())throw'Сначала войдите';if(!(amount>=1))throw'Минимальная сумма — $1';if(amount>cash()+1e-9)throw'Недостаточно средств';const part=amount/ids.length;let done=0;ids.forEach(id=>{const q=qtyFor(id,part);if(q>=1&&q<=left(id)){try{trade('buy',id,q,{silent:true,via:'basket'});done++}catch(e){}}});save();if(!done)throw'Сумма слишком мала для такого числа токенов';return done}
function addPlan(id,amount){if(!me())throw'Сначала войдите';if(!(amount>=1))throw'Минимальная сумма — $1';const q=qtyFor(id,amount);if(q<1)throw'Сумма слишком мала';trade('buy',id,q,{silent:true,via:'plan'});S.plans.push({u:S.me,id,usd:amount,next:Date.now()+7*DAY});save()}
function runPlans(){if(!me())return;let ch=false;S.plans.filter(p=>p.u===S.me).forEach(p=>{let k=0;while(p.next<=Date.now()&&k<8){k++;const q=qtyFor(p.id,p.usd);if(q<1||cash()<p.usd*0.5)break;try{trade('buy',p.id,q,{silent:true,via:'plan'});p.next+=7*DAY;ch=true}catch(e){break}}});if(ch)save()}
function reg(name,email,pass){return new Promise(async(ok,no)=>{try{email=email.trim().toLowerCase();if(!name.trim()||!/^\S+@\S+\.\S+$/.test(email))throw'Укажите имя и корректный e-mail';if(pass.length<8)throw'Пароль — не короче 8 символов';if(S.users[email])throw'Этот e-mail уже зарегистрирован';S.users[email]={name:name.trim(),h:await sha(email+pass),cash:CASH0,at:Date.now()};S.me=email;save();ok()}catch(e){no(e)}})}
function login(email,pass){return new Promise(async(ok,no)=>{try{email=email.trim().toLowerCase();const u=S.users[email];if(!u||u.h!==await sha(email+pass))throw'Неверный e-mail или пароль';S.me=email;save();ok()}catch(e){no(e)}})}
async function sha(s){try{return[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(b=>b.toString(16).padStart(2,'0')).join('')}catch(e){return btoa(unescape(encodeURIComponent(s)))}}
const priceAt=(id,t)=>{const h=S.hist[id]||[];let v=1;for(const e of h){if(e[0]<=t)v=e[1];else break}return v};
const change=id=>{const p=price(id),b=priceAt(id,Date.now()-DAY);return b?(p-b)/b:0};
const chg=c=>`<span class="${c>=0?'up':'dn'}">${c>=0?'▲':'▼'} ${Math.abs(c*100).toFixed(2).replace('.',',')}%</span>`;
const rank=()=>PEOPLE.slice().sort((a,b)=>sold(b.id)-sold(a.id)||a.tok.localeCompare(b.tok,'ru'));
function phSrc(p,w){if((window.BPE_LOCALPH||[]).includes(p.id))return 'photos/'+p.id+'.jpg';if(!p.photo)return '';return /Special:FilePath/.test(p.photo)?p.photo+'?width='+w:p.photo}
function imgErr(el){const p=BY[el.dataset.id];if(p&&p.photo&&!el.dataset.f){el.dataset.f=1;el.referrerPolicy='no-referrer';el.src=p.photo}else el.remove()}
function av(p,cls){const l=p.tok[0],w=/big/.test(cls||'')?480:160,s=phSrc(p,w);return `<div class="av ${cls||''}">${l}${s?`<img src="${s}" data-id="${p.id}" alt="" referrerpolicy="no-referrer" decoding="async" fetchpriority="high" onload="this.classList.add('ok')" onerror="BPE.imgErr(this)">`:''}</div>`}
function spark(id,w,h){const hs=(S.hist[id]||[]).slice(-24);const v=hs.length>1?hs.map(e=>e[1]):[1,1];const mn=Math.min(...v),mx=Math.max(...v),sp=(mx-mn)||1;const pts=v.map((y,i)=>`${(i/(v.length-1)*w).toFixed(1)},${(h-3-(y-mn)/sp*(h-6)).toFixed(1)}`).join(' ');const up=v[v.length-1]>=v[0];return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline points="${pts}" fill="none" stroke="${up?'#2457C5':'#C8102E'}" stroke-width="2" stroke-linejoin="round"/></svg>`}
function chart(el,id,range){const now=Date.now(),h=S.hist[id]||[];const span=range==='1d'?DAY:range==='7d'?7*DAY:Math.max(now-(h[0]?h[0][0]:now-DAY),DAY);const t0=now-span;let pts=[[t0,priceAt(id,t0)]];h.forEach(e=>{if(e[0]>t0)pts.push([e[0],e[1]])});pts.push([now,price(id)]);
 const W=800,H=280,pl=54,pb=22,vals=pts.map(p=>p[1]);let mn=Math.min(...vals),mx=Math.max(...vals);if(mx-mn<.02){mn-=.01;mx+=.01}const pad=(mx-mn)*.12;mn-=pad;mx+=pad;
 const X=t=>pl+(t-t0)/span*(W-pl-8),Y=v=>10+(1-(v-mn)/(mx-mn))*(H-pb-10);let d='';pts.forEach((p,i)=>{d+=(i?`L${X(p[0]).toFixed(1)},${Y(pts[i-1][1]).toFixed(1)}L`:'M')+`${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`});
 const grid=[0,.25,.5,.75,1].map(f=>{const v=mn+(mx-mn)*f,y=Y(v);return `<line x1="${pl}" x2="${W-8}" y1="${y}" y2="${y}" stroke="#EADFE0"/><text x="${pl-8}" y="${y+4}" text-anchor="end" font-size="11" fill="#6B6670">${v.toFixed(3)}</text>`}).join('');
 const lastX=X(now),lastY=Y(price(id));
 el.innerHTML=`<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block" role="img" aria-label="График цены токена">${grid}<path d="${d}L${lastX},${H-pb}L${X(t0)},${H-pb}Z" fill="#C8102E14"/><path d="${d}" fill="none" stroke="#C8102E" stroke-width="2.6" stroke-linejoin="round"/><circle cx="${lastX}" cy="${lastY}" r="5" fill="#C8102E"/><text x="${pl}" y="${H-4}" font-size="11" fill="#6B6670">${new Date(t0).toLocaleDateString((window.BPE_LOC||'ru-RU'))}</text><text x="${W-8}" y="${H-4}" text-anchor="end" font-size="11" fill="#6B6670">сейчас</text></svg>`}
/* демо-данные (?demo=1) */
function seed(){if(S.seeded)return;let a=42;const rnd=()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};const now=Date.now();
 PEOPLE.forEach((p,i)=>{const pop=Math.pow(rnd(),2.2)*(p.dead?.6:1);const nT=3+Math.floor(pop*40);let s=0,ts=now-30*DAY;for(let k=0;k<nT;k++){ts+=rnd()*(30*DAY/nT);const q=Math.floor(500+rnd()*pop*60000);const sell=rnd()<.3&&s>q;s=sell?s-q:s+q;(S.hist[p.id]=S.hist[p.id]||[]).push([ts,price(p.id,s)])}S.sold[p.id]=s});S.seeded=true;save()}
/* оболочка: модалки и шапка */
const M=document.createElement('div');M.id='bm';M.innerHTML='<div class="box" role="dialog" aria-modal="true"></div>';document.addEventListener('DOMContentLoaded',()=>document.body.appendChild(M));
const box=()=>M.firstChild,close=()=>M.classList.remove('on'),show=h=>{box().innerHTML=h;M.classList.add('on')};
M.addEventListener('click',e=>{if(e.target===M)close()});document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
const $=s=>box().querySelector(s);
function openAuth(mode){const rg=(mode||'reg')==='reg';show(`<h3 style="font-size:22px">${rg?'Регистрация':'Вход'}</h3><p class="mut" style="margin:6px 0 4px">${rg?'При регистрации вы получаете $1 000 демо-денег для покупки токенов.':'Войдите в свой кабинет.'}</p>${rg?'<label>Имя</label><input type="text" id="a1" autocomplete="name">':''}<label>E-mail</label><input type="email" id="a2" autocomplete="email"><label>Пароль</label><input type="password" id="a3" autocomplete="${rg?'new-password':'current-password'}">${rg?'<label style="display:flex;gap:8px;font-weight:600;color:#46414b"><input type="checkbox" id="a4" style="margin-top:4px;accent-color:#C8102E">Мне 18+, я принимаю <a href="terms.html" style="text-decoration:underline">условия</a> и понимаю, что это демо с виртуальными деньгами.</label><p class="note" style="margin:10px 0">Не используйте пароль от других сервисов. Данные хранятся только в этом браузере.</p>':''}<div class="err" id="er"></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="go">${rg?'Зарегистрироваться':'Войти'}</button><button class="btn o" id="sw">${rg?'Уже есть аккаунт':'Создать аккаунт'}</button></div>`);
 $('#sw').onclick=()=>openAuth(rg?'in':'reg');$('#go').onclick=async()=>{try{if(rg&&!$('#a4').checked)throw'Подтвердите согласие';rg?await reg($('#a1').value,$('#a2').value,$('#a3').value):await login($('#a2').value,$('#a3').value);close()}catch(e){$('#er').textContent=e}}}
const METHODS=[['card','Банковская карта Visa / Mastercard'],['wallet','Apple Pay / Google Pay'],['paypal','PayPal'],['sepa','SEPA-перевод (EUR)'],['blik','BLIK'],['crypto','Криптовалюта (USDT / BTC)']];
function openTopup(){if(!me())return openAuth('reg');let a=500;const draw=()=>{show(`<h3 style="font-size:22px">Пополнить счёт</h3><p class="mut">Демо-режим: настоящие деньги не списываются.</p><label>Сумма, $</label><input type="number" id="ta" min="1" max="100000" value="${a}"><div class="q">${[100,500,1000,5000].map(v=>`<button data-v="${v}">$${v}</button>`).join('')}</div>${METHODS.map((m,i)=>`<label class="mopt"><input type="radio" name="m" ${i?'':'checked'}>${m[1]}</label>`).join('')}<div class="err" id="er"></div><div style="display:flex;gap:8px"><button class="btn" id="go">Пополнить</button><button class="btn o" id="cx">Отмена</button></div>`);
 box().querySelectorAll('.q button').forEach(b=>b.onclick=()=>{a=+b.dataset.v;draw()});$('#cx').onclick=close;$('#go').onclick=()=>{const v=+$('#ta').value;if(!(v>=1&&v<=100000))return $('#er').textContent='Сумма от $1 до $100 000';me().cash=r2(me().cash+v);save();close()}};draw()}
function header(active){const h=document.getElementById('hdr');if(!h)return;const r=()=>{const u=me();h.innerHTML=`<div class="wrap nav"><a class="logo" href="index.html">ПОЛИТИЧЕСКАЯ БИРЖА<small>Беларуси</small></a><nav class="links"><a href="index.html#market" class="${active==='m'?'on':''}">Рынок</a><a href="vote.html" class="${active==='v'?'on':''}">Голосование</a><a href="portfolio.html" class="${active==='p'?'on':''}">Портфель</a></nav><div class="tools"><button class="chip" id="cu" title="Валюта">${S.cur==='eur'?'EUR €':'USD $'}</button>${u?`<a class="chip bal" href="portfolio.html">${money(u.cash)}</a><button class="btn sm" id="tu">Пополнить</button><a class="chip" href="portfolio.html">${esc(u.name)}</a>`:`<button class="chip" id="hl">Вход</button><button class="btn sm" id="hr">Регистрация</button>`}</div></div>`;
 h.querySelector('#cu').onclick=()=>{S.cur=S.cur==='eur'?'usd':'eur';save()};if(u)h.querySelector('#tu').onclick=openTopup;else{h.querySelector('#hl').onclick=()=>openAuth('in');h.querySelector('#hr').onclick=()=>openAuth('reg')}};r();document.addEventListener('bpe',r);
 if(S.seeded&&!document.getElementById('dm')){const d=document.createElement('div');d.id='dm';d.className='demo';d.textContent='ДЕМО-ДАННЫЕ: активность рынка симулирована для показа';document.body.prepend(d)}}
if(new URLSearchParams(location.search).get('demo')==='1')seed();
runPlans();
window.BPE={S:()=>S,PEOPLE,BY,SUPPLY,FEE,EUR,CASH0,n0,usd,money,esc,sold,left,price,hold,cash,me,qBuy,qSell,qtyFor,trade,basket,addPlan,priceAt,change,chg,rank,av,imgErr,spark,chart,save,openAuth,openTopup,header,seed,reset:()=>{localStorage.removeItem(KEY);location.href='index.html'}};
})();
