/* Те же файлы данных, что и на сайте: люди, новости, законопроекты */
import './shim.js';
import '../data/people.js';
import '../data/news.js';
import '../data/bills.js';
import { tagNews } from '../app/shared.js';
export const PEOPLE = globalThis.window.BPE_PEOPLE;
export const NEWS = tagNews(globalThis.window.BPE_NEWS || [], PEOPLE).map(n => ({ d: n.d, p: n.p.length ? n.p : null }));
export const ITEMS = [...(globalThis.window.BPE_BILLS || []).map(b => b.id), 'BPE-I01', 'BPE-I02', 'BPE-I03', 'BPE-I04', 'BPE-I05', 'cand'];
