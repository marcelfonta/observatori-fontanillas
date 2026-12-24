import {mkdir,readdir,lstat,appendFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {readRunDirectory} from './hourly-report.mjs';
import {fontaIssueState} from '../../src/core/fonta-issue-policy.js';

// Independent, opt-in series. Same day is never refetched, including a partial run.
if(process.argv.length!==3)throw new Error('Ús: DIRECTORI_V2');
const root=resolve(process.argv[2]);
const now=new Date().toISOString(),issue=fontaIssueState(now);
if(!issue.eligible){
  if(process.env.GITHUB_OUTPUT)await appendFile(process.env.GITHUB_OUTPUT,'skipped=true\n');
  console.log(JSON.stringify({skipped:true,reason:'outside_issue_window',at:now,policy:issue.policy}));
  process.exit(0);
}
await mkdir(root,{recursive:true});
const today=now.slice(0,10),destination=join(root,today);
const days=(await readdir(root)).filter(n=>/^\d{4}-\d{2}-\d{2}$/.test(n));
if(days.includes(today)){
  const stat=await lstat(destination);if(!stat.isDirectory()||stat.isSymbolicLink())throw new Error('Directori invàlid');
  const old=await readRunDirectory(destination);
  console.log(JSON.stringify({reused:true,models:old.forecasts.length}));
  if(old.forecasts.length!==3||old.forecasts.some(f=>!f.complete))process.exitCode=2;
}else{
  if(days.length>=90){
    if(process.env.GITHUB_OUTPUT)await appendFile(process.env.GITHUB_OUTPUT,'skipped=true\n');
    console.log(JSON.stringify({skipped:true,reason:'pilot_complete',captureDays:days.length,limit:90}));
    process.exit(0);
  }
  let bytes=0;
  for(const day of days){
    const folder=join(root,day),s=await lstat(folder);if(!s.isDirectory()||s.isSymbolicLink())throw new Error('Directori v2 invàlid');
    for(const name of await readdir(folder)){const f=await lstat(join(folder,name));if(!f.isFile()||f.isSymbolicLink())throw new Error('Fitxer v2 invàlid');bytes+=f.size;}
  }
  // Reserve four MiB for the largest allowed three-response capture + metadata.
  if(bytes+4*1024*1024>25*1024*1024)throw new Error('Pressupost v2 de 25 MiB; cap dada eliminada');
  const result=spawnSync(process.execPath,[resolve(import.meta.dirname,'probe-single-runs.mjs'),'--fetch',destination],{stdio:'inherit',timeout:100000});
  process.exitCode=result.status??1;
}
