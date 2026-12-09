import {pathToFileURL} from 'node:url';

export const ORD_BASE='https://api.meteogate.eu/eu-eumetnet-weather-radar';
const LOCATION='0-20010-0-OPERA';
const PRODUCTS=new Set(['DBZH','RATE','ACRR']);
const FORMATS=new Set(['ODIM','GeoTIFF']);
const MAX_BYTES=128*1024;

export function ordMetadataUrl({at,product='DBZH',format='ODIM'}){
  if(!PRODUCTS.has(product)||!FORMATS.has(format))throw new Error('Producte o format ORD no permès.');
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00Z$/.test(at)||Number.isNaN(Date.parse(at))||new Date(at).toISOString().slice(0,19)+'Z'!==at)throw new Error('Hora UTC invàlida.');
  const start=Date.parse(at);
  if(start>Date.now()+60_000)throw new Error('No es consulten hores futures.');
  const end=new Date(start+30*60_000).toISOString().slice(0,19)+'Z';
  const url=new URL(`${ORD_BASE}/collections/observations/locations/${LOCATION}`);
  url.searchParams.set('datetime',`${at}/${end}`);
  url.searchParams.set('f','CoverageJSON');
  url.searchParams.set('standard_name',product);
  url.searchParams.set('format',format);
  return url;
}

async function boundedJson(response){
  const size=Number(response.headers.get('content-length'));
  if(Number.isFinite(size)&&size>MAX_BYTES)throw new Error('Resposta ORD massa gran.');
  const reader=response.body?.getReader();
  if(!reader)throw new Error('Resposta ORD sense cos.');
  const chunks=[];
  let bytes=0;
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      bytes+=value.byteLength;
      if(bytes>MAX_BYTES){await reader.cancel();throw new Error('Resposta ORD massa gran.');}
      chunks.push(value);
    }
  }finally{reader.releaseLock();}
  const payload=new Uint8Array(bytes);
  let offset=0;
  for(const chunk of chunks){payload.set(chunk,offset);offset+=chunk.byteLength;}
  return JSON.parse(new TextDecoder().decode(payload));
}

export function summarizeOrdMetadata(payload,{product,format}){
  const times=payload?.domain?.axes?.t?.values;
  const links=payload?.links;
  if(payload?.type!=='Coverage'||!Array.isArray(times)||!Array.isArray(links))throw new Error('Contracte ORD inesperat.');
  return {
    status:'ok',product,format,frames:times.length,
    firstFrame:times[0]||null,lastFrame:times.at(-1)||null,
    fileLinks:links.filter(link=>link.rel==='items'&&typeof link.type==='string'&&
      (format==='ODIM'?link.type==='application/x-odim':link.type.startsWith('image/tiff; application=geotiff'))).length,
    license:typeof payload['metocean:license']==='string'?payload['metocean:license']:null,
  };
}

export async function probeOrdMetadata({at,product='DBZH',format='ODIM',fetchImpl=fetch}={}){
  const url=ordMetadataUrl({at,product,format});
  const started=Date.now();
  const response=await fetchImpl(url,{headers:{Accept:'application/prs.coverage+json'},redirect:'manual',signal:AbortSignal.timeout(15_000)});
  const common={httpStatus:response.status,durationMs:Date.now()-started};
  if(response.status===204)return {...common,status:'no-data',product,format};
  if(!response.ok)return {...common,status:'api-error',product,format};
  if(!String(response.headers.get('content-type')||'').includes('json'))return {...common,status:'unexpected-content-type',product,format};
  return {...common,...summarizeOrdMetadata(await boundedJson(response),{product,format})};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const at=process.argv[2];
  const product=process.argv[3]||'DBZH';
  const format=process.argv[4]||'ODIM';
  if(!at)throw new Error('Ús: node scripts/ord-metadata-probe.mjs YYYY-MM-DDTHH:MM:00Z [DBZH|RATE|ACRR] [ODIM|GeoTIFF]');
  const result=await probeOrdMetadata({at,product,format});
  console.log(JSON.stringify(result,null,2));
  if(result.status!=='ok')process.exitCode=1;
}
