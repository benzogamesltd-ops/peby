/* Языки интерфейса: ru, uk, be, pl, en, de. Русский текст в коде — ключ словаря (i18n-dict.js);
   текст на странице подменяется на лету, в том числе для динамически созданных элементов.
   Элементы с translate="no" не переводятся (описания людей, названия токенов в карточках). */
(()=>{
const LANGS=[['ru','Русский'],['uk','Українська'],['be','Беларуская'],['pl','Polski'],['en','English'],['de','Deutsch']];
let lang='ru';try{lang=localStorage.getItem('bpe_lang')||'ru'}catch(e){}
if(!LANGS.some(l=>l[0]===lang))lang='ru';
const LOC={ru:'ru-RU',uk:'uk-UA',be:'be-BY',pl:'pl-PL',en:'en-GB',de:'de-DE'};
window.BPE_LANG=lang;window.BPE_LOC=LOC[lang];document.documentElement.lang=lang;
const idx=LANGS.findIndex(l=>l[0]===lang),CY=/[А-Яа-яЁё]/;
let re=null;const map={};
const RULES={
 'rank':[/^(\s*)(\d+) место(\s*)$/,{uk:'$2 місце',be:'$2 месца',pl:'Miejsce $2',en:'Rank $2',de:'Platz $2'}],
 'of':[/^(\s*)(\d+) из (\d+)(\s*)$/,{uk:'$2 з $3',be:'$2 з $3',pl:'$2 z $3',en:'$2 of $3',de:'$2 von $3'}]};
if(idx>0&&window.BPE_DICT){
 const rows=window.BPE_DICT.slice().sort((a,b)=>b[0].length-a[0].length);
 rows.forEach(r=>{if(r[idx])map[r[0]]=r[idx]});
 const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 re=new RegExp('(?<![А-Яа-яЁё])(?:'+rows.map(r=>esc(r[0])).join('|')+')(?![А-Яа-яЁё])','g');
}
function tr(s){
 if(!re||!CY.test(s))return s;
 for(const k in RULES){const [rx,t]=RULES[k];if(rx.test(s))return s.replace(rx,(m,a,b,c,d)=>{const x=t[lang];return x.replace('$2',b).replace('$3',c||'')})}
 return s.replace(re,m=>map[m]||m);
}
window.BPE_T=tr;
const done=new WeakMap(),ATTR=['placeholder','title','aria-label','alt','content'];
const skip=n=>{for(let e=n.nodeType===1?n:n.parentElement;e;e=e.parentElement){if(e.nodeName==='SCRIPT'||e.nodeName==='STYLE'||e.getAttribute('translate')==='no')return true}return false};
function walk(n){
 if(!re)return;
 if(n.nodeType===3){if(done.get(n)===n.nodeValue||skip(n))return;const v=tr(n.nodeValue);if(v!==n.nodeValue)n.nodeValue=v;done.set(n,n.nodeValue);return}
 if(n.nodeType!==1||n.nodeName==='SCRIPT'||n.nodeName==='STYLE'||n.getAttribute('translate')==='no')return;
 ATTR.forEach(a=>{if(n.hasAttribute&&n.hasAttribute(a)&&(a!=='content'||n.nodeName==='META')){const o=n.getAttribute(a);const v=tr(o);if(v!==o)n.setAttribute(a,v)}});
 n.childNodes.forEach(walk);
}
function switcher(){
 const t=document.querySelector('#hdr .tools');if(!t||t.querySelector('#lg'))return;
 const s=document.createElement('select');s.id='lg';s.className='chip';s.setAttribute('aria-label','Language');s.setAttribute('translate','no');
 s.innerHTML=LANGS.map(l=>`<option value="${l[0]}"${l[0]===lang?' selected':''}>${l[1]}</option>`).join('');
 s.onchange=()=>{try{localStorage.setItem('bpe_lang',s.value)}catch(e){}location.reload()};
 t.insertBefore(s,t.firstChild);
}
function pass(){walk(document.documentElement);if(re){const o=document.title,v=tr(o);if(v!==o)document.title=v}switcher()}
const mo=new MutationObserver(recs=>{
 for(const r of recs){
  if(r.type==='childList')r.addedNodes.forEach(walk);
  else if(r.type==='characterData')walk(r.target);
  else if(r.type==='attributes')walk(r.target);
 }
 switcher();
});
mo.observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:ATTR});
document.addEventListener('DOMContentLoaded',pass);
addEventListener('load',pass);
})();
