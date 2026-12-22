'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startServer, client, tempDir } = require('./helpers');

test('ADM controls public downloads, file allowlist and external links', async t => {
  const dir = tempDir();
  const server = await startServer({ YORU_DOWNLOADS_DIR:dir });
  t.after(() => server.stop());
  const admin = client(server.base), guest = client(server.base);
  await admin.req('POST','/admin_panel/login',{form:{login:'admin',password:'admin-pass-123456'}});
  fs.writeFileSync(path.join(dir,'sample.apk'),'sample');
  const config = path.join(dir,'platforms.json');
  fs.writeFileSync(config,JSON.stringify([
    {id:'android',name:'Android',status:'ready',file:'sample.apk'},
    {id:'windows',name:'Windows',status:'ready',url:'https://example.org/app.exe'},
    {id:'tv',name:'TV',status:'soon',file:'sample.apk'},
    {id:'ios',name:'iOS',status:'hidden',file:'sample.apk'},
    {id:'bad',name:'Bad',status:'ready',file:'../sample.apk'}
  ]));
  assert.equal((await guest.get('/downloads/android')).status,404);
  assert.equal((await admin.post('/admin/settings',{downloads:true})).status,200);
  assert.equal((await guest.get('/api/bootstrap')).json.downloads,true);
  const items = (await guest.get('/downloads')).json;
  assert.deepEqual(items.map(i=>i.status),['ready','ready','soon','soon']);
  assert.equal((await guest.get('/downloads/android')).text,'sample');
  assert.equal((await guest.get('/downloads/windows')).headers.get('location'),'https://example.org/app.exe');
  for(const id of ['ios','tv','bad','platforms.json','sample.apk']) assert.equal((await guest.get('/downloads/'+id)).status,404);
  fs.writeFileSync(config,'[]');
  assert.equal((await guest.get('/downloads/android')).status,404);
  await admin.post('/admin/settings',{downloads:false});
  assert.equal((await guest.get('/downloads')).status,404);
});
