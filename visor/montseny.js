import {leafletReady} from './leaflet-ready.js';
import {cachedGrid,saveGrid} from './grid-cache.js';
import {forecastRequest} from './forecast-request.js';
import {project} from './regional.js';
import {cellColor,palettes} from './color-field.js';
import {bounds,rows,columns,regionalLats,regionalLons,cellIndex,centers,amount,regionalValue} from './montseny-grid.js';

const el=id=>document.getElementById(id);
const clock=new Intl.DateTimeFormat('ca-ES',{timeZone:'Europe/Madrid',weekday:'short',hour:'2-digit',minute:'2-digit'});
const number=new Intl.NumberFormat('ca-ES',{maximumFractionDigits:2});
const start=Math.ceil(Date.now()/3600000)*3600000;
const hours=Array.from({length:25},(_,i)=>new Date(start+i*3600000).toISOString().slice(0,16));
let map,image,marker,nativeCells,regionalRows,timer;
let point=[41.69,2.49];
const state={native:'pending',regional:'pending'};
const waits=new Set();
function stop(){
  clearInterval(timer);timer=null;
  el('play').textContent='Reprodueix';el('play').setAttribute('aria-pressed','false');
}
function pick(lat,lon){
  point=[lat,lon];
  if(!marker)marker=L.circleMarker(point,{radius:7,color:'#fff',weight:3,fillColor:'#10291e',fillOpacity:1}).addTo(map);
  marker.setLatLng(point);
  const q=new URLSearchParams({mode:'radar',centre:lat.toFixed(4)+','+lon.toFixed(4),zoom:'10',punt:lat.toFixed(4)+','+lon.toFixed(4)});
  el('radar').href='./?'+q;
  readPoint();
}
function readPoint(){
  const field=el('field').value,time=hours[Number(el('hour').value)],i=cellIndex(...point);
  if(i<0){el('reading').textContent='Punt fora de la cobertura del Montseny.';return;}
  const lat=41.61+Math.floor(i/columns)/100,lon=2.39+(i%columns)/100;
  const unit=field==='snowfall'?'cm':'mm';
  const display=v=>Number.isFinite(v)?number.format(v)+' '+unit:'—';
  el('reading').textContent='Centre de cel·la '+number.format(lat)+'° N, '+number.format(lon)+'° E · AROME HD '+
    display(amount(nativeCells?.get(i),field,time))+' · Regional '+display(regionalValue(regionalRows,lat,lon,field,time));
}
function draw(){
  const field=el('field').value,mode=el('resolution').value,time=hours[Number(el('hour').value)];
  const variable=field==='snowfall'?'snow':'rain',stops=palettes[variable],last=stops.at(-1)[0];
  const unit=field==='snowfall'?'cm':'mm';
  el('colors').style.background='linear-gradient(to right,'+stops.map(([v,c])=>c+' '+100*v/last+'%').join(',')+')';
  el('ticks').replaceChildren(...['0','≥ '+last+' '+unit].map(t=>Object.assign(document.createElement('span'),{textContent:t})));
  el('units').textContent=field==='snowfall'?'Neu nova · cm en 1 h':'Precipitació total · mm en 1 h';
  el('valid').dateTime=time+'Z';el('valid').textContent=clock.format(new Date(time+'Z'));
  el('hour').setAttribute('aria-valuetext',el('valid').textContent);
  const canvas=document.createElement('canvas');canvas.width=columns;canvas.height=rows;
  const ctx=canvas.getContext('2d');let valid=0;
  for(let y=0;y<rows;y++)for(let x=0;x<columns;x++){
    const v=mode==='native'?amount(nativeCells?.get(y*columns+x),field,time):
      regionalValue(regionalRows,41.61+y/100,2.39+x/100,field,time);
    if(!Number.isFinite(v))continue;
    ctx.fillStyle=cellColor(v,variable);ctx.fillRect(x,rows-1-y,1,1);valid++;
  }
  if(valid){
    const src=project(canvas,bounds);
    if(image)image.setUrl(src);
    else image=L.imageOverlay(src,bounds,{opacity:.76,attribution:'AROME HD · Météo-France via <a href="https://open-meteo.com/">Open-Meteo</a>'}).addTo(map);
  }else{image?.remove();image=null;}
  const pending=state[mode]==='pending',failed=state[mode]==='failed';
  el('status').textContent=pending?(waits.has(mode)?'Límit temporal del proveïdor. Reintentant… ':'Carregant ')+(mode==='native'?'les cel·les AROME HD':'el mostreig regional')+'…':
    failed?'La font seleccionada no ha respost.':valid===0?(field==='snowfall'?'AROME HD no facilita cap valor de neu nova en aquesta graella per a l’hora triada.':'Sense dades per a aquesta hora.'):
    mode==='native'?valid+' de '+rows*columns+' cel·les amb dada · cada color correspon a una cel·la del model.':
    'Mateix model i hora · interpolació del mostreig regional del visor.';
  if(state[mode==='native'?'regional':'native']==='failed')el('status').textContent+=' Comparació parcial.';
  if(state[mode]==='ready' && state[mode==='native'?'regional':'native']==='pending')el('status').textContent+=' Comparació en càrrega.';
  el('retry').hidden=!Object.values(state).includes('failed');
  el('play').disabled=el('hour').disabled=pending || failed;
  if(el('play').disabled)stop();
  readPoint();
}
async function load(mode){
  state[mode]='pending';draw();
  const p=new URLSearchParams({models:'meteofrance_arome_france_hd',hourly:'precipitation,snowfall',
    start_hour:hours[0],end_hour:hours.at(-1),timezone:'GMT'});
  if(mode==='native')p.set('bounding_box','41.608,2.388,41.852,2.712');
  else{
    p.set('latitude',regionalLats.flatMap(lat=>regionalLons.map(()=>lat)).join(','));
    p.set('longitude',regionalLats.flatMap(()=>regionalLons).join(','));
  }
  try{
    const url='https://api.open-meteo.com/v1/forecast?'+p;
    const cached=await cachedGrid(url);
    let data=cached?.rows;
    if(!data){
      const response=await forecastRequest(url,{onWait(active){
        if(active)waits.add(mode);else waits.delete(mode);
        draw();
      }});
      if(!response.ok)throw Error();
      data=await response.json();
    }
    if(!Array.isArray(data))throw Error();
    if(mode==='native'){nativeCells=centers(data);if(!nativeCells.size)throw Error();}
    else{if(data.length!==9)throw Error();regionalRows=data;}
    if(!cached)void saveGrid(url,data,Date.now());
    state[mode]='ready';
  }catch{state[mode]='failed';}
  draw();
}
async function startMap(){
  if(!await leafletReady()){el('status').textContent='El mapa no s’ha pogut carregar.';el('retry').hidden=false;el('retry').onclick=()=>location.reload();return;}
  map=L.map('map',{maxZoom:15});
  const fit=()=>map.fitBounds(bounds,{padding:[10,10]});
  fit();
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
  L.rectangle(bounds,{color:'#415f47',fill:false,weight:1,interactive:false}).addTo(map);
  pick(...point);el('center').onclick=fit;
  map.on('click',({latlng})=>{el('place').value='';pick(latlng.lat,latlng.lng);});
  el('place').onchange=event=>{if(event.target.value)pick(...event.target.value.split(',').map(Number));};
  el('hour').max=String(hours.length-1);
  for(const id of ['field','resolution'])el(id).onchange=draw;
  el('hour').oninput=()=>{stop();draw();};
  el('play').onclick=()=>{
    if(timer){stop();return;}
    el('play').textContent='Atura';el('play').setAttribute('aria-pressed','true');
    timer=setInterval(()=>{el('hour').value=(Number(el('hour').value)+1)%hours.length;draw();},900);
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  el('retry').onclick=()=>{for(const key of Object.keys(state))if(state[key]==='failed')void load(key);};
  // Give the nine-point comparison the first request before the larger grid uses the provider quota.
  const baseline=load('regional');
  await Promise.race([baseline,new Promise(resolve=>setTimeout(resolve,1500))]);
  void load('native');
}
void startMap();
