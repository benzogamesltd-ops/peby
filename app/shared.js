/* Общие правила для сервера и браузера: рейтинг, ранги, достижения, роботы-стратегии */
export const TOP = ['tiha', 'latka', 'ryzhik', 'tapok'], LAST = ['amelchanka'];
export const GROUPS = ['lead', 'cab', 'cc', 'pol', 'hr', 'pub', 'mem'];

/* Место в рейтинге: закреплённые лидеры, затем люди с фото, затем по числу купленных токенов, VA последний */
const tie = id => (id.charCodeAt(0) * 31 + id.length * 7 + id.charCodeAt(id.length - 1)) % 97;
export function rankPeople(people, sold) {
  const g = p => LAST.includes(p.id) ? 3 : TOP.includes(p.id) ? 0 : p.photo ? 1 : 2;
  return people.slice().sort((a, b) => {
    const x = g(a), y = g(b); if (x !== y) return x - y;
    if (x === 0) return TOP.indexOf(a.id) - TOP.indexOf(b.id);
    return sold(b.id) - sold(a.id) || tie(a.id) - tie(b.id) || (a.id < b.id ? -1 : 1);
  });
}

/* Кто упомянут в новости. Если у записи нет списка p, люди находятся по имени и фамилии в русском тексте в любом падеже */
export function tagNews(news, people) {
  const L = 'А-Яа-яЁёІіЎў', esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), stem = w => esc(w.length > 4 ? w.slice(0, -2) : w.slice(0, Math.max(3, w.length - 1)));
  let re = null;
  for (const n of news) {
    if (n.p) continue; if (!re) re = people.map(p => { const w = p.real.replace(/\(.*?\)/g, '').trim().split(/\s+/); return [p.id, new RegExp('(?<![' + L + '])' + stem(w[0]) + '[' + L + ']{0,4}\\s+' + stem(w[w.length - 1]) + '[' + L + ']{0,4}(?![' + L + '])')]; });
    const s = n.t.ru + '. ' + n.b.ru; n.p = re.filter(([, r]) => r.test(s)).map(([id]) => id);
  }
  return news;
}

/* Ранги по опыту */
export const LEVELS = [0, 60, 180, 400, 800, 1400, 2300, 3600];
export const levelOf = xp => { let l = 0; while (l + 1 < LEVELS.length && xp >= LEVELS[l + 1]) l++; return l; };

export const QUESTS = { trade: [1, 50], fresh: [2, 50], news: [4, 30], all: [8, 70] };
export const ACH = ['first', 'div10', 'div30', 'groups', 'limit', 'guard', 'copy', 'leader', 'plan', 'idx', 'week', 'gain10', 'gain50', 'vol', 'duel', 'gift'];
export const ACH_BONUS = 100;

/* Роботы-стратегии: код, как часто пересобирают портфель (часы) */
export const BOTS = [['lead', 168], ['index', 24], ['value', 12], ['mom', 12], ['contra', 12], ['news', 24]];

/* Имя счёта: слово + число. Человек не вводит его сам, поэтому туда не попадёт настоящее имя */
export const NICKS = [['Зубр', 'Zubr'], ['Бусел', 'Busel'], ['Васілёк', 'Vasiliok'], ['Рысь', 'Rys'], ['Воўк', 'Vouk'], ['Сокал', 'Sokal'], ['Бабёр', 'Babior'], ['Дуб', 'Dub'], ['Зорка', 'Zorka'], ['Вожык', 'Vozhyk'], ['Лось', 'Los'], ['Жораў', 'Zhorau'], ['Вавёрка', 'Vaviorka'], ['Папараць', 'Paparats'], ['Бурштын', 'Burshtyn'], ['Верас', 'Vieras'], ['Світанак', 'Svitanak'], ['Мядзведзь', 'Miadzviedz'], ['Сава', 'Sava'], ['Ластаўка', 'Lastauka'], ['Каштан', 'Kashtan'], ['Ясень', 'Jasien'], ['Рабіна', 'Rabina'], ['Журавіна', 'Zhuravina']];
