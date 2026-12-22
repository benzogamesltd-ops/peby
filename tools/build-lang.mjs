/* Словари интерфейса: node tools/build-lang.mjs собирает lang/<код>.js из tools/strings.json.
   Строка: [русский, украинский, белорусский, польский, английский, немецкий]. Ключ: русский текст, подстановки в фигурных скобках. */
import fs from 'node:fs';
const R = new URL('..', import.meta.url), rows = JSON.parse(fs.readFileSync(new URL('tools/strings.json', R))), L = ['uk', 'be', 'pl', 'en', 'de'];
const v = s => (s.match(/\{\w+\}/g) || []).sort().join(), seen = new Set(); let bad = 0;
for (const r of rows) { if (r.length !== 6 || r.some(x => !x) || seen.has(r[0]) || r.some(x => v(x) !== v(r[0]))) { bad++; console.error('Проверьте строку:', r[0]); } seen.add(r[0]); }
if (bad) process.exit(1);
fs.mkdirSync(new URL('lang', R), { recursive: true });
L.forEach((l, k) => fs.writeFileSync(new URL('lang/' + l + '.js', R), 'window.BPE_L=' + JSON.stringify(Object.fromEntries(rows.map(r => [r[0], r[k + 1]])), null, 0).replace(/","/g, '",\n"') + ';\n'));
console.log('Готово, строк:', rows.length);
