const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
let now=Date.now(),players=[],sessionsSaved={},revoked=[];
class FakeAudio{
 constructor(){this.events={};this.ended=false;players.push(this)}
 addEventListener(name,fn){this.events[name]=fn}
 play(){this.events.playing?.();return Promise.resolve()}
 pause(){this.paused=true;this.events.pause?.()}
 removeAttribute(){} load(){}
}
const els={};const el=id=>els[id]??={innerHTML:'',textContent:'',hidden:false,addEventListener(){},classList:{add(){},remove(){},toggle(){}},insertAdjacentHTML(){}};
class Clock extends Date{static now(){return now}}
const ctx=vm.createContext({console,Intl,Date:Clock,JSON,Math,Audio:FakeAudio,Blob,atob,URL:{createObjectURL:blob=>{let key='blob:'+players.length;return key},revokeObjectURL:u=>revoked.push(u)},crypto:require('crypto').webcrypto,document:{getElementById:el,querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){},visibilityState:'visible'},window:{addEventListener(){}},navigator:{},localStorage:{getItem:k=>sessionsSaved[k]??null,setItem:(k,v)=>sessionsSaved[k]=v},confirm:()=>true,alert:()=>{},setInterval:()=>1,setTimeout:()=>1,clearTimeout(){}});
const run=s=>vm.runInContext(s,ctx);for(const f of ['catalog.js','state.js','rest-audio.js','lite.js'])run(fs.readFileSync(f,'utf8'));
const click=(action,ds={})=>{ctx.event={target:{closest:()=>({dataset:{action,...ds},disabled:false})}};run('onClick(event)')};
(async()=>{
 await new Promise(r=>setImmediate(r));
 const wave=Buffer.from(await run('restWave(30)').arrayBuffer()),cue=Buffer.from(await run('restWave(0)').arrayBuffer());
 assert.equal(wave.toString('ascii',0,4),'RIFF');assert.equal(wave.readUInt32LE(40),wave.length-44);
 assert.equal(wave.length-cue.length,30*16000*2);assert(wave.subarray(44,44+30*16000*2).every(b=>b===0));assert(wave.subarray(44+30*16000*2).equals(cue.subarray(44)));
 assert.equal(run('state.prefs.mediaSound'),true);click('tab',{tab:'settings'});assert(el('main').innerHTML.includes('Probar descanso de 30 s'));
 const history=run('JSON.stringify(state.sessions)');click('testTimer');assert.equal(run('state.timer.end'),now+30000);assert.equal(players.length,1);assert.equal(run('restMediaArmed(state.timer.end)'),true);
 ctx.document.hidden=true;now+=30000;run('tick()');assert.equal(run('state.timer.running'),false);assert.equal(players.length,1,'no duplicate audio when native track already scheduled');assert.equal(run('JSON.stringify(state.sessions)'),history);
 click('testTimer');assert(players[0].paused);click('stopTimer');assert(players[1].paused);assert.equal(run('state.timer'),null);
 click('testTimer');players[2].pause();now+=30000;run('tick()');assert.equal(players.length,4,'paused audio has foreground timer fallback');
 click('testSound');assert.equal(players.length,5);assert.equal(run('JSON.stringify(state.sessions)'),history);
 console.log('PASS real cue WAV, silent delay, multimedia default, no history mutations, background tick, fallback, cancellation and preview');
})().catch(e=>{console.error(e);process.exit(1)});
