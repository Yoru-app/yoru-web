'use strict';
const {test,before} = require('node:test');
const assert = require('node:assert/strict');
let metadata, RecentMap;
before(async()=>{ ({metadata,RecentMap}=await import('../public/js/requests.js')); });

test('LRU обновляет порядок при чтении',()=>{
  const map=new RecentMap(2);
  map.set(1,'a').set(2,'b');
  assert.equal(map.get(1),'a');
  map.set(3,'c');
  assert.deepEqual([...map.keys()],[1,3]);
});

test('Отмена одного читателя не прерывает общий запрос. Аккаунты разделены',async t=>{
  const signals=[];
  t.mock.method(global,'fetch',async (_,options)=>{
    signals.push(options.signal);
    return Response.json({ok:true});
  });
  const a=new AbortController();
  const first=metadata('/art',1,{signal:a.signal});
  const second=metadata('/art',1);
  const third=metadata('/art',2);
  a.abort();
  await assert.rejects(first,{name:'AbortError'});
  assert.equal((await second).ok,true);
  assert.equal((await third).ok,true);
  assert.equal(signals.length,2);
  assert.equal(signals[0].aborted,false);
});

test('Очередь ограничивает параллелизм шестью запросами',async t=>{
  let active=0, peak=0;
  t.mock.method(global,'fetch',async ()=>{
    peak=Math.max(peak,++active);
    await new Promise(resolve=>setImmediate(resolve));
    active--;
    return Response.json([]);
  });
  await Promise.all(Array.from({length:14},(_,i)=>metadata('/'+i,1)));
  assert.equal(peak,6);
});

test('Ограниченный повтор GET, без повторов POST, 401 и долгого Retry-After',async t=>{
  let calls=0;
  t.mock.method(global,'fetch',async url=>{
    calls++;
    return new Response('',{status:url==='/auth'?401:429,headers:{'Retry-After':url==='/slow'?'120':'0'}});
  });
  for (const url of ['/auth','/slow','/quick']) await metadata(url,2);
  await metadata('/graphql',2,{query:'{ animes { id } }'});
  await metadata('/art',2,{retry:false});
  assert.equal(calls,6);
});
