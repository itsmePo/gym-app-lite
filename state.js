'use strict';
const NAMES=['Espalda y bíceps A','Pecho y tríceps','Piernas y abdomen','Espalda y bíceps B','Mixto y abdomen'];
const IDS=ROUTINES.map((r,d)=>r.map((_,i)=>'r'+(d+1)+'-e'+(i+1)));
const DAY=()=>new Date().toLocaleDateString('sv-SE');
const clone=x=>JSON.parse(JSON.stringify(x));
const clamp=(n,min,max,fallback)=>Number.isFinite(Number(n))&&n!==''&&n!==null?Math.max(min,Math.min(max,Math.floor(Number(n)))):fallback;
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const blankSet=()=>({kg:'',rep:'',kgL:'',repL:'',done:false});
const defaultPrefs=()=>({series:4,rest:120,autoRest:true,autoNext:true,hideDone:true,sound:false,mediaSound:true,vibrate:true,awake:false,order:IDS.map(a=>[...a]),slots:{},fav:{}});
const blankState=()=>({schema:2,rev:0,updated:0,prefs:defaultPrefs(),sessions:[],active:null,timer:null});
function rowFor(day,id){return ROUTINES[day]?.[IDS[day]?.indexOf(id)]}
function optFor(row){return row?[...new Set([row[1],row[3],row[4],...extraOptions(row[1])])].filter(Boolean):[]}
function slotPrefs(state,id){return state.prefs.slots[id]||{}}
function prefFor(state,id,variant){return state.prefs.fav[id+'|'+variant]||{}}
function newRec(n){return {sets:Array.from({length:n},blankSet),notes:'',done:false,skipped:false}}
function variantRec(e){return e.variants[e.selected]}
function makeSession(state,day,now=Date.now()){
 const s={id:uid(),day,started:now,ended:null,resumeAt:now,elapsedMs:0,status:'active',exercises:{},order:[...state.prefs.order[day]],cardio:[],warmup:false,notes:''};
 for(const id of IDS[day]){const r=rowFor(day,id),p=slotPrefs(state,id),selected=optFor(r).includes(p.variant)?p.variant:r[1];s.exercises[id]={selected,variants:{[selected]:newRec(clamp(p.series,1,20,state.prefs.series))}}}
 state.sessions.push(s);state.active=s.id;return s;
}
function previous(state,s,id,name){return state.sessions.filter(x=>x.id!==s.id&&x.started<=s.started&&x.exercises[id]?.variants[name]?.sets.some(t=>t.kg!==''||t.rep!==''||t.kgL!==''||t.repL!=='')).sort((a,b)=>b.started-a.started).map(x=>({session:x,rec:x.exercises[id].variants[name]}))[0]||null}
function variantChange(state,s,id,name){let e=s.exercises[id];e.selected=name;if(!e.variants[name])e.variants[name]=newRec(clamp(slotPrefs(state,id).series,1,20,state.prefs.series));state.prefs.slots[id]={...slotPrefs(state,id),variant:name};}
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
function acceptState(x){if(!x||x.schema!==2||!Array.isArray(x.sessions)||!x.prefs)throw Error('Copia de Gym Lite no válida');const ids=new Set();for(const s of x.sessions){if(!s||typeof s.id!=='string'||ids.has(s.id)||!IDS[s.day]||!Number.isFinite(s.started)||!s.exercises||typeof s.exercises!=='object'||!Array.isArray(s.cardio))throw Error('Sesión no válida');ids.add(s.id);for(const [id,e] of Object.entries(s.exercises)){if(!IDS[s.day].includes(id)||!e||typeof e.selected!=='string'||!e.variants||!e.variants[e.selected])throw Error('Ejercicio no válido');for(const r of Object.values(e.variants)){if(!r||!Array.isArray(r.sets)||r.sets.length>100||r.sets.some(t=>!t||typeof t!=='object'))throw Error('Series no válidas');r.sets=r.sets.map(t=>({...blankSet(),...t}));}}s.order=[...new Set([...(Array.isArray(s.order)?s.order:[]).filter(id=>IDS[s.day].includes(id)),...IDS[s.day]])];}
 const p={...defaultPrefs(),...x.prefs};p.series=clamp(p.series,1,20,4);p.rest=clamp(p.rest,15,600,120);p.order=IDS.map((a,i)=>[...new Set([...(Array.isArray(p.order?.[i])?p.order[i]:[]).filter(id=>a.includes(id)),...a])]);p.slots=p.slots&&typeof p.slots==='object'?p.slots:{};p.fav=p.fav&&typeof p.fav==='object'?p.fav:{};x.prefs=p;if(!ids.has(x.active))x.active=null;return x;}
function mergeImports(current,incoming){let map=new Map(incoming.sessions.map(s=>[s.id,{...s,status:s.status==='active'?'paused':s.status,resumeAt:null}]));for(const s of current.sessions)map.set(s.id,s);return {...current,sessions:[...map.values()].sort((a,b)=>a.started-b.started)}}
function seriesStats(s){let sets=0,reps=0,volume=0,exercises=0;for(const e of Object.values(s.exercises)){let has=false;for(const r of Object.values(e.variants)){for(const t of r.sets){if(!t.done)continue;sets++;has=true;reps+=(Number(t.rep)||0)+(Number(t.repL)||0);volume+=(Number(t.kg)||0)*(Number(t.rep)||0)+(Number(t.kgL)||0)*(Number(t.repL)||0)}}if(has)exercises++}return{sets,reps,volume,exercises,cardio:s.cardio.reduce((n,c)=>n+(c.done?Number(c.minutes)||0:0),0)}}
