import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {publicSource} from './io.mjs';
import {s3Transport} from './r2-s3.mjs';
import {readRegionalCaptures,uploadRegionalEvidence,REGIONAL_CAPTURE_LIMIT} from './regional-archive.mjs';
import {localDay,nextDay} from '../../src/core/fonta-model.js';
import {XEMA_DAILY_MODELS,evaluateRegionalDaily,normalizeXemaStations,regionalCapture,regionalForecastRequest,xemaDailyRequest,xemaStationMetadataRequest} from '../../src/core/fonta-xema-daily.js';

function failureKind(error){
  const message=String(error?.message||'');
  if(/^HTTP (429|5\d\d)$/.test(message))return `HTTP ${message.slice(5)}`;
  if(/^HTTP 4\d\d$/.test(message))return 'HTTP client';
  if(error?.name==='TimeoutError'||error?.name==='AbortError')return 'temps esgotat';
  if(error instanceof TypeError&&/fetch failed/i.test(message))return 'connexió';
  if(/S3 R2/.test(message))return 'magatzem R2';
  return 'dades o integritat';
}

export async function regionalStep(label,operation){
  try{return await operation();}
  catch(error){throw new Error(`Pas ${label}: ${failureKind(error)}`,{cause:error});}
}

export async function readXemaStationCatalog({fetcher=fetch,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
  let stations;
  for(let attempt=0;attempt<3;attempt++){
    stations=await regionalStep('estacions XEMA',()=>publicSource(xemaStationMetadataRequest(),{fetcher,maxBytes:256*1024,retries:1}));
    try{return {stations,catalog:normalizeXemaStations(stations.raw)};}
    catch(error){
      if(attempt===2)throw new Error(`Pas catàleg XEMA: ${failureKind(error)}`,{cause:error});
      await wait(1000*(attempt+1));
    }
  }
}

export async function collectRegionalSources({now=new Date().toISOString(),fetcher=fetch,wait}={}){
  const today=localDay(now),start=nextDay(today,-10);
  const {stations,catalog}=await readXemaStationCatalog({fetcher,wait});
  const daily=await regionalStep('lectures diàries XEMA',()=>publicSource(xemaDailyRequest(start,today),{fetcher,maxBytes:1024*1024,retries:1}));
  const forecasts=[];
  for(const model of XEMA_DAILY_MODELS){
    const source=await regionalStep(`model ${model}`,()=>publicSource(regionalForecastRequest(model,catalog),{fetcher,maxBytes:512*1024,retries:1}));
    forecasts.push({model,...source});
  }
  const capturedAt=new Date().toISOString();
  return regionalStep('validació de captura',()=>regionalCapture({capturedAt,sources:{stations,daily,forecasts}}));
}

export async function runRegionalCollection({mode='plan',workspace,transport,now=new Date().toISOString(),fetcher=fetch}){
  if(!['plan','run'].includes(mode)||!workspace)throw new Error('Execució regional invàlida');
  // Preserve a create-only workspace while supporting a clean Actions checkout
  // where the conventional build/ parent has not been created yet.
  await mkdir(dirname(workspace),{recursive:true});
  await mkdir(workspace);
  const existing=await regionalStep('lectura R2',()=>readRegionalCaptures(transport));
  if(existing.captures.length>=REGIONAL_CAPTURE_LIMIT)throw new Error('Pilot regional complet: revisar abans de continuar');
  const today=localDay(now);
  if(existing.captures.some(capture=>localDay(capture.capturedAt)===today)){
    const report=await regionalStep('avaluació regional',()=>evaluateRegionalDaily(existing.captures,{now}));
    const receipt={schema:1,kind:'fonta-xema-daily-receipt',committed:false,uploaded:0,duplicateDay:true,productionEnabled:false,
      report:{generatedAt:report.generatedAt,captureCount:report.captureCount,pairedStationDays:report.pairedStationDays,productionEnabled:false,promotionAllowed:false}};
    await writeFile(join(workspace,'receipt.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});return receipt;
  }
  const capture=await collectRegionalSources({now,fetcher});
  const report=await regionalStep('avaluació regional',()=>evaluateRegionalDaily([...existing.captures,capture],{now:capture.capturedAt}));
  const receipt=await regionalStep('còpia R2',()=>uploadRegionalEvidence(capture,report,transport,{commit:mode==='run',inventory:existing.inventory}));
  receipt.report={generatedAt:report.generatedAt,captureCount:report.captureCount,pairedStationDays:report.pairedStationDays,productionEnabled:false,promotionAllowed:false};
  await writeFile(join(workspace,'receipt.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
  return receipt;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  let transport;
  try{
    const [mode,destination,...extra]=process.argv.slice(2);
    if(extra.length||!destination||!['plan','run'].includes(mode))throw new Error('Ús: plan|run DIRECTORI_NOU');
    transport=s3Transport({accountId:process.env.FONTA_R2_ACCOUNT_ID,accessKeyId:process.env.FONTA_R2_ACCESS_KEY_ID,
      secretAccessKey:process.env.FONTA_R2_SECRET_ACCESS_KEY,jurisdiction:process.env.FONTA_R2_JURISDICTION||'default'},{scope:'regional'});
    console.log(JSON.stringify(await runRegionalCollection({mode,workspace:resolve(destination),transport})));
  }catch(error){
    console.error('Captura regional Fonta no completada: '+(error?.message?.startsWith('Pas ')?error.message:'comprova configuració i límits; cap previsió ni publicació modificada'));
    process.exitCode=1;
  }finally{transport?.close();}
}
