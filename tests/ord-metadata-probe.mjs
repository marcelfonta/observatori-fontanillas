import assert from 'node:assert/strict';
import {ordMetadataUrl,probeOrdMetadata,summarizeOrdMetadata} from '../scripts/ord-metadata-probe.mjs';

const at='2026-07-16T06:00:00Z';
const url=ordMetadataUrl({at,product:'DBZH',format:'GeoTIFF'});
assert.equal(url.origin,'https://api.meteogate.eu');
assert.equal(url.searchParams.get('datetime'),'2026-07-16T06:00:00Z/2026-07-16T06:30:00Z');
assert.equal(url.searchParams.get('format'),'GeoTIFF');
assert.throws(()=>ordMetadataUrl({at,product:'other'}));
assert.throws(()=>ordMetadataUrl({at:'2026-02-30T06:00:00Z'}));
assert.throws(()=>ordMetadataUrl({at:'2027-01-01T00:00:00Z'}));

const payload={type:'Coverage',domain:{axes:{t:{values:['2026-07-16T06:00:01Z','2026-07-16T06:05:01Z']}}},links:[{rel:'items',type:'application/x-odim',href:'https://example.test/private-link'},{rel:'license',type:'text/html'}],'metocean:license':'CC BY 4.0'};
const summary=summarizeOrdMetadata(payload,{product:'DBZH',format:'ODIM'});
assert.equal(summary.frames,2);
assert.equal(summary.fileLinks,1);
assert(!JSON.stringify(summary).includes('private-link'));
assert.equal(summarizeOrdMetadata({...payload,links:[...payload.links,{rel:'items',type:'image/tiff; application=geotiff; profile=cloud-optimized',href:'https://example.test/tiff'}]},{product:'DBZH',format:'GeoTIFF'}).fileLinks,1);
const response=(body,status=200)=>new Response(body===null?null:JSON.stringify(body),{status,headers:{'content-type':'application/prs.coverage+json'}});
const result=await probeOrdMetadata({at,fetchImpl:async request=>{assert.equal(request.searchParams.get('standard_name'),'DBZH');return response(payload);}});
assert.equal(result.status,'ok');
assert.equal((await probeOrdMetadata({at,fetchImpl:async()=>response(null,204)})).status,'no-data');
assert.equal((await probeOrdMetadata({at,fetchImpl:async()=>response({detail:'secret-like error'},429)})).status,'api-error');
await assert.rejects(probeOrdMetadata({at,fetchImpl:async()=>response({type:'Coverage',domain:{axes:{t:{values:[]}}},links:[],padding:'x'.repeat(140_000)})}),/massa gran/);
console.log('ORD: consulta acotada, absència de dades, resposta gran i resum sense URLs verificats.');
