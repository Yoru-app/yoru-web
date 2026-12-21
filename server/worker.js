'use strict';
const { workerData, parentPort } = require('node:worker_threads');
const store = require('./database').open(workerData);
const history = require('./history');
const { sql, types, rows, transaction, db, put } = store;
let updates = 0;
function execute(op, arg) {
  switch (op) {
    case 'init': {
      const data = Object.fromEntries([...types, 'cache.art'].map((k) => [k, rows(k)]));
      data.admin.sessions = rows('admin_sessions');
      for (const [id, value] of Object.entries(rows('traffic_usage')))
        if (data.users[id]) data.users[id].traffic = value;
      return {
        data,
        owners: sql('SELECT id FROM owners')
          .all()
          .map((row) => row.id),
      };
    }
    case 'history':
      return history(store, arg);
    case 'batch':
      return transaction(() => {
        for (const [table, id, json] of arg) {
          if (table === 'owners') {
            sql('DELETE FROM owners WHERE id=?').run(id);
            continue;
          }
          const value = json === undefined ? undefined : JSON.parse(json);
          if (table === 'admin' && id === 'sessions') {
            const existing = rows('admin_sessions');
            for (const sid of Object.keys(existing)) if (!value[sid]) put('admin_sessions', '', sid, undefined);
            for (const [sid, row] of Object.entries(value)) put('admin_sessions', '', sid, row);
          } else {
            if (table === 'users') {
              put('traffic_usage', '', id, value?.traffic);
              if (value) delete value.traffic;
            }
            put(table, '', id, value);
          }
        }
        if (++updates % 100 === 0) store.prune();
      });
    case 'get':
      return sql('SELECT data FROM cache.entries WHERE key=? AND expires>?').get(arg, Date.now())?.data;
    case 'set':
      sql('INSERT OR REPLACE INTO cache.entries VALUES(?,?,?)').run(...arg);
      if (++updates % 32 === 0) store.prune();
      return;
    case 'close':
      db.close();
      return;
    default:
      throw Error('Unknown operation');
  }
}
// Bound commit latency under continuous load. A read always drains older writes.
// A malformed request rolls back to its own savepoint, never another owner's data.
const writes = [];
let timer;
function drain() {
  if (!writes.length) return;
  clearTimeout(timer);
  const batch = writes.splice(0);
  try {
    const responses = transaction(() =>
      batch.map(({ id, arg, start }) => {
        db.exec('SAVEPOINT request');
        try {
          const result = history(store, arg);
          db.exec('RELEASE request');
          return { id, result, ms: performance.now() - start };
        } catch (e) {
          db.exec('ROLLBACK TO request; RELEASE request');
          return { id, error: e.code || 'storage_error' };
        }
      }),
    );
    for (const response of responses) parentPort.postMessage(response);
  } catch (e) {
    for (const { id } of batch) parentPort.postMessage({ id, error: e.code || 'storage_error' });
  }
}
parentPort.on('message', ({ id, op, arg }) => {
  if (op === 'history' && arg.write) {
    writes.push({ id, arg, start: performance.now() });
    if (writes.length === 1) timer = setTimeout(drain, 2);
    if (writes.length >= 32) drain();
    return;
  }
  drain();
  const start = performance.now();
  try {
    const result = execute(op, arg);
    parentPort.postMessage({ id, result, ms: performance.now() - start });
    if (op === 'close') parentPort.close();
  } catch (e) {
    parentPort.postMessage({ id, error: e.code || 'storage_error' });
  }
});
