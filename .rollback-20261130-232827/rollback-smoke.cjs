const fs=require('fs'),path=require('path'),{spawn}=require('child_process'),net=require('net');
const backup=fs.readFileSync('rollback-location.txt','utf8').trim();
const cwd=path.join(backup,'verification');
const data=path.join(cwd,'synthetic-data'); fs.mkdirSync(data,{recursive:true});
for(const [file,obj] of Object.entries({'settings.json':{access:'open'},'users.json':{'1':{id:1,nickname:'synthetic'}},'sessions.json':{'rollback-synthetic':{uid:1,at:Date.now(),seen:Date.now()}}})) fs.writeFileSync(path.join(data,file),JSON.stringify(obj));
const results=[];
async function test(args,port,prod){
 await new Promise((resolve,reject)=>{const s=net.createServer();s.once('error',reject);s.listen(port,'127.0.0.1',()=>s.close(resolve))});
 const out=fs.openSync(path.join(cwd,prod?'production.log':'dev.log'),'w');
 const child=spawn(process.execPath,args,{cwd,env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:data},stdio:['ignore',out,out],windowsHide:true});
 try {let ready=false;for(let i=0;i<80;i++){try{await fetch(`http://127.0.0.1:${port}/healthz`);ready=true;break}catch{}await new Promise(r=>setTimeout(r,100))}if(!ready)throw Error('startup timeout');
 for(const url of (prod?['/healthz','/','#anime/700','#watch/700/701','#catalog','/me/progress']:['/','/src/main.js','#anime/700','#catalog'])){const target=url.startsWith('#')?'/'+url:url; const r=await fetch(`http://127.0.0.1:${port}${target}`,{headers:{Cookie:'yoru_v3_s=rollback-synthetic'},redirect:'manual'});const body=await r.text();results.push({mode:prod?'production':'dev',url,status:r.status,bytes:body.length});if(r.status!==200)throw Error(url+' status '+r.status)}
 }finally{child.kill();await new Promise(r=>child.once('exit',r));fs.closeSync(out)}
}
(async()=>{await test(['server.js'],55481,true);await test(['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','55482','--strictPort'],55482,false);fs.writeFileSync(path.join(backup,'http-results.json'),JSON.stringify(results,null,2));console.log(results)})().catch(e=>{console.error(e);process.exitCode=1});
