const el=id=>document.getElementById(id);
const normalize=text=>text.trim().toLocaleLowerCase('ca').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
function inRegion(lat,lon){return Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=40.5&&lat<=42.9&&lon>=0&&lon<=3.6;}

export function mapTools({map,cities,selectPoint,currentPoint,firstHour,selectedTime,variable,radarActive}){
  const toggle=el('panel-toggle'),result=el('place-result'),input=el('place');
  function panel(open){
    document.body.dataset.tools=open?'open':'closed';
    toggle.setAttribute('aria-expanded',String(open));
    toggle.textContent=open?'Tanca les eines':'Eines del mapa';
    requestAnimationFrame(()=>map.invalidateSize({pan:false}));
  }
  toggle.onclick=()=>panel(toggle.getAttribute('aria-expanded')!=='true');
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape' && toggle.offsetWidth && toggle.getAttribute('aria-expanded')==='true' && !document.querySelector('dialog[open]')){
      panel(false);toggle.focus();
    }
  });
  const small=matchMedia('(max-width:750px)'),legend=el('legend-toggle');
  function expandLegend(open){
    el('legend-notes').hidden=!open;legend.setAttribute('aria-expanded',String(open));
  }
  expandLegend(!small.matches);small.addEventListener('change',()=>expandLegend(!small.matches));
  legend.onclick=()=>expandLegend(legend.getAttribute('aria-expanded')!=='true');
  const places=new Map(),list=el('places');
  function add(name,lat,lon){
    if(!inRegion(lat,lon)||places.has(normalize(name)))return;
    places.set(normalize(name),[lat,lon]);list.append(new Option(name));
  }
  cities.forEach(([name,lat,lon])=>add(name,lat,lon));
  function locate(point){
    if(toggle.offsetWidth)panel(false);
    const target=L.latLng(point);
    map.setView(target,Math.max(map.getZoom(),9),{animate:false});selectPoint(target);
  }
  let lookup;
  el('place-form').onsubmit=async event=>{
    event.preventDefault();lookup?.abort();
    const name=input.value.trim(),known=places.get(normalize(name));
    if(known){result.textContent='';locate(known);return;}
    if(name.length<2){result.textContent='Escriu almenys dues lletres.';return;}
    const current=new AbortController();lookup=current;result.textContent='Cercant poblacions…';
    try{
      const params=new URLSearchParams({name,count:'20',language:'ca',format:'json'});
      const r=await fetch('https://geocoding-api.open-meteo.com/v1/search?'+params,{signal:AbortSignal.any([current.signal,AbortSignal.timeout(8000)])});
      if(!r.ok)throw Error();
      const rows=((await r.json()).results||[]).filter(p=>inRegion(p.latitude,p.longitude));
      if(current.signal.aborted)return;
      if(rows.length===1){add(rows[0].name,rows[0].latitude,rows[0].longitude);locate([rows[0].latitude,rows[0].longitude]);result.textContent='';}
      else {rows.forEach(p=>add(p.name+' · '+(p.admin2||p.admin1||'')+' ('+p.id+')',p.latitude,p.longitude));result.textContent=rows.length?'Tria una coincidència de la llista.':'Cap coincidència dins la cobertura.';}
    }catch{if(!current.signal.aborted)result.textContent='Cerca externa indisponible. Les poblacions de la llista continuen disponibles.';}
  };
  const favoriteKey='fontanillas.visor.punts.v1';
  let favorites=[];
  try{const saved=JSON.parse(localStorage.getItem(favoriteKey)||'[]');if(Array.isArray(saved))favorites=saved.filter(p=>Array.isArray(p)&&inRegion(...p)).slice(0,16);}catch{}
  function renderFavorites(){
    const menu=el('favorites');menu.length=1;
    favorites.forEach(([lat,lon],i)=>menu.add(new Option(lat.toFixed(3)+'°, '+lon.toFixed(3)+'°',String(i))));
  }
  renderFavorites();
  el('favorites').onchange=event=>{if(event.target.value!=='')locate(favorites[Number(event.target.value)]);event.target.value='';};
  el('save-place').onclick=()=>{
    const {lat,lng}=currentPoint()||map.getCenter(),point=[+lat.toFixed(4),+lng.toFixed(4)];
    if(!inRegion(...point)){result.textContent='Punt fora de cobertura.';return;}
    favorites=[point,...favorites.filter(p=>p.join()!==point.join())].slice(0,16);renderFavorites();
    try{localStorage.setItem(favoriteKey,JSON.stringify(favorites));result.textContent='Punt desat en aquest navegador.';}catch{result.textContent='Disponible durant aquesta sessió.';}
  };
  el('share-map').onclick=async()=>{
    const url=new URL(location.href),q=url.searchParams,center=map.getCenter(),spot=currentPoint();
    q.set('centre',[center.lat.toFixed(4),center.lng.toFixed(4)].join(','));q.set('zoom',map.getZoom());
    if(spot)q.set('punt',[spot.lat.toFixed(4),spot.lng.toFixed(4)].join(','));else q.delete('punt');
    for(const [key,id] of [['model','model'],['period','period'],['camp','hydro'],['vent','wind-kind'],['discrepancia','discrepancy'],['cortina','divider'],['esquerra','left-model'],['dreta','right-model']])q.set(key,el(id).value);
    for(const id of ['wind-arrows','isobars','original-image'])q.set(id,el(id).checked?'1':'0');
    q.set('variable',variable());q.set('mode',radarActive()?'radar':'previsio');
    const time=selectedTime();if(Number.isFinite(time))q.set('hora',new Date(time).toISOString());
    try{await navigator.clipboard.writeText(url.href);result.textContent='Enllaç copiat.';}catch{const link=document.createElement('a');link.href=url.href;link.textContent='Obre o copia aquest enllaç';result.replaceChildren(link);}
  };
  const clock=new Intl.DateTimeFormat('ca-ES',{timeZone:'Europe/Madrid',weekday:'short',hour:'2-digit'});
  for(const offset of [0,12,24]){const span=document.createElement('span');span.textContent=clock.format(firstHour+offset*3600000);el('time-ticks').append(span);}
  function checkAge(){el('renew').hidden=Date.now()-firstHour<3600000;}
  document.addEventListener('visibilitychange',checkAge);setInterval(checkAge,60000);
  return {restore(){
    const q=new URLSearchParams(location.search);
    const pair=key=>{const a=(q.get(key)||'').split(',').map(Number);return a.length===2&&inRegion(...a)?a:null;};
    const center=pair('centre'),point=pair('punt'),zoom=Number(q.get('zoom'));
    if(center&&zoom>=6&&zoom<=15)map.setView(center,zoom,{animate:false});
    if(point)selectPoint(L.latLng(point));
  }};
}
