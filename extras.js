/* Надстройка: рейтинг (голоса + покупки), голосование за 1 €, логотипы, карусель, всплывающие окна.
   ДЕМО: голос списывает виртуальный 1 €. Боевой режим: оплата только через платёжную систему (Stripe Checkout), см. STRIPE-PLAN.md */
(()=>{
const B=window.BPE;if(!B)return;const S=B.S(),$=i=>document.getElementById(i);
S.votes=S.votes||{};S.votelog=S.votelog||[];
const VOTE_EUR=1;
const votes=id=>S.votes[id]||0,score=id=>B.sold(id);
const TOP=['tiha','latka','ryzhik','tapok'],LAST=['amelchanka'];
const grpOf=p=>LAST.includes(p.id)?3:TOP.includes(p.id)?0:p.photo?1:2;
const rank=()=>B.PEOPLE.slice().sort((a,b)=>{const ga=grpOf(a),gb=grpOf(b);if(ga!==gb)return ga-gb;if(ga===0)return TOP.indexOf(a.id)-TOP.indexOf(b.id);return score(b.id)-score(a.id)||(((a.id.charCodeAt(0)*31+a.id.length)%97)-((b.id.charCodeAt(0)*31+b.id.length)%97))});
B.rank=rank;B.votes=votes;B.score=score;
/* демо-голоса для витрины */
if(S.seeded&&!S.votelog.length){let x=7;const r=()=>(x=(x*16807)%2147483647)/2147483647;B.PEOPLE.forEach(p=>{const v=Math.floor(r()*r()*120);if(v){S.votes[p.id]=v;S.votelog.push({id:p.id,ts:Date.now()-3600e3})}});try{B.save()}catch(e){}}
/* 3D-монета: две грани и толщина из слоёв */
const coin3d=(id,s,t,n)=>{const v=(window.BPE_COIN||{})[id]||'red',h=n||5;let e='';for(let z=-h;z<=h;z+=(h>3?1:h)){e+=`<i class="e" style="--z:${z}px"></i>`}return `<div class="c3 ${v}" style="--s:${s}px;--h:${h+1}px;animation-duration:${t||7}s">${e}<span class="f"><img src="logos/${id}.svg" alt=""></span><span class="b"><img src="logos/pahonia.svg" alt=""></span></div>`};B.coin3d=coin3d;
/* логотип под фото */
const av0=B.av;B.avPhoto=av0;B.av=(p,c)=>av0(p,c).replace(/(<div class="av[^"]*">)(.)/,`$1<img class="lg" src="logos/${p.id}.svg" alt="" loading="lazy">$2`);
/* всплывающие окна */
const tw=document.createElement('div');tw.id='toasts';tw.setAttribute('aria-live','polite');document.addEventListener('DOMContentLoaded',()=>document.body.appendChild(tw));
function toast(id,html){const t=document.createElement('div');t.className='toast';t.innerHTML=`<img src="logos/${id}.svg" alt=""><span>${html}</span>`;tw.appendChild(t);while(tw.children.length>3)tw.firstChild.remove();setTimeout(()=>{t.classList.add('out');setTimeout(()=>t.remove(),450)},5200)}
function confetti(){if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;const c=['#C8102E','#fff','#C8102E','#F3C6CD','#7A0F24'];for(let i=0;i<46;i++){const e=document.createElement('i');e.className='cf';e.style.cssText=`left:50%;top:45%;background:${c[i%5]};--dx:${(Math.random()-.5)*620}px;--dy:${Math.random()*420-120}px;--r:${Math.random()*720}deg;border:1px solid #c8102e33`;document.body.appendChild(e);setTimeout(()=>e.remove(),1500)}}
function popup(id,title,text){const o=document.createElement('div');o.className='pov';o.innerHTML=`<div class="pbox" role="dialog" aria-modal="true"><div class="pc">${coin3d(id,110,4)}</div><h3>${B.esc(title)}</h3><p>${B.esc(text)}</p><button class="btn" style="width:100%">Отлично</button></div>`;o.onclick=e=>{if(e.target===o||e.target.tagName==='BUTTON')o.remove()};document.body.appendChild(o);confetti()}
B.toast=toast;B.popup=popup;
/* обёртки сделок: всплывающее окно после своей покупки */
const tr0=B.trade;B.trade=function(side,id,q,o){const x=tr0.apply(this,arguments);if(side==='buy'){const p=B.BY[id];toast(id,`Вы купили ${B.n0(q)} токенов «${B.esc(p.tok)}»`);if(q>=1000)popup(id,'Покупка прошла','Вы купили '+B.n0(q)+' токенов «'+p.tok+'». Он поднялся в рейтинге.')}return x};
/* голосование */
function vote(id){const u=B.me();if(!u)return B.openAuth('reg');const cost=VOTE_EUR/B.EUR;if(B.cash()<cost)throw'Недостаточно средств: нужен '+B.money(cost);
 const us=S.users[S.me];us.cash-=cost;S.votes[id]=votes(id)+1;S.votelog.push({id,ts:Date.now()});/* голос хранится БЕЗ привязки к человеку */
 B.save();const p=B.BY[id];popup(id,'Ваш голос принят','Вы проголосовали за «'+p.tok+'». Голос анонимный: имя в рейтинге не показывается.')}
B.vote=vote;
/* карточка голосования на странице токена */
function voteCard(){const kv=$('kv'),idm=new URLSearchParams(location.search).get('id')||'tiha';if(!kv||$('vc'))return;const c=document.createElement('div');c.className='votecard';c.id='vc';kv.after(c);
 const draw=()=>{const rk=rank().findIndex(p=>p.id===idm)+1;c.innerHTML=`<h3>Голос за человека: 1 €</h3><div class="sc"><div><small>Голосов</small><b>${B.n0(votes(idm))}</b></div><div><small>Куплено токенов</small><b>${B.n0(score(idm))}</b></div><div><small>Место в рейтинге</small><b>${rk}</b></div></div><button class="btn" id="vbtn">Проголосовать за 1 €</button><div class="err" id="verr"></div><div class="priv">Первые места закреплены за лидерами: Тихановская, Латушко, Рыжиченко, Тихановский; дальше место зависит от числа купленных токенов.<br>Место в рейтинге зависит только от числа купленных токенов. Голоса считаются отдельно и анонимно: хранится только их число, без имён и документов. Сейчас это демо: списывается виртуальный 1 €.</div><div class="priv" style="margin-top:6px"><b>Жителям Беларуси:</b> платежи структурам, признанным в Беларуси «экстремистскими», могут преследоваться по закону. Подробнее: <a href="legal.html" style="text-decoration:underline">Юридические аспекты</a>.</div>`;
  $('vbtn').onclick=()=>{try{vote(idm)}catch(e){$('verr').textContent=String(e)}}};draw();document.addEventListener('bpe',draw);
 const ph=document.querySelector('.ph');if(ph&&!ph.querySelector('.coin')){const i=document.createElement('div');i.className='coin';i.innerHTML=coin3d(idm,84,8);ph.appendChild(i)}}
/* карусель рейтинга на главной */
function ring(){const h=document.querySelector('.hero');if(!h||!$('top3')||$('ring'))return;const s=document.createElement('section');s.className='ringsec';s.id='ring';s.innerHTML='<h2>Колесо рейтинга</h2><p>Десять лидеров по числу купленных токенов. Наведите курсор, чтобы остановить.</p><div class="ring"><div class="ring-in" id="ringin"></div></div>';h.after(s);
 const d=()=>{const r=rank().slice(0,10);$('ringin').innerHTML=r.map((p,i)=>`<a href="token.html?id=${p.id}" style="--a:${i*36}deg"><div class="cw">${coin3d(p.id,84,6+i%4)}</div>${B.esc(p.tok)}<small>${B.n0(score(p.id))} ток.</small></a>`).join('')};d();document.addEventListener('bpe',()=>{if(!s.matches(':hover'))d()})}
/* живая лента (только демо) */
function live(){if(!S.seeded)return;const go=()=>{const r=rank().slice(0,30),p=r[Math.floor(Math.random()*r.length)];toast(p.id,Math.random()<.5?`Участник проголосовал за «${B.esc(p.tok)}»`:`Участник купил ${B.n0(20+Math.random()*900)} токенов «${B.esc(p.tok)}»`);setTimeout(go,7000+Math.random()*6000)};setTimeout(go,4000)}
document.addEventListener('DOMContentLoaded',()=>{ring();voteCard();live()});
})();

/* монеты в списке вращаются только под курсором; при уходе доворачивают оборот до конца */
(()=>{let cur=null;const go=r=>{const c=r.querySelector('.c3');if(!c)return;if(c._a){c._a.effect.updateTiming({iterations:Infinity});return}
 c._a=c.animate([{transform:'rotateY(0deg)'},{transform:'rotateY(360deg)'}],{duration:2200,iterations:Infinity});c._a.onfinish=()=>{c._a=null}};
 const st=r=>{const c=r.querySelector('.c3');if(!c||!c._a)return;const a=c._a,i=a.effect.getComputedTiming().currentIteration||0;a.effect.updateTiming({iterations:i+1})};
 document.addEventListener('mouseover',ev=>{const r=ev.target.closest&&ev.target.closest('a.row');if(!r||r===cur)return;if(cur)st(cur);cur=r;go(r)});
 document.addEventListener('mouseout',ev=>{const r=ev.target.closest&&ev.target.closest('a.row');if(r&&r===cur&&!r.contains(ev.relatedTarget)){st(r);cur=null}})})();

/* бургер-меню */
document.addEventListener('click',ev=>{const b=ev.target.closest&&ev.target.closest('#bgr');const h=document.getElementById('hdr');if(!h)return;
 if(b){const o=h.classList.toggle('open');b.setAttribute('aria-expanded',o)}
 else if(h.classList.contains('open')&&ev.target.closest&&ev.target.closest('.links a')){h.classList.remove('open')}});

/* группы людей, избранное, поделиться */
(()=>{const B=window.BPE;if(!B)return;
B.GN={lead:'Лидеры',cab:'Кабинет и Офис',cc:'Координационный совет',pol:'Политики и кандидаты',hr:'Правозащита и медиа',pub:'Общество',mem:'Мемориал'};
const K='bpe_fav_v1',rd=()=>{try{return JSON.parse(localStorage.getItem(K)||'[]')}catch(e){return[]}};
B.favs=rd;B.isFav=id=>rd().includes(id);
B.toggleFav=id=>{let a=rd();a=a.includes(id)?a.filter(x=>x!==id):a.concat(id);try{localStorage.setItem(K,JSON.stringify(a))}catch(e){}document.dispatchEvent(new Event('bpefav'));return a.includes(id)};
})();
