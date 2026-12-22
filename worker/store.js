/* База биржи. exec(sql, ...params) возвращает массив строк: в Cloudflare это SQLite внутри Durable Object, в тестах node:sqlite */
const KIND = { m: 1, h: 2, d: 3 }, BASE = 1e10;
export function makeStore(exec) {
  exec('CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID');
  exec('CREATE TABLE IF NOT EXISTS acc(id TEXT PRIMARY KEY, kh TEXT NOT NULL, d TEXT NOT NULL)');
  exec('CREATE TABLE IF NOT EXISTS cnd(id INTEGER PRIMARY KEY, v BLOB NOT NULL)');
  exec('CREATE TABLE IF NOT EXISTS votes(i TEXT, h TEXT, c TEXT NOT NULL, PRIMARY KEY(i, h)) WITHOUT ROWID');
  return {
    kv: k => exec('SELECT v FROM kv WHERE k = ?', k)[0]?.v,
    setKv: (k, v) => { exec('INSERT INTO kv(k, v) VALUES(?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, v); },
    accs: () => exec('SELECT id, kh, d FROM acc'),
    putAcc: (id, kh, d) => { exec('INSERT INTO acc(id, kh, d) VALUES(?, ?, ?) ON CONFLICT(id) DO UPDATE SET d = excluded.d', id, kh, d); },
    delAcc: id => { exec('DELETE FROM acc WHERE id = ?', id); },
    putCnd: (p, n, buf) => { exec('INSERT INTO cnd(id, v) VALUES(?, ?) ON CONFLICT(id) DO UPDATE SET v = excluded.v', KIND[p] * BASE + n, buf); },
    cnds: p => exec('SELECT id, v FROM cnd WHERE id >= ? AND id < ? ORDER BY id', KIND[p] * BASE, (KIND[p] + 1) * BASE).map(r => ({ n: r.id - KIND[p] * BASE, v: r.v })),
    trimCnd: (p, n) => { exec('DELETE FROM cnd WHERE id >= ? AND id < ?', KIND[p] * BASE, KIND[p] * BASE + n); },
    vote: (i, h) => exec('SELECT c FROM votes WHERE i = ? AND h = ?', i, h)[0]?.c,
    delVote: (i, h) => { exec('DELETE FROM votes WHERE i = ? AND h = ?', i, h); },
    setVote: (i, h, c) => { exec('INSERT INTO votes(i, h, c) VALUES(?, ?, ?) ON CONFLICT(i, h) DO UPDATE SET c = excluded.c', i, h, c); },
  };
}
