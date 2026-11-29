import {MODELS} from './models.js';
import {readingAt,summarize} from './consensus.js';
import {forecastRequest} from './forecast-request.js';
import {observedAt} from './station-skill.js';

const hour=3600000,leads=[6,12,24];
const station='https://fonta-meteo.marcelfonta.workers.dev/history';
const iso=ms=>new Date(ms).toISOString().slice(0,16);
const number=n=>Number.isFinite(n)?n.toLocaleString('ca-ES',{maximumFractionDigits:3}):'—';
const keyFor=ms=>new Date(ms).toISOString().slice(0,10);
// Reserve a whole UTC week in four. The assignment is independent of outcomes.
export const reservedWeek=ms=>Math.floor((ms-Date.UTC(2026,0,5))/(7*24*hour))%4===0;

let database;
function openArchive(){
  if(!database)database=new Promise((resolve,reject)=>{
    const request=indexedDB.open('fontanillas-visor-horari',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('emissions',{keyPath:'day'});
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  }).catch(error=>{database=null;throw error;});
  return database;
}
async function records(){
  const db=await openArchive();
  return new Promise((resolve,reject)=>{
    const req=db.transaction('emissions').objectStore('emissions').getAll();
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
}
async function stationRows(days,signal){
  const res=await fetch(station+'?days='+days+'&resolution=raw',{signal:AbortSignal.any([signal,AbortSignal.timeout(14000)])});
  if(!res.ok)throw Error('Estació indisponible');
  const d=await res.json(),rows=Array.isArray(d)?d:d.observations||d.rows||d.data;
  if(!Array.isArray(rows))throw Error('Estació indisponible');return rows;
}
async function freeze(signal){
  const now=Date.now(),day=keyFor(now),base=Math.ceil(now/hour)*hour;
  if((await records()).some(r=>r.day===day))return 'L’emissió d’avui ja està arxivada.';
  const queue=[...MODELS],models=[];
  async function drain(){
    while(queue.length){
      signal.throwIfAborted();const model=queue.shift();
      const q=new URLSearchParams({latitude:'41.6906',longitude:'2.489',timezone:'GMT',hourly:'temperature_2m,precipitation',forecast_days:'3'});
      if(model.model)q.set('models',model.model);
      try{
        const response=await forecastRequest('https://api.open-meteo.com'+(model.model?'/v1/forecast':model.path)+'?'+q,{signal});
        if(!response.ok)continue;
        const data=await response.json(),received=Date.now();
        models.push({name:model.name,family:model.family||null,priority:model.priority||0,provider:model.model||model.path,received,values:leads.map(lead=>{
          const r=readingAt(data,model,iso(base+lead*hour));return {temperature:r?.temperature??null,rain:r?.rain??null};
        })});
      }catch{signal.throwIfAborted();}
    }
  }
  const history=await stationRows(1,signal);
  await Promise.all([drain(),drain()]);signal.throwIfAborted();
  const frozen=Date.now();
  if(frozen>=base+6*hour||keyFor(frozen)!==day)throw Error('Finestra de captura caducada');
  const enough=leads.some((_,i)=>['rain','temperature'].some(k=>summarize(models.map(m=>({...m.values[i],model:MODELS.find(x=>x.name===m.name)})),k).count>=2));
  if(!enough)throw Error('Calen dues famílies amb dades');
  const baseline=observedAt(history.filter(r=>r.epoch*1000<=now),Math.floor(now/hour)*hour).slice(0,2);
  const packet={schema:1,station:'ISANTC198',day,frozen,base,baseline,reserved:reservedWeek(base),models,actual:leads.map(()=>[null,null])};
  const db=await openArchive();
  await new Promise((resolve,reject)=>{
    const tx=db.transaction('emissions','readwrite');tx.objectStore('emissions').add(packet);
    tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
  });
  return 'Emissió desada · '+models.length+' sortides · '+iso(frozen)+' UTC.';
}
async function verify(signal){
  const packets=await records(),now=Date.now();
  if(!packets.some(p=>p.actual.some((row,i)=>row.includes(null)&&p.base+leads[i]*hour<now-300000&&p.base+leads[i]*hour>=now-5*24*hour)))return;
  const obs=await stationRows(5,signal);signal.throwIfAborted();
  const db=await openArchive();
  await new Promise((resolve,reject)=>{
    const tx=db.transaction('emissions','readwrite'),store=tx.objectStore('emissions'),cursor=store.openCursor();
    cursor.onsuccess=()=>{
      const item=cursor.result;if(!item)return;
      const p=item.value;let changed=false;
      leads.forEach((lead,i)=>{
        const target=p.base+lead*hour;
        if(target>now-300000||target<now-5*24*hour||!p.actual[i].includes(null))return;
        const actual=observedAt(obs,target);
        for(let j=0;j<2;j++)if(p.actual[i][j]===null&&Number.isFinite(actual[j])){p.actual[i][j]=actual[j];changed=true;}
      });
      if(changed)item.update(p);item.continue();
    };
    tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
  });
}
export function scores(packets,index,reserved){
  const errors={temperature:[],rain:[]};
  for(const packet of packets.filter(p=>!reserved||p.reserved)){
    const entries=packet.models.map(m=>({model:Object.hasOwn(m,'family')?m:MODELS.find(x=>x.name===m.name),...m.values[index]})).filter(r=>r.model);
    for(const [i,key] of ['temperature','rain'].entries()){
      const actual=packet.actual[index][i],persistence=packet.baseline[i],summary=summarize(entries,key);
      if(summary.count<2||!Number.isFinite(actual)||!Number.isFinite(persistence))continue;
      errors[key].push(key==='temperature'?[Math.abs(summary.median-actual),Math.abs(persistence-actual)]:
        [(summary.wet/summary.count-Number(actual>=.2))**2,(Number(persistence>=.2)-Number(actual>=.2))**2]);
    }
  }
  return errors;
}
export function localVerification(dialog){
  const panel=dialog.querySelector('.local-skill'),out=panel.querySelector('output'),capture=panel.querySelector('button');
  const holdout=panel.querySelector('input'),lead=dialog.querySelector('[name=lead]');
  let current,packets=[];
  function show(note=''){
    const selected=packets.filter(p=>!holdout.checked||p.reserved),results=scores(packets,leads.indexOf(Number(lead.value)),holdout.checked);
    const lines=['Emissions en aquest navegador · '+packets.length+(selected.length?' · '+selected[0].day+' — '+selected.at(-1).day:'')];
    for(const [label,values] of [['Temperatura · MAE (°C)',results.temperature],['Pluja ≥0,2 mm/h · Brier',results.rain]]){
      const avg=k=>number(values.reduce((a,row)=>a+row[k],0)/values.length);
      lines.push(label+' · '+(values.length?'consens '+avg(0)+' / persistència '+avg(1):'sense casos aparellats')+' · n='+values.length+'/'+selected.length);
    }
    out.textContent=[note,...lines].filter(Boolean).join('\n');
  }
  async function run(save){
    current?.abort();const c=new AbortController();current=c;capture.disabled=true;out.textContent=save?'Congelant la previsió…':'Comprovant les observacions posteriors…';
    try{
      const note=save?await freeze(c.signal):'';
      await verify(c.signal);packets=await records();if(!c.signal.aborted)show(note);
    }catch{if(!c.signal.aborted)show('Consulta incompleta. Torna a obrir l’arxiu per reintentar-ho.');}
    finally{if(current===c)capture.disabled=false;}
  }
  panel.ontoggle=()=>{if(panel.open)void run(false);else current?.abort();};
  dialog.addEventListener('close',()=>{current?.abort();panel.open=false;});
  capture.onclick=()=>void run(true);holdout.onchange=()=>show();lead.addEventListener('change',()=>{if(panel.open)show();});
}
