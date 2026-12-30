const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const handlers={},cache=new Map();let skipped=0,claimed=0,fetched=0;
class Request{constructor(url,opts){this.url=url;this.opts=opts}}
const ctx=vm.createContext({URL,Request,Promise,location:{origin:'https://example.test'},fetch:async()=>{fetched++;return 'network'},caches:{open:async()=>({addAll:async rs=>rs.forEach(r=>cache.set(r.url,'cached:'+r.url)),match:async q=>cache.get(typeof q==='string'?q:q.url)}),match:async()=>undefined},self:{registration:{scope:'https://example.test/gym-app-lite/'},addEventListener:(name,fn)=>handlers[name]=fn,skipWaiting:async()=>{skipped++},clients:{claim:async()=>{claimed++}}}});
vm.runInContext(fs.readFileSync('sw.js','utf8'),ctx);
async function evt(name,data={}){let promise;handlers[name]({...data,waitUntil:p=>{promise=p},respondWith:p=>{promise=p}});return await promise}
(async()=>{
 await evt('install');assert.equal(skipped,0,'installation must not force activation');assert(cache.has('./index.html'));assert(cache.has('./lite.js?v=25'));assert(cache.has('./recovery.js?v=25'));
 await evt('message',{data:{type:'OTHER'}});assert.equal(skipped,0);
 await evt('message',{data:{type:'SKIP_WAITING'}});assert.equal(skipped,1);await evt('activate');assert.equal(claimed,1);
 const result=await evt('fetch',{request:{method:'GET',mode:'navigate',url:'https://example.test/gym-app-lite/'}});assert.equal(result,'cached:./index.html');assert.equal(fetched,0,'active app shell must stay coherent');
 assert.equal(await evt('fetch',{request:{method:'GET',mode:'navigate',url:'https://example.test/gym-app-lite/recuperar.html'}}),'cached:./recuperar.html');
 console.log('PASS worker waits, explicit activation, coherent cached release and recovery navigation');
})().catch(e=>{console.error(e);process.exit(1)});
