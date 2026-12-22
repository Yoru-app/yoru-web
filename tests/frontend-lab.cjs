// Run against a production build. Playwright is supplied by the operator.
const { chromium } = require('playwright-core');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const root = path.resolve(__dirname,'..'), dist = path.resolve(process.argv[2] || 'dist');
const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
const series = Array.from({length:100},(_,i)=>({id:i+1, episodeInt:i+1, episodeType:'tv'}));
const items = series.slice(0,30).map(({id})=>({
  id, name:'Title '+id, russian:'Тестовый сериал '+id, score:8, kind:'tv', status:'ongoing',
  episodes:120, episodesAired:100, airedOn:{year:2025,date:'2025-01-01'}, duration:24,
  poster:{originalUrl:'https://example.invalid/'+id}, description:'Описание сериала. '.repeat(40),
  genres:[{id:1,name:'Drama',russian:'Драма',kind:'genre'}],related:[],characterRoles:[]
}));
let guest=false, video, fail=false;
const requests=[];
const server=http.createServer(async(req,res)=>{
  const u=new URL(req.url,'http://localhost'), p=u.pathname;
  const send=(type,b,cache='no-store')=>{
    res.writeHead(200,{'Content-Type':type,'Cache-Control':cache,'Content-Length':b.length});
    res.end(b);
  };
  if(p==='/fwd'||p==='/clip.webm') return send('video/webm',video);
  const file=p==='/'?'/index.html':p;

  if(/^\/(?:assets\/|brand\/|[\w-]+\.(?:html|svg|ico|webmanifest|js|png)$)/.test(file)&&!file.includes('..')&&!file.startsWith('/js/')){
    const name=path.join(file.startsWith('/assets/')||file.endsWith('.html')?dist:path.join(root,'public'),file);
    if(fs.existsSync(name)&&fs.statSync(name).isFile()){
      const type={js:'text/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml',png:'image/png'}[file.split('.').pop()];
      return send(type||'application/octet-stream',fs.readFileSync(name),file.startsWith('/assets/')?'max-age=31536000':'no-store');
    }
  }
  let body='';
  try { for await (const part of req) body+=part; } catch { return; }
  requests.push(p);
  await wait(Number(process.env.LATENCY || 1)*(p.startsWith('/me/')?120:65));
  if(p==='/img') return send('image/png',fs.readFileSync(path.join(root,'public/brand/wide-placeholder.png')),'max-age=300');
  if(fail&&['/art','/episode-cards'].includes(p)){res.writeHead(503);return res.end('{}')}
  const json=x=>send('application/json',Buffer.from(JSON.stringify(x)));
  if(p==='/config.json' || p==='/api/bootstrap'){
    if(guest&&p==='/config.json') res.statusCode=401;
    if(guest) return res.end('{"guest":true}');
    return json({auth:{loggedIn:true,user:{id:123,nickname:'Lab'}},me:{id:123,anime365:true,tmdb:true}});
  }
  if(p==='/public.json')return json({guest:true});
  if(p==='/shiki-gql'){
    const count=Number(body.match(/limit:\s*(\d+)/)?.[1]||24);
    return json({data:{animes:items.slice(0,count),genres:items[0].genres}});
  }
  if(p==='/shiki/animes')return json(items);
  if(p.includes('anime_rates'))return json(items.map(anime=>({anime,status:'watching',episodes:2,id:anime.id})));
  if(p==='/art')return json(Object.fromEntries(items.map(a=>[a.id,{b:a.poster.originalUrl}])));
  if(p==='/me/progress')return json({items:[],now:1});
  if(p==='/episode-still')return json({still:'https://example.invalid/frame-1.jpg'});
  if(p==='/episode-cards')return json({1:{still:'https://example.invalid/frame-1.jpg'},2:{still:'https://example.invalid/frame-2.jpg'}});
  if(p==='/api/series')return json([{id:1,myAnimeListId:1}]);
  if(p==='/api/series/1')return json({id:1,episodes:series});
  if(p.startsWith('/api/episodes/'))return json({...series[Number(p.split('/').pop())-1],translations:[1,2].map(id=>({id,authorsSummary:'Studio '+id,typeKind:'voice',typeLang:'ru',height:720}))});
  if(p.includes('/embed/'))return json({stream:[{height:720,urls:['http://'+req.headers.host+'/clip.webm']}]});
  if(p==='/api/sync')return json({journal:true,sessions:series.map(({id})=>({id:String(id),aid:1,eid:id,n:id<=2?3-id:id,ep:'Серия '+(id<=2?3-id:id),title:'Сериал',device:'TV',start:1700000000000-id*60000,end:1700000010000-id*60000,ms:10000,pct:20}))});
  return json([]);
});
async function run(browser,mode){
  guest=mode==='guest'; fail=mode==='failure';
  const ctx=await browser.newContext({viewport:mode==='mobile'?{width:390,height:844}:{width:1440,height:900}});
  const page=await ctx.newPage(), cdp=await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',message=>{
    if(message.type()==='error' && !message.text().startsWith('Failed to load resource')) {
      errors.push(message.text().slice(0,160));
    }
  });
  page.setDefaultTimeout(3500);
  await page.addInitScript(auth=>{
    if(auth){
      localStorage['yoru.123.autoplay']='true';
      localStorage['yoru.123.history2']=JSON.stringify([{aid:1,eid:1,n:1,ep:'Серия 1',anime:{id:1,title:'Сериал'},at:Date.now()}]);
      localStorage['yoru.123.progress']=JSON.stringify(Object.fromEntries(Array.from({length:1000},(_,i)=>
        [i?1000+i:1,{t:200,d:1400,aid:i+1,n:1,title:'Тестовый сериал '+i,at:1700000000000+i}])));
    }
    window.lab={cls:0,long:0,shifts:[]};
    for(const type of ['largest-contentful-paint','layout-shift','longtask'])
      new PerformanceObserver(l=>l.getEntries().forEach(e=>{
        if(type==='longtask')lab.long++;
        else if(type==='layout-shift'){if(!e.hadRecentInput){lab.cls+=e.value;lab.shifts.push([e.value,e.sources[0]?.node?.className])}}
        else lab.lcp=e.startTime;
      })).observe({type,buffered:true});
  },!guest);
  const result={mode,errors};
  const url='http://127.0.0.1:'+server.address().port+'/';
  async function measure(key,fn){
    const t=Date.now();
    try{await fn();result[key]=Date.now()-t}catch(e){errors.push(key+' '+e.message.slice(0,90))}
  }
  const visible=s=>s.includes(':has-text') ? page.locator(s).first().waitFor({state:'visible'}) :
    page.waitForFunction(selector=>{
      const el=document.querySelector(selector);
      return !!el?.getClientRects().length && getComputedStyle(el).visibility!=='hidden';
    },s).then(handle=>handle.dispose());
  const go=(hash,s)=>measure(hash,async()=>{await page.evaluate(h=>location.hash=h,hash);await visible(s)});
  requests.length=0;
  const start=Date.now();
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await Promise.all(['.hero-play',...guest?[]:['[data-row=continue] .wcard']].map(async(s,i)=>{
    try { await visible(s); result[i?'resume':'home']=Date.now()-start; } catch { errors.push(s); }
  }));
  await wait(850);
  Object.assign(result,await page.evaluate(()=>{
    const r=performance.getEntriesByType('resource'),nav=performance.getEntriesByType('navigation')[0];
    const bytes=ext=>r.filter(x=>x.name.endsWith(ext)).reduce((n,x)=>n+x.decodedBodySize,0);
    return {...lab,ttfb:nav.responseStart,fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
      count:r.length+1,bytes:r.reduce((n,x)=>n+x.transferSize,nav.transferSize),js:bytes('.js'),css:bytes('.css'),
      img:Math.max(0,...r.filter(x=>x.initiatorType==='img').map(x=>x.duration))};
  }));
  result.api=requests.length;
  result.script=(await cdp.send('Performance.getMetrics')).metrics.find(m=>m.name==='ScriptDuration').value;
  if(process.env.SHOT)await page.screenshot({path:process.env.SHOT+mode+'.png'});
  if(!mode){
    await measure('warm',async()=>{await page.reload();await visible('.hero-play')});
    await go('catalog','.grid .card');
    await measure('filter',async()=>{
      await page.locator('.filters .dd-sel').first().click();
      await page.getByText('Фильм',{exact:true}).first().click();
      await visible('.filters .is-set');
    });
    await measure('search',async()=>{
      await page.keyboard.press('Control+k');
      await page.locator('input[aria-label="Название аниме"]').fill('Сериал');
      await page.keyboard.press('Enter');
      await visible('.page-title:has-text("Поиск")');
    });
    await go('anime-1','.t-head:not(.title-loading)');
    await measure('episodes',()=>visible('.episode-link'));
    const play=id=>measure('video'+id,async()=>{
      await page.evaluate(id=>new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>{document.removeEventListener('loadstart',start,true);reject(Error('frame timeout'))},4500);
        function start({target:v}){
          if(!v.matches?.('.vp video') || !v.currentSrc) return;
          document.removeEventListener('loadstart',start,true);
          v.requestVideoFrameCallback(()=>{clearTimeout(timer);resolve()});
        }
        document.addEventListener('loadstart',start,true);
        location.hash='watch-1-'+id;
      }),id);
    });
    await play(1);
    await play(2);
    await measure('voice',async()=>{
      await Promise.all([page.waitForRequest(r=>r.url().includes('/embed/')),page.locator('.tr[aria-pressed=false]').first().click()]);
    });
    await go('library/history','.wide-grid .wcard');
    await visible('.history-card img.bn[src*="frame-1.jpg"]');
    await measure('journal',async()=>{await page.getByText('Подробная история',{exact:true}).click();await visible('.journal .session')});
    await page.getByRole('button',{name:'Сетка',exact:true}).click();
    await visible('.journal img.bn[src*="frame-2.jpg"]');
    const stack=page.getByRole('button',{name:'Объединять серии'});
    await stack.click();
    await visible('.journal .wide-kicker:has-text("Серии 1–2")');
    if(await page.locator('.journal img[data-still-for]').count())errors.push('Stack uses episode image');
    await stack.click();
    await visible('.journal img.bn[src*="frame-2.jpg"]');
    await go('schedule','[data-page=schedule]');
    result.heap=[];
    for(let i=0;i<Number(process.env.LOOPS||3);i++){
      await go('catalog','.grid .card');await go('anime-1','.t-head:not(.title-loading)');
      if(process.env.STRESS){
        await play(1);
        await play(2);
        await page.locator('.tr[aria-pressed=false]').first().click();
        await wait(300);
      }
      await measure('back',async()=>{await page.evaluate(()=>{history.pushState(null,'','/');window.dispatchEvent(new HashChangeEvent('hashchange'))});await visible('.hero-play')});
      await wait(550);await cdp.send('HeapProfiler.collectGarbage');
      result.heap.push([(await cdp.send('Runtime.getHeapUsage')).usedSize,await cdp.send('Memory.getDOMCounters')]);
    }
    await measure('offline',async()=>{
      await ctx.setOffline(true);
      try { await page.reload();await visible('body');result.fallback=await page.locator('#app').count()===0; }
      finally { await ctx.setOffline(false); }
    });
    await measure('admin',async()=>{await page.goto(url+'admin.html');await visible('#app > *, #admin > *, form')});
  }
  console.log(JSON.stringify(result));
  if(errors.length) process.exitCode=1;
  await ctx.close();
}
(async()=>{
  const browser=await chromium.launch({channel:'msedge',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--disable-background-networking','--autoplay-policy=no-user-gesture-required']});
  try{
    const p=await browser.newPage();
    video=Buffer.from(await p.evaluate(async()=>{
      const c=document.createElement('canvas'),g=c.getContext('2d'),r=new MediaRecorder(c.captureStream(15),{mimeType:'video/webm'});
      const data=new Promise(resolve=>r.ondataavailable=async e=>resolve([...new Uint8Array(await e.data.arrayBuffer())]));
      r.start();for(let i=0;i<20;i++){g.fillRect(i,0,20,20);await new Promise(r=>setTimeout(r,50))}r.stop();return data;
    }));
    await p.close();
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    for(let i=0;i<Number(process.argv[3]||3);i++)await run(browser,'');
    for(const mode of ['guest','mobile','failure'])await run(browser,mode);
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
