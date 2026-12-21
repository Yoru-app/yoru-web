'use strict';
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const types = ['users', 'accounts', 'sessions', 'devices', 'settings', 'admin', 'shikimori', 'claims'];
const history = ['watch_progress', 'preferences', 'watch_sessions', 'journal_meta'];
const object = (value) => value && typeof value === 'object' && !Array.isArray(value);

function open(dir) {
  const file = path.join(dir, 'yoru.db');
  const marker = path.join(dir, '.sqlite-active');
  if (fs.existsSync(marker) && !fs.existsSync(file)) throw Error('Missing active yoru.db');
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
    PRAGMA synchronous=FULL; PRAGMA cache_size=-4096;
    ATTACH DATABASE '${path.join(dir, 'cache.db').replaceAll("'", "''")}' AS cache;
    PRAGMA cache.journal_mode=WAL; PRAGMA cache.synchronous=NORMAL;
    CREATE TABLE IF NOT EXISTS cache.entries(key TEXT PRIMARY KEY, expires INTEGER, data TEXT);
    CREATE INDEX IF NOT EXISTS cache.expiry ON entries(expires);
    CREATE TABLE IF NOT EXISTS cache.art(owner TEXT,id TEXT,data TEXT,PRIMARY KEY(owner,id));`);
  const stmts = new Map();
  function sql(query) {
    if (!stmts.has(query)) stmts.set(query, db.prepare(query));
    return stmts.get(query);
  }
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  function put(table, owner, id, value) {
    if (value === undefined) return sql('DELETE FROM ' + table + ' WHERE owner=? AND id=?').run(owner, id);
    return sql(
      'INSERT INTO ' +
        table +
        '(owner,id,data) VALUES(?,?,?) ON CONFLICT(owner,id) DO UPDATE SET data=excluded.data WHERE data<>excluded.data',
    ).run(owner, id, JSON.stringify(value));
  }
  function rows(table, owner = '', filter = '', params = []) {
    return Object.fromEntries(
      sql('SELECT id,data FROM ' + table + ' WHERE owner=? ' + filter)
        .all(owner, ...params)
        .map((r) => [r.id, JSON.parse(r.data)]),
    );
  }
  function migrate() {
    const version = db.prepare('PRAGMA user_version').get().user_version;
    if (version === 1 || version === 2) {
      if (!sql('SELECT 1 FROM schema_migrations WHERE version=1').get()) throw Error('Incomplete migration');
      return;
    }
    if (version || fs.existsSync(marker)) throw Error('Unknown schema version');
    if (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").get())
      throw Error('Unknown database, refusing import');
    const names = [...types, 'progress', 'prefs', 'watch-journal', 'art'];
    const sources = names.filter((name) => fs.existsSync(path.join(dir, name + '.json')));
    const backup = sources.length && fs.mkdtempSync(path.join(dir, 'backup-json-'));
    if (backup) {
      fs.chmodSync(backup, 0o700);
      for (const name of [...sources.map((n) => n + '.json'), 'vault.key']) {
        const src = path.join(dir, name);
        if (fs.existsSync(src)) fs.copyFileSync(src, path.join(backup, name));
      }
    }
    db.exec(`CREATE TABLE schema_migrations(version INTEGER PRIMARY KEY, applied INTEGER);
      CREATE TABLE owners(id TEXT PRIMARY KEY,cursor INTEGER DEFAULT 0);`);
    for (const table of [...types, ...history]) {
      const fk = history.includes(table) ? ' REFERENCES owners(id) ON DELETE CASCADE' : '';
      db.exec(
        'CREATE TABLE ' +
          table +
          '(owner TEXT NOT NULL' +
          fk +
          ',id TEXT NOT NULL,data TEXT NOT NULL CHECK(json_valid(data)),PRIMARY KEY(owner,id)) WITHOUT ROWID',
      );
    }
    db.exec(`ALTER TABLE watch_progress ADD COLUMN at INTEGER GENERATED ALWAYS AS (json_extract(data,'$.at'));
      ALTER TABLE watch_progress ADD COLUMN aid INTEGER GENERATED ALWAYS AS (json_extract(data,'$.aid'));
      CREATE INDEX recent ON watch_progress(owner,at DESC);
      CREATE INDEX title ON watch_progress(owner,aid,at DESC);
      CREATE INDEX completed ON watch_progress(owner,json_extract(data,'$.cm'));
      CREATE INDEX journal_start ON watch_sessions(owner,json_extract(data,'$.start') DESC);
      CREATE INDEX sessions_uid ON sessions(json_extract(data,'$.uid'));
      CREATE INDEX devices_uid ON devices(json_extract(data,'$.uid'));`);
    const counts = new Map();
    function add(table, owner, id, value) {
      put(table, owner, id, value);
      counts.set(table, (counts.get(table) || 0) + 1);
    }
    for (const name of sources) {
      let data;
      try {
        data = JSON.parse(fs.readFileSync(path.join(backup, name + '.json'), 'utf8'));
      } catch {
        throw Error('Invalid JSON: ' + name);
      }
      if (!object(data)) throw Error('Invalid object: ' + name);
      for (const [key, value] of Object.entries(data)) {
        if (!['settings', 'admin', 'shikimori', 'claims'].includes(name) && !object(value))
          throw Error('Invalid row: ' + name);
        if (name === 'admin' && key === 'sessions' && !object(value)) throw Error('Invalid admin sessions');
        if (types.includes(name)) {
          add(name, '', key, value);
          continue;
        }
        if (name === 'art') {
          add('cache.art', '', key, value);
          continue;
        }
        sql('INSERT OR IGNORE INTO owners(id) VALUES(?)').run(key);
        if (name === 'progress')
          for (const [eid, item] of Object.entries(value)) {
            if (!object(item) || !Number.isFinite(+eid)) throw Error('Invalid progress');
            add('watch_progress', key, eid, item);
          }
        if (name === 'prefs') add('preferences', key, 'prefs', value);
        if (name === 'watch-journal') {
          const { items, ...meta } = value;
          if (!Array.isArray(items)) throw Error('Invalid journal');
          add('journal_meta', key, 'meta', meta);
          for (const row of items) {
            if (!row?.id) throw Error('Invalid session');
            add('watch_sessions', key, row.id, row);
          }
        }
      }
    }
    for (const [table, count] of counts)
      if (sql('SELECT count(*) n FROM ' + table).get().n !== count) throw Error('Count mismatch: ' + table);
    if (
      db.prepare('PRAGMA foreign_key_check').get() ||
      db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok'
    )
      throw Error('Integrity check failed');
    sql('INSERT INTO schema_migrations VALUES(1,?)').run(Date.now());
    db.exec('PRAGMA user_version=1');
  }
  // Keep the 1 -> 2 step in the same commit as the initial import.
  function separateCounters() {
    if (db.prepare('PRAGMA user_version').get().user_version !== 1) return;
    db.exec(`
      CREATE TABLE traffic_usage(owner TEXT,id TEXT,data TEXT CHECK(json_valid(data)),PRIMARY KEY(owner,id)) WITHOUT ROWID;
      CREATE TABLE admin_sessions(owner TEXT,id TEXT,data TEXT CHECK(json_valid(data)),PRIMARY KEY(owner,id)) WITHOUT ROWID;
      INSERT INTO traffic_usage SELECT '',id,json_extract(data,'$.traffic') FROM users WHERE json_type(data,'$.traffic')='object';
      UPDATE users SET data=json_remove(data,'$.traffic') WHERE json_type(data,'$.traffic')='object';
      INSERT INTO admin_sessions SELECT '',j.key,j.value FROM admin a,json_each(a.data) j WHERE a.id='sessions';
      DELETE FROM admin WHERE id='sessions';
      PRAGMA user_version=2;
    `);
    sql('INSERT INTO schema_migrations VALUES(2,?)').run(Date.now());
    if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok')
      throw Error('Schema 2 integrity check failed');
  }
  try {
    transaction(() => {
      migrate();
      separateCounters();
    });
  } catch (e) {
    db.close();
    throw e;
  }
  if (process.platform !== 'win32') fs.chmodSync(file, 0o600);
  if (!fs.existsSync(marker)) fs.writeFileSync(marker, '1', { mode: 0o600 });
  function prune() {
    sql('DELETE FROM cache.entries WHERE expires<?').run(Date.now());
    sql(`DELETE FROM cache.entries WHERE key IN (
      SELECT key FROM (SELECT key,row_number() OVER (ORDER BY expires DESC) n,
        sum(length(CAST(data AS BLOB))) OVER (ORDER BY expires DESC,key) bytes FROM cache.entries)
      WHERE n>1000 OR bytes>33554432)`).run();
    sql(
      "DELETE FROM cache.art WHERE json_extract(data,'$.at')<? OR rowid IN (SELECT rowid FROM cache.art ORDER BY rowid DESC LIMIT -1 OFFSET 5000)",
    ).run(Date.now() - 30 * 86400e3);
  }
  prune();
  return { db, sql, put, rows, transaction, prune, types };
}
module.exports = { open };
