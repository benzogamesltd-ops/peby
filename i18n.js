/* Язык, тема и перевод. Подключается первым, до отрисовки.
   Ключ словаря: русский текст. Файлы lang/<код>.js собираются из tools/strings.json командой node tools/build-lang.mjs.
   Текст, который рисуют скрипты, переводит функция BPE_T; статичный текст страниц подменяется здесь один раз при загрузке. */
(() => {
  const LANGS = [['ru', 'Русский'], ['uk', 'Українська'], ['be', 'Беларуская'], ['pl', 'Polski'], ['en', 'English'], ['de', 'Deutsch']];
  const LOC = { ru: 'ru-RU', uk: 'uk-UA', be: 'be-BY', pl: 'pl-PL', en: 'en-GB', de: 'de-DE' }, de = document.documentElement;
  let lang = 'ru', theme = 'light';
  try { lang = localStorage.getItem('bpe_lang') || 'ru'; theme = localStorage.getItem('bpe_theme') || 'light'; } catch { /* хранилище закрыто */ }
  if (!LOC[lang]) lang = 'ru';
  Object.assign(window, { BPE_LANG: lang, BPE_LOC: LOC[lang], BPE_LANGS: LANGS, BPE_L: {} });
  de.lang = lang; de.dataset.theme = theme === 'night' ? 'night' : 'light';
  if (lang !== 'ru') { de.classList.add('wait'); document.write('<script src="/lang/' + lang + '.js"><\/script>'); setTimeout(() => de.classList.remove('wait'), 2500); }

  const fill = (s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => k in v ? v[k] : m) : s;
  const miss = window.BPE_MISS = new Set();
  window.BPE_T = (s, v) => { const L = window.BPE_L; if (lang !== 'ru' && !(s in L)) miss.add(s); return fill(L[s] || s, v); };

  const CY = /[А-Яа-яЁёЎўІі]/, ATTR = ['placeholder', 'title', 'aria-label', 'alt']; let re = null;
  function tr(s) {
    if (!CY.test(s)) return s; const L = window.BPE_L, k = s.trim().replace(/\s+/g, ' ');
    if (L[k]) return s.replace(/\S[\s\S]*\S|\S/, () => L[k]);
    if (!re) re = new RegExp('(?<![А-Яа-яЁё])(?:' + Object.keys(L).filter(x => x.length < 45 && !x.includes('{')).sort((a, b) => b.length - a.length).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![А-Яа-яЁё])', 'g');
    const o = s.replace(re, m => L[m] || m); if (CY.test(k) && o === s) miss.add('≈' + k); return o;
  }
  function walk(n) {
    if (n.nodeType === 3) { const v = tr(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; return; }
    if (n.nodeType !== 1 || n.nodeName === 'SCRIPT' || n.nodeName === 'STYLE' || n.getAttribute('translate') === 'no') return;
    for (const a of ATTR) if (n.hasAttribute(a)) { const v = n.getAttribute(a), t = tr(v); if (t !== v) n.setAttribute(a, t); }
    n.childNodes.forEach(walk);
  }
  /* data-tr: статичный текст внутри блока translate="no", который рисуют скрипты */
  /* состояние interactive наступает до запуска модулей, поэтому то, что рисуют они, сюда не попадает */
  document.addEventListener('readystatechange', () => { if (document.readyState !== 'interactive') return; if (lang !== 'ru') { walk(de); document.querySelectorAll('[data-tr]').forEach(walk); } de.classList.remove('wait'); });
})();
