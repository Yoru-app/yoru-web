// Только чтение метаданных. Общий запрос живёт до ухода последнего читателя.
const flights = new Map();
const queue = [];
let running = 0;
const rank = { high: 0, auto: 1, low: 2 };

function drain() {
  while (running < 6 && queue.length) {
    const job = queue.shift();
    if (job.controller.signal.aborted) continue;
    running++;
    read(job).then(job.resolve, job.reject).finally(() => { running--; drain(); });
  }
}

async function read({ url, options, controller, retry }) {
  const { signal } = controller;
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, { ...options, signal });
    const text = await response.text();
    const status = response.status;
    if (!retry || attempt || options.method === 'POST' || ![429,502,503,504].includes(status)) {
      return { text, status, ok:response.ok };
    }
    const header = response.headers.get('Retry-After');
    const delay = !header ? 500 : /^\d+$/.test(header) ? Number(header)*1000 : Date.parse(header)-Date.now();
    if (!Number.isFinite(delay) || delay > 2000) return { text, status, ok:false };
    await new Promise((resolve,reject) => {
      const timer = setTimeout(resolve, Math.max(100, delay));
      signal.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason); }, {once:true});
    });
  }
}

export function metadata(url, owner, {signal, priority='auto', query, retry=true} = {}) {
  if (signal?.aborted) return Promise.reject(signal.reason);
  const key = JSON.stringify([owner, String(url), query]);
  let job = flights.get(key);
  if (!job) {
    const controller = new AbortController();
    const options = { priority, headers:{Accept:'application/json'} };
    if (query) {
      options.method = 'POST';
      options.body = JSON.stringify({query});
      options.headers['Content-Type'] = 'application/json';
    }
    job = { url, options, controller, users:0, retry };
    job.promise = new Promise((resolve,reject) => {
      job.resolve = resolve;
      job.reject = reject;
    });
    flights.set(key,job);
    queue.push(job);
    const timeout = setTimeout(() => controller.abort(new DOMException('Timeout','TimeoutError')), 15000);
    controller.signal.addEventListener('abort', () => job.reject(controller.signal.reason), {once:true});
    const finish = () => {
      clearTimeout(timeout);
      if (flights.get(key) === job) flights.delete(key);
    };
    job.promise.then(finish,finish);
  }
  if (rank[priority] < rank[job.options.priority]) job.options.priority = priority;
  queue.sort((a,b) => rank[a.options.priority]-rank[b.options.priority]);
  job.users++;
  drain();
  return new Promise((resolve,reject) => {
    const leave = () => {
      reject(signal.reason);
      if (!--job.users) {
        if (flights.get(key) === job) flights.delete(key);
        job.controller.abort();
      }
    };
    signal?.addEventListener('abort', leave, {once:true});
    job.promise.then(resolve,reject).then(() => signal?.removeEventListener('abort',leave));
  });
}

export class RecentMap extends Map {
  constructor(limit) { super(); this.limit = limit; }
  get(key) {
    const value = super.get(key);
    if (super.delete(key)) super.set(key,value);
    return value;
  }
  set(key,value) {
    this.delete(key);
    super.set(key,value);
    if (this.size > this.limit) this.delete(this.keys().next().value);
    return this;
  }
}
