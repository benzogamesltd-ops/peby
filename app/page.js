/* Текстовые страницы: шапка, подвал и данные оператора из config.js */
import { T, $, esc, LANG } from './core.js';
import './shell.js';
const c = window.BPE_CFG || {}, op = $('#op');
if (op) op.innerHTML = c.operator || c.contactEmail ? [c.operator && esc(c.operator), c.contactEmail && `<a href="mailto:${esc(c.contactEmail)}">${esc(c.contactEmail)}</a>`].filter(Boolean).join(', ') : T('Данные оператора и адрес для обращений пока не опубликованы.');
const l = $('#lang0'); if (l && LANG !== 'ru') { l.hidden = false; l.textContent = T('Этот обзор есть только на русском языке.'); }
