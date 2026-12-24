import { CONFIG } from '../core/config.js';
import { initFooterSocial } from './footer-social.js';
import { publicationState } from '../core/publication-state.js';

const TOKEN_KEY='fontanillas-admin-session-v1';
const incidents=[];
const performanceMetrics={lcp:null,cls:null,inp:null,ttfb:null};
const performanceObservers=[];
let token='';
let latestDiagnostic=null;
let latestStatusPayload=null;
let refreshTimer=null;
let socialFilter='';
let socialDrafts=[];
const SOCIAL_PAGE_SIZE=6;
let socialOffset=0;
let socialHasMore=false;
let socialCredentials={meta:false,facebook:false,instagram:false,bluesky:false,telegram:false,threads:false,tiktok:false,bufferX:false};
let socialEditorDirty=false;
const element=id=>document.getElementById(id);
const text=(id,value)=>{const node=element(id);if(node)node.textContent=value ?? '—';};
const number=value=>Number.isFinite(Number(value))?Number(value):null;
const formatNumber=value=>number(value)===null?'—':new Intl.NumberFormat('ca-ES').format(number(value));
const formatDecimal=(value,digits=1)=>number(value)===null?'—':number(value).toLocaleString('ca-ES',{minimumFractionDigits:digits,maximumFractionDigits:digits});
const formatDate=value=>{const date=new Date(value);return Number.isNaN(date.getTime())?'—':new Intl.DateTimeFormat('ca-ES',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Madrid'}).format(date);};

export function serviceState(value){return value?{label:'Configurat',className:'is-ok'}:{label:'No configurat',className:'is-muted'};}
export function analyticsServiceState({googleMeasurementId='',cloudflareBeacon=false,cloudflareEnabled=false}={}){if(cloudflareBeacon)return {label:'Cloudflare actiu',className:'is-ok',provider:'cloudflare',detected:true};if(cloudflareEnabled)return {label:'Actiu al domini',className:'is-ok',provider:'cloudflare',detected:false};if(googleMeasurementId)return {label:'Google actiu',className:'is-ok',provider:'google',detected:true};return {label:'No configurat',className:'is-muted',provider:'none',detected:false};}
export function overallState(payload){if(!payload?.ok)return {label:'No disponible',className:'is-error'};if(!payload.station?.ok||!payload.alerts?.ok)return {label:'Cal revisar serveis',className:'is-warning'};return {label:'Sistema operatiu',className:'is-ok'};}
const commandDomain=(key,label,state,detail,action=null)=>({key,label,state,detail,action});
export function missingScheduledTimelapses(items=[]){
  const dates=items.map(item=>item?.date).filter(value=>/^\d{4}-\d{2}-\d{2}$/.test(value)).sort();
  if(dates.length<2)return [];
  const known=new Set(dates);const missing=[];
  for(let day=Date.parse(`${dates[0]}T12:00:00Z`)+86400000;day<Date.parse(`${dates.at(-1)}T12:00:00Z`);day+=86400000){
    const date=new Date(day).toISOString().slice(0,10);const weekday=new Date(day).getUTCDay();
    if([1,3,5].includes(weekday)&&!known.has(date))missing.push(date);
  }
  return missing;
}
export function operationalOverview(payload={},timelapses=null){
  const domains=[];
  const stationOk=Boolean(payload.station?.ok);
  const alertsOk=Boolean(payload.alerts?.ok);
  domains.push(commandDomain('data','Dades i avisos',stationOk&&alertsOk?'ok':payload.ok?'warning':'error',stationOk&&alertsOk?`Estació al dia${payload.alerts?.active?` · ${payload.alerts.active} avisos actius`:' · avisos oficials verificats'}`:!stationOk?'L’estació no aporta una lectura vàlida ara mateix':'No s’han pogut verificar els avisos oficials',{label:'Revisar dades',href:'#admin-quality-pill'}));

  const scheduler=payload.operations?.scheduler;
  domains.push(commandDomain('automation','Automatitzacions',scheduler?.status==='healthy'?'ok':scheduler?'error':'warning',scheduler?.status==='healthy'?`Programador correcte · ${scheduler.detail?.jobs??0} processos`:scheduler?'El programador ha registrat una execució fallida':'Encara no hi ha cap comprovació del programador',{label:'Veure processos',href:'#admin-operations-pill'}));

  const expectedChannels=['facebook','instagram','bluesky','telegram','threads','tiktok','bufferX'];
  const credentials=payload.social?.channelCredentials||{};
  const missing=expectedChannels.filter(channel=>channel==='tiktok'?!credentials.bufferTikTok:!credentials[channel]);
  const socialOperation=payload.operations?.social;
  const preflight=payload.social?.preflight;
  const socialError=Boolean((socialOperation&&socialOperation.status!=='healthy')||(preflight&&preflight.status!=='healthy'));
  const socialState=socialError?'error':missing.length?'warning':'ok';
  const socialDetail=socialError?'La darrera comprovació o publicació social ha fallat':missing.length?`${missing.length} canals encara no tenen connexió completa`:'Set canals amb credencials; cap incidència registrada';
  domains.push(commandDomain('social','Xarxes',socialState,socialDetail,{label:'Revisar xarxes',href:'#admin-social-pill'}));

  let cameraState='pending';let cameraDetail='Comprovant el catàleg de timelapses…';
  if(Array.isArray(timelapses)){
    const latest=timelapses[0];
    const failed=timelapses.find(item=>item.publication?.status==='failed');
    const missed=missingScheduledTimelapses(timelapses);
    if(!latest){cameraState='warning';cameraDetail='No hi ha cap timelapse preparat al catàleg';}
    else if(missed.length){cameraState='warning';cameraDetail=`Falta el vídeo programat del ${missed.at(-1)}`;}
    else if(failed){cameraState='warning';cameraDetail=`Vídeo preparat; publicació pendent o fallida del ${failed.date}`;}
    else{cameraState='ok';cameraDetail=`Darrer vídeo preparat: ${latest.date}`;}
  }
  domains.push(commandDomain('camera','Càmera i timelapse',cameraState,cameraDetail,{label:'Veure timelapses',href:'#admin-camera-timelapses-title'}));

  const actionable=domains.filter(domain=>domain.state==='error'||domain.state==='warning');
  const hasError=domains.some(domain=>domain.state==='error');
  return {state:hasError?'error':actionable.length?'warning':domains.some(domain=>domain.state==='pending')?'pending':'ok',label:hasError?'Requereix intervenció':actionable.length?`${actionable.length} ${actionable.length===1?'punt a revisar':'punts a revisar'}`:domains.some(domain=>domain.state==='pending')?'Completant comprovacions':'Tot preparat',summary:hasError?'Hi ha almenys un servei amb una fallada confirmada. Revisa primer les accions prioritàries.':actionable.length?'El servei continua disponible, però hi ha elements que convé resoldre abans de publicar o ampliar-lo.':domains.some(domain=>domain.state==='pending')?'Les dades principals són disponibles; falta completar alguna comprovació secundària.':'Dades, automatitzacions, xarxes i càmera no presenten incidències conegudes.',domains,actions:actionable.map(domain=>({...domain.action,domain:domain.label,detail:domain.detail,state:domain.state}))};
}
export function performanceRating(metric,value){
  if(!Number.isFinite(value))return 'pending';
  const thresholds={lcp:[2500,4000],inp:[200,500],cls:[0.1,0.25],ttfb:[800,1800]};
  const [good,poor]=thresholds[metric]||[Infinity,Infinity];
  return value<=good?'good':value<=poor?'needs-improvement':'poor';
}

function setCard(name,state,label,detail){const card=document.querySelector(`[data-admin-card="${name}"]`);card?.classList.remove('is-ok','is-warning','is-error','is-muted');card?.classList.add(state);text(`admin-${name}-state`,label);text(`admin-${name}-detail`,detail);}
function setPill(id,label,state){const node=element(id);if(!node)return;node.textContent=label;node.className=`admin-status-pill ${state}`;}
function renderOperationalOverview(payload,timelapses=null){
  const overview=operationalOverview(payload,timelapses);
  const stateClass=overview.state==='ok'?'is-ok':overview.state==='error'?'is-error':'is-warning';
  const root=element('admin-command-center');if(root)root.dataset.state=overview.state;
  setPill('admin-command-pill',overview.label,stateClass);text('admin-command-summary',overview.summary);
  const domains=element('admin-command-domains');
  if(domains)domains.replaceChildren(...overview.domains.map(domain=>{const row=document.createElement('article'),indicator=document.createElement('span'),copy=document.createElement('div'),label=document.createElement('strong'),detail=document.createElement('p'),link=document.createElement('a');row.className=`admin-command-domain is-${domain.state}`;indicator.className='admin-command-domain__indicator';indicator.setAttribute('aria-hidden','true');label.textContent=domain.label;detail.textContent=domain.detail;link.href=domain.action.href;link.textContent=domain.action.label;copy.append(label,detail);row.append(indicator,copy,link);return row;}));
  const actions=element('admin-command-actions');
  if(actions){actions.hidden=!overview.actions.length;actions.replaceChildren(...overview.actions.map(action=>{const link=document.createElement('a');link.href=action.href;link.className=`is-${action.state}`;link.innerHTML='<strong></strong><span></span>';link.querySelector('strong').textContent=action.domain;link.querySelector('span').textContent=action.detail;return link;}));}
  return overview;
}

function performanceSnapshot(){return {...performanceMetrics};}
function renderPerformanceSnapshot(){
  const metrics=performanceSnapshot();
  text('admin-lcp',Number.isFinite(metrics.lcp)?`${Math.round(metrics.lcp)} ms`:'Esperant pintura');
  text('admin-cls',Number.isFinite(metrics.cls)?metrics.cls.toFixed(3):'No mesurable');
  text('admin-inp',Number.isFinite(metrics.inp)?`${Math.round(metrics.inp)} ms`:'Interactua amb el panell');
  text('admin-ttfb',Number.isFinite(metrics.ttfb)?`${Math.round(metrics.ttfb)} ms`:'No mesurable');
  const ratings=['lcp','cls','ttfb'].map(metric=>performanceRating(metric,metrics[metric]));
  if(Number.isFinite(metrics.inp))ratings.push(performanceRating('inp',metrics.inp));
  const poor=ratings.includes('poor');
  const warning=ratings.includes('needs-improvement');
  const pending=ratings.includes('pending');
  const label=poor?'Cal millorar':warning?'A observar':pending?'Recollint dades':'Bona localment';
  setPill('admin-performance-pill',label,poor?'is-error':warning||pending?'is-warning':'is-ok');
  text('admin-performance-context',Number.isFinite(metrics.inp)?'Mesura local d’aquesta càrrega; no s’envia a cap servei extern.':'Fes alguna interacció amb el panell per completar l’INP. Les dades no surten del navegador.');
  return metrics;
}
function observePerformance(){
  const navigation=performance.getEntriesByType?.('navigation')?.[0];
  if(navigation)performanceMetrics.ttfb=Math.max(0,navigation.responseStart-navigation.startTime);
  if(typeof PerformanceObserver==='undefined'){renderPerformanceSnapshot();return;}
  const supported=PerformanceObserver.supportedEntryTypes||[];
  const observe=(type,callback,options={})=>{
    if(!supported.includes(type))return;
    try{const observer=new PerformanceObserver(list=>{callback(list.getEntries());renderPerformanceSnapshot();});observer.observe({type,buffered:true,...options});performanceObservers.push(observer);}catch{}
  };
  observe('largest-contentful-paint',entries=>{const last=entries.at(-1);if(last)performanceMetrics.lcp=last.startTime;});
  if(supported.includes('layout-shift'))performanceMetrics.cls=0;
  observe('layout-shift',entries=>{entries.forEach(entry=>{if(!entry.hadRecentInput)performanceMetrics.cls+=entry.value;});});
  observe('event',entries=>{entries.forEach(entry=>{if(entry.interactionId&&(!Number.isFinite(performanceMetrics.inp)||entry.duration>performanceMetrics.inp))performanceMetrics.inp=entry.duration;});},{durationThreshold:40});
  renderPerformanceSnapshot();
}
async function localPwaStatus(){const serviceWorker='serviceWorker'in navigator?(navigator.serviceWorker.controller?'Actiu i controlant la pàgina':'Disponible, encara no actiu'):'No compatible';const installed=window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone===true?'Sí':'No';let cacheCount=null;try{cacheCount='caches'in window?(await caches.keys()).length:null;}catch{cacheCount=null;}text('admin-service-worker',serviceWorker);text('admin-installed',installed);text('admin-cache-count',cacheCount===null?'No consultable':String(cacheCount));setPill('admin-pwa-pill',serviceWorker.startsWith('Actiu')?'Operativa':'Disponible',serviceWorker.startsWith('Actiu')?'is-ok':'is-warning');return {serviceWorker,installed,cacheCount};}
function cloudflareAnalyticsDetected(){const script=Boolean(document.querySelector('script[src*="static.cloudflareinsights.com/beacon"]'));const resource=performance.getEntriesByType?.('resource')?.some(entry=>String(entry.name).includes('static.cloudflareinsights.com/beacon'));return script||Boolean(resource);}
function renderIntegrations(integrations={}){const analytics=analyticsServiceState({googleMeasurementId:CONFIG.analyticsMeasurementId,cloudflareBeacon:cloudflareAnalyticsDetected(),cloudflareEnabled:Boolean(CONFIG.cloudflareWebAnalyticsEnabled)});const socialCount=[integrations.facebook,integrations.instagram,integrations.bluesky,integrations.telegram,integrations.threads].filter(Boolean).length;const socialState=socialCount===5?{label:'5 canals preparats',className:'is-ok'}:socialCount?{label:`${socialCount}/5 canals`,className:'is-warning'}:{label:'No configurat',className:'is-muted'};const states={weatherUnderground:serviceState(Boolean(integrations.weatherUnderground)),database:serviceState(Boolean(integrations.database)),contact:serviceState(Boolean(integrations.contact)),pushClient:serviceState(Boolean(CONFIG.oneSignalAppId)),pushWorker:serviceState(Boolean(integrations.push)),advancedAI:integrations.advancedAI?{label:'Disponible',className:'is-ok'}:{label:'Mode local actiu',className:'is-warning'},admin:serviceState(Boolean(integrations.admin)),analytics,social:socialState,youtube:integrations.youtube?{label:'Disparador configurat · OAuth pendent de verificar',className:'is-warning'}:{label:'Flux extern no verificat',className:'is-warning'}};document.querySelectorAll('#admin-integrations > [data-integration]').forEach(row=>{const state=states[row.dataset.integration]||serviceState(false);const badge=row.querySelector('b');badge.textContent=state.label;badge.className=state.className;});const required=Boolean(integrations.weatherUnderground&&integrations.database&&integrations.admin);setPill('admin-integrations-pill',required?'Principals actives':'Configuració incompleta',required?'is-ok':'is-warning');return analytics;}

function renderSocialQueue(social={}){
  const automatic=social.mode==='automatic';
  text('admin-social-mode',automatic?`Automàtic · ${social.schedule||'06:45'}`:'Revisió manual');
  text('admin-social-facebook',social.channelCredentials?.facebook?'Configurada':'No configurada');
  text('admin-social-instagram',social.channelCredentials?.instagram?'Configurada':'No configurada');
  text('admin-social-bluesky',social.channelCredentials?.bluesky?'Configurada':'No configurada');
  text('admin-social-telegram',social.channelCredentials?.telegram?'Configurada':'No configurada');
  text('admin-social-threads',social.channelCredentials?.threads?'Configurada':'No configurada');
  text('admin-social-tiktok',social.channelCredentials?.bufferTikTok?(social.bufferTikTokAutomationEnabled?'Clau preparada · automatització activa':'Clau preparada · automatització apagada'):'Pendent de configurar Buffer');
  text('admin-social-x',social.channelCredentials?.bufferX?(social.bufferXAutomationEnabled?'Clau preparada · automatització activa':'Clau preparada · automatització apagada'):'Pendent de configurar Buffer');
  text('admin-social-drafts',formatNumber(social.pendingDrafts??0));
  text('admin-social-approved',formatNumber(social.approved??0));
  text('admin-social-published',formatNumber(social.published??0));
  text('admin-social-last',formatDate(social.latestCreated));
  text('admin-social-preflight',social.preflight?.checkedAt?`${social.preflight.status==='healthy'?'Correcta':'Cal revisar'} · ${formatDate(social.preflight.checkedAt)}`:'Pendent de la primera comprovació');
  setPill('admin-social-pill',automatic?'Automàtic actiu':'Revisió manual',automatic?'is-ok':'is-warning');
  socialCredentials={...socialCredentials,...(social.channelCredentials||{})};
}

function renderYoutubeSlots(slots=[]){
  const list=element('admin-youtube-slots');if(!list)return;
  list.replaceChildren(...slots.map(item=>{
    const row=document.createElement('section'),title=document.createElement('h3'),state=document.createElement('p'),reason=document.createElement('p'),button=document.createElement('button');
    title.textContent=`${item.slot==='mati'?'Matí':'Vespre'} · ${item.localDate}`;
    state.textContent=publicationState(item.run).label;
    reason.textContent=item.recovery?.reason||'Recuperació no disponible.';
    button.type='button';button.className='btn';button.textContent='Recuperar aquesta franja';button.disabled=!item.recovery?.allowed;
    button.onclick=async()=>{
      if(!window.confirm(`Recuperar el vídeo del ${item.localDate}, franja ${item.slot}? Es publicarà a YouTube i es reutilitzarà el flux habitual de TikTok i X. Primer es validarà OAuth. No es repeteixen publicacions confirmades.`))return;
      button.disabled=true;
      try{const result=await adminApi('/admin/youtube-recovery',{method:'POST',body:{localDate:item.localDate,slot:item.slot,confirm:true}});text('admin-youtube-recovery-feedback',result.message);}
      catch(error){text('admin-youtube-recovery-feedback',error.message);}
      await fetchStatus({skipDrafts:true});
    };
    row.append(title,state,reason,button);return row;
  }));
}

function renderOperations(operations={},schedule={}){
  renderYoutubeSlots(operations.youtubeSlots);
  const scheduler=operations.scheduler;
  const social=operations.social;
  const push=operations.push;
  const youtube=operations.youtube;
  const metaVideo=operations.metaVideo;
  const bufferTikTok=operations.bufferTikTok;
  const bufferX=operations.bufferX;
  const bufferDiagnostics=operations.bufferTikTokDiagnostics;
  text('admin-scheduler-last',formatDate(scheduler?.checkedAt));
  text('admin-scheduler-state',scheduler?scheduler.status==='healthy'?`Correcte · ${scheduler.detail?.jobs??0} processos`:`Error · ${scheduler.detail?.failed??1} processos`:'Pendent de la primera execució V22.5');
  text('admin-social-schedule',`${schedule.social||'06:45'} · ${schedule.timeZone||'Europe/Madrid'}`);
  text('admin-social-operation',social?.checkedAt?`${social.status==='healthy'?'Correcta':'Incompleta'} · ${formatDate(social.checkedAt)}`:'Encara no registrada');
  text('admin-push-operation',push?.checkedAt?`${push.status==='healthy'?'Enviat':'Error'} · ${formatDate(push.checkedAt)}`:'Encara no s’ha enviat cap avís');
  text('admin-push-recipients',push?.detail?.sent?formatNumber(push.detail.recipients):push?.detail?.reason==='not_configured'?'No configurat':'—');
  text('admin-youtube-schedule',`${schedule.youtube||'06:05,19:45'} · ${schedule.timeZone||'Europe/Madrid'}`);
  text('admin-youtube-operation',youtube?.checkedAt?`${publicationState(youtube).label} · ${formatDate(youtube.checkedAt)}`:'Pendent del primer disparador');
  const morningReel=operations.metaReelSlots?.find(item=>item?.slot==='morning');
  const reelDetails=morningReel?.outcomes?.map(item=>`${item.channel==='instagram'?'Instagram':'Facebook'}: ${item.ok?'acceptat':item.pending?'processant':`error ${item.responseCode||''} ${item.metaCode?`(Meta ${item.metaCode}${item.metaSubcode?`/${item.metaSubcode}`:''})`:''} ${item.error||''}`.trim()}`).join(' · ');
  text('admin-meta-video-operation',`${metaVideo?.checkedAt?`${metaVideo.status==='healthy'?'Completada':metaVideo.status==='degraded'?'Processant':'Error'} · ${formatDate(metaVideo.checkedAt)}`:schedule.metaVideoEnabled?`Activada · ${schedule.metaVideo||'06:45,20:30'}`:'Automatització desactivada'}${reelDetails?` · Reel matí ${formatDate(morningReel.checkedAt)}: ${reelDetails}`:''}`);
  const meteocat=operations.meteocat;const quota=meteocat?.quota;
  text('admin-meteocat-operation',quota?`${quota.registeredByWorker}/${quota.monthlyLimit} consultes registrades · màxim planificat ${quota.plannedMaximum} · ${meteocat.lastPoll?.checkedAt?formatDate(meteocat.lastPoll.checkedAt):'pendent'}`:'Pendent de dades de quota');
  text('admin-buffer-diagnostics',bufferDiagnostics?.checkedAt?`${bufferDiagnostics.status==='healthy'?'Correcta':'Error'} · ${formatDate(bufferDiagnostics.checkedAt)}`:'Pendent de comprovació');
  text('admin-buffer-operation',bufferTikTok?.checkedAt?`${publicationState(bufferTikTok).label} · ${formatDate(bufferTikTok.checkedAt)}`:'Encara no comprovat');
  text('admin-buffer-x-operation',bufferX?.checkedAt?`${publicationState(bufferX).label} · ${formatDate(bufferX.checkedAt)}`:'Encara no comprovat');
  const healthy=scheduler?.status==='healthy';
  setPill('admin-operations-pill',healthy?'Programador operatiu':scheduler?'Cal revisar':'Esperant execució',healthy?'is-ok':'is-warning');
}

const SOCIAL_LABELS={draft:'Esborrany',review:'En revisió',approved:'Aprovat',partially_published:'Publicat parcialment',published:'Publicat',discarded:'Descartat'};
const CHANNEL_LABELS={facebook:'Facebook',instagram:'Instagram',bluesky:'Bluesky',telegram:'Telegram',threads:'Threads'};
const DIAGNOSTIC_CHANNEL_LABELS={...CHANNEL_LABELS,tiktok:'TikTok',x:'X'};
function socialFeedback(message,state='ok'){
  const node=element('admin-social-feedback');if(!node)return;
  node.hidden=!message;node.textContent=message||'';node.className=`admin-social-feedback is-${state}`;
}
async function adminApi(path,{method='GET',body}={}){
  const response=await fetch(`${CONFIG.apiUrl}${path}`,{method,headers:{Authorization:`Bearer ${token}`,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store'});
  const payload=await response.json().catch(()=>({error:'Resposta no vàlida'}));
  if(response.status===401){sessionStorage.removeItem(TOKEN_KEY);token='';showLogin('La sessió ha caducat o la clau no és correcta.',true);throw new Error('Sessió no autoritzada');}
  if(!response.ok){const error=new Error(payload.error||`Error ${response.status}`);error.outcomes=payload.outcomes;throw error;}
  return payload;
}
function cameraTimelapseFeedback(message,state='ok'){
  const node=element('admin-camera-timelapse-feedback');if(!node)return;
  node.hidden=!message;node.textContent=message||'';node.className=`admin-social-feedback is-${state}`;
}
function renderCameraTimelapses(items=[]){
  const list=element('admin-camera-timelapse-list');const preview=element('admin-camera-timelapse-preview');if(!list)return;
  if(!items.length){list.innerHTML='<p class="admin-social-diagnostic-empty">Encara no hi ha cap timelapse diari preparat.</p>';if(preview)preview.hidden=true;if(latestStatusPayload)renderOperationalOverview(latestStatusPayload,items);return;}
  if(preview){preview.src=`${items[0].url}?v=${encodeURIComponent(items[0].createdAt||Date.now())}`;preview.hidden=false;}
  const missed=missingScheduledTimelapses(items);
  const gapNotice=document.createElement('p');gapNotice.className='admin-social-feedback is-warning';gapNotice.textContent=`Falta el vídeo programat del ${missed.join(', ')}. Revisa la Raspberry abans de publicar manualment.`;
  list.replaceChildren(...(missed.length?[gapNotice]:[]),...items.map(item=>{
    const row=document.createElement('div');const label=document.createElement('strong');const detail=document.createElement('span');const action=document.createElement('button');
    const state=item.publication?.status||'ready';const done=state==='published';const processing=state==='processing'||state==='publishing';const failedOutcome=item.publication?.outcomes?.find(outcome=>outcome?.stage==='failed');
    row.className=`admin-social-diagnostic ${done?'is-ok':state==='failed'?'is-error':''}`;
    label.textContent=new Intl.DateTimeFormat('ca-ES',{dateStyle:'full',timeZone:'UTC'}).format(new Date(`${item.date}T12:00:00Z`));
    detail.textContent=done?'Publicat i confirmat als quatre canals':state==='failed'&&failedOutcome?`${DIAGNOSTIC_CHANNEL_LABELS[failedOutcome.channel]||failedOutcome.channel}: ${failedOutcome.error||'publicació rebutjada'}`:processing?'Publicació en procés; es comprova l’entrega real':item.automatic?'Preparat · dia de publicació automàtica':'Preparat · publicació manual opcional';
    action.type='button';action.dataset.cameraTimelapseDate=item.date;action.textContent=done?'Publicat':processing?'Processant…':'Previsualitzar i publicar';action.disabled=done||processing;
    row.append(label,detail,action);return row;
  }));
  if(latestStatusPayload)renderOperationalOverview(latestStatusPayload,items);
}
async function fetchCameraTimelapses(){
  try{const payload=await adminApi('/admin/camera-timelapses');renderCameraTimelapses(payload.items||[]);cameraTimelapseFeedback('');return payload.items||[];}
  catch(error){cameraTimelapseFeedback(`No s’han pogut carregar els timelapses: ${error.message}`,'error');recordIncident('Timelapses',error.message);if(latestStatusPayload)renderOperationalOverview(latestStatusPayload,[]);return [];}
}

async function fetchNowcastShadow(){
  try{
    const payload=await adminApi('/admin/nowcast-shadow?days=7');
    const readiness=payload.readiness||{};
    text('admin-nowcast-shadow',`${formatNumber(payload.samples)} mostres · radar útil ${formatDecimal(payload.usableRadarPercent)}% · ${readiness.ready?'llindar inicial assolit':'recollint dades'}`);
    return payload;
  }catch(error){
    text('admin-nowcast-shadow','Mostreig temporalment no disponible');
    recordIncident('Nowcasting d’ombra',error.message);
    return null;
  }
}
async function fetchMeteofranceValidation(){
  try{
    const payload=await adminApi('/admin/meteofrance-validation');
    const summary=payload.summary||{};const eligible=summary.numericEligible||[];
    text('admin-meteofrance-validation',`${formatNumber(summary.catalogs)}/${formatNumber(summary.products)} catàlegs · ${summary.wmsMaps||'0/0'} mapes WMS · ingestió numèrica ${eligible.length?'autoritzada: '+eligible.join(', '):'bloquejada'}`);
    return payload;
  }catch(error){
    text('admin-meteofrance-validation','Comprovació privada temporalment no disponible');
    recordIncident('Météo-France',error.message);return null;
  }
}
async function handleCameraTimelapseAction(event){
  const button=event.target.closest('[data-camera-timelapse-date]');if(!button)return;
  const date=button.dataset.cameraTimelapseDate;const preview=element('admin-camera-timelapse-preview');
  if(preview){preview.src=`${CONFIG.apiUrl}/camera/nord/timelapses/${date}.mp4?v=${Date.now()}`;preview.hidden=false;preview.scrollIntoView({behavior:'smooth',block:'center'});}
  if(!window.confirm(`Has revisat la previsualització? Vols publicar ara el timelapse del ${date} a Instagram, Facebook, TikTok i YouTube?`))return;
  button.disabled=true;button.textContent='Publicant…';cameraTimelapseFeedback('Enviant el vídeo als quatre canals…','warning');
  try{const result=await adminApi(`/admin/camera-timelapses/${date}/publish`,{method:'POST',body:{confirm:true}});cameraTimelapseFeedback(result.status==='published'?'Publicació completada als quatre canals.':'Algun canal encara processa el vídeo. El sistema el reprendrà automàticament sense duplicar els ja completats.',result.status==='published'?'ok':'warning');await fetchCameraTimelapses();}
  catch(error){cameraTimelapseFeedback(`La publicació no s’ha completat: ${error.message}`,'error');recordIncident('Publicació de timelapse',error.message);button.disabled=false;button.textContent='Tornar-ho a provar';}
}
function renderSocialDiagnostics(results=[]){
  const list=element('admin-social-diagnostic-list');if(!list)return;
  if(!results.length){list.innerHTML='<p class="admin-social-diagnostic-empty">Encara no s’han comprovat les connexions.</p>';return;}
  list.replaceChildren(...results.map(result=>{const row=document.createElement('div');const label=document.createElement('strong');const detail=document.createElement('span');const state=document.createElement('b');row.className=`admin-social-diagnostic ${result.ok?'is-ok':'is-error'}`;label.textContent=DIAGNOSTIC_CHANNEL_LABELS[result.channel]||result.channel;detail.textContent=result.detail||'';state.textContent=result.ok?'Connexió correcta':'Cal revisar';row.append(label,detail,state);return row;}));
}
async function runSocialDiagnostics(){
  const button=element('admin-social-diagnose');if(!button)return;
  button.disabled=true;button.textContent='Comprovant…';socialFeedback('Comprovant les set connexions sense publicar res…','warning');
  try{const payload=await adminApi('/admin/social-diagnostics',{method:'POST',body:{channel:'all'}});renderSocialDiagnostics(payload.results||[]);const failed=(payload.results||[]).filter(item=>!item.ok).length;socialFeedback(failed?`${failed} connexió o connexions necessiten revisió.`:'Les set xarxes estan connectades i operatives.',failed?'error':'ok');}
  catch(error){renderSocialDiagnostics([]);socialFeedback(`No s’ha pogut completar el diagnòstic: ${error.message}`,'error');recordIncident('Diagnòstic social',error.message);}
  finally{button.disabled=false;button.textContent='Comprovar les 7 connexions';}
}
async function runSocialReelTest(slot){
  const button=element(slot==='morning'?'admin-social-reels-morning':'admin-social-reels-evening');if(!button)return;
  const label=slot==='morning'?'matí':'vespre';
  if(!window.confirm(`Vols publicar ara el Short del ${label} com a Reel a Instagram i Facebook? És una prova real i no es podrà repetir automàticament.`))return;
  button.disabled=true;button.textContent='Publicant Reels…';socialFeedback(`Enviant la prova de Reels del ${label} a Instagram i Facebook…`,'warning');
  try{const payload=await adminApi('/admin/social-reels/test',{method:'POST',body:{slot}});const channels=(payload.outcomes||[]).filter(item=>item.ok).map(item=>item.channel);socialFeedback(`Prova completada: ${channels.join(' i ')} han acceptat el Reel. Ara comprova visualment les dues publicacions.`, 'ok');await fetchStatus({skipDrafts:true});}
  catch(error){const details=(error.outcomes||[]).map(item=>`${item.channel}: ${item.ok?'acceptat':item.pending?'processant':`error ${item.responseCode||''} ${item.error||''}`.trim()}`).join(' · ');socialFeedback(`La prova de Reels no s’ha completat: ${error.message}${details?` · ${details}`:''}`,'error');recordIncident('Prova de Reels',error.message);await fetchStatus({skipDrafts:true});}
  finally{button.disabled=false;button.textContent=`Provar Reels del ${label}`;}
}
async function inspectMorningReel(){
  const button=element('admin-social-reels-inspect-morning');if(!button)return;
  button.disabled=true;button.textContent='Consultant Meta…';
  try{
    const result=await adminApi('/admin/social-reels/inspect',{method:'POST',body:{slot:'morning'}});
    const details=(result.remote||[]).map(item=>item.error?`${item.channel}: ${item.error}`:item.channel==='instagram'?`Instagram: ${item.statusCode||item.status||'sense estat'}`:`Facebook: ${item.publicationState||'sense estat'}${item.uploadStatus?` · pujada ${item.uploadStatus}`:''}${item.processingStatus?` · processament ${item.processingStatus}`:''}`).join(' · ');
    socialFeedback(`Consulta de només lectura · ${details||'Meta no ha retornat cap identificador de vídeo per consultar.'}`,'warning');
    await fetchStatus({skipDrafts:true});
  }catch(error){socialFeedback(`No s’ha pogut consultar Meta: ${error.message}`,'error');}
  finally{button.disabled=false;button.textContent='Consultar estat del Reel del matí';}
}
async function runSocialStoryTest(slot){
  const button=element(slot==='morning'?'admin-social-stories-morning':'admin-social-stories-evening');if(!button)return;
  const label=slot==='morning'?'matí':'vespre';
  if(!window.confirm(`Vols publicar ara el Short del ${label} com a Story independent a Instagram i Facebook? És una prova real i no compartirà la targeta clicable del Reel.`))return;
  button.disabled=true;button.textContent='Publicant Stories…';socialFeedback(`Enviant la prova de Stories del ${label} a Instagram i Facebook…`,'warning');
  try{const payload=await adminApi('/admin/social-stories/test',{method:'POST',body:{slot}});const accepted=(payload.outcomes||[]).filter(item=>item.ok).map(item=>item.channel);const failed=(payload.outcomes||[]).filter(item=>!item.ok);if(failed.length)throw new Error(`${payload.error||'La prova ha quedat incompleta'} ${accepted.length?`Canals acceptats: ${accepted.join(' i ')}.`:''}`.trim());socialFeedback(`Prova completada: ${accepted.join(' i ')} han acceptat la Story. Ara comprova visualment les dues publicacions.`, 'ok');await fetchStatus({skipDrafts:true});}
  catch(error){socialFeedback(`La prova de Stories no s’ha completat: ${error.message}`,'error');recordIncident('Prova de Stories',error.message);}
  finally{button.disabled=false;button.textContent=`Provar Stories del ${label}`;}
}
async function runBufferTikTokTest(slot){
  const button=element(slot==='morning'?'admin-buffer-tiktok-morning':'admin-buffer-tiktok-evening');if(!button)return;
  const label=slot==='morning'?'matí':'vespre';
  if(!window.confirm(`Vols crear un esborrany de TikTok del ${label} a Buffer? No es publicarà automàticament.`))return;
  button.disabled=true;button.textContent='Creant esborrany…';socialFeedback(`Enviant el Short del ${label} a Buffer com a esborrany segur…`,'warning');
  try{const payload=await adminApi('/admin/buffer-tiktok/test',{method:'POST',body:{slot}});socialFeedback(`${payload.message||'Esborrany creat a Buffer.'} Revisa’l a Buffer abans d’activar la cua automàtica.`, 'ok');await fetchStatus({skipDrafts:true});}
  catch(error){socialFeedback(`La prova de TikTok no s’ha completat: ${error.message}`,'error');recordIncident('Prova TikTok Buffer',error.message);}
  finally{button.disabled=false;button.textContent=`Provar TikTok del ${label}`;}
}
function socialDraftValues(card){
  return {title:card.querySelector('[name="title"]')?.value.trim()||'',body:card.querySelector('[name="body"]')?.value.trim()||'',channels:[...card.querySelectorAll('[name="channels"]:checked')].map(input=>input.value)};
}
function makeSocialButton(label,action,className=''){
  const button=document.createElement('button');button.type='button';button.textContent=label;button.dataset.socialAction=action;if(className)button.className=className;return button;
}
export function socialDeliveryState(item){
  if(item.status==='published')return `Publicat · ${formatDate(item.published_at)}`;
  if(item.status==='pending')return 'Reservat o enviament interromput · cal comprovar el canal; no es reenviarà.';
  if(item.status==='uncertain')return 'Resultat incert · comprova la plataforma abans de fer res.';
  if(item.status==='failed_terminal')return `Error definitiu · ${item.error||'cal revisar'}`;
  return `Error · ${item.error||'sense detall'}`;
}
function socialPublicationRows(draft){
  const container=document.createElement('div');container.className='admin-social-publications';
  const publications=Array.isArray(draft.publications)?draft.publications:[];
  if(!publications.length){const empty=document.createElement('small');empty.textContent='Encara no hi ha cap intent de publicació.';container.append(empty);return container;}
  publications.forEach(item=>{const row=document.createElement('div');const channel=document.createElement('strong');const status=document.createElement('span');channel.textContent=CHANNEL_LABELS[item.channel]||item.channel;status.textContent=socialDeliveryState(item);row.className=item.status==='published'?'is-ok':'is-error';row.append(channel,status);
    if(['pending','uncertain'].includes(item.status)){
      const confirm=makeSocialButton('Ja el veig publicat: registrar identificador','confirm-delivery','is-secondary');
      confirm.dataset.attemptId=String(item.id);row.append(confirm);
      const absent=makeSocialButton('He comprovat que no hi és','confirm-absence','is-secondary');
      absent.dataset.attemptId=String(item.id);row.append(absent);
    }
    container.append(row);});
  return container;
}
function socialChannelPreviews(draft){
  const content=draft.channelContent&&typeof draft.channelContent==='object'?Object.values(draft.channelContent):[];
  if(!content.length)return document.createDocumentFragment();
  const details=document.createElement('details');details.className='admin-social-channel-previews';
  const summary=document.createElement('summary');summary.textContent=`Previsualitzar les ${content.length} versions adaptades`;
  const grid=document.createElement('div');grid.className='admin-social-channel-preview-grid';
  content.forEach(item=>{const article=document.createElement('article');const heading=document.createElement('header');const title=document.createElement('strong');const meta=document.createElement('span');const copy=document.createElement('p');
    title.textContent=item.label||item.channel;meta.textContent=`${item.format} · ${item.media} · ${item.length}/${item.maxLength}`;copy.textContent=item.text||'';heading.append(title,meta);article.append(heading,copy);grid.append(article);});
  details.append(summary,grid);return details;
}
export function socialDraftCard(draft){
  const card=document.createElement('article');card.className='admin-social-card';card.dataset.draftId=String(draft.id);card.dataset.status=draft.status;
  const header=document.createElement('header');const heading=document.createElement('div');const eyebrow=document.createElement('p');const title=document.createElement('h3');const badge=document.createElement('span');
  eyebrow.className='eyebrow';eyebrow.textContent=`${draft.kind||'contingut'} · ${formatDate(draft.created_at)}`;title.textContent=draft.title||'Resum meteorològic';badge.className=`admin-social-state is-${draft.status}`;badge.textContent=SOCIAL_LABELS[draft.status]||draft.status;heading.append(eyebrow,title);header.append(heading,badge);
  const form=document.createElement('div');form.className='admin-social-form';
  const titleLabel=document.createElement('label');titleLabel.textContent='Títol';const titleInput=document.createElement('input');titleInput.name='title';titleInput.maxLength=180;titleInput.value=draft.title||'';titleLabel.append(titleInput);
  const bodyLabel=document.createElement('label');bodyLabel.textContent='Text';const textarea=document.createElement('textarea');textarea.name='body';textarea.maxLength=3900;textarea.rows=5;textarea.value=draft.body||'';bodyLabel.append(textarea);
  const channels=document.createElement('fieldset');const legend=document.createElement('legend');legend.textContent='Canals previstos';channels.append(legend);
  Object.entries(CHANNEL_LABELS).forEach(([value,label])=>{const option=document.createElement('label');const input=document.createElement('input');input.type='checkbox';input.name='channels';input.value=value;input.checked=(draft.channels||[]).includes(value);option.append(input,document.createTextNode(label));channels.append(option);});
  form.append(titleLabel,bodyLabel,channels);
  const note=document.createElement('p');note.className='admin-social-meta-note';note.textContent='Els botons demanen confirmació abans d’enviar. L’automatització configurada funciona per separat. Un enviament incert queda bloquejat fins que es comprovi.';
  const actions=document.createElement('div');actions.className='admin-social-actions';
  if(draft.status==='published'){
    const immutable=document.createElement('small');immutable.className='admin-social-immutable';immutable.textContent='El text queda protegit. Pots marcar un canal que faltava, desar-lo i publicar-hi després.';actions.append(immutable,makeSocialButton('Desar canals nous','save','is-secondary'));
    titleInput.disabled=true;textarea.disabled=true;
  }else if(draft.status==='discarded')actions.append(makeSocialButton('Restaurar','restore','is-secondary'));
  else{
    actions.append(makeSocialButton('Desar canvis','save','is-secondary'));
    if(!['approved','partially_published','published'].includes(draft.status))actions.append(makeSocialButton('Aprovar','approve','is-primary'));
    if(draft.status!=='published')actions.append(makeSocialButton('Descartar','discard','is-danger'));
  }
  if(['approved','partially_published','published'].includes(draft.status)){
    const publishedChannels=new Set((draft.publications||[]).filter(item=>item.status==='published').map(item=>item.channel));
    const blockedChannels=new Set((draft.publications||[]).filter(item=>['pending','uncertain'].includes(item.status)).map(item=>item.channel));
    const failedChannels=[...new Set((draft.publications||[]).filter(item=>item.status==='failed'&&!publishedChannels.has(item.channel)&&!blockedChannels.has(item.channel)).map(item=>item.channel))];
    Object.entries(CHANNEL_LABELS).forEach(([channel,label])=>{const published=publishedChannels.has(channel);const blocked=blockedChannels.has(channel);const selected=(draft.channels||[]).includes(channel);const button=makeSocialButton(published?`${label} · publicat`:blocked?`${label} · comprovar`:`Publicar a ${label}`,`publish-${channel}`,'is-publish');button.disabled=published||blocked||!selected||!socialCredentials[channel];button.title=blocked?'Cal comprovar i conciliar l’enviament anterior':published?`Aquest contingut ja s’ha publicat a ${label}`:!selected?`Marca ${label} i desa els canals abans de publicar`:socialCredentials[channel]?'Demana confirmació abans de publicar':`Falten credencials de ${label}`;actions.append(button);});
    if(failedChannels.length){const retry=makeSocialButton(`Repetir només els errors (${failedChannels.length})`,'retry-failed','is-primary');retry.dataset.failedChannels=failedChannels.join(',');actions.append(retry);}
    actions.append(makeSocialButton('Preparar per al canal de WhatsApp','whatsapp','is-secondary'));
  }
  const archived=['published','discarded'].includes(draft.status);
  if(archived){
    const details=document.createElement('details');details.className='admin-social-card__details';
    const summary=document.createElement('summary');summary.textContent='Veure el detall i el registre per canal';
    details.append(summary,form,socialChannelPreviews(draft),note,actions,socialPublicationRows(draft));
    card.append(header,details);
  }else card.append(header,form,socialChannelPreviews(draft),note,actions,socialPublicationRows(draft));
  card.querySelectorAll('input:not(:disabled),textarea:not(:disabled)').forEach(control=>control.addEventListener('input',()=>{card.classList.add('is-dirty');socialEditorDirty=true;socialFeedback('Hi ha canvis sense desar.','warning');}));
  return card;
}
function renderSocialPagination(){
  const pagination=element('admin-social-pagination');
  const previous=element('admin-social-previous');
  const next=element('admin-social-next');
  if(!pagination||!previous||!next)return;
  const first=socialDrafts.length?socialOffset+1:0;
  const last=socialOffset+socialDrafts.length;
  pagination.hidden=!socialDrafts.length;
  previous.disabled=socialOffset===0;
  next.disabled=!socialHasMore;
  text('admin-social-page',socialDrafts.length?`Registres ${first}–${last}${socialFilter?' · filtre actiu':''}`:'Sense registres');
}
function initSocialPagination(){
  element('admin-social-previous')?.addEventListener('click',()=>{if(socialOffset===0)return;socialOffset=Math.max(0,socialOffset-SOCIAL_PAGE_SIZE);fetchSocialDrafts(true);});
  element('admin-social-next')?.addEventListener('click',()=>{if(!socialHasMore)return;socialOffset+=SOCIAL_PAGE_SIZE;fetchSocialDrafts(true);});
}
function renderSocialEditor(){
  const list=element('admin-social-list');if(!list)return;
  if(!socialDrafts.length){const empty=document.createElement('p');empty.className='admin-social-empty';empty.textContent=socialFilter?'No hi ha continguts amb aquest estat.':'Encara no hi ha cap esborrany editorial.';list.replaceChildren(empty);renderSocialPagination();return;}
  list.replaceChildren(...socialDrafts.map(socialDraftCard));renderSocialPagination();
}
async function fetchSocialDrafts(force=false){
  if(!token||socialEditorDirty&&!force)return;
  const list=element('admin-social-list');if(list&&!socialDrafts.length)list.setAttribute('aria-busy','true');
  try{const query=new URLSearchParams({limit:String(SOCIAL_PAGE_SIZE),offset:String(socialOffset)});if(socialFilter)query.set('status',socialFilter);const payload=await adminApi(`/admin/social-drafts?${query}`);socialDrafts=payload.drafts||[];socialHasMore=Boolean(payload.hasMore);socialEditorDirty=false;renderSocialEditor();socialFeedback('');}
  catch(error){recordIncident('Cua editorial',error.message);socialFeedback(`No s’ha pogut carregar la cua: ${error.message}`,'error');}
  finally{list?.removeAttribute('aria-busy');}
}
async function prepareLatestWhatsApp(){
  const button=element('admin-whatsapp-latest');if(!button||!token)return;
  button.disabled=true;text('admin-whatsapp-feedback','Buscant la publicació revisada més recent…');
  try{
    const results=await Promise.all(['published','partially_published','approved'].map(status=>adminApi(`/admin/social-drafts?status=${status}&limit=8`)));
    const candidates=results.flatMap(result=>result.drafts||[]).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
    const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const draft=candidates.find(item=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(item.created_at))===today);
    if(!draft){text('admin-whatsapp-feedback','Avui encara no hi ha cap publicació revisada.');return;}
    const payload=await adminApi(`/admin/social-drafts/${draft.id}/prepare-whatsapp`,{method:'POST',body:{}});
    const response=await fetch(payload.imageUrl);if(!response.ok)throw new Error('No s’ha pogut baixar la imatge.');
    const file=new File([await response.blob()],'meteo-fontanillas.jpg',{type:'image/jpeg'});
    if(navigator.share&&navigator.canShare?.({files:[file]})){
      await navigator.share({title:'Meteo Fontanillas',text:payload.text,files:[file]});
      text('admin-whatsapp-feedback','Peça compartida. Comprova el text i la imatge abans de publicar-los al canal.');
    }else{
      await navigator.clipboard.writeText(`${payload.text}\n\nImatge: ${payload.imageUrl}`);
      window.open(payload.channelUrl||CONFIG.social.whatsapp,'_blank','noopener,noreferrer');
      text('admin-whatsapp-feedback','Text i enllaç de la imatge copiats. Enganxa’ls al canal.');
    }
  }catch(error){if(error.name!=='AbortError')text('admin-whatsapp-feedback',`No s’ha pogut preparar la publicació: ${error.message}`);}
  finally{button.disabled=false;}
}
async function handleSocialAction(event){
  const button=event.target.closest('[data-social-action]');if(!button)return;
  const card=button.closest('[data-draft-id]');if(!card)return;
  const draftId=Number(card.dataset.draftId);const action=button.dataset.socialAction;
  if(action==='confirm-absence'){
    if(!window.confirm('Has comprovat aquest contingut concret al canal i confirmes que no hi és? Això no el publicarà. Després només podràs reintentar-lo manualment.'))return;
    button.disabled=true;
    try{await adminApi(`/admin/social-drafts/${draftId}/confirm-absence`,{method:'POST',body:{confirmed:true,attemptId:Number(button.dataset.attemptId)}});socialEditorDirty=false;await fetchSocialDrafts(true);socialFeedback('Absència registrada. Cap enviament automàtic; revisa el text abans de publicar manualment.','ok');}
    catch(error){socialFeedback(error.message,'error');button.disabled=false;}
    return;
  }
  if(action==='confirm-delivery'){
    const remoteId=window.prompt('Només si has comprovat que aquest contingut ja està publicat en aquest canal: enganxa l’enllaç o l’identificador de la publicació. No es farà cap enviament.');
    if(!remoteId?.trim()||!window.confirm('Confirmes que l’enllaç o identificador correspon a aquest contingut i canal?'))return;
    button.disabled=true;
    try{await adminApi(`/admin/social-drafts/${draftId}/confirm-delivery`,{method:'POST',body:{confirmed:true,attemptId:Number(button.dataset.attemptId),remoteId:remoteId.trim()}});socialEditorDirty=false;await fetchSocialDrafts(true);socialFeedback('Identificador registrat. No s’ha publicat ni reenviat res.','ok');}
    catch(error){socialFeedback(error.message,'error');button.disabled=false;}
    return;
  }
  if(action==='retry-failed'){
    const channels=String(button.dataset.failedChannels||'').split(',').filter(Boolean);
    if(!channels.length||!window.confirm(`Vols repetir només ${channels.length===1?'el canal que ha fallat':'els canals que han fallat'}?`))return;
    button.disabled=true;button.textContent='Reintentant…';socialFeedback('Reintentant exclusivament els canals amb error…','warning');
    const results=[];
    for(const channel of channels){try{await adminApi(`/admin/social-drafts/${draftId}/publish`,{method:'POST',body:{channel}});results.push({channel,ok:true});}catch(error){results.push({channel,ok:false,error:error.message});}}
    socialEditorDirty=false;const failed=results.filter(item=>!item.ok);socialFeedback(failed.length?`${failed.length} canal(s) continuen amb error.`:'Tots els canals pendents s’han publicat correctament.',failed.length?'error':'ok');await Promise.all([fetchSocialDrafts(true),fetchStatus({skipDrafts:true})]);return;
  }
  if(action==='whatsapp'){
    button.disabled=true;button.textContent='Preparant…';socialFeedback('Preparant la imatge i el text per compartir a WhatsApp…','warning');
    try{
      const payload=await adminApi(`/admin/social-drafts/${draftId}/prepare-whatsapp`,{method:'POST',body:{}});
      const response=await fetch(payload.imageUrl);if(!response.ok)throw new Error('No s’ha pogut baixar la imatge.');
      const file=new File([await response.blob()],'meteo-fontanillas.jpg',{type:'image/jpeg'});
      if(navigator.share&&navigator.canShare?.({files:[file]}))await navigator.share({title:'Meteo Fontanillas',text:payload.text,files:[file]});
      else{await navigator.clipboard.writeText(`${payload.text}\n\nImatge: ${payload.imageUrl}`);window.open(payload.channelUrl||CONFIG.social.whatsapp,'_blank','noopener,noreferrer');socialFeedback('Text i enllaç de la imatge copiats. Enganxa’ls al canal de WhatsApp.','ok');}
    }catch(error){if(error.name!=='AbortError'){socialFeedback(`No s’ha pogut preparar WhatsApp: ${error.message}`,'error');recordIncident('WhatsApp',error.message);}}
    finally{button.disabled=false;button.textContent='Preparar per al canal de WhatsApp';}
    return;
  }
  if(action.startsWith('publish-')){
    const channel=action.replace('publish-','');const label=CHANNEL_LABELS[channel]||channel;
    if(!window.confirm(`Vols publicar ara aquest contingut a ${label}? Aquesta acció és real i quedarà registrada.`))return;
    button.disabled=true;button.textContent='Publicant…';socialFeedback(`Enviant manualment a ${label}…`,'warning');
    try{await adminApi(`/admin/social-drafts/${draftId}/publish`,{method:'POST',body:{channel}});socialEditorDirty=false;socialFeedback(`Publicació a ${label} completada i registrada.`,'ok');await Promise.all([fetchSocialDrafts(true),fetchStatus({skipDrafts:true})]);}
    catch(error){socialFeedback(`No s’ha pogut publicar a ${label}: ${error.message}`,'error');recordIncident(`Publicació ${label}`,error.message);button.disabled=false;button.textContent=`Publicar a ${label}`;}
    return;
  }
  const labels={save:'desar els canvis',approve:'aprovar',discard:'descartar',restore:'restaurar'};
  if(action==='discard'&&!window.confirm('Vols descartar aquest contingut? No s’eliminarà i el podràs restaurar.'))return;
  button.disabled=true;socialFeedback(`S’està intentant ${labels[action]||action}…`,'warning');
  try{await adminApi(`/admin/social-drafts/${draftId}`,{method:'POST',body:{action,...socialDraftValues(card)}});socialEditorDirty=false;socialFeedback(action==='approve'?'Contingut aprovat. Encara no s’ha publicat.':`S’ha pogut ${labels[action]||action}.`,'ok');await Promise.all([fetchSocialDrafts(true),fetchStatus({skipDrafts:true})]);}
  catch(error){socialFeedback(error.message,'error');recordIncident('Revisió editorial',error.message);button.disabled=false;}
}

async function renderPublicationReadiness(){
  const checks=await Promise.all(['sitemap.xml','robots.txt','privacitat.html'].map(async path=>{try{const response=await fetch(path,{cache:'no-store'});return response.ok;}catch{return false;}}));
  text('admin-sitemap',checks[0]?(CONFIG.searchConsoleSitemapSubmitted?'Publicat · processat':'Publicat'):'No disponible');text('admin-robots',checks[1]?'Publicat':'No disponible');text('admin-privacy',checks[2]?'Publicada':'No disponible');
  text('admin-search-console',CONFIG.searchConsoleVerified?'Verificada per DNS':CONFIG.googleSiteVerification?'Meta configurat':'Pendent de confirmar');
  const navigation=performance.getEntriesByType('navigation')[0];const loadMs=navigation?Math.round(navigation.loadEventEnd||performance.now()):null;text('admin-navigation-time',loadMs?`${loadMs} ms · navegador actual`:'No mesurable');
  const ready=checks.every(Boolean);setPill('admin-publication-pill',ready?'Base preparada':'Cal revisar',ready?'is-ok':'is-warning');
  return {sitemap:checks[0],sitemapSubmitted:Boolean(CONFIG.searchConsoleSitemapSubmitted),robots:checks[1],privacy:checks[2],searchConsoleVerified:Boolean(CONFIG.searchConsoleVerified),searchConsoleMeta:Boolean(CONFIG.googleSiteVerification),navigationMs:loadMs};
}

async function renderDashboard(payload,requestLatency){
  latestStatusPayload=payload;
  const analytics=renderIntegrations(payload.integrations);
  renderSocialQueue(payload.social);
  renderOperations(payload.operations,payload.schedule);
  renderOperationalOverview(payload);
  latestDiagnostic={...payload,client:{webVersion:'22.33.0',requestLatencyMs:requestLatency,pwa:await localPwaStatus(),publication:await renderPublicationReadiness(),performance:renderPerformanceSnapshot(),analyticsConfigured:analytics.provider!=='none',analyticsProvider:analytics.provider,analyticsDetectedOnPage:Boolean(analytics.detected),oneSignalClientConfigured:Boolean(CONFIG.oneSignalAppId),socialAutomation:payload.social?.mode||'manual-review'},incidents:[...incidents]};
  const overall=overallState(payload);text('admin-overall-status',overall.label);text('admin-last-update',`Actualitzat ${formatDate(payload.generatedAt)} · ${requestLatency} ms`);
  setCard('worker',payload.ok?'is-ok':'is-error',payload.ok?'Operatiu':'Error',`V${payload.worker?.version||'—'} · ${payload.latencyMs??'—'} ms`);
  const stationOk=Boolean(payload.station?.ok);setCard('station',stationOk?'is-ok':'is-warning',stationOk?'Al dia':'Cal revisar',payload.station?.ageMinutes===null?'Antiguitat desconeguda':`${payload.station.ageMinutes} min d’antiguitat`);
  const databaseOk=Boolean(payload.database?.enabled);setCard('database',databaseOk?'is-ok':'is-warning',databaseOk?'Connectada':'No disponible',databaseOk?`${formatNumber(payload.database.totalRows)} files · ${formatNumber(payload.database.observations)} observacions`:'Sense D1');
  const alertsOk=Boolean(payload.alerts?.ok);setCard('alerts',alertsOk?'is-ok':'is-warning',alertsOk?(payload.alerts.active?`${payload.alerts.active} actius`:'Sense avisos'):'No verificats',alertsOk?`Nivell ${payload.alerts.maxLevel||'none'}`:'Cal consultar la font oficial');
  text('admin-worker-version',payload.worker?.version?`V${payload.worker.version}`:'—');text('admin-environment',payload.worker?.environment||'—');
  text('admin-observation-time',formatDate(payload.station?.updated));text('admin-observation-age',payload.station?.ageMinutes===null?'—':`${payload.station.ageMinutes} min`);text('admin-availability',payload.station?.storage?.availability24h===undefined?'—':`${formatDecimal(payload.station.storage.availability24h)}%`);text('admin-samples',payload.station?.storage?`${formatNumber(payload.station.storage.samples24h)} / ${formatNumber(payload.station.storage.expected24h)}`:'—');text('admin-missing',payload.station?.missingFields?.length?payload.station.missingFields.join(', '):'Cap');text('admin-station-latency',payload.station?.latencyMs===null?'—':`${payload.station.latencyMs} ms`);setPill('admin-quality-pill',stationOk?'Correcta':'Cal revisar',stationOk?'is-ok':'is-warning');
  text('admin-d1-total-rows',formatNumber(payload.database?.totalRows));text('admin-observations',formatNumber(payload.database?.observations));text('admin-coverage',payload.database?.coverageDays===undefined?'—':`${formatDecimal(payload.database.coverageDays)} dies`);text('admin-storage-last',formatDate(payload.database?.lastObservation));text('admin-alert-events',formatNumber(payload.database?.alertEvents));text('admin-alert-last',formatDate(payload.database?.latestAlertEvent));text('admin-contact-count',formatNumber(payload.database?.contactRequests24h));setPill('admin-storage-pill',databaseOk?'Connectada':'No disponible',databaseOk?'is-ok':'is-warning');
  element('admin-dashboard').hidden=false;element('admin-login').hidden=true;
}

function showLogin(message='',isError=false){element('admin-dashboard').hidden=true;element('admin-login').hidden=false;text('admin-login-status',message);element('admin-login-status')?.classList.toggle('is-error',isError);element('admin-token')?.focus();}
async function fetchStatus({skipDrafts=false}={}){if(!token){showLogin();return;}const refresh=element('admin-refresh');if(refresh){refresh.disabled=true;refresh.textContent='Comprovant…';}const started=performance.now();try{const response=await fetch(`${CONFIG.apiUrl}/admin/status`,{headers:{Authorization:`Bearer ${token}`,Accept:'application/json'},cache:'no-store'});const payload=await response.json().catch(()=>({error:'Resposta no vàlida'}));if(response.status===401){sessionStorage.removeItem(TOKEN_KEY);token='';showLogin('La clau no és correcta.',true);return;}if(response.status===429){sessionStorage.removeItem(TOKEN_KEY);token='';showLogin('Massa intents fallits. Espera quinze minuts abans de tornar-ho a provar.',true);return;}if(response.status===503&&payload.code==='ADMIN_NOT_CONFIGURED'){sessionStorage.removeItem(TOKEN_KEY);token='';showLogin('Cal configurar primer la clau privada al Worker.',true);return;}if(!response.ok)throw new Error(payload.error||`Error ${response.status}`);await renderDashboard(payload,Math.round(performance.now()-started));if(!skipDrafts)await Promise.all([fetchSocialDrafts(),fetchCameraTimelapses(),fetchNowcastShadow(),fetchMeteofranceValidation()]);}catch(error){recordIncident('Connexió',error.message);text('admin-overall-status','No s’ha pogut actualitzar');text('admin-last-update',error.message);if(element('admin-dashboard').hidden)showLogin('No s’ha pogut connectar amb el Worker.',true);}finally{if(refresh){refresh.disabled=false;refresh.textContent='Actualitzar';}}}
function recordIncident(type,message){incidents.unshift({time:new Date().toISOString(),type,message:String(message||'Error desconegut').slice(0,240)});if(incidents.length>20)incidents.pop();const list=element('admin-incident-list');if(list){list.replaceChildren(...incidents.map(item=>{const entry=document.createElement('li');entry.innerHTML=`<time>${formatDate(item.time)}</time><b></b><span></span>`;entry.querySelector('b').textContent=item.type;entry.querySelector('span').textContent=item.message;return entry;}));}text('admin-incident-count',`${incidents.length} ${incidents.length===1?'incidència':'incidències'}`);}
async function copyDiagnostic(){if(!latestDiagnostic)return;const safe=JSON.stringify(latestDiagnostic,null,2);try{await navigator.clipboard.writeText(safe);text('admin-last-update','Diagnòstic copiat sense incloure la clau');}catch{recordIncident('Portapapers','No s’ha pogut copiar el diagnòstic.');}}
function init(){initFooterSocial();observePerformance();initSocialPagination();element('admin-whatsapp-latest')?.addEventListener('click',prepareLatestWhatsApp);window.addEventListener('error',event=>recordIncident('JavaScript',event.message));window.addEventListener('unhandledrejection',event=>recordIncident('Promesa',event.reason?.message||event.reason));element('admin-login-form')?.addEventListener('submit',event=>{event.preventDefault();token=String(new FormData(event.currentTarget).get('token')||'').trim();if(token.length<24){showLogin('La clau és massa curta.',true);return;}sessionStorage.setItem(TOKEN_KEY,token);fetchStatus();});element('admin-refresh')?.addEventListener('click',()=>{if(socialEditorDirty&&!window.confirm('Hi ha canvis editorials sense desar. Vols descartar-los i actualitzar?'))return;socialEditorDirty=false;fetchStatus();});element('admin-copy-diagnostic')?.addEventListener('click',copyDiagnostic);element('admin-social-diagnose')?.addEventListener('click',runSocialDiagnostics);element('admin-social-reels-inspect-morning')?.addEventListener('click',inspectMorningReel);element('admin-social-reels-morning')?.addEventListener('click',()=>runSocialReelTest('morning'));element('admin-social-reels-evening')?.addEventListener('click',()=>runSocialReelTest('evening'));element('admin-social-stories-morning')?.addEventListener('click',()=>runSocialStoryTest('morning'));element('admin-social-stories-evening')?.addEventListener('click',()=>runSocialStoryTest('evening'));element('admin-buffer-tiktok-morning')?.addEventListener('click',()=>runBufferTikTokTest('morning'));element('admin-buffer-tiktok-evening')?.addEventListener('click',()=>runBufferTikTokTest('evening'));element('admin-social-list')?.addEventListener('click',handleSocialAction);element('admin-camera-timelapse-list')?.addEventListener('click',handleCameraTimelapseAction);document.querySelector('.admin-social-toolbar')?.addEventListener('click',event=>{const button=event.target.closest('[data-social-filter]');if(!button)return;if(socialEditorDirty&&!window.confirm('Hi ha canvis sense desar. Vols descartar-los i canviar el filtre?'))return;socialEditorDirty=false;socialFilter=button.dataset.socialFilter||'';socialOffset=0;document.querySelectorAll('[data-social-filter]').forEach(item=>item.classList.toggle('is-active',item===button));fetchSocialDrafts(true);});element('admin-logout')?.addEventListener('click',()=>{sessionStorage.removeItem(TOKEN_KEY);token='';latestDiagnostic=null;socialDrafts=[];socialOffset=0;socialHasMore=false;socialEditorDirty=false;showLogin('Sessió tancada.');});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&token&&!socialEditorDirty)fetchStatus();});token=sessionStorage.getItem(TOKEN_KEY)||'';if(token)fetchStatus();else showLogin();refreshTimer=setInterval(()=>{if(token&&!document.hidden&&!socialEditorDirty)fetchStatus();},120000);window.addEventListener('pagehide',()=>{clearInterval(refreshTimer);performanceObservers.forEach(observer=>observer.disconnect());},{once:true});}
if(typeof document!=='undefined'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();}
