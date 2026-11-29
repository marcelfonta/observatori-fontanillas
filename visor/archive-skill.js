const archive='https://raw.githubusercontent.com/marcelfonta/observatori-fontanillas/fonta-data/status.json';
const format=n=>Number.isFinite(n)?n.toLocaleString('ca-ES',{maximumFractionDigits:2}):'—';
export function archiveSkill(dialog){
  const panel=dialog.querySelector('.archive-skill'),output=panel.querySelector('output');
  let active;
  dialog.addEventListener('close',()=>{active?.abort();panel.open=false;});
  panel.ontoggle=async()=>{
    if(!panel.open){active?.abort();return;}
    const current=new AbortController();active=current;
    output.textContent='Consultant les emissions congelades…';
    try{
      const response=await fetch(archive,{signal:AbortSignal.any([current.signal,AbortSignal.timeout(12000)])});
      if(!response.ok)throw Error();
      const data=await response.json(),p=data.pairedProspective;
      if(data.schema!==1||data.station!=='ISANTC198'||data.mode!=='shadow'||data.productionEnabled!==false||!Number.isFinite(Date.parse(data.latestCaptureAt)))throw Error();
      if(!p || p.holdout!==false || p.promotionAllowed!==false || !['fonta-paired-daily-v1','fonta-paired-daily-v2'].includes(p.protocol)||!Number.isInteger(p.days)||!p.days){
        output.textContent='Encara no hi ha una comparació prospectiva aparellada disponible.';return;
      }
      const rows=[['Persistència','persistence'],['Mitjana de tres models','blend'],['Fonta experimental','fonta']].map(([label,key])=>
        label+' · '+format(p.scores?.[key]?.max?.mae)+' / '+format(p.scores?.[key]?.min?.mae)+' °C');
      output.textContent='Arxiu de màximes i mínimes diàries · '+p.days+' dies coincidents · darrera captura '+data.latestCaptureAt.slice(0,10)+
        '\nError absolut mitjà de màxima / mínima\n'+rows.join('\n')+'\nResultats exploratoris del pilot Fonta. El consens horari del visor es calcula per separat.';
    }catch{if(!current.signal.aborted)output.textContent='Arxiu prospectiu temporalment indisponible.';}
  };
}
