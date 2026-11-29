import {forecastRequest} from './forecast-request.js';

const levels=[1000,925,850,700,500];
const fields=['surface_pressure','freezing_level_height',...levels.map(p=>'temperature_'+p+'hPa')];
export function pointProfile(dialog){
  const button=dialog.querySelector('[name=profile]'),out=dialog.querySelector('.profile-values');
  let controller;
  dialog.addEventListener('close',()=>controller?.abort());
  return (location,time)=>{
    controller?.abort();out.textContent='';button.disabled=false;
    button.onclick=async()=>{
      const current=new AbortController();controller=current;button.disabled=true;
      out.textContent='Consultant el perfil GFS…';
      try{
        const q=new URLSearchParams({models:'gfs_global',latitude:location.lat.toFixed(4),longitude:location.lng.toFixed(4),hourly:fields.join(','),timezone:'GMT',forecast_days:'3'});
        const response=await forecastRequest('https://api.open-meteo.com/v1/forecast?'+q,{signal:current.signal});
        if(!response.ok)throw Error();
        const {hourly}=await response.json();current.signal.throwIfAborted();
        const i=hourly?.time.indexOf(time)??-1,surface=hourly?.surface_pressure?.[i],freezing=hourly?.freezing_level_height?.[i];
        const lines=levels.filter(level=>Number.isFinite(surface)&&level<=surface&&Number.isFinite(hourly?.['temperature_'+level+'hPa']?.[i])).map(level=>
          level+' hPa · '+hourly['temperature_'+level+'hPa'][i].toLocaleString('ca-ES')+' °C');
        if(Number.isFinite(freezing))lines.push('Isoterma de 0 °C · '+Math.round(freezing)+' m sobre el nivell del mar');
        out.textContent=lines.length?'GFS global · '+time.replace('T',' ')+' UTC\n'+lines.join('\n'):'Sense perfil disponible per a aquesta hora.';
      }catch{if(!current.signal.aborted)out.textContent='Perfil temporalment indisponible.';}
      finally{if(!current.signal.aborted)button.disabled=false;}
    };
  };
}
