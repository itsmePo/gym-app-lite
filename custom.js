'use strict';
let planDraft=null,draftDirty=false,draftReturn='home';
const catalogNames=[...new Set(ROUTINES.flatMap(r=>r.flatMap(e=>[e[0],e[1].replace(/\s*\((?:condicional|opcional|nuevo|si hombro cómodo)\)/gi,'')])))].sort((a,b)=>a.localeCompare(b,'es'));
function customSection(){
 const plans=state.customPlans||[];
 const paused=state.sessions.filter(s=>s.status==='paused'&&s.customDay&&!customDayFor(state,s.day));
 return '<section class="panel custom-panel"><div class="row between"><h3>Mis rutinas personalizadas</h3><span class="tag purple">'+plans.length+'</span></div>'+
 (!plans.length?'<p>Crea tu propio plan de entrenamiento sin modificar las rutinas originales.</p>':'')+
 plans.map(p=>'<div class="custom-plan"><div class="row between"><strong class="grow">'+esc(p.name)+'</strong>'+btn('editPlan','Editar','data-id="'+attr(p.id)+'"','small')+'</div>'+
 p.days.map(d=>btn('startRoutine','<span class="grow"><strong>'+esc(d.name)+'</strong><small>'+d.exercises.length+' ejercicios'+(state.sessions.some(s=>s.day===d.id&&s.status==='paused')?' · Pausada':'')+'</small></span><span class="arrow">›</span>','data-day="'+attr(d.id)+'"','routine-choice')).join('')+
 '<div class="row custom-actions">'+btn('duplicatePlan','Duplicar',actionId(p.id),'small quiet')+btn('exportPlan','Compartir',actionId(p.id),'small quiet')+btn('deletePlan','Eliminar',actionId(p.id),'small danger')+'</div></div>').join('')+
 paused.map(s=>btn('startRoutine','Reanudar '+esc(sessionName(s))+' (plan eliminado)','data-day="'+attr(s.day)+'"','wide')).join('')+
 btn('createPlan','＋ Crea tus propias rutinas','','wide primary')+btn('import','Importar rutina o copia','','wide quiet')+'</section>';
}
function planEditor(){
 if(!planDraft)return customSection();
 const p=planDraft,di=(i,j)=>'data-day-index="'+i+'"'+(j===undefined?'':' data-ex-index="'+j+'"');
 const pick=(key,value,i,j,type='text')=>field(key==='name'?'Ejercicio':key==='series'?'Series':key==='rest'?'Descanso (s)':key==='reps'?'Repeticiones objetivo':key==='alternatives'?'Alternativas (separadas por comas)':'Nombre','draftEx',value,di(i,j)+' data-key="'+key+'"'+(key==='name'?' list="exercise-catalog"':''),type);
 return '<section class="panel home-hero"><div class="row between"><h2 class="grow">'+(state.customPlans.some(x=>x.id===p.id)?'Editar rutina':'Tu nueva rutina')+'</h2>'+btn('cancelPlan','Volver','','small quiet')+'</div><p>Los cambios solo se aplican a entrenamientos nuevos. Tus registros anteriores se conservan.</p>'+
 field('Nombre de la rutina','draftPlan',p.name,'data-key="name"')+
 '<details class="custom-guide" '+(p.name?'':'open')+'><summary>Mini guía · cómo crear tu rutina</summary><ol class="list"><li><b>Organiza tus días.</b> Elige nombres fáciles de reconocer, por ejemplo, cuerpo completo, tren superior o piernas. No hace falta asignar días de calendario.</li><li><b>Añade ejercicios.</b> Puedes elegir uno del catálogo o escribir cualquier nombre; utiliza los que conozcas y el material disponible.</li><li><b>Define tus series, repeticiones y descanso.</b> Usa los objetivos que ya tengas establecidos. Son editables durante el entrenamiento.</li><li><b>Guarda y empieza.</b> Cada día aparece como una rutina independiente. Puedes cambiar el plan después sin borrar el historial.</li></ol></details></section>'+
 '<datalist id="exercise-catalog">'+catalogNames.map(n=>'<option value="'+attr(n)+'"></option>').join('')+'</datalist>'+
 p.days.map((d,i)=>'<section class="panel custom-day"><div class="row between"><h3>Día '+(i+1)+'</h3>'+btn('draftRemoveDay','Eliminar día',di(i)+(p.days.length===1?' disabled':''),'small danger')+'</div>'+
 field('Nombre del día','draftDay',d.name,di(i)+' data-key="name"')+'<details><summary>Calentamiento previo (opcional)</summary><div class="field"><label>Movimientos o notas de calentamiento</label><textarea data-field="draftDay" data-key="warmup" '+di(i)+' placeholder="Anota tu calentamiento habitual">'+esc(d.warmup)+'</textarea></div></details>'+
 d.exercises.map((e,j)=>'<div class="custom-ex"><div class="row between"><strong>Ejercicio '+(j+1)+'</strong><div class="row">'+btn('draftMoveEx','↑',di(i,j)+(j===0?' disabled':''),'small quiet')+btn('draftMoveExDown','↓',di(i,j)+(j===d.exercises.length-1?' disabled':''),'small quiet')+btn('draftRemoveEx','Quitar',di(i,j)+(d.exercises.length===1?' disabled':''),'small danger')+'</div></div>'+pick('name',e.name,i,j)+'<div class="grid3">'+pick('series',e.series,i,j,'number')+pick('reps',e.reps,i,j)+pick('rest',e.rest,i,j,'number')+'</div><details><summary>Alternativas y notas</summary>'+pick('alternatives',e.alternatives,i,j)+'<div class="field"><label>Cómo se hace / ajustes</label><textarea data-field="draftEx" data-key="notes" '+di(i,j)+'>'+esc(e.notes)+'</textarea></div></details></div>').join('')+
 btn('draftAddEx','＋ Añadir ejercicio',di(i)+(d.exercises.length>=30?' disabled':''),'wide')+'</section>').join('')+
 '<section class="panel">'+btn('draftAddDay','＋ Añadir otro día',p.days.length>=30?'disabled':'','wide')+btn('savePlan','Guardar rutina','','wide primary')+btn('cancelPlan','Cancelar','','wide quiet')+'</section>';
}
function openPlanEditor(p){draftReturn=tab;planDraft=p?clone(p):newCustomPlan(state.prefs);draftDirty=false;tab='editor';render();window.scrollTo?.(0,0)}
function leavePlanEditor(){if(draftDirty&&!confirm('¿Salir sin guardar los cambios de esta rutina?'))return false;planDraft=null;draftDirty=false;tab=draftReturn;return true}
function writeDraft(t){if(!planDraft)return;const d=planDraft.days[Number(t.dataset.dayIndex)],e=d?.exercises[Number(t.dataset.exIndex)],target=t.dataset.field==='draftPlan'?planDraft:t.dataset.field==='draftDay'?d:e;if(!target)return;const key=t.dataset.key;if(!['name','warmup','series','reps','rest','alternatives','notes'].includes(key))return;target[key]=t.value;draftDirty=true}
function downloadPlan(p){downloadJSON({app:'Gym Companion Lite',type:'custom-plan',version:1,plan:p},'gym-rutina-'+p.name.replace(/[^\p{L}\p{N}-]+/gu,'-').slice(0,70)+'.json')}
function importPlan(raw){let p=validateCustomPlan(raw.plan);if(!confirm('¿Añadir la rutina «'+p.name+'»? No se importarán entrenamientos ni datos personales.'))return;p=duplicateCustomPlan(p);state.customPlans.push(p);save();tab='home';render();toast('Rutina importada')}
function customAction(a,b){
 const p=state.customPlans.find(p=>p.id===b.dataset.id),d=planDraft?.days[Number(b.dataset.dayIndex)],j=Number(b.dataset.exIndex);
 switch(a){
 case 'createPlan':openPlanEditor();return true;
 case 'editPlan':if(p)openPlanEditor(p);return true;
 case 'duplicatePlan':if(p){let c=duplicateCustomPlan(p);c.name=(c.name+' (copia)').slice(0,80);openPlanEditor(c);draftDirty=true}return true;
 case 'exportPlan':if(p)downloadPlan(p);return true;
 case 'deletePlan':if(p&&confirm('¿Eliminar «'+p.name+'»? Los entrenamientos anteriores y las sesiones pausadas se conservarán.')){state.deletedPlans=[...new Set([...(state.deletedPlans||[]),p.id])];state.customPlans=state.customPlans.filter(x=>x.id!==p.id);save();render();toast('Rutina eliminada')}return true;
 case 'cancelPlan':if(leavePlanEditor())render();return true;
 case 'savePlan':if(!planDraft)return true;try{let p=validateCustomPlan(planDraft),i=state.customPlans.findIndex(x=>x.id===p.id);if(i<0){state.customPlans.push(p)}else{
 // Editor defaults explicitly override earlier custom per-slot defaults only
 // for fields whose planned values changed. Historic sessions keep snapshots.
 const old=state.customPlans[i];for(const day of p.days)for(const e of day.exercises){const prev=old.days.flatMap(d=>d.exercises).find(x=>x.id===e.id);if(prev){const pref=state.prefs.slots[e.id];if(pref){if(e.series!==prev.series)delete pref.series;if(e.rest!==prev.rest)delete pref.rest;if(e.name!==prev.name)delete pref.variant}}}state.customPlans[i]=p}
 planDraft=null;draftDirty=false;tab=draftReturn;save();render();toast('Rutina guardada')}catch(e){toast(e.message)}return true;
 case 'draftAddDay':if(planDraft?.days.length<30)planDraft.days.push(newCustomDay(state.prefs,planDraft.days.length+1));break;
 case 'draftRemoveDay':if(planDraft?.days.length>1&&confirm('¿Quitar este día del plan?'))planDraft.days.splice(Number(b.dataset.dayIndex),1);break;
 case 'draftAddEx':if(d?.exercises.length<30)d.exercises.push(newCustomExercise(state.prefs));break;
 case 'draftRemoveEx':if(d?.exercises.length>1&&confirm('¿Quitar este ejercicio del plan?'))d.exercises.splice(j,1);break;
 case 'draftMoveEx':case 'draftMoveExDown':{let k=j+(a==='draftMoveEx'?-1:1);if(d&&k>=0&&k<d.exercises.length)[d.exercises[j],d.exercises[k]]=[d.exercises[k],d.exercises[j]];break}
 default:return false;
 }
 draftDirty=true;redraw();return true;
}
