'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { startServer, client, tempDir } = require('./helpers');
let s, admin;
async function login(c, code = 'good', next = '/') {
 const start = await c.get('/auth/shikimori/login?next=' + encodeURIComponent(next));
 const state = new URL(start.headers.get('location')).searchParams.get('state');
 return c.get('/oauth/shikimori?code=' + code + '&state=' + state);
}
before(async () => {
 s = await startServer(); admin = client(s.base);
 await admin.req('POST', '/admin_panel/login', { form: { login: 'admin', password: 'admin-pass-123456' } });
 assert.equal((await admin.post('/admin/settings', { access: 'open' })).status, 200);
});
after(async () => s.stop());
test('only OAuth offered; retired endpoints fail closed', async () => {
 const c=client(s.base), page=await c.get('/login');
 assert.equal(page.status,200); assert.ok(page.text.includes('/auth/shikimori/login'));
 assert.ok(!page.text.includes('name="password"')); assert.ok(!page.text.includes('/api/yoru/'));
 for(const p of ['/api/yoru/login','/api/yoru/register','/api/yoru/reset','/reset','/me/password','/me/shikimori/link/start','/me/shikimori/claim','/me/shikimori/unlink','/api/tv/activation/start','/api/tv/pair/activate','/admin/invites','/admin/user/reset']) {
  assert.equal((await c.post(p,{})).status,410,p); assert.equal((await c.get(p)).status,410,p);
 }
});
test('whoami normalizes ID and no provider secret reaches Web',async()=>{
 const c=client(s.base); s.upstream.state.whoami.id=' 004242 ';
 assert.equal((await login(c)).status,303); s.upstream.state.whoami.id=4242;
 const cfg=await c.get('/config.json'), me=await c.get('/me/account');
 const boot=await c.get('/api/bootstrap');
 assert.equal(boot.json.me.id,cfg.json.me.id);
 assert.equal(boot.json.guest,false);
 assert.match(boot.headers.get('cache-control'),/no-store/);
 assert.ok(!boot.text.includes('shiki-access'));
 assert.equal(cfg.json.me.id,'4242'); assert.equal(me.json.account.id,'4242');
 assert.equal(me.json.account.providers.shikimori,true);
 assert.ok(!JSON.stringify([cfg.json,me.json]).includes('shiki-access'));
 assert.ok(s.upstream.state.requests.some(r=>r.path==='/api/users/whoami'&&r.authorization));
});
test('OAuth nonce replay and safe return',async()=>{
 const c=client(s.base), other=client(s.base);
 let start=await c.get('/auth/shikimori/login'), state=new URL(start.headers.get('location')).searchParams.get('state');
 assert.match((await other.get('/oauth/shikimori?code=good&state='+state)).headers.get('location'),/stale/);
 start=await c.get('/auth/shikimori/login'); state=new URL(start.headers.get('location')).searchParams.get('state');
 assert.equal((await c.get('/oauth/shikimori?code=good&state='+state)).status,303);
 assert.match((await c.get('/oauth/shikimori?code=good&state='+state)).headers.get('location'),/stale/);
 for(const next of ['//evil.invalid','/\\evil.invalid','https://evil.invalid']) assert.equal((await login(c,'good',next)).headers.get('location'),'/');
});
test('two users OAuth QR confirm device sync: validation replay isolation',async()=>{
 for(const [code,id,eid] of [['good','4242',711],['good2','5555',722]]){
  const c=client(s.base),tv=client(s.base),other=client(s.base);
  const pair=(await tv.post('/api/tv/pair/start',{name:'Synthetic TV '+id})).json;
  const route='/tv/pair?code='+pair.userCode;
  assert.match((await c.get(route)).headers.get('location'),/login\?next=/);
  assert.equal((await login(c,code,route)).headers.get('location'),route);
  const page=await c.get(route); assert.equal(page.status,200);
  assert.ok(page.text.includes(pair.userCode)); assert.ok(!page.text.includes(pair.deviceSecret));
  assert.equal((await tv.post('/api/tv/pair/status',{deviceSecret:pair.deviceSecret})).json.status,'pending');
  assert.equal((await c.post('/api/tv/pair/confirm',{code:pair.userCode},{origin:'https://evil.invalid'})).status,403);
  assert.equal((await c.post('/api/tv/pair/confirm',{code:pair.userCode})).status,200);
  await login(other,code==='good'?'good2':'good');
  assert.equal((await other.post('/api/tv/pair/confirm',{code:pair.userCode})).status,403);
  const polls=await Promise.all([tv.post('/api/tv/pair/status',{deviceSecret:pair.deviceSecret}),tv.post('/api/tv/pair/status',{deviceSecret:pair.deviceSecret})]);
  assert.equal(polls.filter(r=>r.status===200).length,1);
  const result=polls.find(r=>r.status===200).json,headers={Authorization:'YoruDevice '+result.deviceToken};
  assert.equal(String(result.user.id),id); assert.ok(!JSON.stringify(result).includes('shiki-access'));
  assert.equal((await tv.get('/me/account',{headers})).json.account.id,id);
  assert.equal((await tv.post('/me/progress',{items:[{eid,t:55,d:200,aid:1}]},{headers})).status,200);
  assert.ok((await c.get('/me/progress')).json.items.some(x=>x.eid===eid));
  assert.ok(!(await other.get('/me/progress')).json.items.some(x=>x.eid===eid));
  assert.equal((await tv.get('/api/sync',{headers})).status,200);
  assert.equal((await tv.post('/api/sync',{progress:{[eid]:{t:66,d:200,at:Date.now()+1,mal:1}}},{headers})).status,200);
  assert.equal((await c.get('/api/sync')).json.progress[eid].t,66);
  assert.equal((await other.get('/api/sync')).json.progress[eid],undefined);
  assert.equal((await tv.get('/api/sync',{headers:{Authorization:'YoruDevice forged'}})).status,401);
  assert.equal((await tv.post('/api/tv/device/revoke',{},{headers})).status,200);
  assert.equal((await tv.get('/api/sync',{headers})).status,401);
 }
});
test('mobile Bearer verified; policy changes apply to existing identities',async()=>{
 const c=client(s.base);
 assert.equal((await c.get('/api/sync',{headers:{Authorization:'Bearer invalid'}})).status,401);
 for(const tok of ['good','good2']) assert.equal((await c.get('/api/sync',{headers:{Authorization:'Bearer '+tok}})).status,200);
 await login(c); await admin.post('/admin/settings',{access:'invite'});
 assert.equal((await c.get('/config.json')).status,401);
 assert.equal((await c.get('/api/sync',{headers:{Authorization:'Bearer good'}})).status,401);
 await admin.post('/admin/settings',{access:'open'});
});
test('guest cannot read video private data or write',async()=>{
 const c=client(s.base); assert.equal((await c.get('/public.json')).json.guest,true);
 const guest=await c.get('/api/bootstrap');
 assert.equal(guest.json.guest,true);
 assert.equal(guest.json.me,undefined);
 for(const p of ['/config.json','/me/account','/me/progress','/api/sync','/api/translations/embed/100','/fwd?u=https://invalid.test/video','/shiki/user_rates']) assert.equal((await c.get(p)).status,401,p);
 for(const p of ['/api/sync','/me/progress','/shiki/user_rates']) assert.equal((await c.post(p,{})).status,401,p);
});
test('code-specific page is neutral for Mobile: pending, approved, consumed',async()=>{
 const c=client(s.base),tv=client(s.base);
 const pair=(await tv.post('/api/tv/pair/start',{name:'Synthetic Mobile 4242'})).json;
 const route='/tv/pair?code='+pair.userCode;
 await login(c,'good',route);
 const pending=await c.get(route); assert.equal(pending.status,200);
 assert.ok(pending.text.includes('<h1>Подтвердите подключение</h1>'));
 assert.ok(pending.text.includes('Сверьте код в приложении, если он там показан:'));
 assert.ok(pending.text.includes(pair.userCode));
 assert.ok(!/телевизор|Телевизор|ТВ|Подключить ТВ/.test(pending.text));
 assert.equal((await c.post('/api/tv/pair/confirm',{code:pair.userCode})).status,200);
 const approved=await c.get(route); assert.equal(approved.status,200);
 assert.ok(approved.text.includes('<h1>Ваше устройство подключено</h1>'));
 assert.ok(approved.text.includes('<p>Можно вернуться в приложение.</p>'));
 assert.ok(!/телевизор|Телевизор|ТВ|Подключить ТВ/.test(approved.text));
 const once=(await tv.post('/api/tv/pair/status',{deviceSecret:pair.deviceSecret})).json; assert.equal(once.status,'approved'); assert.ok(once.deviceToken);
 const consumed=await c.get(route); assert.equal(consumed.status,200);
 assert.ok(consumed.text.includes('<h1>Ваше устройство подключено</h1>'));
 assert.ok(consumed.text.includes('<p>Можно вернуться в приложение.</p>'));
 assert.ok(!/телевизор|Телевизор|ТВ|Подключить ТВ/.test(consumed.text));
 assert.equal((await tv.post('/api/tv/pair/status',{deviceSecret:pair.deviceSecret})).status,410);
});
test('code-specific page is neutral when expired; manual TV page stays TV-specific',async()=>{
 const c=client(s.base); await login(c);
 const missing=await c.get('/tv/pair?code=ZZZZZZZZ'); assert.equal(missing.status,410);
 assert.ok(missing.text.includes('Код устарел. Начните подключение в приложении заново.'));
 assert.ok(!/телевизор|Телевизор|на телевизоре/.test(missing.text));
 const manual=await c.get('/tv/pair'); assert.equal(manual.status,200);
 assert.ok(manual.text.includes('<h1>Подключить телевизор</h1>'));
});
test('migration preserves shared keys and linked data; conflicts and orphans stay on disk',async()=>{
 for(const kind of ['shared','linked','conflict','multiple']){
  const dir=tempDir(),write=(name,value)=>fs.writeFileSync(path.join(dir,name+'.json'),JSON.stringify(value));
  write('settings',{access:'open'});
  write('accounts',{a_old:{id:'a_old',shikimori:{id:'004242'}},...(kind==='multiple'?{a_other:{id:'a_other',shikimori:{id:'4242'}}}:{})});
  write('users',{a_old:{id:'a_old',anime365:'synthetic-provider-token'}});
  const oldKey=kind==='shared'?'4242':'a_old';
  write('prefs',{[oldKey]:{trKind:'sub'},...(kind==='conflict'?{'4242':{trKind:'voice'}}:{})});
  if(kind==='shared') write('claims',{byLegacy:{'4242':'a_old'},byAccount:{a_old:{legacyKey:'4242'}}});
  write('sessions',{oldcookie:{uid:'a_old',at:Date.now()}});
  write('devices',{[crypto.createHash('sha256').update('olddevice').digest('hex')]:{uid:'a_old',created:Date.now()}});
  let x=await startServer({DATA_DIR:dir});
  try{
   const c=client(x.base); c.jar.set('yoru_v3_s','oldcookie');
   assert.equal((await c.get('/config.json')).status,401);
   assert.equal((await c.get('/api/sync',{headers:{Authorization:'YoruDevice olddevice'}})).status,401);
   await login(c); const info=(await c.get('/me/account')).json;
   assert.equal(info.claim.conflict,['conflict','multiple'].includes(kind));
   assert.equal((await c.get('/me/prefs')).json.trKind,kind==='conflict'?'voice':kind==='multiple'?'auto':'sub');
   assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'prefs.json')))[oldKey].trKind,'sub');
   if(kind==='linked'||kind==='shared'){
    assert.equal((await c.get('/config.json')).json.me.anime365,true);
    await x.stop(); x=await startServer({DATA_DIR:dir});
    const again=client(x.base); await login(again); assert.equal((await again.get('/me/prefs')).json.trKind,'sub');
   }
   assert.ok(JSON.parse(fs.readFileSync(path.join(dir,'accounts.json'))).a_old);
  }finally{await x.stop();}
 }
});

test('mobile sync writes and admin kick/block retain owner isolation',async()=>{
 const mobile=client(s.base), one={Authorization:'Bearer good'}, two={Authorization:'Bearer good2'};
 assert.equal((await mobile.post('/api/sync',{progress:{'899':{t:30,d:100,at:Date.now(),mal:8}}},{headers:one})).status,200);
 assert.equal((await mobile.get('/api/sync',{headers:one})).json.progress['899'].t,30);
 assert.equal((await mobile.get('/api/sync',{headers:two})).json.progress['899'],undefined);
 for(const action of ['kick','blocked']){
  const c=client(s.base), tv=client(s.base); await login(c);
  const p=(await tv.post('/api/tv/pair/start',{})).json;
  assert.equal((await c.post('/api/tv/pair/confirm',{code:p.userCode})).status,200);
  const token=(await tv.post('/api/tv/pair/status',{deviceSecret:p.deviceSecret})).json.deviceToken;
  assert.equal((await admin.post('/admin/user',{id:'4242',[action]:true})).status,200);
  assert.equal((await tv.get('/api/sync',{headers:{Authorization:'YoruDevice '+token}})).status,401);
  assert.equal((await c.get('/config.json')).status,401);
  if(action==='blocked') await admin.post('/admin/user',{id:'4242',blocked:false});
 }
});
