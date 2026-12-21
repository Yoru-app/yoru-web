'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const account = require('../server/account');
const { startServer, client, tempDir } = require('./helpers');
const random = () => crypto.randomBytes(32).toString('base64url');
const challengeOf = v => crypto.createHash('sha256').update(v, 'ascii').digest('base64url');
test('mobile codes expire, bind proofs, consume once, and bound storage', () => {
 let now=1000;
 const codes=new account.MobileOAuthCodes({now:()=>now, max:2});
 const verifier=random(), state=random(), challenge=challengeOf(verifier);
 const code=codes.issue('4242',challenge,state);
 assert.equal(codes.consume(code,random(),state),null);
 assert.equal(codes.consume(code,verifier,random()),null);
 assert.equal(codes.consume(code,verifier,state),'4242');
 assert.equal(codes.consume(code,verifier,state),null);
 const rfcCode=codes.issue('5555','E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',state);
 assert.equal(codes.consume(rfcCode,'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',state),'5555');
 const expired=codes.issue('4242',challenge,state); now+=60000;
 assert.equal(codes.consume(expired,verifier,state),null);
 assert.equal(codes.issue('4242',challenge+'=',state),null);
 assert.equal(codes.issue('4242',challenge,state+'='),null);
 codes.issue('4242',challenge,state); codes.issue('5555',challenge,state);
 assert.equal(codes.issue('4242',challenge,state),null);
});
let s,admin;
before(async()=>{
 s=await startServer({PUBLIC_URL:'https://yoru.example'}); admin=client(s.base);
 await admin.req('POST','/admin_panel/login',{form:{login:'admin',password:'admin-pass-123456'},origin:'https://yoru.example'});
 assert.equal((await admin.post('/admin/settings',{access:'open'},{origin:'https://yoru.example'})).status,200);
});
after(async()=>s.stop());
async function begin(c){
 const verifier=random(), state=random();
 const r=await c.get('/auth/mobile/shikimori?challenge='+challengeOf(verifier)+'&mobile_state='+state);
 assert.equal(r.status,302); assert.equal(r.headers.get('cache-control'),'no-store');
 const u=new URL(r.headers.get('location'));
 assert.equal(u.searchParams.get('redirect_uri'),'https://yoru.example/oauth/shikimori');
 assert.equal(u.searchParams.get('client_id'),'test-client');
 assert.match(r.headers.get('set-cookie'),/HttpOnly.*Secure/);
 return {verifier,state,oauthState:u.searchParams.get('state')};
}
async function finish(c,p,code='good'){
 const r=await c.get('/oauth/shikimori?code='+code+'&state='+p.oauthState);
 assert.equal(r.status,303); const u=new URL(r.headers.get('location'));
 assert.equal(u.origin,'null'); assert.equal(u.protocol,'app.yoru.mobile:');
 assert.equal(u.host,'oauth'); assert.equal(u.pathname,'/callback');
 assert.equal(u.searchParams.get('state'),p.state);
 assert.deepEqual([...u.searchParams.keys()].sort(),['code','state']);
 assert.ok(!r.headers.get('set-cookie').includes('yoru_v3_s='));
 return {code:u.searchParams.get('code'),verifier:p.verifier,state:p.state};
}
test('two mobile owners exchange once under race, use device config/account/sync, persist only hash',async()=>{
 for(const [provider,id,eid] of [['good',4242,701],['good2',5555,702]]){
  const c=client(s.base),p=await begin(c),proof=await finish(c,p,provider),app=client(s.base);
  for(const body of [{...proof,verifier:random()},{...proof,state:random()}]) assert.equal((await app.post('/api/mobile/oauth/exchange',body)).status,400);
  const results=await Promise.all([app.post('/api/mobile/oauth/exchange',proof),app.post('/api/mobile/oauth/exchange',proof)]);
  assert.equal(results.filter(r=>r.status===200).length,1);
  const r=results.find(r=>r.status===200); assert.equal(r.headers.get('cache-control'),'no-store');
  assert.equal(r.json.user.id,id); assert.equal(typeof r.json.capabilities.tmdb,'boolean');
  assert.ok(!JSON.stringify(r.json).includes('shiki-access'));
  const headers={Authorization:'YoruDevice '+r.json.deviceToken};
  assert.equal((await app.get('/config.json',{headers})).json.me.id,String(id));
  assert.equal((await app.get('/me/account',{headers})).json.account.id,String(id));
  assert.equal((await app.post('/api/sync',{progress:{[eid]:{t:30,d:100,at:Date.now(),mal:1}}},{headers})).status,200);
  assert.equal((await app.get('/api/sync',{headers})).json.progress[eid].t,30);
  assert.equal((await app.get('/api/sync',{headers})).json.progress[id===4242?702:701],undefined);
  const db=new (require('node:sqlite').DatabaseSync)(path.join(s.dataDir,'yoru.db'),{readOnly:true});
  const disk=JSON.stringify(db.prepare('SELECT id,data FROM devices').all());
  db.close();
  assert.ok(!disk.includes(r.json.deviceToken)); assert.ok(disk.includes(account.sha256(r.json.deviceToken)));
  assert.equal((await app.post('/api/mobile/oauth/exchange',proof)).status,400);
 }
});
test('mobile requires nonce, strict formats, safe cancellation, and fresh access policy',async()=>{
 let c=client(s.base),p=await begin(c);
 assert.match((await client(s.base).get('/oauth/shikimori?code=good&state='+p.oauthState)).headers.get('location'),/stale/);
 for(const q of ['','?challenge=x&mobile_state=x','?challenge='+random()+'&mobile_state='+random()+'&next=https://evil.invalid']) assert.equal((await c.get('/auth/mobile/shikimori'+q)).status,400);
 p=await begin(c); const denied=await c.get('/oauth/shikimori?error=access_denied&state='+p.oauthState);
 assert.equal(denied.status,400); assert.match(denied.text,/отмен/i);
 assert.match((await c.get('/oauth/shikimori?code=good&state='+p.oauthState)).headers.get('location'),/stale/);
 p=await begin(c);
 assert.equal((await c.get('/oauth/shikimori?state='+p.oauthState)).status,400);
 for(const change of [{access:'invite'},{blocked:true}]){
  p=await begin(c); const proof=await finish(c,p);
  await admin.post(change.access?'/admin/settings':'/admin/user',change.access?change:{id:'4242',...change},{origin:'https://yoru.example'});
  assert.equal((await c.post('/api/mobile/oauth/exchange',proof)).status,403);
  await admin.post('/admin/settings',{access:'open'},{origin:'https://yoru.example'});
  await admin.post('/admin/user',{id:'4242',blocked:false},{origin:'https://yoru.example'});
  assert.equal((await c.post('/api/mobile/oauth/exchange',proof)).status,400);
 }
});
test('exchange JSON schema and methods fail closed without leaking secrets',async()=>{
 const c=client(s.base);
 assert.equal((await c.get('/api/mobile/oauth/exchange')).status,405);
 assert.equal((await c.post('/auth/mobile/shikimori',{})).status,405);
 for(const body of [null,[],{},'{',{code:random(),verifier:random(),state:random(),redirect_uri:'https://evil.invalid'},{code:random(),verifier:'a'.repeat(129),state:random()}]) {
  const r=await c.post('/api/mobile/oauth/exchange',body);
  assert.equal(r.status,400); assert.equal(r.headers.get('cache-control'),'no-store');
 }
 assert.equal((await c.req('POST','/api/mobile/oauth/exchange',{form:{code:random(),verifier:random(),state:random()}})).status,415);
 assert.ok(!s.log().includes('shiki-access')); assert.ok(!s.log().includes('shiki-refresh'));
});
test('mobile start requires configured HTTPS, and mobile requests are rate limited',async()=>{
 const insecure=await startServer();
 try {
  const c=client(insecure.base);
  assert.equal((await c.get('/auth/mobile/shikimori?challenge='+random()+'&mobile_state='+random())).status,400);
  assert.equal((await c.post('/api/mobile/oauth/exchange',{})).status,400);
  // Existing local web login remains available.
  assert.equal((await c.get('/auth/shikimori/login')).status,302);
 } finally { await insecure.stop(); }
 const limited=await startServer({PUBLIC_URL:'https://yoru.example'});
 try {
  const c=client(limited.base);
  for(let i=0;i<30;i++) assert.equal((await c.get('/auth/mobile/shikimori?challenge='+random()+'&mobile_state='+random())).status,302);
  const r=await c.get('/auth/mobile/shikimori?challenge='+random()+'&mobile_state='+random());
  assert.equal(r.status,429); assert.equal(r.headers.get('cache-control'),'no-store');
  for(let i=0;i<60;i++) assert.equal((await c.post('/api/mobile/oauth/exchange',{})).status,400);
  assert.equal((await c.post('/api/mobile/oauth/exchange',{})).status,429);
 } finally { await limited.stop(); }
});
test('HTTP callback state and app-code expiry reject without issuing any device',async()=>{
 const dir=tempDir(),clock=path.join(dir,'clock.txt'); fs.writeFileSync(clock,'0');
 const x=await startServer({PUBLIC_URL:'https://yoru.example',DATA_DIR:dir,YORU_TEST_CLOCK_FILE:clock,NODE_OPTIONS:'--require='+path.join(__dirname,'clock-fixture.cjs')});
 try {
  const c=client(x.base),a=client(x.base);
  await a.req('POST','/admin_panel/login',{form:{login:'admin',password:'admin-pass-123456'},origin:'https://yoru.example'});
  await a.post('/admin/settings',{access:'open'},{origin:'https://yoru.example'});
  const p=await begin(c),proof=await finish(c,p);
  fs.writeFileSync(clock,'60000');
  assert.equal((await c.post('/api/mobile/oauth/exchange',proof)).status,400);
  assert.ok(!fs.existsSync(path.join(dir,'devices.json')));
  const pending=await begin(c),requests=x.upstream.state.requests.length;
  fs.writeFileSync(clock,String(17*60000));
  assert.match((await c.get('/oauth/shikimori?code=good&state='+pending.oauthState)).headers.get('location'),/stale/);
  assert.equal(x.upstream.state.requests.length,requests);
 } finally { await x.stop(); }
});