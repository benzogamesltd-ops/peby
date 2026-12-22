/* Ускорение загрузки: node tools/preload.mjs вписывает в страницы список модулей, которые им нужны,
   чтобы браузер запросил их все сразу, а не по цепочке импортов. Запускать, если изменились import в app/. */
import fs from 'node:fs';
const R = new URL('..', import.meta.url), read = f => fs.readFileSync(new URL(f, R), 'utf8'), deps = f => [...read('app/' + f).matchAll(/^import (?:[^'"]*? from )?'\.\/([\w-]+\.js)'/gm)].map(m => m[1]);
const all = (f, s = new Set()) => { if (!s.has(f)) { s.add(f); deps(f).forEach(d => all(d, s)); } return s; };
for (const f of fs.readdirSync(R).filter(f => f.endsWith('.html'))) {
  let h = read(f).replace(/<link rel="modulepreload"[^>]*>/g, ''); const m = h.match(/<script type="module" src="\/app\/([\w-]+\.js)">/); if (!m) continue;
  const l = [...all(m[1])].map(x => `<link rel="modulepreload" href="/app/${x}">`).join(''); h = h.replace('</head>', l + '</head>'); fs.writeFileSync(new URL(f, R), h); console.log(f, all(m[1]).size);
}
