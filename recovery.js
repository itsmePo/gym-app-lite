'use strict';
// Reads only known Gym Companion storage. Does not write unless explicitly restored.
const RECOVERY_KEY='gymLiteV2',VAULT='gymLiteVault';
function recoveryOpen(name,store,create=false){
 return new Promise((resolve,reject)=>{
  if(typeof indexedDB==='undefined')return reject(Error('IndexedDB no disponible'));
  let created=false,request=create?indexedDB.open(name,1):indexedDB.open(name),done=false;
  const finish=(fn,value)=>{if(!done){done=true;clearTimeout(timer);fn(value)}else if(value?.close)value.close()};
  const timer=setTimeout(()=>finish(reject,Error('Almacenamiento ocupado')),3500);
  request.onupgradeneeded=()=>{if(create){if(!request.result.objectStoreNames.contains(store))request.result.createObjectStore(store)}else{created=true;request.transaction.abort()}};
  request.onsuccess=()=>{if(created||!request.result.objectStoreNames.contains(store)){request.result.close();finish(reject,Error('Sin copia'));return}finish(resolve,request.result)};
  request.onerror=()=>finish(reject,request.error||Error('Sin copia'));
  request.onblocked=()=>finish(reject,Error('Almacenamiento ocupado'));
 });
}
async function recoveryReadDB(name,store){
 const db=await recoveryOpen(name,store);
 try{return await new Promise((resolve,reject)=>{const tx=db.transaction(store,'readonly'),req=tx.objectStore(store).getAll();req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);tx.onabort=()=>reject(tx.error)})}finally{db.close()}
}
function recoveryStats(s){let sets=0;for(const session of s.sessions||[])for(const e of Object.values(session.exercises||{}))for(const r of Object.values(e.variants||{}))sets+=(r.sets||[]).filter(t=>t&&(t.done||t.kg!==''&&t.kg!=null||t.rep!==''&&t.rep!=null||t.kgL!==''&&t.kgL!=null||t.repL!==''&&t.repL!=null)).length;return {sessions:s.sessions?.length||0,sets,plans:s.customPlans?.length||0}}
function validSnapshot(raw){try{return acceptState(clone(raw))}catch{return null}}
function salvageSnapshot(raw){
 if(!raw||!Array.isArray(raw.sessions))return null;
 const s=blankState();s.rev=Number(raw.rev)||0;s.updated=Number(raw.updated)||0;s.prefs={...s.prefs,...(raw.prefs&&typeof raw.prefs==='object'?raw.prefs:{})};
 for(const p of Array.isArray(raw.customPlans)?raw.customPlans:[])try{s.customPlans.push(validateCustomPlan(p))}catch{}
 const ids=new Set();
 for(const x of raw.sessions){if(ids.has(x?.id))continue;try{const one=acceptState({...blankState(),sessions:[clone(x)],prefs:defaultPrefs()});s.sessions.push(one.sessions[0]);ids.add(x.id)}catch{}}
 s.active=ids.has(raw.active)?raw.active:null;s.timer=null;
 return validSnapshot(s);
}
function snapshotCandidates(raw,source,items){
 let v=raw?.state?.schema===2?raw.state:raw;
 if(v?.schema===2||Array.isArray(v?.sessions)){const full=validSnapshot(v),s=full||salvageSnapshot(v);if(s){const stats=recoveryStats(s);if(stats.sessions||stats.sets||stats.plans)items.push({source:source+(full?'':' (rescate parcial)'),state:s,...stats,partial:!full})}}
}
async function collectRecovery(){
 const raw={local:{},databases:{}},errors=[],items=[];
 const keys=['gymLiteV2','gymLiteLastGood','poGymLite','poGymDay','poGymSessions','gymLiteRecoveryPending'];
 try{for(let i=0;i<localStorage.length;i++){let k=localStorage.key(i);if(/^gymLite(?:V\d+|LastGood|Recovery|Archive|Backup)/i.test(k)&&!keys.includes(k))keys.push(k)}for(const k of keys){let v=localStorage.getItem(k);if(v!==null)raw.local[k]=v}}catch(e){errors.push('No se pudo leer almacenamiento local: '+e.message)}
 const parse=k=>{try{return JSON.parse(raw.local[k]??'null')}catch{return null}};
 for(const k of Object.keys(raw.local)){if(k.startsWith('poGym'))continue;snapshotCandidates(parse(k),'Almacenamiento local · '+k,items)}
 const queries=[['gymLiteDBv2','state'],['gymLiteDB','state'],[VAULT,'snapshots']];
 await Promise.all(queries.map(async ([name,store])=>{try{raw.databases[name]=await recoveryReadDB(name,store);for(const [i,v] of raw.databases[name].entries())snapshotCandidates(v,name+' · copia '+(i+1),items)}catch(e){if(!['Sin copia','IndexedDB no disponible'].includes(e.message)&&e.name!=='AbortError')errors.push(name+': '+e.message)}}));
 function legacy(v,label){if(!v||typeof v!=='object'||!Object.keys(v).some(k=>/^\d{4}-\d{2}-\d{2}/.test(k)))return;try{const s=migrateLegacy(v,parse('poGymDay')??-1,parse('poGymSessions')||{});const stats=recoveryStats(s);if(stats.sessions)items.push({source:label,state:s,...stats,legacy:true})}catch(e){errors.push(label+': '+e.message)}}
 legacy(parse('poGymLite'),'Datos originales · almacenamiento local');
 for(const v of raw.databases.gymLiteDB||[]){if(v?.store){try{const s=migrateLegacy(v.store,v.day,v.sessions);const stats=recoveryStats(s);if(stats.sessions)items.push({source:'Datos originales · IndexedDB',state:s,...stats,legacy:true})}catch(e){errors.push(e.message)}}else legacy(v,'Datos originales · IndexedDB')}
 const seen=new Set(),unique=items.filter(x=>{const key=JSON.stringify([x.state.sessions,x.state.customPlans,x.state.prefs]);if(seen.has(key))return false;seen.add(key);return true}).sort((a,b)=>b.sessions-a.sessions||b.sets-a.sets||b.state.updated-a.state.updated);
 return {items:unique,raw,errors};
}
async function vaultGet(key){
 let db=await recoveryOpen(VAULT,'snapshots');try{return await new Promise((resolve,reject)=>{let r=db.transaction('snapshots','readonly').objectStore('snapshots').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}finally{db.close()}
}
async function vaultPut(key,value){
 let db=await recoveryOpen(VAULT,'snapshots',true),snapshot=clone(value);
 try{await new Promise((resolve,reject)=>{const t=db.transaction('snapshots','readwrite'),os=t.objectStore('snapshots'),r=os.get(key);let verified=false;
 r.onsuccess=()=>{const existing=r.result;if(snapshot?.schema===2&&existing?.schema===2&&((existing.rev||0)>(snapshot.rev||0)||((existing.rev||0)===(snapshot.rev||0)&&JSON.stringify(existing)!==JSON.stringify(snapshot)))){t.abort();return}
 os.put(snapshot,key);const check=os.get(key);check.onsuccess=()=>{verified=JSON.stringify(check.result)===JSON.stringify(snapshot);if(!verified)t.abort()}};
 t.oncomplete=()=>verified?resolve():reject(Error('Copia no verificada'));t.onerror=()=>reject(t.error||Error('Error de copia'));t.onabort=()=>reject(t.error||Error('Copia anterior protegida'))})}finally{db.close()}
}
function recoveryDownload(name,obj){const u=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),3000)}
function recoveryEscape(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
async function recoveryPage(){
 const main=document.getElementById('recovery-results'),result=await collectRecovery();
 document.getElementById('raw-download').onclick=()=>recoveryDownload('gym-lite-rescate-original.json',result.raw);
 main.innerHTML=result.items.length?result.items.map((x,i)=>'<article class="panel"><h3>'+recoveryEscape(x.source)+'</h3><p><strong>'+x.sessions+' sesiones · '+x.sets+' series · '+x.plans+' rutinas propias</strong></p><small>'+recoveryEscape(x.state.updated?new Date(x.state.updated).toLocaleString('es-ES'):'Fecha de copia no disponible')+'</small><button data-copy="'+i+'" class="primary wide">Descargar copia recuperable</button><button data-restore="'+i+'" class="wide">Preparar recuperación</button></article>').join(''):'<section class="panel"><h3>No se han encontrado registros en este almacenamiento.</h3><p>Comprueba que estás en el mismo navegador y perfil donde instalaste la aplicación. No borres datos ni desinstales.</p></section>';
 if(result.errors.length)main.insertAdjacentHTML('beforeend','<p>Algunas copias no se pudieron comprobar: '+recoveryEscape(result.errors.join(' · '))+'</p>');
 main.onclick=async e=>{const b=e.target.closest('button');if(!b)return;const x=result.items[Number(b.dataset.copy??b.dataset.restore)];if(!x)return;
 if(b.dataset.copy!==undefined){recoveryDownload('gym-lite-recuperado.json',{app:'Gym Companion Lite',version:2,state:x.state});return}
 if(!confirm('¿Preparar la recuperación de '+x.sessions+' sesiones? No se sobrescribirá ninguna copia original.'))return;
 // Pending recovery is applied only once the updated app opens and the user confirms.
 try{const item={state:x.state,prepared:Date.now()};try{await vaultPut('recovery-pending',item)}catch{}localStorage.setItem('gymLiteRecoveryPending',JSON.stringify(item));b.textContent='Recuperación preparada';b.disabled=true;document.getElementById('recovery-status').textContent='Abre Gym Companion Lite 2.4 y pulsa Recuperar registros. También puedes descargar esta copia e importarla.'}catch(err){alert('No se pudo preparar. Descarga la copia y utiliza Importar.')}
 };
}
