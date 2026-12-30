'use strict';
const NAMES=['Espalda y bíceps A','Pecho y tríceps','Piernas y abdomen','Espalda y bíceps B','Mixto y abdomen'];
const IDS=ROUTINES.map((r,d)=>r.map((_,i)=>'r'+(d+1)+'-e'+(i+1)));
const DAY=()=>new Date().toLocaleDateString('sv-SE');
const clone=x=>JSON.parse(JSON.stringify(x));
const clamp=(n,min,max,fallback)=>Number.isFinite(Number(n))&&n!==''&&n!==null?Math.max(min,Math.min(max,Math.floor(Number(n)))):fallback;
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const blankSet=()=>({kg:'',rep:'',kgL:'',repL:'',done:false});
const defaultPrefs=()=>({series:4,rest:120,autoRest:true,autoNext:true,hideDone:true,sound:false,mediaSound:true,autoBackup:true,vibrate:true,awake:false,order:IDS.map(a=>[...a]),slots:{},fav:{}});
const blankState=()=>({schema:2,rev:0,updated:0,prefs:defaultPrefs(),sessions:[],customPlans:[],deletedSessions:[],deletedPlans:[],active:null,timer:null});
// Personal plans use immutable string IDs. Built-in numeric days never change.
const customId=prefix=>prefix+'-'+uid();
const validCustomId=(id,prefix)=>typeof id==='string'&&new RegExp('^'+prefix+'-[a-zA-Z0-9-]{1,100}$').test(id);
const cleanText=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
function newCustomExercise(prefs){return {id:customId('ce'),name:'',series:prefs.series,reps:'8–12',rest:prefs.rest,alternatives:'',notes:''}}
function newCustomDay(prefs,n=1){return {id:customId('cd'),name:'Día '+n,warmup:'',exercises:[newCustomExercise(prefs)]}}
function newCustomPlan(prefs){return {id:customId('cp'),name:'',days:[newCustomDay(prefs)]}}
function validateCustomDay(d){
 if(!d||!validCustomId(d.id,'cd')||!cleanText(d.name,80)||!Array.isArray(d.exercises)||d.exercises.length<1||d.exercises.length>30)throw Error('Cada día necesita nombre y entre 1 y 30 ejercicios.');
 const ids=new Set();
 return {id:d.id,name:cleanText(d.name,80),warmup:cleanText(d.warmup,1000),exercises:d.exercises.map(e=>{
 if(!e||!validCustomId(e.id,'ce')||ids.has(e.id)||!cleanText(e.name,100)||['Omitir','__proto__','constructor','prototype'].includes(e.name.trim())||!cleanText(e.reps,40))throw Error('Completa el nombre y las repeticiones de cada ejercicio.');
 ids.add(e.id);return {id:e.id,name:cleanText(e.name,100),series:clamp(e.series,1,20,4),reps:cleanText(e.reps,40),rest:clamp(e.rest,15,600,120),alternatives:cleanText(e.alternatives,300),notes:cleanText(e.notes,1000)};
 })};
}
function validateCustomPlan(p){
 if(!p||!validCustomId(p.id,'cp')||!cleanText(p.name,80)||!Array.isArray(p.days)||p.days.length<1||p.days.length>30)throw Error('Pon nombre a tu rutina y añade al menos un día.');
 const days=p.days.map(validateCustomDay),ids=days.flatMap(d=>[d.id,...d.exercises.map(e=>e.id)]);
 if(new Set(ids).size!==ids.length)throw Error('Identificadores de rutina duplicados.');
 return {id:p.id,name:cleanText(p.name,80),days};
}
function duplicateCustomPlan(p){let c=clone(p);c.id=customId('cp');for(const d of c.days){d.id=customId('cd');for(const e of d.exercises)e.id=customId('ce')}return c}
function customDayFor(state,day){for(const p of state.customPlans||[]){const d=p.days.find(x=>x.id===day);if(d)return {...d,planName:p.name}}return null}
function sessionIds(s){return s.customDay?s.customDay.exercises.map(e=>e.id):IDS[s.day]||[]}
function sessionName(s){return s.customDay?s.customDay.name+' · '+s.customDay.planName:NAMES[s.day]||'Rutina'}
function customExercise(s,id){return s?.customDay?.exercises.find(e=>e.id===id)}
function sessionRow(s,id){const e=customExercise(s,id);if(!e)return rowFor(s.day,id);const alt=e.alternatives.split(/[,;\n]/).map(n=>n.trim()).filter(n=>n&&!['Omitir','__proto__','constructor','prototype'].includes(n));const row=[e.name,e.name,e.series+' × '+e.reps,alt[0]||'',alt[1]||'',e.notes||'Usa la técnica que hayas aprendido para este ejercicio.','Evita improvisar una técnica que no conozcas.',''];row.customOptions=[e.name,...alt];return row}
function sessionSeries(state,s,id){return clamp(slotPrefs(state,id).series,1,20,customExercise(s,id)?.series??state.prefs.series)}
function sessionRest(state,s,id){return clamp(slotPrefs(state,id).rest,15,600,customExercise(s,id)?.rest??state.prefs.rest)}
function rowFor(day,id){return ROUTINES[day]?.[IDS[day]?.indexOf(id)]}
function optFor(row){return row?[...new Set(row.customOptions||[row[1],row[3],row[4],...extraOptions(row[1])])].filter(Boolean):[]}
function slotPrefs(state,id){return state.prefs.slots[id]||{}}
function prefFor(state,id,variant){return state.prefs.fav[id+'|'+variant]||{}}
function newRec(n){return {sets:Array.from({length:n},blankSet),notes:'',done:false,skipped:false}}
function variantRec(e){return e.variants[e.selected]}
function makeSession(state,day,now=Date.now()){
 const d=customDayFor(state,day);if(!d&&!IDS[day])throw Error('Rutina no disponible.');
 const s={id:uid(),day,started:now,ended:null,resumeAt:now,elapsedMs:0,status:'active',exercises:{},order:d?d.exercises.map(e=>e.id):[...state.prefs.order[day]],cardio:[],warmup:false,notes:''};
 if(d)s.customDay=clone(d);
 for(const id of sessionIds(s)){const r=sessionRow(s,id),p=slotPrefs(state,id),selected=optFor(r).includes(p.variant)?p.variant:r[1];s.exercises[id]={selected,variants:{[selected]:newRec(sessionSeries(state,s,id))}}}
 state.sessions.push(s);state.active=s.id;return s;
}
function previous(state,s,id,name){return state.sessions.filter(x=>x.id!==s.id&&x.started<=s.started&&x.exercises[id]?.variants[name]?.sets.some(t=>t.kg!==''||t.rep!==''||t.kgL!==''||t.repL!=='')).sort((a,b)=>b.started-a.started).map(x=>({session:x,rec:x.exercises[id].variants[name]}))[0]||null}
function variantChange(state,s,id,name){let e=s.exercises[id];e.selected=name;if(!e.variants[name])e.variants[name]=newRec(sessionSeries(state,s,id));state.prefs.slots[id]={...slotPrefs(state,id),variant:name};}
function parseLegacyTime(token){let m=String(token).match(/^(\d{4}-\d{2}-\d{2})(?:T(\d{2})(\d{2})(\d{2})(\d{3}))?$/);if(!m)return Date.now();let t=new Date(m[1]+'T'+(m[2]?m[2]+':'+m[3]+':'+m[4]+'.'+m[5]:'12:00:00')).getTime();return Number.isFinite(t)?t:Date.now()}
function legacyRec(raw,active){let n= Math.max(clamp(raw.seriesCount,1,100,3),...Object.keys(raw).filter(k=>/^(kg|rep)\d+$/.test(k)).map(k=>Number(k.match(/\d+/)[0])+1),active?4:0);n=Math.min(n,100);let sets=Array.from({length:n},(_,i)=>({...blankSet(),kg:String(raw['kg'+i]??''),rep:String(raw['rep'+i]??''),done:(!!raw.done||!active)&&(String(raw['kg'+i]??'')!==''||String(raw['rep'+i]??'')!=='')}));return {sets,notes:String(raw.notes??''),done:!!raw.done,skipped:raw.variant==='Omitir',legacy:clone(raw)}}
function migrateLegacy(store={},legacyDay=-1,tokens={}){
 const state=blankState(),groups=new Map();const activeKey=Number.isInteger(legacyDay)&&legacyDay>=0&&legacyDay<5?(tokens[legacyDay]||DAY())+'|'+legacyDay:null;
 for(const [key,raw] of Object.entries(store||{})){const [token,d,i]=key.split('|'),day=Number(d);if(!Number.isInteger(day)||!IDS[day]||!raw||typeof raw!=='object')continue;const group=token+'|'+day;let s=groups.get(group);if(!s){const started=parseLegacyTime(token);s={id:'legacy-'+group,day,started,ended:group===activeKey?null:started,status:group===activeKey?'active':'finished',exercises:{},order:[...IDS[day]],cardio:[],warmup:false,notes:'',legacyToken:token};groups.set(group,s)}
 if(i==='cardio'){s.cardio.push({id:uid(),type:'Otro',minutes:'',distance:'',speed:'',incline:'',resistance:'',pulse:'',kcal:'',notes:String(raw.notes??''),done:!!raw.done,legacy:clone(raw)});continue}
 const id=IDS[day][Number(i)];if(!id)continue;const name=raw.variant||rowFor(day,id)[1],variants={};for(const [v,r] of Object.entries(raw.variants||{}))if(r&&typeof r==='object')variants[v]=legacyRec(r,group===activeKey);variants[name]=legacyRec(raw,group===activeKey);s.exercises[id]={selected:name,variants};
 }
 state.sessions=[...groups.values()].sort((a,b)=>a.started-b.started);
 const active=state.sessions.find(s=>s.id==='legacy-'+activeKey);
 if(active){for(const id of IDS[active.day])if(!active.exercises[id]){const name=rowFor(active.day,id)[1];active.exercises[id]={selected:name,variants:{[name]:newRec(4)}}}state.active=active.id}
 for(const s of state.sessions)for(const [id,e] of Object.entries(s.exercises)){const r=variantRec(e);if(optFor(rowFor(s.day,id)).includes(e.selected))state.prefs.slots[id]={...slotPrefs(state,id),variant:e.selected};if(r.notes){const match=r.notes.match(/asiento\s*[:=]?\s*(\d+)/i);if(match)state.prefs.fav[id+'|'+e.selected]={...prefFor(state,id,e.selected),seat:match[1]}}if(active===s&&r.sets.length>4)state.prefs.slots[id]={...slotPrefs(state,id),series:r.sets.length};}
 return state;
}
function acceptState(x){if(!x||x.schema!==2||!Array.isArray(x.sessions)||!x.prefs)throw Error('Copia de Gym Lite no válida');x.customPlans=(x.customPlans||[]).map(validateCustomPlan);x.deletedSessions=Array.isArray(x.deletedSessions)?[...new Set(x.deletedSessions.filter(v=>typeof v==='string'))]:[];x.deletedPlans=Array.isArray(x.deletedPlans)?[...new Set(x.deletedPlans.filter(v=>typeof v==='string'))]:[];const customIds=x.customPlans.flatMap(p=>[p.id,...p.days.flatMap(d=>[d.id,...d.exercises.map(e=>e.id)])]);if(new Set(customIds).size!==customIds.length)throw Error('Rutinas personalizadas duplicadas');const ids=new Set();for(const s of x.sessions){if(s?.customDay){const d=validateCustomDay(s.customDay);if(d.id!==s.day)throw Error('Día personalizado no válido');s.customDay={...d,planName:cleanText(s.customDay.planName,80)||'Rutina personalizada'}}if(!s||typeof s.id!=='string'||ids.has(s.id)||(!s.customDay&&!IDS[s.day])||!Number.isFinite(s.started)||!s.exercises||typeof s.exercises!=='object'||!Array.isArray(s.cardio))throw Error('Sesión no válida');ids.add(s.id);for(const [id,e] of Object.entries(s.exercises)){if(!sessionIds(s).includes(id)||!e||typeof e.selected!=='string'||!e.variants||!e.variants[e.selected])throw Error('Ejercicio no válido');for(const r of Object.values(e.variants)){if(!r||!Array.isArray(r.sets)||r.sets.length>100||r.sets.some(t=>!t||typeof t!=='object'))throw Error('Series no válidas');r.sets=r.sets.map(t=>({...blankSet(),...t}));}}s.order=[...new Set([...(Array.isArray(s.order)?s.order:[]).filter(id=>sessionIds(s).includes(id)),...sessionIds(s)])];}
 const p={...defaultPrefs(),...x.prefs};p.series=clamp(p.series,1,20,4);p.rest=clamp(p.rest,15,600,120);p.order=IDS.map((a,i)=>[...new Set([...(Array.isArray(p.order?.[i])?p.order[i]:[]).filter(id=>a.includes(id)),...a])]);p.slots=p.slots&&typeof p.slots==='object'?p.slots:{};p.fav=p.fav&&typeof p.fav==='object'?p.fav:{};x.prefs=p;if(!ids.has(x.active))x.active=null;return x;}
function mergeImports(current,incoming){let map=new Map(incoming.sessions.map(s=>[s.id,{...s,status:s.status==='active'?'paused':s.status,resumeAt:null}]));for(const s of current.sessions)map.set(s.id,s);let plans=new Map((incoming.customPlans||[]).map(p=>[p.id,p]));for(const p of current.customPlans||[])plans.set(p.id,p);return {...current,deletedSessions:[...(current.deletedSessions||[])].filter(id=>!map.has(id)),deletedPlans:[...(current.deletedPlans||[])].filter(id=>!plans.has(id)),customPlans:[...plans.values()],sessions:[...map.values()].sort((a,b)=>a.started-b.started)}}
function seriesStats(s){let sets=0,reps=0,volume=0,exercises=0;for(const e of Object.values(s.exercises)){let has=false;for(const r of Object.values(e.variants)){for(const t of r.sets){if(!t.done)continue;sets++;has=true;reps+=(Number(t.rep)||0)+(Number(t.repL)||0);volume+=(Number(t.kg)||0)*(Number(t.rep)||0)+(Number(t.kgL)||0)*(Number(t.repL)||0)}}if(has)exercises++}return{sets,reps,volume,exercises,cardio:s.cardio.reduce((n,c)=>n+(c.done?Number(c.minutes)||0:0),0)}}
function progressGroups(state){
 const groups=IDS.map((ids,d)=>({name:NAMES[d],entries:ids.map(id=>({id,row:rowFor(d,id)}))})),seen=new Set(IDS.flat());
 const add=(d,planName)=>{const s={day:d.id,customDay:{...d,planName}},entries=d.exercises.filter(e=>!seen.has(e.id)).map(e=>{seen.add(e.id);return {id:e.id,row:sessionRow(s,e.id)}});if(entries.length)groups.push({name:sessionName(s),entries})};
 for(const p of state.customPlans||[])for(const d of p.days)add(d,p.name);
 for(const s of state.sessions)if(s.customDay)add(s.customDay,s.customDay.planName);
 return groups;
}
