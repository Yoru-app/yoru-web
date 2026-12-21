const { startServer, tempDir, client } = require('./helpers');
const fs = require('node:fs'),
  path = require('node:path');
async function run(count, size) {
  const dir = tempDir(),
    users = {},
    sessions = {},
    progress = {};
  for (let i = 1; i <= count; i++) {
    users[i] = { id: String(i), nickname: 'test' + i };
    sessions['s' + i] = { uid: String(i), at: Date.now(), seen: Date.now() };
    progress[i] = {};
    for (let j = 1; j <= (i <= 10 ? size : 3); j++) progress[i][j] = { t: 10, d: 1200, at: 1, aid: j };
  }
  for (const [k, v] of Object.entries({ users, sessions, progress, settings: { access: 'open' } }))
    fs.writeFileSync(path.join(dir, k + '.json'), JSON.stringify(v));
  const s = await startServer({ DATA_DIR: dir, NODE_OPTIONS: '--require=./tests/bench-probe.cjs' });
  try {
    const times = [],
      start = performance.now();
    const c = client(s.base);
    for (let j = 0; j < 20; j++)
      await Promise.all(
        Array.from({ length: 10 }, async (_, i) => {
          const headers = { Cookie: 'yoru_v3_s=s' + (i + 1), 'X-Yoru': '1', Origin: s.base };
          const t = performance.now();
          const r =
            j < 2
              ? await c.get('/shiki/animes/1')
              : j % 3 === 0
                ? await c.post(
                    '/api/sync',
                    { progress: { 1: { at: Date.now(), t: j, d: 1200, mal: 1 } } },
                    { headers },
                  )
                : await c.get(j % 2 ? '/me/progress?eid=1' : '/api/sync?since=2', { headers });
          if (r.status !== 200 || !r.json) throw Error(j + ' ' + r.status);
          times.push(performance.now() - t);
        }),
      );
    const rps = 200000 / (performance.now() - start);
    await new Promise((r) => setTimeout(r, 1100));
    await c.get('/healthz?bench');
    await new Promise((r) => setTimeout(r, 40));
    times.sort((a, b) => a - b);
    console.log(
      JSON.stringify({
        count,
        size,
        rps,
        p: [99, 189, 197].map((i) => times[i]),
        api: s.upstream.state.requests.length,
        ...JSON.parse(s.log().split('BENCH')[1].split('\n')[0]),
      }),
    );
  } finally {
    await s.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
(async () => {
  for (const n of [10, 100, 1000]) for (const size of [3, 1500]) await run(n, size);
})();
